// The pointing tools with a real Workbench and session: the magnifier, picking elements into the
// palette (in the page and in the Workbench), the pretend cursor, and "Do it for me".
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { test } from 'node:test';
import type { Page } from '@playwright/test';
import { freshProject } from '../../scripts/testkit.ts';
import { loadRegistry, main } from '../cli/index.ts';
import type { Envelope } from '../registry/index.ts';
import { addSecret } from '../template/index.ts';
import { startWorkbench } from './index.ts';

/** A secret that stands just where a picked element's text is cut short. */
const KEY = 'Quokka-99-wombat-77';
const NOTE = `${'word '.repeat(38)}${KEY} end`;
const PAGE = `<!doctype html><html><head><title>Tools</title></head><body style="font-size:20px">
<h1>Store</h1>
<label>Email <input id="email" class="field wide" name="email" value="a@x.io"></label>
<button id="buy" class="primary" data-note="${NOTE}" onclick="document.getElementById('out').textContent='bought'">Buy</button>
<p id="out">idle</p>
<label>Password <input type="password" value="hunter2-pw"></label>
<div style="width:120px;height:120px;background:rgb(255,0,0)" id="red"></div>
</body></html>`;

test('pointing tools: magnifier, palette, pretend cursor, do it for me', async (t) => {
  const server = createServer((_q, r) => r.writeHead(200, { 'content-type': 'text/html' }).end(PAGE));
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => server.close());
  const url = `http://127.0.0.1:${(server.address() as { port: number }).port}/`;
  const dir = freshProject(t, { 'package.json': '{ "type": "module" }\n' });
  addSecret(KEY);
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), overlay: 'open' });
  t.after(() => wb.stop());
  const agent = (...argv: string[]): Promise<Envelope> => main(argv, { out: () => {}, cwd: dir, env: {} });
  const ok = async (p: Promise<Envelope>) => {
    const e = await p;
    assert.ok(e.ok, JSON.stringify(e.err));
    return e.items ?? [];
  };
  await ok(agent('session', 'start', url));
  await ok(agent('overlay', 'inject', '--open'));
  const page = wb.sessions.get().page as Page;
  const o = (sel: string) => page.locator(`[data-pb-overlay] ${sel}`);
  await o('#pb-mag').waitFor({ state: 'visible' });

  // The magnifier: its lens shows the spot under the square, enlarged (here, the red box).
  await o('#pb-mag').click();
  const red = (await page.locator('#red').boundingBox())!;
  const ret = (await o('#pb-reticle').boundingBox())!;
  await page.mouse.move(ret.x + ret.width / 2, ret.y + ret.height / 2);
  await page.mouse.down();
  await page.mouse.move(red.x + 60, red.y + 60, { steps: 6 });
  await page.mouse.up();
  await page.waitForFunction(
    () => {
      const c = (window as any).__pbOverlay.host.shadowRoot.querySelector('#pb-lens') as HTMLCanvasElement;
      if (!c?.dataset.shown) return false;
      const px = c.getContext('2d')!.getImageData(85, 85, 1, 1).data;
      return px[0] > 200 && px[1] < 60 && px[2] < 60;
    },
    undefined,
    { timeout: 10_000 },
  );
  // The lens is beside the square, never over what it magnifies.
  const lens = (await o('#pb-lens').boundingBox())!;
  const sq = (await o('#pb-reticle').boundingBox())!;
  assert.ok(lens.x >= sq.x + sq.width || lens.x + lens.width <= sq.x, JSON.stringify({ lens, sq }));
  await o('#pb-mag').click();

  // Picking elements: each click joins the palette (the page's own click does not happen).
  await o('#pb-pick').click();
  await page.click('#buy');
  await page.click('#email');
  await o('#pb-pick').click();
  assert.equal(await page.textContent('#out'), 'idle', 'a pick is not a click on the page');
  await page.waitForFunction(
    () => (window as any).__pbOverlay.host.shadowRoot.querySelectorAll('[data-pal]').length === 2,
  );
  const pal = (await ok(agent('palette', 'list'))) as {
    id: string;
    phrase: string;
    category: string;
    attrs: Record<string, string>;
  }[];
  assert.equal(pal[0].phrase, 'the "Buy" Button');
  assert.equal(pal[0].attrs.class, 'primary');
  assert.equal(pal[0].attrs['data-note'], `${'word '.repeat(38)}****** end`);
  assert.equal(pal[1].phrase, 'the "Email" Textbox');
  assert.equal(pal[1].attrs.value, 'a@x.io');
  // The agent adds one too; the person removes one with ×.
  // What a field holds that is a secret by its kind is told by neither.
  const [field] = (await ok(agent('palette', 'add', 'the "Password" Textbox'))) as typeof pal;
  assert.equal(field.attrs.value, '(hidden)');
  await o(`[data-unpick="${field.id}"]`).click();
  await ok(agent('palette', 'add', 'the "Store" Heading'));
  await o(`[data-unpick="${pal[1].id}"]`).click();
  await page.waitForFunction(
    () =>
      [...(window as any).__pbOverlay.host.shadowRoot.querySelectorAll('[data-pal] span')]
        .map((x: Element) => x.textContent)
        .join('|') === 'the "Buy" Button|the "Store" Heading',
  );

  // The Workbench lists the palette and puts an element into the selected step.
  const gui = await page.context().browser()!.newPage();
  t.after(() => gui.close());
  await gui.goto(wb.url);
  await gui.waitForSelector('body[data-ready]');
  await gui.waitForFunction(() => document.querySelectorAll('#palette button.pal').length === 2);

  // The pretend cursor: glides to the element and shows a click, with a caption.
  await ok(
    agent(
      'guide',
      'place',
      '--items',
      JSON.stringify([{ kind: 'cursor', target: 'the "Buy" Button', text: 'Click Buy' }]),
    ),
  );
  await page.waitForFunction(() => {
    const r = (window as any).__pbOverlay.host.shadowRoot;
    return (
      !!r.querySelector('.place.fcur svg') &&
      !!r.querySelector('.place.ripple') &&
      /Click Buy/.test(r.textContent)
    );
  });
  const anim = await page.evaluate(
    () =>
      getComputedStyle((window as any).__pbOverlay.host.shadowRoot.querySelector('.place.fcur'))
        .animationName,
  );
  assert.equal(anim, 'pbglide');
  await ok(agent('guide', 'clear'));

  // "Do it for me" on a walkthrough step: the Workbench does it, and the walkthrough moves on.
  const walking = agent(
    'guide',
    'walkthrough',
    '--steps',
    JSON.stringify([
      { target: 'the "Email" Textbox', text: 'Type your email', action: 'type', value: 'me@x.io' },
      { target: 'the "Buy" Button', text: 'Now buy it' },
    ]),
    '--wait',
    '--timeout',
    '20000',
  );
  await o('[data-do]').click();
  await page.waitForFunction(() =>
    /Now buy it/.test((window as any).__pbOverlay.host.shadowRoot.textContent),
  );
  await o('[data-do]').click();
  const done = await ok(walking);
  assert.equal(done.length, 2);
  assert.equal(await page.textContent('#out'), 'bought');
  assert.match(await page.inputValue('#email'), /me@x\.io/);
});
