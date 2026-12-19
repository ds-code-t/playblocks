// Refs are handed to the page only while an in-page tool of the Workbench is open in it (its
// overlay: placements, pointing, recording). A snap alone writes nothing into the page; an overlay
// that opens later is handed the refs of the latest snapshot then, and of each snap after it.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { test } from 'node:test';
import type { Page } from '@playwright/test';
import { freshProject } from '../../scripts/testkit.ts';
import { loadRegistry, main } from '../cli/index.ts';
import type { Envelope } from '../registry/index.ts';
import { queryOne } from '../snapshot/index.ts';
import { startWorkbench } from './index.ts';

const PAGE = `<!doctype html><title>Store</title><h1>Store</h1><button id="buy">Buy</button><div id="host"></div>
<script>document.getElementById('host').attachShadow({ mode: 'closed' }).innerHTML = '<button>Inside</button>';</script>`;

test('a snap with no overlay writes no refs into the page; an overlay opened later finds the latest refs, and each snap after it', async (t) => {
  const server = createServer((_q, r) => r.writeHead(200, { 'content-type': 'text/html' }).end(PAGE));
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => server.close());
  const url = `http://127.0.0.1:${(server.address() as { port: number }).port}/`;
  const dir = freshProject(t, { 'package.json': '{ "type": "module" }\n' });
  // overlay 'open': the overlay's own root can be looked into, once it is in the page.
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), overlay: 'open' });
  t.after(() => wb.stop());
  // The agent uses the CLI; calls are forwarded to the Workbench (the session host).
  const agent = (...argv: string[]): Promise<Envelope> => main(argv, { out: () => {}, cwd: dir, env: {} });
  const ok = async (p: Promise<Envelope>) => {
    const e = await p;
    assert.ok(e.ok, JSON.stringify(e.err));
    return e.items ?? [];
  };
  await ok(agent('session', 'start', url));
  const s = wb.sessions.get();
  const page = s.page as Page;
  /** What a capture can leave in the page's own world for refs: the ref map, the closed roots' map. */
  const kept = () =>
    page.evaluate(() =>
      Object.getOwnPropertySymbols(window)
        .map(String)
        .filter((k) => /playblocks\.(refs|closed)/.test(k)),
    );
  /** The id of the element the page's ref map holds for a ref. */
  const inPage = (ref: string) =>
    page.evaluate(
      (r) =>
        ((window as any)[Symbol.for('playblocks.refs')]?.byRef.get(r) as Element | undefined)?.id ?? null,
      ref,
    );

  // A snap, twice, with no overlay: nothing for refs is in the page.
  await ok(agent('snap'));
  await ok(agent('snap'));
  const buy = queryOne(s.last!, 'the "Buy" Button').ref;
  assert.deepEqual(await kept(), []);
  assert.equal(await page.locator('[data-pb-overlay]').count(), 0);

  // The overlay opens, with no new snap: it is handed the refs of the latest snapshot.
  const snaps = s.snaps;
  await ok(agent('overlay', 'inject'));
  assert.equal(s.snaps, snaps);
  assert.equal(await inPage(buy), 'buy');
  // A placement by that ref finds its element.
  await ok(agent('guide', 'place', '--items', JSON.stringify([{ kind: 'highlight', target: buy }])));
  await page.waitForFunction(
    () => !!document.querySelector('[data-pb-overlay]')?.shadowRoot?.querySelector('.place.hl'),
  );

  // Each snap from here on hands its refs over.
  await page.evaluate(() => {
    const b = document.createElement('button');
    b.id = 'later';
    b.textContent = 'Later';
    document.body.append(b);
  });
  await ok(agent('snap'));
  assert.equal(await inPage(queryOne(s.last!, 'the "Later" Button').ref), 'later');
});
