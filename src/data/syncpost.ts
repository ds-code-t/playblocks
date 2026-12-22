// The HTTPS POST to the machine's own server that holds the run's map (whole-run mode: the initiator holds it,
// and the server hands each request on). A save and a read are synchronous, so `syncPost` waits for its
// answer: a worker thread does the request, and this thread waits on a shared flag. `openPost` is the same
// request left open while the test goes on. Only for the server on loopback, pinned to its certificate.
import * as http from 'node:http';
import * as tls from 'node:tls';
import { MessageChannel, receiveMessageOnPort, Worker } from 'node:worker_threads';
import { PbError } from '../registry/index.ts';

interface Ask {
  url: string;
  body: unknown;
  headers: Record<string, string>;
  fingerprint?: string;
  timeoutMs: number;
}
interface Answer {
  status?: number;
  text?: string;
  error?: string;
}

/**
 * One request, and what it came to, told once; gives back its socket. The worker thread runs the text of
 * this function, so it reaches for nothing but what it is given.
 */
function post(net: typeof http, secure: typeof tls, m: Ask, told: (r: Answer) => void): tls.TLSSocket {
  let done = false;
  const finish = (r: Answer): void => {
    if (!done) told(r);
    done = true;
  };
  const norm = (s?: string): string =>
    String(s || '')
      .replace(/[^0-9a-f]/gi, '')
      .toLowerCase();
  const u = new URL(m.url);
  const body = JSON.stringify(m.body);
  // The certificate is checked before anything is sent.
  const sock = secure.connect({ host: u.hostname, port: Number(u.port), rejectUnauthorized: false });
  sock.once('error', (e) => finish({ error: e.message }));
  sock.once('close', () => finish({ error: 'the connection was closed' }));
  sock.setTimeout(m.timeoutMs, () => sock.destroy(new Error('no answer in time')));
  sock.once('secureConnect', () => {
    if (m.fingerprint && norm(sock.getPeerCertificate().fingerprint256) !== norm(m.fingerprint)) {
      finish({ error: 'the server showed another certificate than the one pinned' });
      sock.destroy();
      return;
    }
    const headers = {
      'content-type': 'application/json',
      'content-length': Buffer.byteLength(body),
      connection: 'close',
      ...m.headers,
    };
    const req = net.request(
      { host: u.hostname, path: u.pathname, method: 'POST', createConnection: () => sock, headers },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => finish({ status: res.statusCode, text: Buffer.concat(chunks).toString('utf8') }));
      },
    );
    req.on('error', (e) => finish({ error: e.message }));
    req.end(body);
  });
  return sock;
}

const CODE = `
const { workerData: { port } } = require('node:worker_threads');
const net = require('node:http');
const secure = require('node:tls');
const post = ${post.toString()};
port.on('message', ({ sab, ...m }) => {
  const flag = new Int32Array(sab);
  post(net, secure, m, (r) => {
    port.postMessage(r);
    Atomics.store(flag, 0, 1);
    Atomics.notify(flag, 0);
  });
});
`;

interface PostOptions {
  headers?: Record<string, string>;
  fingerprint?: string;
  timeoutMs?: number;
}
const askOf = (url: string, body: unknown, o: PostOptions): Ask => ({
  url,
  body,
  headers: o.headers ?? {},
  fingerprint: o.fingerprint,
  timeoutMs: o.timeoutMs ?? 30_000,
});

/** What was answered, or the error it came to. */
function answerOf(url: string, got: Answer): { status: number; json: any } {
  if (got.error) throw new PbError('E_IO', `${url}: ${got.error}`);
  try {
    return { status: got.status ?? 0, json: JSON.parse(got.text ?? '') };
  } catch {
    throw new PbError('E_IO', `${url} answered something that is not JSON`);
  }
}

/** POST JSON while the test goes on; `stop` lets go of it, and its answer is then an error. */
export function openPost(
  url: string,
  body: unknown,
  o: PostOptions = {},
): { answer: Promise<{ status: number; json: any }>; stop(): void } {
  let sock: tls.TLSSocket | undefined;
  const answer = new Promise<Answer>((told) => {
    sock = post(http, tls, askOf(url, body, o), told);
    // Nothing waits for it once the tests are over.
    sock.unref();
  });
  return { answer: answer.then((got) => answerOf(url, got)), stop: () => sock?.destroy() };
}

let worker: { w: Worker; port: import('node:worker_threads').MessagePort } | undefined;

/** POST JSON and wait for the answer, synchronously. */
export function syncPost(url: string, body: unknown, o: PostOptions = {}): { status: number; json: any } {
  if (!worker) {
    const { port1, port2 } = new MessageChannel();
    const w = new Worker(CODE, { eval: true, workerData: { port: port2 }, transferList: [port2] });
    w.unref();
    port1.unref();
    worker = { w, port: port1 };
  }
  const sab = new SharedArrayBuffer(4);
  const ask = askOf(url, body, o);
  worker.port.ref();
  worker.w.ref();
  // The worker listens on its own port; this side posts through the channel's other end.
  worker.port.postMessage({ sab, ...ask });
  Atomics.wait(new Int32Array(sab), 0, 0, ask.timeoutMs + 2000);
  worker.port.unref();
  worker.w.unref();
  const got = receiveMessageOnPort(worker.port)?.message as Answer | undefined;
  if (!got) throw new PbError('E_TIMEOUT', `no answer from ${url} in ${Math.round(ask.timeoutMs / 1000)} s`);
  return answerOf(url, got);
}
