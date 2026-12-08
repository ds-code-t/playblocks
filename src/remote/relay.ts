// The relay (Dan, 2026-12-06: "a relay (machines dial out) is the fallback where no port is
// allowed"). A machine that may not open a port keeps a few connections open to a relay; an
// initiator asks the relay for the machine by name and is paired with one of them. The relay only
// joins the two streams: TLS, the allowlist (on the initiator's address as the relay saw it), the
// GitHub check and the version check all happen between the initiator and the machine as usual,
// so the relay sees nothing but encrypted bytes. Machines and initiators prove they know the
// relay's key (an HMAC of a fresh nonce), so nobody else can take a machine's name or its pool.
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { connect, createServer, type Server, type Socket } from 'node:net';
import { PbError } from '../registry/index.ts';

/** Read one line ending in \n; the bytes after it go back into the socket. */
export function readLine(sock: Socket, max = 1024, ms = 15_000): Promise<string> {
  return new Promise((done, fail) => {
    let buf = Buffer.alloc(0);
    const t = setTimeout(() => finish(new PbError('E_TIMEOUT', 'no answer in time')), ms);
    const onData = (d: Buffer) => {
      buf = Buffer.concat([buf, d]);
      const i = buf.indexOf(10);
      if (i >= 0) {
        const rest = buf.subarray(i + 1);
        finish(undefined, buf.subarray(0, i).toString('utf8').trim());
        if (rest.length) sock.unshift(rest);
      } else if (buf.length > max) finish(new PbError('E_INPUT', 'line too long'));
    };
    const onEnd = () => finish(new PbError('E_STATE', 'the connection closed'));
    function finish(e?: Error, line?: string) {
      clearTimeout(t);
      sock.off('data', onData);
      sock.off('error', onEnd);
      sock.off('close', onEnd);
      sock.pause();
      if (e) fail(e);
      else done(line!);
    }
    sock.on('data', onData);
    sock.once('error', onEnd);
    sock.once('close', onEnd);
    sock.resume();
  });
}

const mac = (key: string, nonce: string) => createHmac('sha256', key).update(nonce).digest('hex');
const same = (a: string, b: string) => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

export function splitAddress(a: string, defPort: number): { host: string; port: number } {
  const m = /^\[?([^\]]+?)\]?(?::(\d+))?$/.exec(a.replace(/^\w+:\/\//, ''));
  if (!m) throw new PbError('E_INPUT', `"${a}" is not host:port`);
  return { host: m[1], port: m[2] ? Number(m[2]) : defPort };
}

export const DEFAULT_RELAY_PORT = 4461;

export interface RunningRelay {
  port: number;
  /** Idle machine connections per name. */
  idle(): Record<string, number>;
  stop(): Promise<void>;
}

/** Start a relay: `playblocks machine relay --port 4461 --key-var PLAYBLOCKS_RELAY_KEY`. */
export async function startRelay(o: {
  port?: number;
  host?: string;
  key: string;
  log?: (e: Record<string, unknown>) => void;
}): Promise<RunningRelay> {
  if (!o.key || o.key.length < 16)
    throw new PbError('E_CONFIG', 'the relay needs a key of at least 16 characters', {
      possibleCause:
        'PLAYBLOCKS_RELAY_KEY may be unset or short (the same long random text on the relay, the machines and the initiators)',
    });
  const pools = new Map<string, Socket[]>();
  const waiters = new Map<string, ((s: Socket) => void)[]>();
  const all = new Set<Socket>();
  const server: Server = createServer(async (sock) => {
    all.add(sock);
    sock.once('close', () => all.delete(sock));
    sock.on('error', () => sock.destroy());
    const nonce = randomBytes(16).toString('hex');
    sock.write(`PB-RELAY 1 ${nonce}\n`);
    let line: string;
    try {
      line = await readLine(sock);
    } catch {
      return sock.destroy();
    }
    const [word, name, proof] = line.split(' ');
    if (!name || !proof || !same(proof, mac(o.key, nonce))) {
      o.log?.({ type: 'relay.refused', ip: sock.remoteAddress, word });
      sock.end('ERR bad key\n');
      return;
    }
    if (word === 'MACHINE') {
      const w = waiters.get(name)?.shift();
      if (w) return w(sock);
      const p = pools.get(name) ?? [];
      p.push(sock);
      pools.set(name, p);
      sock.once('close', () =>
        pools.set(
          name,
          (pools.get(name) ?? []).filter((x) => x !== sock),
        ),
      );
      return;
    }
    if (word === 'CONNECT') {
      const pair = (m: Socket) => {
        m.removeAllListeners('close');
        m.write(`GO ${sock.remoteAddress ?? ''}\n`);
        sock.write('OK\n');
        m.pipe(sock);
        sock.pipe(m);
        const close = () => {
          m.destroy();
          sock.destroy();
        };
        m.on('close', close);
        sock.on('close', close);
        m.on('error', close);
        o.log?.({ type: 'relay.pair', machine: name, ip: sock.remoteAddress });
      };
      const idle = pools.get(name)?.shift();
      if (idle) return pair(idle);
      const t = setTimeout(() => {
        waiters.set(
          name,
          (waiters.get(name) ?? []).filter((x) => x !== pair),
        );
        sock.end(`ERR ${name} is not connected to this relay\n`);
      }, 10_000);
      waiters.set(name, [
        ...(waiters.get(name) ?? []),
        (m: Socket) => {
          clearTimeout(t);
          pair(m);
        },
      ]);
      return;
    }
    sock.end('ERR unknown\n');
  });
  await new Promise<void>((done, fail) => {
    server.once('error', fail);
    server.listen(o.port ?? DEFAULT_RELAY_PORT, o.host ?? '0.0.0.0', () => done());
  });
  return {
    port: (server.address() as { port: number }).port,
    idle: () => Object.fromEntries([...pools].map(([k, v]) => [k, v.length])),
    async stop() {
      for (const s of all) s.destroy();
      await new Promise<void>((d) => server.close(() => d()));
    },
  };
}

/** The machine's side: keep `pool` connections open to the relay, each handed over when paired. */
export function dialRelay(o: {
  address: string;
  key: string;
  name: string;
  pool?: number;
  take: (s: Socket, clientIp: string) => void;
  log?: (e: Record<string, unknown>) => void;
}): { stop(): void } {
  const { host, port } = splitAddress(o.address, DEFAULT_RELAY_PORT);
  let stopped = false;
  let failures = 0;
  const idle = new Set<Socket>();
  const one = () => {
    if (stopped) return;
    const sock = connect(port, host);
    idle.add(sock);
    let handed = false;
    sock.on('error', () => {});
    sock.once('close', () => {
      idle.delete(sock);
      if (!handed && !stopped) {
        failures++;
        setTimeout(one, Math.min(30_000, 500 * 2 ** Math.min(failures, 6))).unref();
      }
    });
    sock.once('connect', async () => {
      try {
        const hello = await readLine(sock);
        const nonce = /^PB-RELAY 1 (\w+)$/.exec(hello)?.[1];
        if (!nonce) throw new PbError('E_STATE', 'not a PlayBlocks relay');
        sock.write(`MACHINE ${o.name} ${mac(o.key, nonce)}\n`);
        const go = await readLine(sock, 1024, 24 * 3600_000);
        const m = /^GO (.*)$/.exec(go);
        if (!m) throw new PbError('E_STATE', go);
        failures = 0;
        handed = true;
        idle.delete(sock);
        one();
        o.take(sock, m[1]);
        sock.resume();
      } catch (e) {
        o.log?.({ type: 'relay.error', msg: (e as Error).message });
        sock.destroy();
      }
    });
  };
  for (let i = 0; i < (o.pool ?? 4); i++) one();
  return {
    stop() {
      stopped = true;
      for (const s of idle) s.destroy();
    },
  };
}

/** The initiator's side: a raw connection to a machine through a relay (TLS goes on top of it). */
export async function relayedSocket(address: string, key: string, machine: string): Promise<Socket> {
  const { host, port } = splitAddress(address, DEFAULT_RELAY_PORT);
  const sock = connect(port, host);
  await new Promise<void>((done, fail) => {
    sock.once('connect', () => done());
    sock.once('error', (e) =>
      fail(new PbError('E_IO', `the relay ${address} is not reachable: ${e.message}`)),
    );
  });
  const hello = await readLine(sock);
  const nonce = /^PB-RELAY 1 (\w+)$/.exec(hello)?.[1];
  if (!nonce) throw new PbError('E_STATE', `${address} is not a PlayBlocks relay`);
  sock.write(`CONNECT ${machine} ${mac(key, nonce)}\n`);
  const ok = await readLine(sock, 1024, 15_000);
  if (ok !== 'OK') {
    sock.destroy();
    throw new PbError('E_IO', ok.replace(/^ERR /, `the relay ${address}: `));
  }
  return sock;
}
