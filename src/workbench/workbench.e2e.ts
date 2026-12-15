import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { type Browser, chromium, type Page } from '@playwright/test';
import { freshProject, tempDir } from '../../scripts/testkit.ts';
import { loadRegistry, main } from '../cli/index.ts';
import { detectBrowsers, runTests } from '../config/index.ts';
import type { Envelope } from '../registry/index.ts';
import { startWorkbench } from './index.ts';

const SPEC = `import { test, expect, step } from 'playblocks';

test('workbench round trip', async ({ page }) => {
  await page.setContent('<h1>Shop</h1>');
  await step('Check heading', async () => {
    await expect(page.getByRole('heading')).toHaveText('Shop');
  });
  const values = [1, 2, 3]
    .map((x) => x * 2);
  expect(values).toEqual([2, 4, 6]);
});
`;

let browser: Browser;
before(async () => {
  const ch = detectBrowsers()[0];
  browser = await chromium.launch({ channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined });
});
after(async () => {
  await browser?.close();
});

test('a spec opens as blocks, an edit saves back, and the saved spec runs without the Workbench', async (t) => {
  const dir = freshProject(t, { 'package.json': '{ "type": "module" }\n', 'shop.spec.ts': SPEC });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), host: false });
  try {
    const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
    await page.goto(wb.url);
    await page.waitForSelector('body[data-ready]');
    await page.click('[data-file="shop.spec.ts"]');
    await page.waitForSelector('body[data-opened="shop.spec.ts"]');
    const types = await page.evaluate(() =>
      (window as any).pbWorkspace.getAllBlocks(true).map((b: any) => b.type),
    );
    // The import line is not a block: the file header is kept aside and saved back.
    // The master block frames the file with its Playwright options block, under PlayBlocks' defaults
    // block; their setting rows are blocks of their own. None is saved into the spec (the round trip
    // below checks that).
    const rows = ['pb_setting', 'pb_hook', 'pb_trigger', 'pb_heldstep'];
    assert.deepEqual(
      types.filter((x: string) => !rows.includes(x)).sort(),
      [
        'pb_code',
        'pb_code',
        'pb_code',
        'pb_code',
        'pb_defaults',
        'pb_group',
        'pb_master',
        'pb_pwconfig',
        'pb_test',
      ].sort(),
    );
    const texts = await page.evaluate(() =>
      (window as any).pbWorkspace.getAllBlocks(true).map((b: any) => b.toString()),
    );
    assert.ok(!texts.some((x: string) => /\bimport\b/.test(x)), JSON.stringify(texts));
    // Saving without edits keeps the file byte for byte.
    await page.click('#save');
    await page.waitForFunction(() =>
      /No changes|Saved/.test(document.querySelector('#status')!.textContent!),
    );
    assert.equal(readFileSync(join(dir, 'shop.spec.ts'), 'utf8'), SPEC);
    // Edit like a person: rename the group block and add a step block from the toolbox.
    await page.evaluate(() => {
      const ws = (window as any).pbWorkspace;
      const g = ws.getAllBlocks(true).find((b: any) => b.type === 'pb_group');
      g.setFieldValue('Check the heading text', 'TITLE');
      const code = (window as any).Blockly;
      const nb = ws.newBlock('pb_code');
      (window as any).pbBlocks.setData(nb, { code: "await expect(page).toHaveTitle('');" });
      nb.setFieldValue('await expect(page)…', 'PREVIEW');
      nb.initSvg();
      nb.render();
      g.nextConnection.connect(nb.previousConnection);
      void code;
    });
    await page.click('#save');
    await page.waitForFunction(() => document.querySelector('#status')!.textContent!.startsWith('Saved'));
    const saved = readFileSync(join(dir, 'shop.spec.ts'), 'utf8');
    assert.ok(saved.includes("await step('Check the heading text', async () => {"));
    assert.ok(saved.includes("  await expect(page).toHaveTitle('');\n"));
    assert.ok(
      saved.includes('  const values = [1, 2, 3]\n    .map((x) => x * 2);'),
      'custom code kept exactly',
    );
    // Step blocks split into phrase rows through the same grammar.
    const phrases = await page.evaluate(() =>
      (window as any).pbApi.call('parse', { sentence: 'enter "Ava" into the "Name" Textbox', phrases: true }),
    );
    assert.deepEqual(
      phrases.map((p: { kind: string }) => p.kind),
      ['action', 'value', 'joiner', 'target'],
    );
    // The code view shows the same text.
    await page.click('#code');
    await page.waitForFunction(
      () => (document.querySelector('#code-text') as HTMLTextAreaElement).value.length > 0,
    );
    assert.equal(await page.inputValue('#code-text'), saved);
  } finally {
    await wb.stop();
  }
  const r = await runTests(dir, {});
  assert.equal(r.passed, 1);
});

const PAGE = `<!doctype html><html><head><title>Collab</title></head><body>
<h1>Store</h1>
<label>Email <input id="email"></label>
<button onclick="document.getElementById('out').textContent='bought'">Buy</button>
<p id="out">idle</p>
</body></html>`;

test('collaboration: chat, questions, guides, pointing, recording, demo, walkthrough, shared control', async (t) => {
  const server = createServer((_q, r) => r.writeHead(200, { 'content-type': 'text/html' }).end(PAGE));
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  // Close the server even if a later setup step throws, so the test process can exit.
  t.after(() => server.close());
  const url = `http://127.0.0.1:${(server.address() as { port: number }).port}/`;
  const dir = freshProject(t, { 'package.json': '{ "type": "module" }\n' });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), overlay: 'open' });
  // The agent uses the CLI; calls are forwarded to the Workbench (the session host).
  const agent = (...argv: string[]): Promise<Envelope> => main(argv, { out: () => {}, cwd: dir, env: {} });
  const ok = async (p: Promise<Envelope>) => {
    const e = await p;
    assert.ok(e.ok, JSON.stringify(e.err));
    return e.items ?? [];
  };
  try {
    await ok(agent('session', 'start', url));
    const page = wb.sessions.get().page as Page;
    const o = (sel: string) => page.locator(`[data-pb-overlay] ${sel}`);

    // Chat both ways, with read receipts.
    await ok(agent('chat', 'send', 'Hi, I will help you test the store.'));
    await o('#pb-bar').click();
    await page.waitForFunction(() => true);
    assert.match(await o('#pb-log').innerText(), /help you test the store/);
    // Docking a chat that is not popped out changes nothing and says so.
    assert.deepEqual(await ok(agent('chat', 'dock')), [{ docked: true }]);
    assert.deepEqual(await ok(agent('palette', 'clear')), [{ palette: 0 }]);
    const history = await ok(agent('chat', 'read'));
    assert.equal((history[0] as { read: boolean }).read, true);
    const waiting = agent('chat', 'wait', '--timeout', '20000');
    await o('#pb-text').fill('Thanks! Please check the Buy button.');
    await o('#pb-send').click();
    const reply = await ok(waiting);
    assert.equal((reply[0] as { text: string }).text, 'Thanks! Please check the Buy button.');

    // A question card with choices.
    const asking = agent(
      'ask',
      'Which browser do you use?',
      '--choices',
      'Chrome,Edge',
      '--timeout',
      '20000',
      '--wait',
    );
    await o('[data-answer="Edge"]').click();
    assert.deepEqual(await ok(asking), [{ answer: 'Edge' }]);

    // Placements in one batch.
    const placed = await ok(
      agent(
        'guide',
        'place',
        '--items',
        JSON.stringify([
          { kind: 'highlight', target: 'the "Buy" Button' },
          { kind: 'label', target: 'the "Buy" Button', text: 'Click here' },
          { kind: 'badge', target: 'the "Email" Textbox', n: 1 },
          { kind: 'arrow', target: 'the "Email" Textbox' },
          { kind: 'border', target: 'the "Store" Heading' },
          { kind: 'comment', target: 'the "Store" Heading', text: 'Our test page' },
          { kind: 'magnifier', target: 'the "Buy" Button' },
          { kind: 'checklist', text: 'Todo', items: ['Open store', 'Buy'] },
        ]),
      ),
    );
    assert.equal((placed[0] as { placed: unknown[] }).placed.length, 8);
    await page.waitForFunction(() => {
      const root = document.querySelector('[data-pb-overlay]')?.shadowRoot;
      return (
        !!root?.querySelector('.label') && !!root.querySelector('.checklist') && !!root.querySelector('.lens')
      );
    });
    // Placements never show up in snapshots.
    const snap = await ok(agent('snap'));
    assert.ok(!snap.some((l) => typeof l === 'string' && /Click here|PlayBlocks|Todo/.test(l)));
    await ok(agent('guide', 'clear'));

    // Pointing: the person clicks an element, the agent gets its identity.
    const pointing = agent('point', 'Click the button you mean', '--timeout', '20000');
    await page.waitForFunction(() => document.documentElement.style.cursor === 'crosshair');
    await page.click('text=Buy');
    const pointed = (await ok(pointing))[0] as { role: string; name: string; identity: unknown[] };
    assert.deepEqual([pointed.role, pointed.name], ['button', 'Buy']);
    assert.ok(pointed.identity.length > 0);
    assert.equal(await page.textContent('#out'), 'idle', 'the pointing click did not reach the page');

    // Recording the person's actions as step sentences.
    await ok(agent('record', 'start'));
    await page.click('text=Buy');
    await page.fill('#email', 'ava@example.com');
    await page.locator('#email').blur();
    await page.waitForTimeout(400);
    const steps = await ok(agent('record', 'stop'));
    assert.deepEqual(steps, ['click the "Buy" Button', 'enter "ava@example.com" into the "Email" Textbox']);

    // Shared control: while the person drives, agent input is refused.
    await ok(agent('control', 'take', '--who', 'person'));
    const who = (await ok(agent('control', 'status'))) as unknown[];
    assert.match(JSON.stringify(who), /person/);
    const refused = await agent('act', 'click', 'the "Buy" Button');
    assert.equal(refused.err?.code, 'E_STATE');
    // An agent playing the person (a trial's role-play): its input is the person's own, so shared
    // control lets it through (Phase 63, decision 8). Only a human-mode surface may act as the person.
    await ok(agent('act', 'click', 'the "Buy" Button', '--as', 'person'));
    assert.equal(
      (await agent('act', 'click', 'the "Buy" Button', '--as', 'person', '--surface', 'agent')).err?.code,
      'E_TIER',
    );
    // While the person has control, desktop steps of tests on this machine wait their turn (Phase 61).
    const { statSync } = await import('node:fs');
    const { join: pj } = await import('node:path');
    const { tmpdir } = await import('node:os');
    const noted = statSync(
      pj(process.env.PLAYBLOCKS_DESKTOP_DIR ?? pj(tmpdir(), 'playblocks-desktop'), 'person'),
    );
    assert.ok(Date.now() - noted.mtimeMs < 5000);
    await ok(agent('control', 'release'));
    // The page does not mark the person-side input as the agent's: recording keeps it as the person's
    // step, and leaves the agent's own click out.
    await ok(agent('record', 'start'));
    await ok(agent('act', 'click', 'the "Buy" Button'));
    await ok(agent('act', 'click', 'the "Buy" Button', '--as', 'person'));
    await page.waitForTimeout(300);
    assert.deepEqual(await ok(agent('record', 'stop')), ['click the "Buy" Button']);

    // Demonstration, then a guided walkthrough the person performs.
    await page.evaluate(() => {
      document.getElementById('out')!.textContent = 'idle';
    });
    await ok(
      agent(
        'demo',
        '--steps',
        JSON.stringify([{ action: 'click', target: 'the "Buy" Button' }]),
        '--pause',
        '100',
      ),
    );
    assert.equal(await page.textContent('#out'), 'bought');
    const walking = agent(
      'guide',
      'walkthrough',
      '--steps',
      JSON.stringify([{ target: 'the "Buy" Button', text: 'Click Buy' }]),
      '--timeout',
      '20000',
      '--wait',
    );
    await page.waitForFunction(
      () => !!document.querySelector('[data-pb-overlay]')?.shadowRoot?.querySelector('.comment'),
    );
    await page.click('text=Buy');
    assert.deepEqual(await ok(walking), [{ n: 1, target: 'the "Buy" Button' }]);

    // A live step typed in the overlay runs right away.
    await page.evaluate(() => {
      document.getElementById('out')!.textContent = 'idle';
    });
    await o('#pb-live').fill('click the "Buy" Button');
    await o('#pb-run').click();
    await page.waitForFunction(() => document.getElementById('out')!.textContent === 'bought');

    // The separate chat window shows the same conversation.
    const chatWin = await browser.newPage();
    await chatWin.goto(wb.url.replace('/?', '/chat?'));
    await chatWin.waitForSelector('body[data-ready]');
    await chatWin.waitForFunction(() =>
      document.querySelector('#chat')!.textContent!.includes('check the Buy button'),
    );
  } finally {
    await wb.stop();
  }
});

test('human-mode agents keep collaboration tools but not control-tier ones', async () => {
  const reg = await loadRegistry();
  const { SURFACES } = await import('../registry/index.ts');
  const human = reg.list(SURFACES.mcpHuman).map((o) => o.name);
  for (const n of ['chat.send', 'chat.wait', 'ask', 'guide.place', 'point', 'guide.walkthrough'])
    assert.ok(human.includes(n), n);
  for (const n of ['overlay.inject', 'spec.save', 'eval']) assert.ok(!human.includes(n), n);
  assert.ok(
    !reg.list(SURFACES.library).some((o) => o.name.startsWith('chat.') || o.name.startsWith('guide.')),
  );
});

test('host stop ends a running `playblocks workbench` gracefully: sessions stopped, command returns, no host.json', async (t) => {
  const cwd = tempDir(t, 'pb-wb-stop-');
  const bin = join(import.meta.dirname, '..', 'cli', 'bin.ts');
  const child = spawn(process.execPath, [bin, 'workbench', '--open=false'], {
    cwd,
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  });
  let out = '';
  child.stdout.on('data', (c) => {
    out += c;
  });
  const exited = new Promise<number | null>((r) => child.once('exit', (code) => r(code)));
  const cli = (...argv: string[]): Promise<Envelope> => main(argv, { out: () => {}, cwd, env: {} });
  t.after(async () => {
    // Only if the test failed before the stop: stop it the same way, and end it if that fails too.
    if (child.exitCode !== null || child.signalCode !== null) return;
    await cli('host', 'stop').catch(() => {});
    if (child.exitCode === null) child.kill();
  });
  // The Workbench prints its URL once it is the session host.
  await new Promise<void>((r, j) => {
    child.stderr.on('data', (c: Buffer) => {
      if (String(c).includes('PlayBlocks Workbench:')) r();
    });
    child.once('exit', () => j(new Error('the Workbench exited early')));
  });
  const host = JSON.parse(readFileSync(join(cwd, '.playblocks', 'host.json'), 'utf8'));
  assert.equal(host.workbench, true);
  assert.equal(host.pid, child.pid);
  const started = await cli('session', 'start', 'about:blank');
  assert.ok(started.ok, JSON.stringify(started.err));

  const stopped = await cli('host', 'stop');
  assert.ok(stopped.ok, JSON.stringify(stopped.err));
  assert.deepEqual(stopped.items, [{ stopped: child.pid, graceful: true }]);
  assert.equal(await exited, 0, 'the workbench command returned by itself');
  assert.deepEqual(JSON.parse(out).items[0].stopped, true);
  assert.ok(!existsSync(join(cwd, '.playblocks', 'host.json')), 'the Workbench removed its host.json');
});
