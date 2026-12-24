// A setting named in a line (`the "waitTime" setting`): read as any value is, and set or cleared by a line,
// each refused as the line is read where the setting does not take it.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Driver } from '../driver/index.ts';
import { data, Scope } from '../data/index.ts';
import {
  refusal,
  refused,
  SETTINGS_DEFAULTS,
  settingsWithSources,
  unreadOnSession,
} from '../settings/index.ts';
import { parseSentence } from './grammar.ts';
import { driverHost, runOnDriver } from './ondriver.ts';

const first = (line: string) => parseSentence(line).actions[0]!;
const no = (line: string, why: RegExp) =>
  assert.throws(
    () => parseSentence(line),
    (e: { message: string; possibleCause?: string }) => why.test(`${e.message} ${e.possibleCause ?? ''}`),
    line,
  );

test('the noun and the reference read one value, for every setting a step reads', () => {
  const read = Object.keys(SETTINGS_DEFAULTS).filter((k) => !refused('read').includes(k));
  assert.ok(read.length > 30);
  for (const key of [...read.filter((k) => !['hooks', 'triggers'].includes(k)), 'waitTime', 'reveal.expand'])
    assert.equal(first(`save the "${key}" setting as "x"`).value, `{{settings: ${key}}}`);
  assert.equal(first(`log the Step's "waitTime" setting`).value, '{{settings: waitTime}}');
  no('ensure the "timeline" setting is "dense"', /no step reads this setting.*a test never depends on it/);
  no(`log the "Pay" Step's "waitTime" setting`, /only the step the line is in/);
});

test("a line sets and clears a setting by its name; the Browser's settings are the browser's", () => {
  assert.deepEqual(
    [first('set the "waitTime" setting to 10 seconds')].map((a) => [a.word, a.setting, a.value]),
    [['set', 'waitTime', '10 seconds']],
  );
  assert.equal(first('clear the "level" setting').setting, 'level');
  assert.equal(first('set the "waitTime" setting to it').value, '{{it}}');
  const browser = first(`set the Browser's "Screen size" setting to "390, 844"`);
  assert.deepEqual([browser.setting, browser.browserOp, browser.prop], [undefined, 'set', 'Screen size']);
  no(`clear the Browser's "Screen size" setting`, /a step may set the Browser's setting, not clear it/);
});

test('what no line may set, and a value a setting does not take, are refused as the line is read', () => {
  no('set the "runOn" setting to "lab1"', /a line does not set this setting.*set it on the block that opens/);
  no('clear the "audit" setting', /use the settings block/);
  no('set the "reveal" setting to "true"', /set one part of it \(reveal\.scroll/);
  no('set the "waitTme" setting to 5', /unknown setting "waitTme"; did you mean "waitTime"\?/);
  no('set the "level" setting to "pgae"', /"level" in this line is outside, isolated, page or anything/);
  no('set the "level" setting to 10 seconds', /it is given "10 seconds"/);
  no('set the "{{x}}" setting to 5', /named as it is written/);
  no('set the "waitTime" setting and the "level" setting to 5', /one setting is set at a time/);
  no('set "level" setting to "page"', /set the "level" setting to "page"/);
  no('set the "level" setting to "page": click the "A" Button', /"click" cannot stand here/);
  // A reference is asked when the line runs.
  assert.equal(first('set the "level" setting to {{how}}').value, '{{how}}');
});

/** Lines on one session, which needs no page for a setting. */
async function onSession(lines: string[]): Promise<string[]> {
  const host = driverHost({ kind: 'browser' } as Driver);
  const scope = new Scope('test', 's1');
  const done: string[] = [];
  for (const line of lines) done.push(...(await runOnDriver(host, line, { scope })).done);
  return done;
}

test('on a session a setting holds for the lines after it, and the reply says what changed', async () => {
  assert.deepEqual(
    await onSession([
      'set the "waitTime" setting to 10 seconds',
      'ensure the "waitTime" setting is at least 3 seconds, then ensure the "waitTime" setting equals 10000',
      'save 7 seconds as "pause"',
      'set the "waitTime" setting to {{pause}}, then save it as "now"',
      'ensure {{now}} is 7000',
      'clear the "waitTime" setting',
      'clear the "waitTime" setting',
    ]),
    [
      'set: waitTime unset → 10000, to the end of the session',
      'ensure',
      'ensure',
      'save',
      'set: waitTime 10000 (from a line of the session) → 7000, to the end of the session',
      'save',
      'ensure',
      'clear: waitTime 7000 (from a line of the session) → unset, as the blocks have it',
      'clear: waitTime stays unset: no line set it here',
    ],
  );
});

test('a reference that finds nothing stops the line, whatever `unresolved` says, and the setting stays', async () => {
  await assert.rejects(
    onSession(['set the "unresolved" setting to "off"', 'set the "waitTime" setting to {{nothing}}']),
    /setting "waitTime": \{\{nothing\}\} finds nothing/,
  );
  await assert.rejects(
    onSession(['save "soon" as "x"', 'set the "waitTime" setting to {{x}}']),
    /"waitTime" in a line of the session is a number of ms; \{\{x\}\} gave "soon"/,
  );
  assert.equal(settingsWithSources(data.scope).settings.waitTime, undefined);
});

test('each setting a line may set is read by the lines of a session, or its row says why not', async () => {
  const may = Object.keys({ ...SETTINGS_DEFAULTS, waitTime: 0, dateOrder: 0, decimalMark: 0 }).filter(
    (key) => {
      const no = refusal(key, 'line');
      return !['hooks', 'triggers'].includes(key) && (!no || /^it (is a map|holds one)/.test(no));
    },
  );
  // A new setting is one or the other: read there (`sessionsettings.e2e.ts` runs those that decide how a line
  // goes), or its row says so and the reply with it.
  assert.deepEqual(
    may.filter((key) => !unreadOnSession(key)).sort(),
    (
      'autoScroll builtInProfiles canvasText chainedPause checkGap comparison conditionLook currencySigns dateOrder ' +
      'decimalMark dialogWait emptyEvery focus heapValve identity level maskShortValues namedFallback names phrasePause ' +
      'reveal serviceValues timeline unresolved user visibility waitTime'
    ).split(' '),
  );
  assert.deepEqual(
    [
      'level',
      'level.softFailure',
      'timeline',
      'timeline.bell',
      'visual.score',
      'network',
      'signals.x',
      'whenever.loop limit',
      'whenever.screenshot',
    ].map((key) => !!unreadOnSession(key)),
    [false, true, false, true, true, true, true, false, true],
  );
  assert.deepEqual(await onSession(['set the "stepPause" setting to 5']), [
    'set: stepPause 0 → 5, to the end of the session; no line of a session reads it: its lines come one call at a time',
  ]);
});

test('a comparison or a recipe nobody has is refused by the line that names it, and get gives what it reads', async () => {
  await assert.rejects(
    onSession(['set the "comparison" setting to "losely"']),
    /no comparison is called "losely"; did you mean "loosely"\?/,
  );
  await assert.rejects(
    onSession(['set the "composite" setting to "stepp"']),
    /no composite recipe "stepp": light/,
  );
  assert.deepEqual(await onSession(['get the "dialogWait" setting', 'get "a b"']), ['get: 3000', 'get: a b']);
});
