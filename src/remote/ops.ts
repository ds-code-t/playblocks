// The machine's own commands (run on the machine): serve, status, pause and resume locally, the log
// of who sent what, the relay, and the installer. The initiator's commands (the machines list,
// pausing centrally, benching, whole-run) are in the steps module, beside the settings they edit.
import { existsSync, readFileSync } from 'node:fs';
import { request } from 'node:https';
import { join } from 'node:path';
import { defineOp, type OpDef, PbError } from '../registry/index.ts';
import { fingerprintOf } from './cert.ts';
import { installMachine, realInstallDeps } from './install.ts';
import { DEFAULT_RELAY_PORT, startRelay } from './relay.ts';
import { DEFAULT_MACHINE_PORT, machineStateDir, setLocalPause, startMachineServer } from './server.ts';
import { playblocksVersion } from './version.ts';

const tags = { input: ['control'], view: ['full'], on: ['cli', 'mcp', 'gui'], effect: 'write' } as const;
const readTags = { ...tags, effect: 'read' } as const;

const untilStopped = () =>
  new Promise<void>((r) => {
    process.once('SIGINT', () => r());
    process.once('SIGTERM', () => r());
  });

const machineServe = defineOp({
  name: 'machine.serve',
  group: 'machines',
  summary:
    "Run this machine's PlayBlocks server: driver commands only, over TLS, for addresses on the allowlist whose GitHub token belongs to the organisation or team; browsers through Playwright's own server behind it. Runs until stopped",
  tags: { ...tags, on: ['cli'] },
  params: {
    port: { type: 'number', default: DEFAULT_MACHINE_PORT, desc: 'its own port (not 4444)' },
    host: { type: 'string', default: '0.0.0.0' },
    allow: {
      type: 'strings',
      required: true,
      desc: 'addresses and subnets, comma separated (10.20.0.0/16,10.30.1.5)',
    },
    org: { type: 'string', desc: 'GitHub organisation whose members may connect' },
    team: { type: 'string', desc: 'a team slug in it (only its members)' },
    api: { type: 'string', desc: 'GitHub API address (GitHub Enterprise Server)' },
    name: { type: 'string', desc: 'the machine name (default: the host name)' },
    slots: { type: 'number', default: 1, desc: 'how many tests at once' },
    tags: { type: 'strings', desc: 'labels for requirements' },
    grid: {
      type: 'string',
      desc: 'a Selenium Grid here (http://localhost:4444): its sessions count as the desktop taken',
    },
    apps: { type: 'strings', desc: 'programs tests may open (default: any)' },
    screenShare: {
      type: 'boolean',
      desc: "allow view-only screen sharing to the Machines page (off by default; this machine's own choice)",
    },
    shareLogins: {
      type: 'strings',
      desc: 'GitHub logins that may watch the screen (default: anyone who passes the other guards)',
    },
    shareMinutes: { type: 'number', default: 10, desc: 'a screen share ends after this many minutes' },
    relay: { type: 'string', desc: 'host:port of a relay to dial out to' },
    relayOnly: { type: 'boolean', desc: 'do not listen; reached only through the relay' },
    relayKeyVar: { type: 'string', default: 'PLAYBLOCKS_RELAY_KEY' },
    cert: { type: 'string', desc: "the organisation's certificate (PEM file); default a self-signed one" },
    key: { type: 'string', desc: 'its private key (PEM file)' },
    stateDir: { type: 'string' },
    wholeRun: {
      type: 'boolean',
      desc: "let initiators run whole test runs here: a branch or commit of the organisation's repositories, checked out and run on this machine (off by default)",
    },
    keepDays: { type: 'number', default: 7, desc: 'whole-run checkouts unused this many days are deleted' },
  },
  async run(i: {
    port: number;
    host: string;
    allow: string[];
    org?: string;
    team?: string;
    api?: string;
    name?: string;
    slots: number;
    tags?: string[];
    grid?: string;
    apps?: string[];
    screenShare?: boolean;
    shareLogins?: string[];
    shareMinutes: number;
    relay?: string;
    relayOnly?: boolean;
    relayKeyVar: string;
    cert?: string;
    key?: string;
    stateDir?: string;
    wholeRun?: boolean;
    keepDays: number;
  }) {
    if (i.port === 4444)
      throw new PbError('E_INPUT', "port 4444 is Selenium Grid's; the machine server takes its own port", {
        possibleCause: `the port may be Selenium Grid's default by habit (the machine server's is ${DEFAULT_MACHINE_PORT})`,
      });
    const s = await startMachineServer({
      port: i.port,
      host: i.host,
      allow: i.allow,
      github: i.org
        ? { org: i.org, ...(i.team ? { team: i.team } : {}), ...(i.api ? { api: i.api } : {}) }
        : false,
      slots: i.slots,
      ...(i.name ? { name: i.name } : {}),
      ...(i.tags ? { tags: i.tags } : {}),
      ...(i.grid ? { grid: i.grid } : {}),
      ...(i.apps ? { apps: i.apps } : {}),
      ...(i.screenShare
        ? {
            screenShare: {
              ...(i.shareLogins ? { logins: i.shareLogins } : {}),
              maxMs: i.shareMinutes * 60_000,
            },
          }
        : {}),
      ...(i.cert && i.key ? { tls: { cert: i.cert, key: i.key } } : {}),
      ...(i.stateDir ? { stateDir: i.stateDir } : {}),
      ...(i.wholeRun ? { wholeRun: { keepDays: i.keepDays } } : {}),
      ...(i.relay
        ? { relay: { address: i.relay, key: process.env[i.relayKeyVar] ?? '' }, relayOnly: !!i.relayOnly }
        : {}),
    });
    process.stderr.write(
      `PlayBlocks machine server "${s.name}" ${s.port ? `on port ${s.port}` : 'through the relay'}, PlayBlocks ${playblocksVersion()}; certificate ${s.fingerprint}\n`,
    );
    await untilStopped();
    await s.stop();
    return { name: s.name, port: s.port, stopped: true };
  },
});

function localStatus(dir: string, port: number): Promise<unknown> {
  const key = readFileSync(join(dir, 'local.key'), 'utf8').trim();
  return new Promise((done, fail) => {
    const req = request(
      {
        host: '127.0.0.1',
        port,
        path: '/pb/status',
        method: 'GET',
        rejectUnauthorized: false,
        headers: { 'x-pb-local-key': key },
        timeout: 5000,
      },
      (res) => {
        const c: Buffer[] = [];
        res.on('data', (d: Buffer) => c.push(d));
        res.on('end', () => {
          try {
            done(JSON.parse(Buffer.concat(c).toString('utf8')).result);
          } catch (e) {
            fail(e);
          }
        });
      },
    );
    req.on('error', fail);
    req.on('timeout', () => req.destroy(new Error('no answer')));
    req.end();
  });
}

const machineStatus = defineOp({
  name: 'machine.status',
  group: 'machines',
  summary:
    "This machine's server: running or not, its certificate fingerprint (for the machines list), slots, the desktop lease, the queue, pause and bench",
  tags: readTags,
  params: { port: { type: 'number', default: DEFAULT_MACHINE_PORT }, stateDir: { type: 'string' } },
  async run(i: { port: number; stateDir?: string }) {
    const dir = i.stateDir ?? machineStateDir();
    const certFile = join(dir, 'cert.pem');
    const fingerprint = existsSync(certFile) ? fingerprintOf(readFileSync(certFile, 'utf8')) : undefined;
    try {
      return { running: true, fingerprint, ...((await localStatus(dir, i.port)) as object) };
    } catch (e) {
      return { running: false, fingerprint, why: (e as Error).message };
    }
  },
});

const machinePause = defineOp({
  name: 'machine.pause',
  group: 'machines',
  summary: 'Pause this machine locally: it stays reachable and takes no new tests',
  tags,
  params: {
    reason: { type: 'string', pos: 0, default: 'paused on the machine' },
    stateDir: { type: 'string' },
  },
  run(i: { reason: string; stateDir?: string }) {
    return setLocalPause(true, i.reason, i.stateDir ?? machineStateDir());
  },
});

const machineResume = defineOp({
  name: 'machine.resume',
  group: 'machines',
  summary: 'Resume this machine after a local pause',
  tags,
  params: { stateDir: { type: 'string' } },
  run(i: { stateDir?: string }) {
    return setLocalPause(false, '', i.stateDir ?? machineStateDir());
  },
});

const machineLog = defineOp({
  name: 'machine.log',
  group: 'machines',
  summary:
    "The machine server's log of who sent what (newest last): connections, refusals, commands (typed text masked), tunnels, the queue",
  tags: readTags,
  params: {
    limit: { type: 'number', default: 50 },
    who: { type: 'string', desc: 'only this GitHub login' },
    stateDir: { type: 'string' },
  },
  run(i: { limit: number; who?: string; stateDir?: string }) {
    const f = join(i.stateDir ?? machineStateDir(), 'log.jsonl');
    if (!existsSync(f)) return [];
    const lines = readFileSync(f, 'utf8')
      .split('\n')
      .filter(Boolean)
      .map((l) => {
        try {
          return JSON.parse(l) as Record<string, unknown>;
        } catch {
          return { bad: l };
        }
      })
      .filter((e) => !i.who || e.login === i.who);
    return lines.slice(-i.limit);
  },
});

const machineRelay = defineOp({
  name: 'machine.relay',
  group: 'machines',
  summary:
    'Run a relay for machines that may not open a port: they dial out to it, initiators ask it for a machine by name; it only joins the two encrypted streams. Runs until stopped',
  tags: { ...tags, on: ['cli'] },
  params: {
    port: { type: 'number', default: DEFAULT_RELAY_PORT },
    host: { type: 'string', default: '0.0.0.0' },
    keyVar: { type: 'string', default: 'PLAYBLOCKS_RELAY_KEY', desc: 'the variable holding the relay key' },
  },
  async run(i: { port: number; host: string; keyVar: string }) {
    const r = await startRelay({ port: i.port, host: i.host, key: process.env[i.keyVar] ?? '' });
    process.stderr.write(`PlayBlocks relay on port ${r.port}\n`);
    await untilStopped();
    await r.stop();
    return { port: r.port, stopped: true };
  },
});

const machineInstall = defineOp({
  name: 'machine.install',
  group: 'machines',
  summary:
    "Set this machine up (run it on the machine, as the test user): install PlayBlocks for the machine server; --autostart also starts the server at each logon in this user's session. No script, no shell, no administrator rights; --plan only says what it would do",
  tags,
  params: {
    allow: { type: 'strings', required: true },
    org: { type: 'string', required: true },
    team: { type: 'string' },
    name: { type: 'string', desc: 'the machine name (default: the host name)' },
    port: { type: 'number', default: DEFAULT_MACHINE_PORT },
    slots: { type: 'number' },
    tags: { type: 'strings' },
    grid: { type: 'string' },
    relay: { type: 'string' },
    wholeRun: { type: 'boolean', desc: 'let initiators run whole test runs here (off by default)' },
    autostart: {
      type: 'boolean',
      desc: "also start the server at each logon in this user's session (off by default)",
    },
    version: { type: 'string', desc: 'PlayBlocks version (default: this one)' },
    plan: { type: 'boolean', desc: 'only say what it would do' },
  },
  run(i: {
    allow: string[];
    org: string;
    team?: string;
    name?: string;
    port: number;
    slots?: number;
    tags?: string[];
    grid?: string;
    relay?: string;
    wholeRun?: boolean;
    autostart?: boolean;
    version?: string;
    plan?: boolean;
  }) {
    const o = { ...i, version: i.version ?? playblocksVersion() };
    return { ...installMachine(o, realInstallDeps(), !!i.plan), version: o.version, planned: !!i.plan };
  },
});

export const ops: OpDef[] = [
  machineServe,
  machineStatus,
  machinePause,
  machineResume,
  machineLog,
  machineRelay,
  machineInstall,
];
