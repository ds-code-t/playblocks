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
  refusal,
  refused,
  SETTINGS,
  SETTINGS_DEFAULTS,
  type SettingsPatch,
  settingEntries,
  settingFrom,
  settingVariables,
  valueAt,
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
  assert.equal(read('level', 'isolated'), 'isolated');
  assert.equal(read('level.softFailure', 'page'), 'page');
  assert.equal(read('reportPortal.project', 'true'), 'true');
  assert.deepEqual(read('focus', '{"normal":"any"}'), { normal: 'any' });
  // Every setting variable is known to the typo check, and only as a setting.
  const env = Object.fromEntries(settingVariables().map((v) => [v.name, '1']));
  assert.deepEqual(unknownEnv(env), []);
  assert.equal(new Set(settingVariables().map((v) => v.name)).size, settingVariables().length);
});

test('the panel draws a row for each setting or part that is one field, in its group', () => {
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
});

/** The settings read each time that are a map or a list: a line sets a part of one, or an entry. */
const SEVERAL = [
  'focus',
  'reveal',
  'visibility',
  'whenever',
  'signals',
  'names',
  'builtInProfiles',
  'serviceValues',
  'currencySigns',
  'blanks',
  'identity',
];

/** The settings by when their rows say they are read. */
const readAt = (when: string) =>
  Object.entries(SETTINGS as Record<string, { when?: string; rows?: number }>)
    .filter(([, r]) => !r.rows && (r.when ?? 'needed') === when)
    .map(([k]) => k)
    .sort();

test('a setting is given only in the ways its row allows, by when it is read: one rule for every setting', () => {
  // On a block, by a line, by a reference: what each time a setting is read allows.
  const ways: Record<string, [boolean, boolean, boolean]> = {
    needed: [true, true, true],
    start: [true, false, true],
    end: [true, false, true],
    block: [true, false, true],
    reading: [true, false, false],
    run: [false, false, false],
    workbench: [true, false, true],
  };
  for (const [when, may] of Object.entries(ways)) {
    assert.ok(readAt(when).length, `a setting is read at ${when}`);
    for (const k of readAt(when))
      assert.deepEqual(
        (['block', 'line', 'reference'] as const).map((way) => !refusal(k, way)),
        // A pin names settings: it is the one that says so for itself. A line gives one value.
        k === 'pin' ? [true, false, false] : SEVERAL.includes(k) ? [true, false, true] : may,
        k,
      );
  }
  assert.deepEqual(
    refused('line').filter((k) => /^it (is|holds)/.test(refusal(k, 'line')!) && readAt('needed').includes(k)),
    SEVERAL,
  );
  assert.deepEqual(
    refused('block'),
    Object.keys(SETTINGS).filter((k) => readAt('run').includes(k)),
  );
  assert.deepEqual(readAt('start'), ['desktop', 'desktopLease', 'exclusive', 'network', 'priority', 'runOn']);
  assert.deepEqual(readAt('end'), ['reportPortal', 'signalScan', 'visual']);
  assert.deepEqual(readAt('reading'), ['grammar', 'profile']);
  // A part may be read at another time than its setting is.
  assert.equal(refusal('visual.score', 'line'), undefined);
  assert.match(refusal('visual.bigChange', 'line') ?? '', /set it on the test's own block/);
  assert.match(refusal('level.agents', 'line') ?? '', /no step of a test reads it/);
  assert.equal(refusal('level.steps', 'line'), undefined);
  assert.match(refusal('runOn', 'line') ?? '', /the block that opens the browser or the app/);
  // One value: a part of a map, an entry by its name, never a whole one, nor a part of what is set whole.
  for (const k of ['reveal.expand', 'whenever.screenshot', 'signals.page-not-found', 'timeline.diagnosis'])
    assert.equal(refusal(k, 'line'), undefined, k);
  assert.match(refusal('reveal', 'line') ?? '', /it is a map: set one part of it \(reveal\.scroll, /);
  assert.match(refusal('whenever', 'line') ?? '', /by its name \(whenever\.<name>\)/);
  assert.match(refusal('blanks', 'line') ?? '', /it is a list: use the settings block/);
  assert.match(refusal('timeline.diagnosis.window', 'line') ?? '', /"timeline\.diagnosis" is set whole/);
  assert.match(refusal('signals.page-not-found.on', 'line') ?? '', /"signals\.page-not-found" is set whole/);
  assert.match(refusal('nope', 'line') ?? '', /unknown setting "nope"/);
  assert.match(refusal('hooks', 'line') ?? '', /unknown setting "hooks"/, 'whenever rows are no setting');
});

test('a setting whose value a Workbench run changes by itself is never read by a step', () => {
  const kept = Object.keys(SETTINGS).filter((k) => refusal(k, 'read') && !['hooks', 'triggers'].includes(k));
  assert.deepEqual(kept.sort(), ['localDashboard', 'timeline']);
  assert.deepEqual(Object.keys(workbenchDefaults({ tests: 1, sandbox: false })).sort(), kept);
  assert.ok(refusal('timeline.density', 'read'), 'nor a part of it');
});

test('a setting with no default says what holds while nothing sets it; its explanation ends with when it is read', () => {
  const said = Object.fromEntries(settingEntries().map((e) => [e.key, e.about]));
  for (const [k, row] of Object.entries(SETTINGS as Record<string, { unset?: string; rows?: number }>))
    if (!row.rows)
      assert.equal(k in SETTINGS_DEFAULTS, !row.unset, `${k}: a default, or what holds while unset`);
  assert.match(said.waitTime!, /Unset, Playwright's own wait applies\.$/);
  assert.match(said.publish!, /Run-wide: the whole run has one value, set on the root profile/);
  assert.match(said.runOn!, /Read once, as a test, a browser or an app starts\./);
  assert.match(said['level.agents']!, /Read by agents and the Workbench only\.$/);
});

test('a reference is taken where one value stands, and refused where the row says so, before anything is filled', () => {
  const takes = (p: Record<string, unknown>) => assert.deepEqual(checkSettings(p, 'a test'), p);
  takes({ waitTime: '{{slow}}', level: '{{shop.level}}', humanMode: '{{how}}', canvasText: '{{on}}' });
  takes({ level: { softFailure: '{{shop.level}}' }, visibility: { opacity: '{{x}}' } });
  takes({ blanks: ['N/A', '{{shop.blank}}'], whenever: { screenshot: '{{x}}' }, heapValve: '{{x}}' });
  takes({ liveReport: 'https://{{host}}/live' });
  takes({ network: { proxies: { office: { url: 'http://{{env: PROXY}}' } }, strict: '{{x}}' } });
  // A whole map, or a list, is no one value.
  assert.throws(
    () => checkSettings({ visibility: '{{x}}' }, 'a test'),
    /"visibility" in a test is \{ opacity/,
  );
  assert.throws(() => checkSettings({ blanks: '{{x}}' }, 'a test'), /"blanks" in a test is a list of texts/);
  // What reads as text but is no reference is text.
  assert.throws(
    () => checkSettings({ waitTime: '{{ slow }}' }, 'a test'),
    /"waitTime" in a test is a number of ms/,
  );
  assert.throws(
    () => checkSettings({ profile: '{{app}}' }, 'a test'),
    /"profile" in a test takes no reference: it decides/,
  );
  assert.throws(
    () => checkSettings({ pin: '{{x}}' }, 'a test'),
    /"pin" in a test takes no reference: it names settings/,
  );
  assert.throws(
    () => checkSettings({ health: { api: { url: 'https://{{env: HOST}}' } } }, 'the root'),
    /"health.api.url" in the root takes no reference: the whole run has one value/,
  );
  // A definition, and a sentence with references of its own, stay as they are written.
  takes({ health: { mine: { step: 'click the "{{x}}" Button' } } });
  takes({ signals: { raw: { on: { text: ['"{{name}}"'] } } } });
  takes({ grammar: { words: [{ key: 'archived', kind: 'state', about: 'As {{x}} says.' }] } });
  // Where a value is given from outside already, no setting takes one.
  assert.throws(
    () => checkSettings({ waitTime: '{{slow}}' }, 'PLAYBLOCKS_WAIT_TIME', { refused: 'write it' }),
    /takes no reference: write it/,
  );
});

test('the types take a reference where the setting does, and no other text', () => {
  const taken: SettingsPatch[] = [
    { waitTime: '{{slow}}', level: '{{shop.level}}', canvasText: '{{on}}' },
    { level: { softFailure: '{{x}}' }, focus: { normal: '{{x}}' }, network: { strict: '{{x}}' } },
    { timeline: { logDepth: '{{x}}' }, whenever: { screenshot: '{{x}}' } },
    // @ts-expect-error a text is no number of ms
    { waitTime: 'slow' },
    // @ts-expect-error nor a level
    { level: 'pgae' },
    // @ts-expect-error a run-wide setting takes no reference
    { localDashboard: '{{x}}' },
  ];
  assert.equal(taken.length, 6);
});

test('a setting read by a reference: a part by its path, and what no step reads is refused', () => {
  const s = joinSettings(SETTINGS_DEFAULTS, { level: { softFailure: 'page' }, waitTime: 5 });
  assert.deepEqual(valueAt(s, 'level'), s.level, 'whole: the reference reads the part its word stands for');
  assert.equal(valueAt(s, 'level.softFailure'), 'page');
  assert.equal(valueAt(s, 'visibility.opacity'), 0.05);
  assert.equal(valueAt(s, 'waitTime'), 5);
  assert.equal(valueAt(SETTINGS_DEFAULTS, 'waitTime'), undefined);
  assert.throws(
    () => valueAt(s, 'timeline'),
    /"timeline" is not read by a step: it changes only what is kept/,
  );
  assert.throws(
    () => valueAt(s, 'waitTme'),
    (e: { message: string; candidates?: string[] }) =>
      /unknown setting "waitTme"; did you mean "waitTime"\?$/.test(e.message) &&
      !!e.candidates?.includes('waitTime'),
  );
  assert.throws(
    () => valueAt(s, 'level.step'),
    (e: { candidates?: string[] }) => !!e.candidates?.includes('level.steps'),
  );
});

test('what a line gives a setting is read as the kind it takes, and an entry a block only switches off is switched off', () => {
  const given = (key: string, v: unknown) => settingFrom(key, v, String(v), 'this line');
  assert.deepEqual(given('waitTime', '10 seconds'), { waitTime: 10_000 });
  assert.deepEqual(given('waitTime', 1200), { waitTime: 1200 });
  assert.deepEqual(given('level', ' page '), { level: 'page' });
  assert.deepEqual(given('level.softFailure', 'page'), { level: { softFailure: 'page' } });
  assert.deepEqual(given('reveal.expand', 'true'), { reveal: { expand: true } });
  assert.deepEqual(given('heapValve', '0.5'), { heapValve: 0.5 });
  assert.deepEqual(given('heapValve', 'off'), { heapValve: 'off' });
  assert.deepEqual(given('signals.page-not-found', 'off'), { signals: { 'page-not-found': 'off' } });
  assert.throws(() => given('signals.page-not-found', 'on'), /is off; it is given "on"$/);
  assert.throws(
    () => given('level', 'pgae'),
    /"level" in this line is outside, isolated, page or anything; it is given "pgae"$/,
  );
  assert.throws(
    () => settingFrom('waitTime', 'soon', '{{x}}', 'line 3'),
    /a number of ms; \{\{x\}\} gave "soon"$/,
  );
  assert.throws(() => given('waitTme', 5), /did you mean "waitTime"/);
});
