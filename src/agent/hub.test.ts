import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { test } from 'node:test';
import { Hub } from './hub.ts';

test('one cursor across topics; wait returns new events, waits until a type, or times out', async () => {
  const hub = new Hub();
  hub.publish('gui', 'state');
  const a = hub.publish('person', 'chat', { text: 'hi' });
  assert.deepEqual(
    hub.since(0, { topics: ['person'] }).map((e) => e.seq),
    [a.seq],
  );
  const later = hub.wait(a.seq, { timeout: 2000, topics: ['person'], until: 'guide.done', id: 'g1' });
  setTimeout(() => {
    hub.publish('person', 'guide.step', { id: 'g1', n: 1 });
    hub.publish('records', 'records.changed');
    hub.publish('person', 'guide.done', { id: 'g2' });
    hub.publish('person', 'guide.done', { id: 'g1' });
  }, 20);
  const r = await later;
  assert.deepEqual(
    r.events.map((e) => [e.type, e.id]),
    [
      ['guide.step', 'g1'],
      ['guide.done', 'g2'],
      ['guide.done', 'g1'],
    ],
  );
  assert.equal(r.cursor, hub.cursor);
  const none = await hub.wait(hub.cursor, { timeout: 50 });
  assert.deepEqual([none.events, none.timedOut, none.cursor], [[], true, hub.cursor]);
});

test('the event stream greets, resumes after Last-Event-ID, and filters topics', async (t) => {
  const hub = new Hub();
  hub.greet.set('gui', () => ({ type: 'state', n: 1 }));
  const first = hub.publish('records', 'records.changed', { runs: 1 });
  hub.publish('person', 'chat', { text: 'skip me' });
  const server = createServer((req, res) => hub.stream(req, res, new URL(req.url ?? '/', 'http://x')));
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => {
    hub.close();
    server.close();
  });
  const port = (server.address() as { port: number }).port;
  const ctrl = new AbortController();
  const r = await fetch(`http://127.0.0.1:${port}/events?topics=gui,records`, {
    headers: { 'last-event-id': String(first.seq - 1) },
    signal: ctrl.signal,
  });
  const reader = r.body!.getReader();
  let text = '';
  const until = async (re: RegExp) => {
    while (!re.test(text)) text += new TextDecoder().decode((await reader.read()).value);
  };
  await until(/records\.changed/);
  setTimeout(() => hub.publish('records', 'records.changed', { runs: 2 }), 10);
  await until(/"runs":2/);
  ctrl.abort();
  const datas = text
    .split('\n')
    .filter((l) => l.startsWith('data: '))
    .map((l) => JSON.parse(l.slice(6)));
  assert.deepEqual(
    datas.map((d) => [d.topic, d.type]),
    [
      ['gui', 'state'],
      ['records', 'records.changed'],
      ['records', 'records.changed'],
    ],
  );
  assert.match(text, new RegExp(`id: ${first.seq}\\n`));
});
