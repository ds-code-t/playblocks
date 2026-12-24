// What a line on a live session reads of the settings is what a line in a test reads, wherever they were set:
// by a line, by the session's own block, for one call. One that only a test reads is told as it is set.
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { type TestContext, test } from 'node:test';
import { chromium, type Page } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { runInScope, Scope } from '../data/index.ts';
import { BrowserDriver } from '../driver-browser/index.ts';
import { invoke, Registry, SURFACES } from '../registry/index.ts';
import { runSentence } from '../steps/index.ts';
import { ops, SessionManager } from './index.ts';
import { tempDir } from '../../scripts/testkit.ts';

const PAGE = `<title>Pay</title><form onsubmit="event.preventDefault(); out.textContent += 'sent '">
<label>Name <input></label></form><button onclick="out.textContent += 'pressed '">Go</button>
<button onclick="setTimeout(() => { late.innerHTML = '<button onclick=&quot;out.textContent += 1&quot;>Late</button>'; }, 300)">Soon</button>
<button style="opacity:0.3">Faint</button><button style="opacity:0" onclick="out.textContent += 'unseen '">Clear</button>
<p>Total</p><p id="out"></p><canvas width="200" height="40"></canvas><div style="height:3000px"></div>
<button onclick="out.textContent += 'far '">Far</button><p id="late"></p>`;

/** A page of its own, a line run on it as a test's step and one as an agent's call on a live session. */
async function both(t: TestContext) {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  t.after(() => browser.close());
  const page: Page = await browser.newPage();
  const cwd = tempDir(t, 'pb-sessionsettings-');
  const sessions = new SessionManager(cwd);
  const session = sessions.adopt(new BrowserDriver(page), { page });
  const reg = new Registry().add(...ops);
  /** One call; its body, or how it failed. */
  const call = async (op: string, input: object, mode?: 'human' | 'full') => {
    const env = await invoke(
      reg,
      op,
      { ...input },
      { surface: SURFACES.mcp, cwd, services: { sessions }, ...(mode ? { mode } : {}) },
    );
    if (!env.ok) throw Object.assign(new Error(env.err?.msg), { code: env.err?.code });
    return env.items?.[0] as { done?: string[]; unread?: Record<string, string>; timeline?: string };
  };
  const step = (sentence: string, more: { profile?: object } = {}, mode?: 'human' | 'full') =>
    call('step', { sentence, timeout: 500, ...more }, mode);
  let scope = new Scope('test', 'a test');
  const inTest = (sentence: string) => runInScope(scope, () => runSentence(page, sentence, { timeout: 500 }));
  /** Both start again on a page as it was. */
  const fresh = async () => {
    scope = new Scope('test', 'a test');
    for (const key of ['visibility.size', 'visibility.opacity', 'level', 'autoScroll', 'comparison'])
      await step(`clear the "${key}" setting`);
    await page.setContent(PAGE);
    await page.evaluate('scrollTo(0, 0)');
  };
  const out = () => page.locator('#out').textContent();
  return { page, session, call, step, inTest, fresh, out };
}

test('a line on a session goes as one in a test does, under what the lines before it set', async (t) => {
  const { step, inTest, fresh, out } = await both(t);
  /** Lines, the last of which fails as said, or passes; and what the page has written then. */
  const CASES: [lines: string[], fails: RegExp | undefined, wrote: string][] = [
    [['ensure the "Go" Button is visible'], undefined, ''],
    [['set the "visibility.size" setting to 50000', 'ensure the "Go" Button is visible'], /not visible/, ''],
    [
      ['set the "visibility.opacity" setting to "0.5"', 'ensure the "Faint" Button is visible'],
      /not visible/,
      '',
    ],
    [
      ['set the "level" setting to "outside"', 'click the "Go" Button'],
      /needs the level isolated.*outside/,
      '',
    ],
    [
      ['set the "autoScroll" setting to "false"', 'click the "Far" Button'],
      /out of view, and auto-scroll is off/,
      '',
    ],
    [['click the "Far" Button'], undefined, 'far '],
    [
      ['set the "autoScroll" setting to "false"', 'click every "Far" Button'],
      /out of view, and auto-scroll is off/,
      '',
    ],
    [['click every "Far" Button'], undefined, 'far '],
    [
      ['set the "autoScroll" setting to "false"', 'ensure the "Far" Button exists, then click it'],
      /out of view, and auto-scroll is off/,
      '',
    ],
    [
      [
        'set the "autoScroll" setting to "false"',
        'ensure the "Go" Button and the "Far" Button exist, then click them',
      ],
      /out of view, and auto-scroll is off/,
      '',
    ],
    [['ensure the "Go" Button and the "Far" Button exist, then click them'], undefined, 'pressed far '],
    // One that comes later, out of view.
    [
      ['set the "autoScroll" setting to "false"', 'click the "Soon" Button, then click the "Late" Button'],
      /a person would first scroll/,
      '',
    ],
    [
      ['set the "autoScroll" setting to "false"', 'scroll to the "Far" Button, then click it'],
      undefined,
      'far ',
    ],
    [['set the "comparison" setting to "loosely", then ensure the "Total" Text is "TOTAL"'], undefined, ''],
    [
      ['set the "comparison" setting to "loosely", then click the Button equaling "GO"'],
      undefined,
      'pressed ',
    ],
    // Focus goes from a field before the next phrase, but for the joiner that keeps it.
    [['enter "Ada" into the "Name" Textbox, then press "Enter"'], undefined, ''],
    [['enter "Ada" into the "Name" Textbox; press "Enter"'], undefined, 'sent '],
    [
      [
        'set the "focus.normal" setting to "never"',
        'enter "Ada" into the "Name" Textbox, then press "Enter"',
      ],
      undefined,
      'sent ',
    ],
  ];
  for (const [lines, fails, wrote] of CASES)
    for (const [way, run] of [
      ['test', inTest],
      ['session', step],
    ] as const) {
      await fresh();
      const last = lines.at(-1)!;
      for (const line of lines.slice(0, -1)) await run(line);
      const why = `${way}: ${lines.join('; ')}`;
      if (fails) await assert.rejects(run(last), fails, why);
      else await run(last);
      assert.equal(await out(), wrote, why);
    }
});

test('the pause between phrases, and what a line changes of the session itself', async (t) => {
  const { page, session, step, fresh } = await both(t);
  await fresh();
  await step('set the "phrasePause" setting to 900');
  const t0 = Date.now();
  await step('click the "Go" Button; click the "Go" Button');
  const chained = Date.now() - t0;
  await step('click the "Go" Button, then click the "Go" Button');
  assert.ok(Date.now() - t0 - chained > 880, 'the normal joiner waits');
  // The timeline of a session is its density: what is kept of requests follows the line.
  await step('set the "timeline" setting to "dense"');
  assert.equal(session.dense, true);
  await step('clear the "timeline" setting');
  assert.equal(session.dense, false);
  // Text a page draws is found from the line that asks for it on, at the level a test's line needs for it.
  await step('set the "canvasText" setting to "true"');
  await assert.rejects(step('ensure the "Go" Button is visible'), /canvas text .* needs the level page/);
  await step('ensure the "Go" Button is visible', {}, 'full');
  await step('set the "level" setting to "page"');
  await step('ensure the "Go" Button is visible');
  await page.evaluate("document.querySelector('canvas').getContext('2d').fillText('Peak 42', 10, 20)");
  await step('ensure the "Peak 42" Text is visible');
});

test('settings given to a session, or to one call, are read by its lines as a block gives them', async (t) => {
  const { call, step, fresh } = await both(t);
  await fresh();
  const given = await call('session.profile', {
    profile: { dialogWait: 888, autoScroll: false, stepPause: 5 },
  });
  assert.deepEqual(given.unread, { stepPause: 'its lines come one call at a time' });
  await assert.rejects(step('click the "Far" Button'), /auto-scroll is off/);
  await step('click the "Far" Button', { profile: { autoScroll: true } });
  await assert.rejects(
    step('click the "Far" Button, then click the "Go" Button, then click the "Far" Button'),
    /auto-scroll is off/,
  );
  // A line changes it on the session's block, and what the block says holds again when it is cleared.
  assert.deepEqual((await step('set the "dialogWait" setting to 20')).done, [
    'set: dialogWait 888 (from the session) → 20, to the end of the session',
  ]);
  assert.deepEqual((await step('clear the "dialogWait" setting')).done, [
    'clear: dialogWait 20 (from a line of the session) → 888, as the blocks have it',
  ]);
  await step('set the "dialogWait" setting to 20');
  await call('session.profile', { profile: {} });
  await step('ensure the "dialogWait" setting is 20');
  await fresh();
  await step('click the "Far" Button');
  await assert.rejects(
    step('ensure the "waitTime" setting is 5', { profile: { waitTime: 6 } }),
    /expected 6 to be "5"/,
  );
});

test('a setting only a test reads is told as it is set, and a call says itself how it sees', async (t) => {
  const { step, fresh, out } = await both(t);
  await fresh();
  const [said] = (await step('set the "humanMode" setting to "full"')).done!;
  assert.equal(
    said,
    'set: humanMode strict → full, to the end of the session; no line of a session reads it: each call says how it sees (--mode full)',
  );
  await assert.rejects(step('click the "Clear" Button'));
  await step('click the "Clear" Button', {}, 'full');
  assert.equal(await out(), 'unseen ');
  // Full access is an agent's own: it goes as far as level.agents.
  await step('set the "level" setting to "outside"');
  await assert.rejects(step('click the "Go" Button'), /level.steps, from a line of the session/);
  await step('click the "Go" Button', {}, 'full');
  assert.equal(await out(), 'unseen pressed ');
});

test('what no line of a session reads is told wherever it is given, and a name there is none of is refused', async (t) => {
  const { call, step, fresh, session } = await both(t);
  await fresh();
  const dir = tempDir(t, 'pb-unread-');
  const file = (name: string, text: string) => {
    mkdirSync(join(dir, 'profiles', name), { recursive: true });
    writeFileSync(
      join(dir, 'profiles', name, 'profile.ts'),
      `import { profile } from 'playblocks';\n${text}\n`,
    );
  };
  file('default', 'export default profile({}, () => { profile({ phrasePause: 88 }); });');
  file(
    'Shop',
    'export default profile({ stepPause: 9, waitTime: 700 }, () => { profile({ phrasePause: 88 }); });',
  );
  const was = process.cwd();
  process.chdir(dir);
  t.after(() => process.chdir(was));
  // One call: with what it gives back, and where it fails with why.
  const human = 'each call says how it sees (--mode full)';
  const done = await step('ensure the "Go" Button is visible', { profile: { humanMode: 'full' } });
  assert.deepEqual(done.unread, { humanMode: human });
  await assert.rejects(
    step('click the "Clear" Button', { profile: { humanMode: 'full' } }),
    /no line of a session reads humanMode \(each call says how it sees \(--mode full\)\)/i,
  );
  // The session's own: what a named profile sets, and its body.
  const body = 'its body runs in a test alone, so what it sets, saves and starts is not here';
  const given = await call('session.profile', { profile: { profile: 'Shop' } });
  assert.deepEqual(given.unread, {
    'profiles/Shop/profile.ts': body,
    stepPause: 'its lines come one call at a time',
  });
  assert.equal((await call('session.profile', { profile: {} })).unread, undefined);
  // A name nobody has is refused as it is given, and what held before holds.
  await call('session.profile', { profile: { waitTime: 900 } });
  for (const [profile, why] of [
    [{ comparison: 'losely' }, /no comparison is called "losely"; did you mean "loosely"\?/],
    [{ signals: { 'page-not-fond': 'off' } }, /there is no signal "page-not-fond"/],
    [{ profile: 'Shp' }, /Shp/],
  ] as const) {
    await assert.rejects(call('session.profile', { profile }), why);
    await assert.rejects(step('ensure the "Go" Button is visible', { profile }), why);
  }
  assert.deepEqual(session.profile, { waitTime: 900 });
  await step('ensure the "Go" Button is visible');
});

test('a session starts with its settings: canvas text from the first page on, and what no line of it reads is told', async (t) => {
  const cwd = tempDir(t, 'pb-starts-');
  const sessions = new SessionManager(cwd);
  t.after(() => sessions.stopAll());
  const reg = new Registry().add(...ops);
  const call = async (op: string, input: Record<string, unknown>, mode?: 'full') => {
    const env = await invoke(reg, op, input, {
      surface: SURFACES.mcp,
      cwd,
      services: { sessions },
      ...(mode ? { mode } : {}),
    });
    if (!env.ok) throw new Error(env.err?.msg);
    return env.items?.[0] as { unread?: Record<string, string> };
  };
  await assert.rejects(
    call('session.start', { profile: { comparison: 'losely' } }),
    /no comparison is called/,
  );
  assert.equal(sessions.sessions.size, 0, 'one that does not start leaves no browser');
  const url = `data:text/html,${encodeURIComponent('<canvas width="200" height="40"></canvas><script>document.querySelector("canvas").getContext("2d").fillText("Peak 42", 10, 20)</script>')}`;
  const { unread } = await call('session.start', { url, profile: { canvasText: true, stepPause: 5 } });
  assert.deepEqual(unread, { stepPause: 'its lines come one call at a time' });
  await call('step', { sentence: 'ensure the "Peak 42" Text is visible', timeout: 500 }, 'full');
});
