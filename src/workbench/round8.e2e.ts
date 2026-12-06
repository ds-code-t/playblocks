// The overlay and the Workbench after round 8's findings (R8-3, R8-6, R8-9 to R8-13, R8-19b):
// one panel in the top frame only, the shield holding back text that arrives without keys,
// docking from Picture-in-Picture, comment cards that let clicks through and say what they cover,
// placements on shadow and frame elements, the panel kept on screen, open questions and
// placements across reloads and navigation, and recording from the panel and in frames.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { after, before, test } from 'node:test';
import { type Browser, chromium, type Page } from '@playwright/test';
import { freshProject } from '../../scripts/testkit.ts';
import { loadRegistry, main } from '../cli/index.ts';
import { detectBrowsers } from '../config/index.ts';
import type { Envelope } from '../registry/index.ts';
import { startWorkbench } from './index.ts';
import { installOverlay } from './overlay.ts';

let browser: Browser;
before(async () => {
  const ch = detectBrowsers()[0];
  browser = await chromium.launch({ channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined });
});
after(async () => {
  await browser?.close();
});

const INNER = `<button onclick="document.body.dataset.done='1'">Inner</button>`;
const PAGES: Record<string, string> = {
  '/': `<!doctype html><title>A</title>
    <p><input id="q" aria-label="Search" placeholder="Search"> <button id="go" onclick="document.getElementById('went').textContent='Went'">Go</button></p>
    <p id="went">idle</p>
    <div id="host"></div>
    <iframe id="fr" srcdoc="${INNER.replace(/"/g, '&quot;')}" style="width:300px;height:80px;border:0"></iframe>
    <p><a href="/next">Next</a></p>
    <script>document.getElementById('host').attachShadow({ mode: 'open' }).innerHTML = '<button>Deep shadow</button>';</script>`,
  '/next': `<!doctype html><title>B</title><p><button id="go">Go</button></p>
    <iframe srcdoc="${INNER.replace(/"/g, '&quot;')}"></iframe><p><a href="/">Back</a></p>`,
};

async function serve(t: { after(fn: () => void): void }): Promise<string> {
  const server = createServer((q, r) =>
    r.writeHead(200, { 'content-type': 'text/html' }).end(PAGES[(q.url ?? '/').split('?')[0]] ?? PAGES['/']),
  );
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => server.close());
  return `http://127.0.0.1:${(server.address() as { port: number }).port}/`;
}

async function overlayPage(url: string): Promise<{ page: Page; sent: Record<string, unknown>[] }> {
  const page = await browser.newPage({ viewport: { width: 1000, height: 700 } });
  const sent: Record<string, unknown>[] = [];
  await page.exposeBinding('__pbToHost', (_s, m: Record<string, unknown>) => void sent.push(m));
  await page.addInitScript(() => {
    (window as any).__pbOverlayOpen = true;
  });
  await page.addInitScript(installOverlay);
  await page.goto(url);
  await page.waitForFunction(() => !!(window as any).__pbOverlay?.host);
  return { page, sent };
}

const o = (page: Page, sel: string) => page.locator(`[data-pb-overlay] ${sel}`);
const fromHost = (page: Page, msg: Record<string, unknown>) =>
  page.evaluate((m) => (window as any).__pbFromHost(m), msg);

test('one panel, in the top frame only, after reloads and navigation (R8-3)', async (t) => {
  const url = await serve(t);
  const { page } = await overlayPage(url);
  try {
    const panelsInFrames = async () => {
      await page.waitForFunction(() => {
        const f = document.querySelector('iframe') as HTMLIFrameElement | null;
        return !!f?.contentDocument?.querySelector('button');
      });
      return page.evaluate(() =>
        Array.from(document.querySelectorAll('iframe')).some(
          (f) => !!(f as HTMLIFrameElement).contentDocument?.querySelector('[data-pb-overlay]'),
        ),
      );
    };
    assert.equal(await page.locator('[data-pb-overlay]').count(), 1);
    assert.equal(await panelsInFrames(), false);
    await page.reload();
    await page.waitForFunction(() => !!(window as any).__pbOverlay?.host);
    assert.equal(await panelsInFrames(), false);
    await page.click('text=Next');
    await page.waitForFunction(() => document.title === 'B' && !!(window as any).__pbOverlay?.host);
    assert.equal(await panelsInFrames(), false);
    assert.equal(await page.locator('[data-pb-overlay]').count(), 1);
  } finally {
    await page.close();
  }
});

test('while the agent drives, text that arrives without keys is held back too (R8-6)', async (t) => {
  const url = await serve(t);
  const { page } = await overlayPage(url);
  try {
    await page.focus('#q');
    await fromHost(page, { type: 'state', messages: [], control: 'agent', recording: false, palette: [] });
    // Input.insertText: the path IME, dictation and paste take.
    await page.keyboard.insertText('xyz');
    // A drop and a paste with text.
    await page.evaluate(() => {
      const q = document.getElementById('q')!;
      const dt = new DataTransfer();
      dt.setData('text/plain', 'dropped');
      q.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }));
    });
    assert.equal(await page.inputValue('#q'), '');
    // When nobody drives, the person types again.
    await fromHost(page, { type: 'state', messages: [], control: '', recording: false, palette: [] });
    await page.keyboard.insertText('ok');
    assert.equal(await page.inputValue('#q'), 'ok');
  } finally {
    await page.close();
  }
});

test('chat dock brings the panel back from a Picture-in-Picture window (R8-10)', async (t) => {
  const url = await serve(t);
  const { page } = await overlayPage(url);
  try {
    // A stand-in for the browser's Document Picture-in-Picture: an iframe's window.
    await page.evaluate(() => {
      const f = document.createElement('iframe');
      f.id = 'pipwin';
      document.body.append(f);
      (window as any).documentPictureInPicture = { requestWindow: async () => f.contentWindow };
    });
    await o(page, '#pb-bar').click();
    await o(page, '#pb-pop').click();
    await page.waitForFunction(() => (window as any).__pbOverlay.popped() === 'window');
    await fromHost(page, { type: 'docked' });
    await page.waitForFunction(() => {
      const root = (window as any).__pbOverlay.host.shadowRoot as ShadowRoot;
      return !!root.querySelector('.panel') && !root.querySelector('.panel.popped');
    });
  } finally {
    await page.close();
  }
});

test('a comment lets clicks through and says what it covers; shadow and frame targets (R8-11, R8-13)', async (t) => {
  const url = await serve(t);
  const { page } = await overlayPage(url);
  try {
    await page.waitForFunction(
      () => !!(document.getElementById('fr') as HTMLIFrameElement).contentDocument?.querySelector('button'),
    );
    await page.evaluate(() => {
      const w = window as any;
      const deep = document.getElementById('host')!.shadowRoot!.querySelector('button')!;
      w[Symbol.for('playblocks.refs')] = {
        byRef: new Map<string, Element>([
          ['n1', document.getElementById('q')!],
          ['n2', deep],
        ]),
      };
      const fw = (document.getElementById('fr') as HTMLIFrameElement).contentWindow as any;
      fw[Symbol.for('playblocks.refs')] = { byRef: new Map([['f1n1', fw.document.querySelector('button')]]) };
      w.__pbFromHost({
        type: 'place',
        placements: [
          // Next to the field, the card sits over the "Go" button.
          {
            id: 'c1',
            kind: 'comment',
            ref: 'n1',
            text: 'A long note that sits over the next button on the right',
          },
          { id: 's1', kind: 'highlight', ref: 'n2' },
          { id: 'f1', kind: 'highlight', ref: 'f1n1' },
        ],
      });
    });
    await o(page, '.comment').waitFor();
    const report = (await page.evaluate(() => (window as any).__pbOverlay.report())) as Record<
      string,
      unknown
    >[];
    const by = (id: string) => report.find((r) => r.id === id)!;
    assert.deepEqual(by('c1').covers, ['button#go "Go"']);
    assert.equal(by('s1').visible, true, JSON.stringify(by('s1')));
    assert.equal(by('f1').visible, true, JSON.stringify(by('f1')));
    // The frame's highlight is drawn over the frame's button, offset by the frame.
    const hl = await page.evaluate(() => {
      const root = (window as any).__pbOverlay.host.shadowRoot as ShadowRoot;
      const marks = Array.from(root.querySelectorAll('.place.hl')).map((e) => e.getBoundingClientRect());
      const fr = document.getElementById('fr')!.getBoundingClientRect();
      return marks.some((m) => m.top >= fr.top - 1 && m.top < fr.bottom);
    });
    assert.ok(hl, 'the frame button is highlighted where it is');
    // The person clicks Go under the card: the page gets it.
    const b = await page.locator('#go').boundingBox();
    await page.mouse.click(b!.x + b!.width / 2, b!.y + b!.height / 2);
    assert.equal(await page.textContent('#went'), 'Went');
  } finally {
    await page.close();
  }
});

test('an open panel dragged far off screen comes back whole (R8-19b)', async (t) => {
  const url = await serve(t);
  const { page } = await overlayPage(url);
  try {
    await page.evaluate(() => {
      const p = (window as any).__pbOverlay.panel() as HTMLElement;
      p.style.left = '960px';
      p.style.top = '680px';
      p.style.right = 'auto';
      p.style.bottom = 'auto';
    });
    await o(page, '#pb-bar').click();
    const r = await page.evaluate(() => {
      const b = ((window as any).__pbOverlay.panel() as HTMLElement).getBoundingClientRect();
      return { right: b.right, bottom: b.bottom };
    });
    assert.ok(r.right <= 1000 && r.bottom <= 700, JSON.stringify(r));
  } finally {
    await page.close();
  }
});

test('a closed panel keeps its bar on screen when the window gets smaller (R11-5)', async (t) => {
  const url = await serve(t);
  const { page } = await overlayPage(url);
  try {
    const closed = await page.evaluate(() =>
      ((window as any).__pbOverlay.panel() as HTMLElement).classList.contains('min'),
    );
    if (!closed) await o(page, '#pb-bar').click();
    await page.evaluate(() => {
      const p = (window as any).__pbOverlay.panel() as HTMLElement;
      p.style.left = '900px';
      p.style.top = '650px';
      p.style.right = 'auto';
      p.style.bottom = 'auto';
    });
    await page.setViewportSize({ width: 700, height: 500 });
    await page.waitForFunction(() => {
      const b = ((window as any).__pbOverlay.panel() as HTMLElement).getBoundingClientRect();
      return b.right <= 700 && b.bottom <= 500;
    });
  } finally {
    await page.close();
  }
});

test('questions and placements across reloads and pages; recording from the panel and in frames (R8-9, R8-12)', async (t) => {
  const url = await serve(t);
  const dir = freshProject(t, { 'package.json': '{ "type": "module" }\n' });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), overlay: 'open' });
  const agent = (...argv: string[]): Promise<Envelope> => main(argv, { out: () => {}, cwd: dir, env: {} });
  const ok = async (p: Promise<Envelope>) => {
    const e = await p;
    assert.ok(e.ok, JSON.stringify(e.err));
    return (e.items ?? []) as any[];
  };
  try {
    await ok(agent('session', 'start', url));
    const page = wb.sessions.get().page as Page;
    const cards = () =>
      page.evaluate(() => (window as any).__pbOverlay.host.shadowRoot.querySelectorAll('[data-q]').length);
    const ready = () => page.waitForFunction(() => !!(window as any).__pbOverlay?.host);
    // An open question stays on the page until it is answered.
    await ok(agent('ask', 'Ready?', '--choices', 'Yes,No', '--wait', 'false'));
    await page.waitForFunction(
      () => (window as any).__pbOverlay.host.shadowRoot.querySelectorAll('[data-q]').length === 1,
    );
    await page.reload();
    await ready();
    await page.waitForFunction(
      () => (window as any).__pbOverlay.host.shadowRoot.querySelectorAll('[data-q]').length === 1,
    );
    // A comment and a label on this page.
    await ok(
      agent(
        'guide',
        'place',
        '--items',
        JSON.stringify([
          { kind: 'comment', target: 'the "Search" Textbox', text: 'type here' },
          { kind: 'label', target: 'the "Go" Button', text: 'then Go' },
        ]),
      ),
    );
    await page.click('text=Next');
    await page.waitForFunction(() => document.title === 'B');
    await ready();
    await page.waitForTimeout(400);
    // The label is not drawn on the other page's "Go".
    assert.equal(
      await page.evaluate(
        () => (window as any).__pbOverlay.host.shadowRoot.querySelectorAll('.place.label').length,
      ),
      0,
    );
    assert.equal(await cards(), 1);
    await page.click('text=Back');
    await page.waitForFunction(() => document.title === 'A');
    await ready();
    await page.waitForFunction(() => !!(window as any).__pbOverlay.host.shadowRoot.querySelector('.comment'));
    const list = await ok(agent('guide', 'list'));
    assert.ok(
      list.every((p: { lost?: boolean }) => !p.lost),
      JSON.stringify(list),
    );
    // Placing on a button in a shadow root and on one in a frame, through the agent's tool (R8-13).
    const placed = (await ok(
      agent(
        'guide',
        'place',
        '--items',
        JSON.stringify([
          { kind: 'highlight', target: 'the "Deep shadow" Button' },
          { kind: 'highlight', target: 'the "Inner" Button' },
        ]),
      ),
    )) as unknown as { placed: { visible?: boolean; why?: string }[]; miss?: unknown[] }[];
    assert.ok(!placed[0].miss, JSON.stringify(placed[0]));
    for (const p of placed[0].placed) assert.equal(p.visible, true, JSON.stringify(p));
    // Recording: the panel's Record button starts afresh, and a click inside the frame is kept.
    await ok(agent('record', 'start'));
    await page.click('#go');
    await ok(agent('record', 'stop'));
    await page.waitForTimeout(200);
    await page.evaluate(() => (window as any).__pbOverlay.host.shadowRoot.getElementById('pb-rec').click());
    await page.waitForTimeout(200);
    await page.frameLocator('#fr').locator('button').click();
    await page.waitForTimeout(500);
    const steps = (await ok(agent('record', 'stop'))) as string[];
    assert.ok(!steps.some((x) => /"Go"/.test(x)), `the last recording is gone: ${JSON.stringify(steps)}`);
    assert.ok(
      steps.some((x) => /"Inner"/.test(x)),
      `the frame click is recorded: ${JSON.stringify(steps)}`,
    );
  } finally {
    await wb.stop();
  }
});

test('the magnifier follows a fast drag to its end (R8-19c)', async (t) => {
  const url = await serve(t);
  const { page } = await overlayPage(url);
  try {
    await o(page, '#pb-bar').click();
    await o(page, '#pb-mag').click();
    const box = await o(page, '#pb-reticle').boundingBox();
    const cx = box!.x + box!.width / 2;
    const cy = box!.y + box!.height / 2;
    await page.mouse.move(cx, cy);
    await page.mouse.down();
    // One jump, far past the reticle: no intermediate moves for it to follow.
    await page.mouse.move(cx - 400, cy - 250, { steps: 1 });
    await page.mouse.up();
    const after = await o(page, '#pb-reticle').boundingBox();
    assert.ok(Math.abs(after!.x + after!.width / 2 - (cx - 400)) < 4, JSON.stringify({ box, after }));
    assert.ok(Math.abs(after!.y + after!.height / 2 - (cy - 250)) < 4, JSON.stringify({ box, after }));
  } finally {
    await page.close();
  }
});
