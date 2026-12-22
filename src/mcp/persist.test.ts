// Persistent MCP: concurrent calls, progress, cancel, and an opt-in event stream.
import assert from 'node:assert/strict';
import { PassThrough, Writable } from 'node:stream';
import { test } from 'node:test';
import { Hub } from '../agent/index.ts';
import { defineOp, Registry, SURFACES } from '../registry/index.ts';
import { PROTOCOL_VERSIONS, serveMcp } from './index.ts';

const tags = { input: ['control'], view: ['full'], on: ['mcp', 'cli'], effect: 'read' } as const;

function pair() {
  const input = new PassThrough();
  const output = new PassThrough();
  const lines: string[] = [];
  output.on('data', (d) => lines.push(...String(d).split('\n').filter(Boolean)));
  return { input, output, lines };
}

const msg = (lines: string[], id: number | string) =>
  lines.map((l) => JSON.parse(l)).find((m) => m.id === id);

test('requests do not block each other, and an unknown method is an error', async () => {
  let release: () => void = () => {};
  const gate = new Promise<void>((r) => {
    release = r;
  });
  const reg = new Registry().add(
    defineOp({
      name: 'a.slow',
      group: 'tools',
      summary: 'waits',
      tags,
      async run() {
        await gate;
        return { slow: true };
      },
    }),
  );
  const { input, output, lines } = pair();
  const done = serveMcp({ registry: reg, input, output, tools: 'all' });
  input.write(
    `${JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'a_slow', arguments: {} } })}\n`,
  );
  input.write(`${JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'ping' })}\n`);
  input.write(`${JSON.stringify({ jsonrpc: '2.0', id: 3, method: 'nope' })}\n`);
  for (let i = 0; i < 50 && !msg(lines, 2); i++) await new Promise((r) => setTimeout(r, 10));
  assert.equal(msg(lines, 2).result && true, true);
  assert.equal(msg(lines, 1), undefined);
  assert.equal(msg(lines, 3).error.code, -32601);
  release();
  input.end();
  await done;
  const slow = JSON.parse(msg(lines, 1).result.content[0].text);
  assert.equal(slow.ok, true);
  assert.equal(slow.items[0].slow, true);
});

test('a progress token sends notifications, and cancel sends no result', async () => {
  let started: () => void = () => {};
  const began = new Promise<void>((r) => {
    started = r;
  });
  const reg = new Registry().add(
    defineOp({
      name: 'a.slow',
      group: 'tools',
      summary: 'waits until cancelled',
      tags,
      async run(_i, ctx) {
        ctx.progress?.({ progress: 1, total: 2, message: 'work' });
        started();
        await new Promise<void>((res, rej) => {
          const t = setTimeout(res, 5000);
          ctx.signal?.addEventListener('abort', () => {
            clearTimeout(t);
            rej(new Error('cancelled'));
          });
        });
        return { finished: true };
      },
    }),
  );
  const { input, output, lines } = pair();
  const done = serveMcp({ registry: reg, input, output, tools: 'all' });
  input.write(
    `${JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/call',
      params: { name: 'a_slow', arguments: {}, _meta: { progressToken: 'tok' } },
    })}\n`,
  );
  await began;
  for (let i = 0; i < 50 && !lines.some((l) => l.includes('notifications/progress')); i++)
    await new Promise((r) => setTimeout(r, 10));
  const note = lines.map((l) => JSON.parse(l)).find((m) => m.method === 'notifications/progress');
  assert.equal(note.params.progressToken, 'tok');
  assert.equal(note.params.progress, 1);
  assert.equal(note.params.message, 'work');
  input.write(
    `${JSON.stringify({ jsonrpc: '2.0', method: 'notifications/cancelled', params: { requestId: 1, reason: 'stop' } })}\n`,
  );
  input.write(`${JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'ping' })}\n`);
  input.end();
  await done;
  assert.equal(msg(lines, 1), undefined);
  assert.ok(msg(lines, 2).result);
});

test('subscriptions/listen sends only opted-in events', async () => {
  const hub = new Hub();
  const reg = new Registry().add(
    defineOp({ name: 'a.echo', group: 'tools', summary: 'echo', tags, run: () => ({}) }),
  );
  const { input, output, lines } = pair();
  const done = serveMcp({ registry: reg, input, output, tools: 'all', services: { hub } });
  hub.publish('person', 'click', { run: 'r1' });
  input.write(
    `${JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'subscriptions/listen', params: { topics: ['person'], types: ['click'] } })}\n`,
  );
  for (let i = 0; i < 50 && !msg(lines, 1); i++) await new Promise((r) => setTimeout(r, 10));
  assert.equal(typeof msg(lines, 1).result.cursor, 'number');
  assert.equal(
    lines.some((l) => l.includes('notifications/playblocks/event')),
    false,
  );
  hub.publish('records', 'click', {});
  hub.publish('person', 'type', {});
  hub.publish('person', 'click', { run: 'r2' });
  await new Promise((r) => setTimeout(r, 20));
  const events = lines.map((l) => JSON.parse(l)).filter((m) => m.method === 'notifications/playblocks/event');
  assert.equal(events.length, 1);
  assert.equal(events[0].params.type, 'click');
  assert.equal(events[0].params.topic, 'person');
  input.end();
  await done;
});

test('a listen in the newest protocol version acknowledges the filter and completes when the stream ends', async () => {
  const hub = new Hub();
  const reg = new Registry();
  const { input, output, lines } = pair();
  const done = serveMcp({ registry: reg, input, output, services: { hub } });
  input.write(
    `${JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2026-07-28' } })}\n`,
  );
  input.write(
    `${JSON.stringify({
      jsonrpc: '2.0',
      id: 2,
      method: 'subscriptions/listen',
      params: {
        notifications: { toolsListChanged: true, resourcesListChanged: true },
        topics: ['person'],
        types: ['click'],
      },
    })}\n`,
  );
  for (let i = 0; i < 50 && !lines.some((l) => l.includes('subscriptions/acknowledged')); i++)
    await new Promise((r) => setTimeout(r, 10));
  const ack = lines
    .map((l) => JSON.parse(l))
    .find((m) => m.method === 'notifications/subscriptions/acknowledged');
  assert.equal(ack.params.notifications.toolsListChanged, true);
  assert.equal(ack.params.notifications.resourcesListChanged, undefined);
  assert.equal(ack.params._meta['io.modelcontextprotocol/subscriptionId'], 2);
  assert.equal(msg(lines, 2), undefined);
  hub.publish('person', 'click', { run: 'r1' });
  hub.publish('records', 'click', {});
  await new Promise((r) => setTimeout(r, 20));
  const events = lines.map((l) => JSON.parse(l)).filter((m) => m.method === 'notifications/playblocks/event');
  assert.equal(events.length, 1);
  assert.equal(events[0].params._meta['io.modelcontextprotocol/subscriptionId'], 2);
  input.end();
  await done;
  assert.equal(msg(lines, 2).result.resultType, 'complete');
  assert.equal(msg(lines, 2).result._meta['io.modelcontextprotocol/subscriptionId'], 2);
});

test('the negotiated protocol versions still negotiate, and an unknown one falls back', async () => {
  const reg = new Registry();
  const { input, output, lines } = pair();
  const done = serveMcp({ registry: reg, input, output });
  PROTOCOL_VERSIONS.forEach((v, i) => {
    input.write(
      `${JSON.stringify({ jsonrpc: '2.0', id: i + 1, method: 'initialize', params: { protocolVersion: v } })}\n`,
    );
  });
  input.write(
    `${JSON.stringify({ jsonrpc: '2.0', id: 9, method: 'initialize', params: { protocolVersion: '1999-01-01' } })}\n`,
  );
  input.end();
  await done;
  for (const [i, v] of PROTOCOL_VERSIONS.entries()) assert.equal(msg(lines, i + 1).result.protocolVersion, v);
  assert.equal(msg(lines, 9).result.protocolVersion, PROTOCOL_VERSIONS[0]);
  assert.equal(SURFACES.mcp.name, 'mcp');
});

test('a client that goes away before a reply ends the session, with no error of its own', async () => {
  const input = new PassThrough();
  // As a closed pipe answers: every write fails.
  const output = new Writable({
    write: (_chunk, _encoding, done) => done(Object.assign(new Error('write EPIPE'), { code: 'EPIPE' })),
  });
  let stopped = false;
  const reg = new Registry().add(
    defineOp({
      name: 'a.wait',
      group: 'tools',
      summary: 'waits until it is stopped',
      tags,
      run: (_i, ctx) =>
        new Promise((r) => {
          ctx.signal!.addEventListener('abort', () => {
            stopped = true;
            r({ stopped });
          });
        }),
    }),
  );
  const done = serveMcp({ registry: reg, input, output, tools: 'all' });
  input.write(
    `${JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'a_wait', arguments: {} } })}\n`,
  );
  input.write(`${JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'ping' })}\n`);
  // The input stays open, and the session ends all the same.
  await done;
  assert.equal(stopped, true);
});
