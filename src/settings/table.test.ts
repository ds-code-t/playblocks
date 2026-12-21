// The settings table: everything about a setting is read from its row.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { either, choice, flag, joinValue, layers, ms, named, parts, text } from './kinds.ts';
import { unknownEnv } from './settings.ts';
import {
  checkSettings,
  joinSettings,
  panelRows,
  piecesOf,
  runWide,
  SETTINGS,
  SETTINGS_DEFAULTS,
  settingEntries,
  settingVariables,
  workbenchDefaults,
} from './table.ts';

test('every row explains itself and says how it is written; a part that explains itself gives an example too', () => {
  for (const [key, row] of Object.entries(SETTINGS)) {
    assert.ok(row.about.length > 20, `${key}: about`);
    assert.ok(row.example.length > 3, `${key}: example`);
  }
  for (const e of settingEntries()) assert.ok(e.about && e.example, `${e.key}: about and example`);
});

test("the defaults are the rows' own: each default passes its row's check, and joining nothing changes nothing", () => {
  const { hooks: _h, triggers: _t, ...written } = SETTINGS_DEFAULTS;
  assert.doesNotThrow(() => checkSettings(written, 'the defaults'));
  assert.deepEqual(joinSettings(SETTINGS_DEFAULTS, {}), SETTINGS_DEFAULTS);
  // A setting with no default is unset, and is not among the defaults.
  assert.equal('waitTime' in SETTINGS_DEFAULTS, false);
});

test("a map's default, its message and its join come from its parts", () => {
  // The same functions the table uses, on a row made here.
  const row = parts({
    depth: choice(['shallow', 'deep'], { label: 'How deep', default: 'shallow' }),
    waitFor: ms({ label: 'Wait', default: 10 }),
  });
  assert.deepEqual(row.default, { depth: 'shallow', waitFor: 10 });
  assert.deepEqual(joinValue(row, row.default, { depth: 'deep' }), { depth: 'deep', waitFor: 10 });
  assert.equal(row.says, '{ depth, waitFor }');
});

test('the check names the setting, the part inside it, where it was written and what it takes', () => {
  assert.throws(
    () => checkSettings({ phrasePause: 'slow' }, 'a test'),
    /"phrasePause" in a test is a number of ms/,
  );
  assert.throws(
    () => checkSettings({ focus: { normal: 'often' } }, 'a test'),
    /"focus.normal" in a test is never, text or any/,
  );
  assert.throws(
    () => checkSettings({ reveal: { teleport: true } }, 'a test'),
    /"reveal.teleport" in a test is unknown/,
  );
  assert.throws(
    () => checkSettings({ timeline: { diagnosis: { screen: true } } }, 'a test'),
    /"timeline.diagnosis" in a test needs level/,
  );
  assert.throws(
    () => checkSettings({ health: { mine: { check: 'network', url: 'http://x' } } }, 'a test'),
    /check and url: give one/,
  );
  assert.throws(() => checkSettings({ nope: 1 }, 'a test'), /unknown setting "nope"/);
  assert.throws(() => checkSettings({ hooks: {} }, 'a test'), /whenever line/);
  assert.doesNotThrow(() =>
    checkSettings({ health: { network: 'off' }, liveReport: 'https://dash.example.com' }, 'a test'),
  );
});

test('each kind joins its own way: parts by part, named by name with off, layers added, a word or a map', () => {
  assert.deepEqual(joinValue(parts({ a: flag(), b: flag() }), { a: true, b: true }, { b: false }), {
    a: true,
    b: false,
  });
  const byName = named(parts({ url: text(), status: ms() }), { off: true });
  assert.deepEqual(
    joinValue(byName, { x: { url: 'u' }, y: { url: 'v' } }, { x: { status: 200 }, y: 'off' }),
    {
      x: { url: 'u', status: 200 },
      y: 'off',
    },
  );
  assert.deepEqual(joinValue(layers(parts({ words: text() })), [{ words: 'a' }], { words: 'b' }), [
    { words: 'a' },
    { words: 'b' },
  ]);
  const wordOrMap = either([choice(['off']), parts({ after: ms(), across: ms() })]);
  assert.deepEqual(joinValue(wordOrMap, { after: 3, across: 2 }, { after: 5 }), { after: 5, across: 2 });
  assert.equal(joinValue(wordOrMap, { after: 3 }, 'off'), 'off');
  assert.deepEqual(joinValue(wordOrMap, 'off', { after: 5 }), { after: 5 });
  // Below the word, a map starts from its parts' defaults: no part is left unset.
  const off = joinSettings(SETTINGS_DEFAULTS, { bench: 'off' });
  assert.equal(off.bench, 'off');
  assert.deepEqual(joinSettings(off, { bench: { after: 5 } }).bench, { after: 5, timeoutsAcross: 2 });
  // In the table: a block changes one part of the lease and one machine, and keeps the rest.
  const s = joinSettings(SETTINGS_DEFAULTS, { desktopLease: { mode: 'force' }, identity: { rows: 10 } });
  assert.equal(s.desktopLease.expires, SETTINGS_DEFAULTS.desktopLease.expires);
  assert.equal(s.identity.spots, SETTINGS_DEFAULTS.identity.spots);
});

test('a setting is told piece by piece as its row joins: parts, entries by name, rows by moment and name; one replaced whole is itself', () => {
  assert.deepEqual(piecesOf('desktopLease', { mode: 'force' }), [['desktopLease.mode', 'force']]);
  assert.deepEqual(piecesOf('timeline', 'dense'), [['timeline.density', 'dense']]);
  assert.deepEqual(piecesOf('health', { network: 'off', mine: { url: 'http://x', status: 200 } }), [
    ['health.network', 'off'],
    ['health.mine.url', 'http://x'],
    ['health.mine.status', 200],
  ]);
  assert.deepEqual(piecesOf('bench', 'off'), [['bench', 'off']]);
  assert.deepEqual(piecesOf('phrasePause', 5), [['phrasePause', 5]]);
  assert.deepEqual(piecesOf('hooks', { afterPhrase: { inherit: false, shot: 'off' } }), [
    ['hooks.afterPhrase.shot', 'off'],
  ]);
});

test('what a Workbench run sets by itself is its rows', () => {
  assert.deepEqual(workbenchDefaults({ tests: 1, sandbox: false }), {
    timeline: 'dense',
    localDashboard: true,
  });
  assert.deepEqual(workbenchDefaults({ tests: 12, sandbox: true }), { timeline: 'light' });
});

test("a variable's text is read by its row's kind, and no setting's variable is another PlayBlocks variable", () => {
  const read = (key: string, raw: string) =>
    settingVariables()
      .find((v) => v.key === key)!
      .read(raw);
  assert.equal(read('dialogWait', '5000'), 5000);
  assert.equal(read('launchName', '2026'), '2026');
  assert.equal(read('timeline', 'dense'), 'dense');
  assert.equal(read('timeline.diagnosis', 'full'), 'full');
  assert.deepEqual(read('pin', '["timeline"]'), ['timeline']);
  assert.equal(read('intrusiveness.steps', 'isolated'), 'isolated');
  assert.equal(read('reportPortal.project', 'true'), 'true');
  assert.deepEqual(read('focus', '{"normal":"any"}'), { normal: 'any' });
  // Every setting variable is known to the typo check, and only as a setting.
  const env = Object.fromEntries(settingVariables().map((v) => [v.name, '1']));
  assert.deepEqual(unknownEnv(env), []);
  assert.equal(new Set(settingVariables().map((v) => v.name)).size, settingVariables().length);
});

test('the panel draws a row for each setting or part that is one field, in its group; run-wide rows say so', () => {
  const rows = panelRows();
  const of = (key: string) => rows.find((r) => r[0] === key);
  assert.deepEqual(of('focus.normal')?.slice(2), [['never', 'text', 'any'], 'Joiners and pauses']);
  assert.equal(of('phrasePause')?.[3], undefined);
  assert.deepEqual(of('health.network.onFail')?.slice(1, 3), [
    'Network health check: on failure',
    ['warn', 'stop'],
  ]);
  assert.equal(of('bench.after')?.[2], 'number');
  for (const [key, label, field] of rows) assert.ok(key && label && field, key);
  for (const key of runWide()) assert.ok(key in SETTINGS, key);
  assert.ok(runWide().includes('publish'));
});
