// The Workbench server: serves the GUI in a normal browser tab, holds live sessions
// and collaboration state, and is the session host for the CLI (so a person in the GUI
// and an agent in the terminal share the same sessions).
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, rmSync, statSync, writeFileSync, mkdirSync } from 'node:fs';
import type { IncomingMessage, Server, ServerResponse } from 'node:http';
import { dirname, extname, join, normalize, resolve } from 'node:path';
import { createHost, Hub, hostFile, hubMounts, readHost, SessionManager } from '../agent/index.ts';
import { openWorkbenchLaunch } from '../config/index.ts';
import type { Registry } from '../registry/index.ts';
import { queryOne } from '../snapshot/index.ts';
import { definitionsMark, parseSentence, runSentence } from '../steps/index.ts';
import { openWindow } from './window.ts';
import { Collab } from './collab.ts';
import { isInside } from './ops.ts';
import { browserFile } from '../views/index.ts';
import { pageTables } from './tables.ts';

/** How often the open window looks whether a definition changed (ms). */
const LOOK_EVERY = 500;

const SITE = join(dirname(import.meta.filename), 'site');

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.gif': 'image/gif',
  '.mp3': 'audio/mpeg',
  '.cur': 'image/x-icon',
};

interface WorkbenchOptions {
  cwd: string;
  registry: Registry;
  port?: number;
  /** Limit the GUI surface to human mode. */
  human?: boolean;
  /** The overlay's shadow root: closed (default) or open (PlayBlocks' own tests, debugging). */
  overlay?: 'open' | 'closed';
  /** Become the session host for CLI calls in this folder (default true). */
  host?: boolean;
}

export interface Workbench {
  url: string;
  token: string;
  server: Server;
  sessions: SessionManager;
  collab: Collab;
  /** Stop: end collaboration (SSE) clients, stop the sessions and their browsers, close the server, and remove host.json while it still describes this Workbench. Safe to call more than once. */
  stop(): Promise<void>;
  /** Settles once the Workbench has stopped, whether through `stop()` or a `POST /stop` with the token. */
  stopped: Promise<void>;
}

export async function startWorkbench(o: WorkbenchOptions): Promise<Workbench> {
  // Opening the Workbench is one of the clean-up triggers.
  try {
    const { cleanUp, localResults } = await import('../records/index.ts');
    cleanUp(o.cwd, localResults(o.cwd), 'workbench');
  } catch {
    // a bad cleanUp setting is reported when it is used from the CLI; the Workbench still opens
  }
  const sessions = new SessionManager(o.cwd);
  const hub = new Hub();
  const collab = new Collab(sessions, o.cwd, hub);
  if (o.overlay) collab.overlayOpen = o.overlay === 'open';
  const token = randomBytes(16).toString('hex');
  // The GUI reads Workbench state from the hub's one event stream (topic "gui").
  collab.on('event', (e: { type: string }) => {
    const { type, ...rest } = e;
    hub.publish('gui', type, rest);
  });
  hub.greet.set('gui', () => ({
    type: 'state',
    messages: collab.messages,
    control: collab.control,
    recording: collab.recording,
    palette: collab.palette,
  }));
  collab.on('error', () => {});
  // A definition may change outside the window: an agent's call runs in a process of its own, a person
  // saves the file in an editor, Git brings another. The page reads them again when it is told.
  let defined = definitionsMark(o.cwd);
  const looking = setInterval(() => {
    const now = definitionsMark(o.cwd);
    if (now === defined) return;
    defined = now;
    hub.publish('gui', 'definitions', { defined });
  }, LOOK_EVERY);
  looking.unref();
  // Live steps typed in the overlay run right away on the page; a bare element
  // description is found and highlighted instead.
  collab.live = async (s, sentence) => {
    let isStep = true;
    try {
      parseSentence(sentence);
    } catch {
      isStep = false;
    }
    if (isStep && s.page) {
      await sessions.input(s, () => runSentence(s.page!, sentence, { mode: 'human', timeout: 5000 }));
      return `done: ${sentence}`;
    }
    const snap = await sessions.look(s);
    const target = sentence.replace(/^(find|highlight|show)\s+/i, '');
    const m = queryOne(snap, target, { mode: 'human' });
    await collab.place(s, [{ id: collab.id('p'), kind: 'highlight', ref: m.ref }], true);
    return `found ${m.role} "${m.name}"${m.level === 'reachable' ? ' (reachable)' : ''}`;
  };

  const extra = (req: IncomingMessage, res: ServerResponse): boolean => {
    const url = new URL(req.url ?? '/', 'http://x');
    if (req.method === 'POST' && url.pathname === '/stop') {
      // `host stop` asks the Workbench (the session host) to stop the same way a CLI host does: a
      // signal cannot do that on Windows, where process.kill ends the process before its browsers close.
      if (req.headers['x-pb-token'] !== token) {
        res.writeHead(403).end();
        return true;
      }
      // Stop only once the reply is handed to the socket, because stopping closes every connection.
      res.writeHead(200, { connection: 'close' }).end('stopping', () => void stop());
      return true;
    }
    if (req.method !== 'GET') return false;
    if (url.pathname === '/' || url.pathname === '/chat') {
      if (url.searchParams.get('t') !== token) {
        res
          .writeHead(403, { 'content-type': 'text/plain' })
          .end('Open the link printed by `playblocks workbench`.');
        return true;
      }
      const page = url.pathname === '/chat' ? 'chat.html' : 'index.html';
      const html = readFileSync(join(SITE, page), 'utf8').replace(
        '<!--config-->',
        `<script>window.PB = ${JSON.stringify({ token, surface: o.human ? 'gui-human' : 'gui' })};</script>`,
      );
      res.writeHead(200, { 'content-type': TYPES['.html'], 'cache-control': 'no-store' }).end(html);
      return true;
    }
    // The Workbench's own tables (blocks, styles, commands, tutorials), from the program.
    if (url.pathname === '/tables.js') {
      res
        .writeHead(200, { 'content-type': TYPES['.js'], 'cache-control': 'no-cache' })
        .end(pageTables(o.cwd));
      return true;
    }
    // The program's own files a page loads: the drawn views, and the reader of a reference.
    if (url.pathname.startsWith('/lib/')) {
      void browserFile(url.pathname.slice('/lib/'.length)).then(
        (f) => {
          if (!f) res.writeHead(404).end();
          else res.writeHead(200, { 'content-type': f.type, 'cache-control': 'no-cache' }).end(f.text);
        },
        (e: Error) => res.writeHead(500, { 'content-type': 'text/plain' }).end(e.message),
      );
      return true;
    }
    const rel = normalize(decodeURIComponent(url.pathname)).replace(/^([/\\])+/, '');
    const file = resolve(SITE, rel);
    if (isInside(SITE, file) && existsSync(file) && statSync(file).isFile()) {
      res.writeHead(200, {
        'content-type': TYPES[extname(file)] ?? 'application/octet-stream',
        'cache-control': 'no-cache',
      });
      res.end(readFileSync(file));
      return true;
    }
    return false;
  };

  const { server } = createHost(o.registry, {
    cwd: o.cwd,
    sessions,
    token,
    hub,
    services: { collab },
    mounts: hubMounts(o.cwd, hub),
    extra,
  });
  await new Promise<void>((r) => server.listen(o.port ?? 0, '127.0.0.1', r));
  const port = (server.address() as { port: number }).port;
  // A page that can't pop its chat panel out gets the Workbench's chat window instead.
  collab.onPopout = () => openWindow(`http://127.0.0.1:${port}/chat?t=${token}&popout=1`, o.cwd, 'app');
  const becameHost = o.host !== false;
  const closeLaunch = openWorkbenchLaunch(o.cwd);
  let settle = (): void => {};
  const stopped = new Promise<void>((r) => {
    settle = r;
  });
  let stopping: Promise<void> | undefined;
  const stop = (): Promise<void> =>
    (stopping ??= (async () => {
      try {
        clearInterval(looking);
        closeLaunch();
        collab.close();
        hub.close();
        await sessions.stopAll();
        server.close();
        // Long requests (such as an agent's `chat wait`) would otherwise keep the server, and the process, open.
        server.closeAllConnections();
        if (becameHost && readHost(o.cwd)?.token === token) rmSync(hostFile(o.cwd), { force: true });
      } finally {
        settle();
      }
    })());
  if (becameHost) {
    mkdirSync(join(o.cwd, '.playblocks'), { recursive: true });
    writeFileSync(
      hostFile(o.cwd),
      JSON.stringify({ port, token, pid: process.pid, cwd: o.cwd, workbench: true }),
    );
  }
  return {
    url: `http://127.0.0.1:${port}/?t=${token}`,
    token,
    server,
    sessions,
    collab,
    stop,
    stopped,
  };
}
