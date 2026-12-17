// The query view (the open gaps, 2026-12-17): a query's places are drawn on the page as labelled
// borders, outermost first, the element it picks lit, and the claim on it last.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { type TestContext, test } from 'node:test';
import type { Page } from '@playwright/test';
import { freshProject } from '../../scripts/testkit.ts';
import { loadRegistry, main } from '../cli/index.ts';
import type { Envelope } from '../registry/index.ts';
import { startWorkbench } from './index.ts';

const PAGE = `<!doctype html><title>Q</title>
<section aria-label="Main"><h2>Main</h2><button>Save</button></section>
<section aria-label="Side"><button>Save</button></section>`;

test('a query drawn on the page: its places, the element it picks, the claim last', async (t: TestContext) => {
  const server = createServer((_q, r) => r.writeHead(200, { 'content-type': 'text/html' }).end(PAGE));
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => server.close());
  const url = `http://127.0.0.1:${(server.address() as { port: number }).port}/`;
  const dir = freshProject(t, { 'package.json': '{ "type": "module" }\n' });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), overlay: 'open' });
  t.after(() => wb.stop());
  const agent = (...argv: string[]): Promise<Envelope> => main(argv, { out: () => {}, cwd: dir, env: {} });
  const started = await agent('session', 'start', url);
  assert.ok(started.ok, JSON.stringify(started.err));
  const r = await agent('query.view', 'the "Save" Button in the "Main" Section', '--claim', 'is enabled');
  assert.ok(r.ok, JSON.stringify(r.err));
  const placed = (r.items?.[0] as { placed: { kind: string; text: string }[] }).placed;
  assert.deepEqual(
    placed.map((p) => [p.kind, p.text]),
    [
      ['border', 'in the "Main" Section'],
      ['highlight', 'this one'],
      ['label', 'is enabled'],
    ],
  );
  const page = wb.sessions.get().page as Page;
  await page.waitForFunction(() => {
    const root = document.querySelector('[data-pb-overlay]')?.shadowRoot;
    return !!root?.querySelector('.label');
  });
});
