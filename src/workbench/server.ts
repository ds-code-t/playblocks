// The Workbench server: serves the GUI in a normal browser tab, holds live sessions
// and collaboration state, and is the session host for the CLI (so a person in the GUI
// and an agent in the terminal share the same sessions).
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, rmSync, statSync, writeFileSync, mkdirSync } from 'node:fs';
import type { IncomingMessage, Server, ServerResponse } from 'node:http';
import { dirname, extname, join, normalize, resolve } from 'node:path';
import { createHost, hostFile, readHost, SessionManager } from '../agent/index.ts';
import type { Registry } from '../registry/index.ts';
import { queryOne } from '../snapshot/index.ts';
import { parseSentence, runSentence } from '../steps/index.ts';
import { Collab } from './collab.ts';
import { isInside } from './ops.ts';

export const SITE = join(dirname(import.meta.filename), 'site');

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

export interface WorkbenchOptions {
  cwd: string;
  registry: Registry;
  port?: number;
  /** Limit the GUI surface to human mode. */
  human?: boolean;
  /** Become the session host for CLI calls in this folder (default true). */
  host?: boolean;
}

export interface Workbench {
  url: string;
  token: string;
  server: Server;
  sessions: SessionManager;
  collab: Collab;
  stop(): Promise<void>;
}

export async function startWorkbench(o: WorkbenchOptions): Promise<Workbench> {
  const sessions = new SessionManager(o.cwd);
  const collab = new Collab(sessions, o.cwd);
  const token = randomBytes(16).toString('hex');
  const clients = new Set<ServerResponse>();
  collab.on('event', (e) => {
    const line = `data: ${JSON.stringify(e)}\n\n`;
    for (const c of clients) c.write(line);
  });
  collab.on('error', () => {});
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
    const snap = await sessions.snap(s);
    const target = sentence.replace(/^(find|highlight|show)\s+/i, '');
    const m = queryOne(snap, target, { mode: 'human' });
    await collab.place(s, [{ id: collab.id('p'), kind: 'highlight', ref: m.ref }], true);
    return `found ${m.role} "${m.name}"${m.level === 'reachable' ? ' (reachable)' : ''}`;
  };

  const extra = (req: IncomingMessage, res: ServerResponse): boolean => {
    const url = new URL(req.url ?? '/', 'http://x');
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
    if (url.pathname === '/events') {
      if (url.searchParams.get('t') !== token) {
        res.writeHead(403).end();
        return true;
      }
      res.writeHead(200, {
        'content-type': 'text/event-stream',
        'cache-control': 'no-store',
        connection: 'keep-alive',
      });
      res.write(
        `data: ${JSON.stringify({ type: 'state', messages: collab.messages, control: collab.control, recording: collab.recording })}\n\n`,
      );
      clients.add(res);
      req.on('close', () => clients.delete(res));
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

  const { server } = createHost(o.registry, { cwd: o.cwd, sessions, token, services: { collab }, extra });
  await new Promise<void>((r) => server.listen(o.port ?? 0, '127.0.0.1', r));
  const port = (server.address() as { port: number }).port;
  const becameHost = o.host !== false;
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
    async stop() {
      for (const c of clients) c.end();
      await sessions.stopAll();
      server.close();
      if (becameHost && readHost(o.cwd)?.token === token) rmSync(hostFile(o.cwd), { force: true });
    },
  };
}
