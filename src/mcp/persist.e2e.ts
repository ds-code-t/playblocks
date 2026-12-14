// A live MCP connection: a slow wait reports progress, cancel leaves the session open, snap still works.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { PassThrough } from 'node:stream';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import { forward, type InvokeRequest, readHost } from '../agent/index.ts';
import { loadRegistry, main } from '../cli/index.ts';
import type { Envelope } from '../registry/index.ts';
import { serveMcp } from './index.ts';

const PAGE = '<!doctype html><title>Persist</title><button>Go</button>';

test('MCP progress, cancel, then snap on the same connection', async (t) => {
  const server = createServer((_q, r) => r.writeHead(200, { 'content-type': 'text/html' }).end(PAGE));
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const url = `http://127.0.0.1:${(server.address() as { port: number }).port}/`;
  const cwd = tempDir(t, 'pb-mcp-persist-');
  const cli = (...argv: string[]): Promise<Envelope> => main(argv, { out: () => {}, cwd, env: {} });
  const input = new PassThrough();
  const output = new PassThrough();
  const lines: string[] = [];
  let buf = '';
  output.on('data', (d) => {
    buf += String(d);
    let i = buf.indexOf('\n');
    while (i >= 0) {
      const line = buf.slice(0, i).trim();
      buf = buf.slice(i + 1);
      if (line) lines.push(line);
      i = buf.indexOf('\n');
    }
  });
  let done: Promise<void> = Promise.resolve();
  t.after(async () => {
    input.end();
    await done.catch(() => {});
    await cli('session', 'stop', '--all').catch(() => {});
    await cli('host', 'stop').catch(() => {});
    server.close();
  });
  assert.ok((await cli('session', 'start', url)).ok, 'session start');
  const host = readHost(cwd);
  assert.ok(host, 'the session host is running');
  const reg = await loadRegistry();
  done = serveMcp({
    registry: reg,
    input,
    output,
    cwd,
    services: { hostInfo: host },
    forward: (op, args, opts, extra) =>
      forward(host, { op, input: args, opts: opts as InvokeRequest['opts'] }, extra),
  });
  const call = (
    id: number,
    name: string,
    arguments_: Record<string, unknown>,
    meta?: Record<string, unknown>,
  ) =>
    input.write(
      `${JSON.stringify({ jsonrpc: '2.0', id, method: 'tools/call', params: { name, arguments: arguments_, ...(meta ? { _meta: meta } : {}) } })}\n`,
    );
  call(1, 'wait', { ms: 8000 }, { progressToken: 'w' });
  for (let i = 0; i < 100 && !lines.some((l) => l.includes('notifications/progress')); i++)
    await new Promise((r) => setTimeout(r, 20));
  const parsed = () =>
    lines.map((l) => {
      try {
        return JSON.parse(l) as {
          id?: number;
          method?: string;
          params?: { progressToken?: string };
          result?: { content?: { text: string }[] };
        };
      } catch {
        return undefined;
      }
    });
  const note = parsed().find((m) => m?.method === 'notifications/progress');
  assert.equal(note?.params?.progressToken, 'w');
  input.write(
    `${JSON.stringify({ jsonrpc: '2.0', method: 'notifications/cancelled', params: { requestId: 1 } })}\n`,
  );
  call(2, 'snap', {});
  for (let i = 0; i < 150 && !parsed().some((m) => m?.id === 2); i++)
    await new Promise((r) => setTimeout(r, 20));
  const snapLine = parsed().find((m) => m?.id === 2);
  assert.ok(snapLine, 'snap replied on the same connection');
  const snap = JSON.parse(snapLine.result!.content![0].text) as Envelope;
  assert.equal(snap.ok, true, JSON.stringify(snap.err));
  assert.equal(
    parsed().find((m) => m?.id === 1),
    undefined,
  );
});
