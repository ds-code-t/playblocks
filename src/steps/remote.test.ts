import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import { getWorkerScope, readRunStore, resetTree, saveToRun, saveValue, withScope } from '../data/index.ts';
import { resolve } from '../template/index.ts';
import { parseLegacy, writeLegacySentence } from './grammar.ts';
import { checkSettings, settingsWithSources } from './settings.ts';
import { partNeeds, scanProject, scanSource } from './desktopscan.ts';

test('the remote machine settings: machines, runOn, desktop, desktopLease, priority, exclusive, bench', () => {
  const ok = checkSettings(
    {
      machines: { 'vdi-07': { address: '10.20.0.7', port: 4460, tags: ['edge'], min: 2 }, old: 'off' },
      runOn: 'Windows 11 with Edge',
      desktop: true,
      desktopLease: { expires: 1_800_000, maxWait: 60_000, mode: 'force' },
      priority: 5,
      exclusive: false,
      bench: { after: 4 },
    },
    'a test',
  );
  assert.equal(ok.priority, 5);
  assert.throws(() => checkSettings({ machines: { x: { adress: 'a' } } }, 't'), /"adress" is unknown/);
  assert.throws(() => checkSettings({ desktopLease: { mode: 'grab' } }, 't'), /auto, force or ignore/);
  assert.throws(() => checkSettings({ priority: 'high' }, 't'), /is a number/);
  assert.throws(() => checkSettings({ bench: { after: 'x' } }, 't'), /bench\.after/);
  assert.throws(() => checkSettings({ runOn: 3 }, 't'), /machine's name or a requirement/);
  assert.throws(() => checkSettings({ machines: { x: { port: 'a' } } }, 't'), /port is a number/);
  // Inherited the usual way: a block changes one part of the lease, keeps the rest.
  const all = settingsWithSources(getWorkerScope());
  assert.ok(all, 'settings with sources read');
});

test('an ordered linked map: one entry per writer, the newest last, read as the last, all, or by key', () => {
  withScope('test', 'linked', () => {
    const s = getWorkerScope().child('test', 'own');
    const mark = { linked: true };
    saveValue(s, 'seen', 'first by a', { mark, as: 'a' });
    saveValue(s, 'seen', 'by b', { mark, as: 'b' });
    saveValue(s, 'seen', 'again by a', { mark, as: 'a' });
    assert.deepEqual(s.history.get('seen'), ['by b', 'again by a']);
    assert.deepEqual(s.linked.get('seen'), ['b', 'a']);
    assert.equal(s.values.get('seen'), 'again by a');
    // keep N rolls the oldest entry out.
    saveValue(s, 'few', 1, { mark: { linked: true, keep: 2 }, as: 'x' });
    saveValue(s, 'few', 2, { as: 'y' });
    saveValue(s, 'few', 3, { as: 'z' });
    assert.deepEqual(s.linked.get('few'), ['y', 'z']);
  });
});

test('the run map keeps linked maps too, and templates read them by key', (t) => {
  const dir = tempDir(t, 'pb-linked-');
  const before = process.env.PLAYBLOCKS_RESULTS_DIR;
  process.env.PLAYBLOCKS_RESULTS_DIR = dir;
  t.after(() => {
    if (before === undefined) delete process.env.PLAYBLOCKS_RESULTS_DIR;
    else process.env.PLAYBLOCKS_RESULTS_DIR = before;
  });
  saveToRun('owners', 'alice', { mark: { linked: true }, as: 'login test' });
  saveToRun('owners', 'bob', { as: 'checkout test' });
  assert.deepEqual(readRunStore().linked?.owners, ['login test', 'checkout test']);
  assert.equal(resolve('{{owners}}'), 'bob');
  assert.deepEqual(resolve('{{$all(owners)}}'), ['alice', 'bob']);
  assert.equal(resolve('{{$linked(owners, "login test")}}'), 'alice');
  assert.deepEqual(resolve('{{$linked(owners)}}'), { 'login test': 'alice', 'checkout test': 'bob' });
});

test('"save ... as a linked map under ..." reads and writes back', () => {
  const s = 'save "{{x}}" as a linked map "seen" under "login"';
  const a = parseLegacy(s).actions[0];
  assert.equal(a.saveHow?.linked, true);
  assert.equal(a.saveHow?.as, 'login');
  assert.equal(
    writeLegacySentence(parseLegacy(s).actions),
    'save "{{x}}" as "seen" as a linked map under "login"',
  );
  assert.equal(parseLegacy('save "{{x}}" as "seen" as a linked map').actions[0].saveHow?.linked, true);
});

test('the desktop scan: direct steps, flows called by name or variable, and what it cannot follow', (t) => {
  const s = scanSource(
    [
      "export const open = flow('Open calc', async () => { await pb('open the \"Calculator\" App'); });",
      "const plain = flow('Plain', async () => { await pb('click the \"Ok\" Button'); });",
      "test('by variable', async () => { await open(); });",
      "test('plain', async () => { await plain(); await pb('in the Root Context, click the \"Start\" Button'); });",
      "test.describe('group', () => {});",
      "test('nothing', async () => { await pb('click the \"Ok\" Button'); });",
    ].join('\n'),
  );
  assert.deepEqual(
    s.tests.map((x) => x.title),
    ['by variable', 'plain', 'nothing'],
  );
  const dir = tempDir(t, 'pb-scan-');
  mkdirSync(join(dir, 'tests'));
  writeFileSync(join(dir, 'tests', 'x.spec.ts'), "test('t', async () => { await pb('run \"Nowhere\"'); });");
  const scan = scanProject(dir);
  for (const [name, part] of [
    ['Open calc', true],
    ['Plain', false],
  ] as const)
    assert.equal(
      partNeeds(
        { ...scan, byName: new Map([[name.toLowerCase(), s.flows.find((f) => f.name === name)!.part]]) },
        s.flows.find((f) => f.name === name)!.part,
      ).needs,
      part,
    );
  const only = [...scan.files.values()][0].tests[0];
  assert.match(partNeeds(scan, only.part).may[0], /run "Nowhere" \(not found by the scan\)/);
});

test('$INITIATOR has the machine shape, and $SYSTEM is its alias with a note', () => {
  const i = resolve('{{$INITIATOR}}') as Record<string, unknown>;
  for (const k of ['name', 'os', 'ip', 'screens', 'scaling', 'session', 'host', 'run']) assert.ok(k in i, k);
  assert.equal(resolve('{{$SYSTEM.name}}'), i.name);
  resetTree();
});
