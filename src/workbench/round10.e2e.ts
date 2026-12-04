// The Workbench after round 10's findings: secret fields named only by their visible label,
// aria-labelledby or title (R10-1), and placements across a reload after pushState or a new query
// (R10-2).
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { test } from 'node:test';
import type { Page } from '@playwright/test';
import { freshProject } from '../../scripts/testkit.ts';
import { loadRegistry, main } from '../cli/index.ts';
import type { Envelope } from '../registry/index.ts';
import { startWorkbench } from './index.ts';

const PAGES: Record<string, string> = {
  '/login': `<!doctype html><title>Login</title>
    <p><label>Verification code <input id="l1"></label></p>
    <p><label for="l2">API key</label> <input id="l2"></p>
    <p><span id="l3l">One-time code</span> <input id="l3" aria-labelledby="l3l"></p>
    <p><input id="l4" title="Password"></p>
    <p><label>Nickname <input id="plain"></label></p>
    <p><button id="go" onclick="document.getElementById('went').textContent='Went'">Go</button> <span id="went">idle</span></p>`,
  '/other': '<!doctype html><title>Other</title><p><button>Go</button></p>',
};

async function serve(t: { after(fn: () => void): void }): Promise<string> {
  const server = createServer((q, r) => {
    const u = new URL(q.url ?? '/', 'http://x');
    r.writeHead(200, { 'content-type': 'text/html' }).end(PAGES[u.pathname] ?? '<p>none</p>');
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => server.close());
  return `http://127.0.0.1:${(server.address() as { port: number }).port}`;
}

async function workbench(t: { after(fn: () => void | Promise<void>): void }, url: string) {
  const dir = freshProject(t, { 'package.json': '{ "type": "module" }\n' });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), overlay: 'open' });
  t.after(() => wb.stop());
  const agent = (...argv: string[]): Promise<Envelope> => main(argv, { out: () => {}, cwd: dir, env: {} });
  const ok = async (...argv: string[]) => {
    const e = await agent(...argv);
    assert.ok(e.ok, `${argv.join(' ')}: ${JSON.stringify(e.err)}`);
    return (e.items ?? []) as any[];
  };
  await ok('session', 'start', url);
  await ok('overlay', 'inject');
  const page = wb.sessions.get().page as Page;
  await page.waitForFunction(() => !!(window as any).__pbOverlay?.host);
  return { ok, page };
}

test('fields named by their label, labelledby or title are secret: recording and snapshot (R10-1)', async (t) => {
  const base = await serve(t);
  const { ok, page } = await workbench(t, `${base}/login`);
  await ok('record', 'start');
  for (const id of ['l1', 'l2', 'l3', 'l4', 'plain']) {
    await page.click(`#${id}`);
    await page.keyboard.type(`v-${id}`);
    await page.keyboard.press('Tab');
  }
  await page.waitForTimeout(400);
  const steps = (await ok('record', 'stop')) as string[];
  const text = JSON.stringify(steps);
  for (const id of ['l1', 'l2', 'l3', 'l4']) assert.ok(!text.includes(`v-${id}`), `${id} in clear: ${text}`);
  assert.equal(steps.filter((x) => x.includes('{{secret:value}}')).length, 4, text);
  assert.ok(steps.includes('enter "v-plain" into the "Nickname" Textbox'), text);
  // The snapshot shows ****** for them, and the plain field's value.
  const snap = JSON.stringify(await ok('snap'));
  for (const id of ['l1', 'l2', 'l3', 'l4']) assert.ok(!snap.includes(`v-${id}`), `${id} in the snapshot`);
  assert.ok(snap.includes('v-plain'), 'the plain field keeps its value');
});

test('a placement is drawn after pushState and a reload, and back with a new query (R10-2)', async (t) => {
  const base = await serve(t);
  const { ok, page } = await workbench(t, `${base}/login`);
  await ok(
    'guide',
    'place',
    '--items',
    JSON.stringify([{ kind: 'label', target: 'the "Go" Button', text: 'then Go' }]),
  );
  const drawn = () =>
    page.waitForFunction(
      () => (window as any).__pbOverlay?.host?.shadowRoot.querySelectorAll('.place.label').length === 1,
      undefined,
      { timeout: 5000 },
    );
  await drawn();
  // pushState then a reload at once: nothing else synced the address in between.
  await page.evaluate(() => history.pushState({}, '', '/login?tab=3'));
  await page.reload();
  await drawn();
  let list = await ok('guide', 'list');
  assert.ok(!list[0].away, JSON.stringify(list));
  // Another page, then back to this one with another query.
  await page.goto(`${base}/other`);
  await page.waitForFunction(() => !!(window as any).__pbOverlay?.host);
  await page.waitForTimeout(300);
  list = await ok('guide', 'list');
  assert.equal(list[0].away, true, JSON.stringify(list));
  await page.goto(`${base}/login?x=1`);
  await drawn();
  list = await ok('guide', 'list');
  assert.ok(!list[0].away && !list[0].lost, JSON.stringify(list));
});
