// Ten steps that grow the page. Each step record carries the change, and the capture cost is
// reported so the always-on default can be judged against 5 ms.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import { main } from '../cli/index.ts';
import type { Envelope } from '../registry/index.ts';

const PAGE = `<!doctype html><title>Counters</title><button id="add">Add</button><div id="box"></div>
<ol>${'<li>Item</li>'.repeat(8)}</ol><script>
document.getElementById('add').addEventListener('click', function () {
  var d = document.createElement('div');
  d.textContent = 'n';
  d.addEventListener('click', function () {});
  document.getElementById('box').appendChild(d);
});
</script>`;

test('ten steps record node and listener growth', { timeout: 120_000 }, async (t) => {
  const server = createServer((_q, r) => {
    r.writeHead(200, { 'content-type': 'text/html' });
    r.end(PAGE);
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => server.close());
  const url = `http://127.0.0.1:${(server.address() as { port: number }).port}/`;
  const cwd = tempDir(t, 'pb-counters-');
  const cli = (...argv: string[]): Promise<Envelope> => main(argv, { out: () => {}, cwd, env: {} });
  try {
    assert.ok((await cli('session', 'start', url)).ok);
    const times: number[] = [];
    let grew = 0;
    for (let i = 0; i < 10; i++) {
      const e = await cli('step', 'click the "Add" Button', '--counters', 'true');
      assert.ok(e.ok, JSON.stringify(e.err));
      const body = e.items![0] as {
        counters?: { nodes?: number; listeners?: number; flag?: string; ms?: number };
      };
      assert.ok(body.counters, JSON.stringify(e.items![0]));
      assert.equal(typeof body.counters.ms, 'number');
      times.push(body.counters.ms!);
      if (body.counters.flag?.includes('nodes') || (body.counters.nodes ?? 0) > 0) grew++;
    }
    times.sort((a, b) => a - b);
    const median = times[4];
    t.diagnostic(`counter ms min=${times[0]} median=${median} max=${times[9]} grew=${grew}`);
    assert.ok(grew >= 8, `expected growth on most steps; ms=${times.join(',')}`);
    // A line that only looks is told no growth, one that looks so often that its changes are counted too.
    for (const line of ['ensure the "Add" Button is visible', 'for every List Item, ensure it is visible']) {
      const e = await cli('step', line, '--counters', 'true');
      assert.ok(e.ok, JSON.stringify(e.err));
      const { counters } = e.items![0] as { counters?: { listeners?: number; flag?: string } };
      assert.deepEqual([counters?.listeners, counters?.flag], [undefined, undefined], line);
    }
  } finally {
    await cli('host', 'stop');
  }
});
