// A synchronous HTTPS POST (2026-12-06, remote machines): the run map's saves are synchronous, so
// when the map is held elsewhere (whole-run mode: by the initiator, through the machine's server)
// each read and write waits for its answer. A worker thread does the request; this thread waits on
// a shared flag. Only for the machine's own server on loopback, pinned to its certificate.
import { MessageChannel, receiveMessageOnPort, Worker } from 'node:worker_threads';
import { PbError } from '../registry/index.ts';

const CODE = `
const { workerData } = require('node:worker_threads');
const http = require('node:http');
const tls = require('node:tls');
const port = workerData.port;
const norm = (s) => String(s || '').replace(/[^0-9a-f]/gi, '').toLowerCase();
port.on('message', (m) => {
  const flag = new Int32Array(m.sab);
  let done = false;
  const finish = (r) => {
    if (done) return;
    done = true;
    port.postMessage(r);
    Atomics.store(flag, 0, 1);
    Atomics.notify(flag, 0);
  };
  const u = new URL(m.url);
  const body = JSON.stringify(m.body);
  // The certificate is checked before anything is sent.
  const sock = tls.connect({ host: u.hostname, port: Number(u.port), rejectUnauthorized: false });
  sock.once('error', (e) => finish({ error: e.message }));
  sock.setTimeout(m.timeoutMs, () => sock.destroy(new Error('no answer in time')));
  sock.once('secureConnect', () => {
    if (m.fingerprint && norm(sock.getPeerCertificate().fingerprint256) !== norm(m.fingerprint)) {
      sock.destroy();
      return finish({ error: 'the server showed another certificate than the one pinned' });
    }
    const req = http.request({
      host: u.hostname, path: u.pathname, method: 'POST', createConnection: () => sock,
      headers: Object.assign({ 'content-type': 'application/json', 'content-length': Buffer.byteLength(body), connection: 'close' }, m.headers),
    }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => finish({ status: res.statusCode, text: Buffer.concat(chunks).toString('utf8') }));
    });
    req.on('error', (e) => finish({ error: e.message }));
    req.end(body);
  });
});
`;

let worker: { w: Worker; port: import('node:worker_threads').MessagePort } | undefined;

/** POST JSON and wait for the answer, synchronously. */
export function syncPost(
  url: string,
  body: unknown,
  o: { headers?: Record<string, string>; fingerprint?: string; timeoutMs?: number } = {},
): { status: number; json: any } {
  if (!worker) {
    const { port1, port2 } = new MessageChannel();
    const w = new Worker(CODE, { eval: true, workerData: { port: port2 }, transferList: [port2] });
    w.unref();
    port1.unref();
    worker = { w, port: port1 };
  }
  const sab = new SharedArrayBuffer(4);
  const timeoutMs = o.timeoutMs ?? 30_000;
  worker.port.ref();
  worker.w.ref();
  const msg = { sab, url, body, headers: o.headers ?? {}, fingerprint: o.fingerprint, timeoutMs };
  // The worker listens on its own port; this side posts through the channel's other end.
  worker.port.postMessage(msg);
  Atomics.wait(new Int32Array(sab), 0, 0, timeoutMs + 2000);
  worker.port.unref();
  worker.w.unref();
  const got = receiveMessageOnPort(worker.port)?.message as
    | { status?: number; text?: string; error?: string }
    | undefined;
  if (!got) throw new PbError('E_TIMEOUT', `no answer from ${url} in ${Math.round(timeoutMs / 1000)} s`);
  if (got.error) throw new PbError('E_IO', `${url}: ${got.error}`);
  let json: any;
  try {
    json = JSON.parse(got.text ?? '');
  } catch {
    throw new PbError('E_IO', `${url} answered something that is not JSON`);
  }
  return { status: got.status ?? 0, json };
}
