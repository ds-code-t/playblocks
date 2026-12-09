// Batch 13, G154: overlays on desktop apps. The separate chat window is the default way a desktop
// session guides the person (the desktopGuide setting); an agent may choose the overlay per
// session (guide.mode), which draws placements and question cards over the app through the desktop
// driver. The overlay window itself (see-through, always on top, click-through, never taking the
// focus) is drawn by the Windows helper and checked on Windows (attended, Casita).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import { Hub, type Session, SessionManager } from '../agent/index.ts';
import type { OverlayItem } from '../driver/index.ts';
import { Collab } from './collab.ts';

function desktop(t: import('node:test').TestContext, withOverlay = true) {
  const cwd = tempDir(t, 'pb-overlay-');
  const m = new SessionManager(cwd);
  const drawn: OverlayItem[][] = [];
  const driver = {
    kind: 'desktop',
    close: async () => {},
    ...(withOverlay ? { overlay: async (items: OverlayItem[]) => void drawn.push(items) } : {}),
  };
  const s = {
    id: 's1',
    kind: 'desktop',
    driver,
    snaps: 0,
    logs: [],
    network: [],
    startedAt: '',
  } as unknown as Session;
  m.sessions.set('s1', s);
  const c = new Collab(m, cwd, new Hub());
  return { c, s, drawn };
}

test('G154: a desktop session guides through the chat window by default; nothing is drawn', async (t) => {
  const { c, s, drawn } = desktop(t);
  assert.equal(c.desktopMode(s), 'chat window');
  await c.place(s, [{ id: 'p1', kind: 'highlight', ref: 'n3' }], true);
  c.ask(s, 'Which file?', { choices: ['A', 'B'], timeout: 60_000 });
  assert.deepEqual(drawn, []);
  for (const q of c.questions.values()) clearTimeout(q.timer);
});

test('G154: with the overlay chosen, placements and open questions are drawn over the app, and redrawn', async (t) => {
  const { c, s, drawn } = desktop(t);
  await c.setDesktopMode(s, 'overlay');
  assert.equal(c.desktopMode(s), 'overlay');
  await c.place(
    s,
    [
      { id: 'p1', kind: 'highlight', ref: 'n3' },
      { id: 'p2', kind: 'label', ref: 'n3', text: 'Type the name here' },
    ],
    true,
  );
  assert.deepEqual(drawn.at(-1), [
    { kind: 'highlight', ref: 'n3', text: undefined, n: undefined, items: undefined },
    { kind: 'label', ref: 'n3', text: 'Type the name here', n: undefined, items: undefined },
  ]);
  const q = c.ask(s, 'Save now?', { choices: ['Yes', 'No'], timeout: 60_000 });
  await new Promise((r) => setImmediate(r));
  const card = drawn.at(-1)?.find((x) => x.kind === 'question');
  assert.equal(card?.text, 'Save now? (answer in the chat window)');
  assert.deepEqual(card?.choices, ['Yes', 'No']);
  await c.answer(q.id, 'Yes');
  assert.equal(await q.answer, 'Yes');
  assert.ok(!drawn.at(-1)?.some((x) => x.kind === 'question'), 'the card goes once answered');
  // Cleared placements take the overlay's shapes away; back to the chat window takes it away too.
  await c.place(s, [], true);
  assert.deepEqual(drawn.at(-1), []);
  await c.place(s, [{ id: 'p3', kind: 'arrow', ref: 'n4' }], true);
  await c.setDesktopMode(s, 'chat window');
  assert.deepEqual(drawn.at(-1), []);
});

test('G154: a driver without an overlay (Mac, Linux) cannot choose it; a browser session has its page overlay', async (t) => {
  const { c, s } = desktop(t, false);
  await assert.rejects(c.setDesktopMode(s, 'overlay'), /draws no overlay/);
  const page = { ...s, id: 's2', kind: 'browser', page: {} } as unknown as Session;
  await assert.rejects(c.setDesktopMode(page, 'overlay'), /browser session/);
});

test('G154: the desktopGuide setting is inherited (here from the environment layer); guide.mode chooses per session', async (t) => {
  const { checkSettings } = await import('../steps/index.ts');
  const { guideMode } = await import('./ops.ts');
  assert.deepEqual(checkSettings({ desktopGuide: 'overlay' }, 'the master block'), {
    desktopGuide: 'overlay',
  });
  assert.throws(() => checkSettings({ desktopGuide: 'popup' }, 'the master block'), /chat window or overlay/);
  const { c, s, drawn } = desktop(t);
  const was = process.env.PLAYBLOCKS_DESKTOP_GUIDE;
  process.env.PLAYBLOCKS_DESKTOP_GUIDE = 'overlay';
  t.after(() => {
    if (was === undefined) delete process.env.PLAYBLOCKS_DESKTOP_GUIDE;
    else process.env.PLAYBLOCKS_DESKTOP_GUIDE = was;
  });
  assert.equal(c.desktopMode(s), 'overlay');
  const ctx = { services: { collab: c, sessions: (c as unknown as { sessions: SessionManager }).sessions } };
  assert.equal(guideMode.name, 'guide.mode');
  const run = (i: Record<string, unknown>) => guideMode.run(i as any, ctx as any);
  assert.deepEqual(await run({ session: 's1' }), { session: 's1', mode: 'overlay' });
  assert.deepEqual(await run({ mode: 'chat window', session: 's1' }), { session: 's1', mode: 'chat window' });
  await c.place(s, [{ id: 'p1', kind: 'highlight', ref: 'n3' }], true);
  assert.equal(drawn.length, 1, 'only the take-away when leaving the overlay; nothing drawn since');
  assert.deepEqual(drawn[0], []);
});
