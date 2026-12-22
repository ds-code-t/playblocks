import assert from 'node:assert/strict';
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { getTestScope, Scope, withScope } from '../data/index.ts';
import { MASTER_FILE, masterPath, readMaster } from './master.ts';
import {
  envLayer,
  LAUNCH_ENV,
  launchRows,
  masterSettings,
  profile,
  reachOf,
  rowsInForce,
  settingsWithSources,
  writeMasterSettings,
} from './settings.ts';
import { checkSettings, SETTINGS_DEFAULTS, settingEnvName, timelineOf } from './table.ts';
import { tempDir } from '../../scripts/testkit.ts';

/** Run fn in a temporary project folder (the master block is read from the folder). */
function inProject(t: Parameters<typeof tempDir>[0], fn: (dir: string) => void): void {
  const dir = tempDir(t, 'pb-settings-');
  const cwd = process.cwd();
  process.chdir(dir);
  try {
    fn(dir);
  } finally {
    process.chdir(cwd);
  }
}

test('settings cascade: defaults, the master block, then each scope; the nearest wins and says where it came from', (t) => {
  inProject(t, () => {
    writeMasterSettings({ phrasePause: 120, focus: { normal: 'any' } });
    assert.equal(masterSettings().phrasePause, 120);
    withScope('test', 't', () => {
      profile({ whenever: { screenshot: 'off' } });
      withScope('step', 'inner', () => {
        profile({ whenever: { screenshot: 'on' }, stepPause: 10 });
        const { settings: s, sources } = settingsWithSources();
        assert.deepEqual(s.whenever, { screenshot: 'on' });
        assert.equal(sources.whenever, 'step "inner"');
        assert.equal(s.focus.normal, 'any');
        assert.equal(sources['focus.normal'], 'master');
        assert.equal(s.focus.chained, SETTINGS_DEFAULTS.focus.chained);
        assert.equal(s.phrasePause, 120);
        assert.equal(sources.phrasePause, 'master');
      });
      // Whatever a row joins part by part says where each part came from.
      withScope('step', 'lease', () => {
        profile({ desktopLease: { mode: 'force' } });
        const { sources } = settingsWithSources();
        assert.equal(sources['desktopLease.mode'], 'step "lease"');
        assert.equal(sources['desktopLease.expires'], 'default');
        assert.equal(sources.desktopLease, 'step "lease"', 'the whole: the last that set any of it');
      });
      assert.deepEqual(settingsWithSources().settings.whenever, { screenshot: 'off' });
    });
  });
});

test('the master block is the root profile, profiles/default/profile.ts: plain values in its header, written back keeping its body, its comments and how the profile is made', (t) => {
  inProject(t, (dir) => {
    assert.equal(MASTER_FILE, 'profiles/default/profile.ts');
    assert.deepEqual(readMaster(dir), { header: {}, body: false });
    writeMasterSettings({ phrasePause: 80, whenever: { screenshot: 'off' } });
    const first = readFileSync(masterPath(dir), 'utf8');
    assert.match(first, /import \{ profile \} from 'playblocks';/);
    assert.match(first, /export default profile\(\{\n {2}phrasePause: 80,/);
    // A body and a comment of the person's own stay when the panel writes the header again.
    writeFileSync(
      masterPath(dir),
      first
        .replace('export default', '// mine\nexport default')
        .replace(
          /\}\);\n$/,
          "}, async ({ system }) => {\n  if (system.os === 'windows') profile({ phrasePause: 5 });\n});\n",
        ),
    );
    writeMasterSettings({ phrasePause: 90 });
    const again = readFileSync(masterPath(dir), 'utf8');
    assert.match(again, /\/\/ mine/);
    assert.match(again, /if \(system\.os === 'windows'\)/);
    assert.deepEqual(readMaster(dir).header, { phrasePause: 90 });
    assert.equal(readMaster(dir).body, true);
    // How the profile is made stays when the settings are written; it is not a setting.
    writeFileSync(
      masterPath(dir),
      again.replace('phrasePause: 90', "includes: ['builtin:pega'],\n  phrasePause: 90"),
    );
    writeMasterSettings({ phrasePause: 70 });
    assert.deepEqual(readMaster(dir).header, { includes: ['builtin:pega'], phrasePause: 70 });
    assert.deepEqual(masterSettings(), { phrasePause: 70 });
    // Only plain values in the header; worked-out values belong in the body.
    writeFileSync(
      masterPath(dir),
      "import { profile } from 'playblocks';\nexport default profile({ phrasePause: 2 * 50 });\n",
    );
    assert.throws(() => masterSettings(), /plain values only/);
    writeFileSync(
      masterPath(dir),
      "import { profile } from 'playblocks';\nexport default profile({ phrasePaus: 1 });\n",
    );
    assert.throws(() => masterSettings(), /unknown setting "phrasePaus"/);
  });
  // With a body it is the root profile's file: it sets nothing where it is made.
  withScope('test', 'file', () => {
    assert.deepEqual(profile({ stepPause: 1 }, () => {}).header, { stepPause: 1 });
    assert.equal(settingsWithSources().settings.stepPause, SETTINGS_DEFAULTS.stepPause);
  });
});

test("a block's own profile: an unnamed one is a map of settings, a named one is switched on by its name", () => {
  withScope('test', 'own', () => {
    profile({ stepPause: 7 });
    assert.equal(settingsWithSources().settings.stepPause, 7);
    profile('Pega');
    assert.equal(settingsWithSources().settings.profile, 'Pega');
    assert.equal(settingsWithSources().sources.profile, 'test "own"');
    assert.throws(() => profile({ profile: 'Pega' }), /switched on by its name: profile\('Pega'\)/);
    assert.throws(() => profile({ includes: ['Pega'] }), /says how a named profile is made/);
  });
});

test("a named profile's settings come in where it is switched on, each level once, under the block's own; run-wide settings are the root profile's and the launch block's", (t) => {
  inProject(t, (dir) => {
    mkdirSync(join(dir, 'profiles', 'Pega', 'Claims'), { recursive: true });
    writeFileSync(
      join(dir, 'profiles', 'Pega', 'profile.ts'),
      "export default profile({ includes: ['builtin:pega'], stepPause: 30, dialogWait: 900 });\n",
    );
    writeFileSync(
      join(dir, 'profiles', 'Pega', 'Claims', 'profile.ts'),
      'export default profile({ stepPause: 40 });\n',
    );
    writeMasterSettings({ stepPause: 10, publish: 'folder:shared' });
    withScope('test', 'named', () => {
      assert.equal(settingsWithSources().settings.stepPause, 10);
      profile('Pega');
      const a = settingsWithSources();
      assert.deepEqual([a.settings.stepPause, a.settings.dialogWait], [30, 900]);
      assert.equal(a.sources.stepPause, 'profile Pega');
      withScope('step', 'inner', () => {
        profile({ dialogWait: 100 });
        profile('Pega/Claims');
        const b = settingsWithSources();
        // Claims comes in at this step; Pega, already in, is not brought in again over the step's own.
        assert.deepEqual([b.settings.stepPause, b.settings.dialogWait], [40, 100]);
      });
      // Run-wide: refused on a block, allowed on the root profile.
      assert.throws(() => profile({ publish: 'folder:x' }), /publish is run-wide/);
      assert.equal(a.settings.publish, 'folder:shared');
    });
    writeFileSync(join(dir, 'profiles', 'Pega', 'profile.ts'), 'export default profile({ machines: {} });\n');
    withScope('test', 'bad', () => {
      profile('Pega');
      assert.throws(() => settingsWithSources(), /profiles\/Pega\/profile\.ts: machines is run-wide/);
    });
  });
});

test('the launch block: master, then PLAYBLOCKS_ variables, then the Workbench; a step beats them all', (t) => {
  inProject(t, () => {
    writeMasterSettings({ dialogWait: 4000, stepPause: 5, timeline: { diagnosis: 'light' } });
    assert.equal(settingEnvName('dialogWait'), 'PLAYBLOCKS_DIALOG_WAIT');
    assert.equal(settingEnvName('focus.normal'), 'PLAYBLOCKS_FOCUS_NORMAL');
    const keep = { ...process.env };
    try {
      process.env.PLAYBLOCKS_DIALOG_WAIT = '6000';
      process.env.PLAYBLOCKS_TIMELINE_DIAGNOSIS = 'full';
      process.env.PLAYBLOCKS_FOCUS_NORMAL = 'never';
      process.env[LAUNCH_ENV] = JSON.stringify({ dialogWait: 7000 });
      const { settings: s, sources } = settingsWithSources(new Scope('worker', 'w'));
      assert.equal(s.dialogWait, 7000);
      assert.equal(sources.dialogWait, 'Workbench');
      assert.equal(timelineOf(s).diagnosis, 'full');
      assert.equal(sources['timeline.diagnosis'], 'environment (PLAYBLOCKS_TIMELINE_DIAGNOSIS)');
      assert.equal(s.focus.normal, 'never');
      assert.equal(s.stepPause, 5);
      assert.equal(sources.stepPause, 'master');
      const row = launchRows().find((r) => r.key === 'dialogWait')!;
      assert.deepEqual(
        row.layers.map((l) => [l.layer, l.value]),
        [
          ['default', 3000],
          ['master', 4000],
          ['environment', 6000],
          ['Workbench', 7000],
        ],
      );
      assert.equal(row.from, 'Workbench');
      withScope('test', 'pinned', () => {
        profile({ dialogWait: 100 });
        assert.equal(settingsWithSources().settings.dialogWait, 100);
      });
      process.env.PLAYBLOCKS_STEP_PAUSE = 'slow';
      assert.throws(() => envLayer(), /PLAYBLOCKS_STEP_PAUSE/);
    } finally {
      for (const k of Object.keys(process.env)) if (!(k in keep)) delete process.env[k];
      Object.assign(process.env, keep);
    }
  });
});

test("whenever rows are switched by name: PlayBlocks' defaults on or off, a default that is off by default switched on", () => {
  const d = SETTINGS_DEFAULTS.hooks;
  assert.ok(d.afterPhrase?.screenshot && d.beforePhrase?.['keep page']);
  const names = (h: ReturnType<typeof rowsInForce>['hooks']) =>
    Object.values(h)
      .flatMap((m) => Object.keys(m ?? {}))
      .sort();
  withScope('test', 'rows', () => {
    assert.deepEqual(names(rowsInForce(settingsWithSources().settings).hooks), ['keep page', 'screenshot']);
    assert.deepEqual(Object.keys(rowsInForce(settingsWithSources().settings).triggers), ['loop limit']);
    profile({ whenever: { 'accessibility snapshot': 'on', 'keep page': 'off', 'loop limit': 'off' } });
    const r = rowsInForce(settingsWithSources().settings);
    assert.deepEqual(names(r.hooks), ['accessibility snapshot', 'screenshot']);
    assert.deepEqual(Object.keys(r.triggers), []);
    withScope('step', 'a', () => {
      profile({ whenever: { 'keep page': 'on' } });
      assert.deepEqual(names(rowsInForce(settingsWithSources().settings).hooks), [
        'accessibility snapshot',
        'keep page',
        'screenshot',
      ]);
    });
  });
});

test('dialogWait is an ordinary setting: 3 s by default, set on a scope, a number of ms', () => {
  assert.equal(SETTINGS_DEFAULTS.dialogWait, 3000);
  withScope('test', 'slow app', () => {
    profile({ dialogWait: 8000 });
    const { settings: s, sources } = settingsWithSources();
    assert.equal(s.dialogWait, 8000);
    assert.equal(sources.dialogWait, 'test "slow app"');
    assert.throws(() => profile({ dialogWait: 'long' as never }), /"dialogWait" in a step is a number of ms/);
  });
});

test('a flow with "bring my settings" takes its caller\'s settings; its values stay sealed', async () => {
  const { flow } = await import('../data/index.ts');
  let seen: { pause?: number; caller?: unknown } = {};
  const f = flow('Peek settings', async () => {
    const { data } = await import('../data/index.ts');
    seen = { pause: settingsWithSources().settings.stepPause, caller: data.get('callerOnly') };
  });
  await withScope('test', 'caller', async () => {
    profile({ stepPause: 77 });
    const { data } = await import('../data/index.ts');
    data.set('callerOnly', 'x');
    await f({});
    assert.equal(seen.pause, 77);
    assert.equal(seen.caller, undefined);
    await f({}, undefined, { bringSettings: false });
    assert.equal(seen.pause, SETTINGS_DEFAULTS.stepPause);
    await f({}, undefined, { asIfNested: true });
    assert.equal(seen.pause, 77);
    assert.equal(seen.caller, 'x');
  });
  void getTestScope;
});

test('masking settings: maskScreenshots on by default; maskShortValues masks short values where it is set', async () => {
  const { addSecret, maskText } = await import('../template/index.ts');
  assert.equal(SETTINGS_DEFAULTS.maskScreenshots, true);
  assert.equal(SETTINGS_DEFAULTS.maskShortValues, false);
  addSecret('k9');
  withScope('test', 'short', () => {
    assert.equal(maskText('pin k9'), 'pin k9');
    withScope('step', 'strict', () => {
      profile({ maskShortValues: true, maskScreenshots: false });
      assert.equal(maskText('pin k9'), 'pin ******');
      assert.equal(settingsWithSources().settings.maskScreenshots, false);
    });
    assert.throws(() => profile({ maskScreenshots: 'yes' as never }), /true or false/);
  });
});

test('a mistyped PLAYBLOCKS_ variable is named, with the closest known one', async () => {
  const { unknownEnv } = await import('./settings.ts');
  assert.deepEqual(
    unknownEnv({
      PLAYBLOCKS_PHRASE_PAUS: '1',
      PLAYBLOCKS_DIALOG_WAIT: '5000',
      PLAYBLOCKS_LOCK_DIR: '/x',
      PLAYBLOCKS_SECRET_API_KEY: 'k',
      PLAYBLOCKS_WHATEVER_ELSE: '1',
    }),
    [
      { name: 'PLAYBLOCKS_PHRASE_PAUS', didYouMean: 'PLAYBLOCKS_PHRASE_PAUSE' },
      { name: 'PLAYBLOCKS_WHATEVER_ELSE' },
    ],
  );
});

test('every PLAYBLOCKS_ variable the program names is known, and every one listed is named somewhere', async () => {
  const { otherVariables, unknownEnv } = await import('./settings.ts');
  const src = join(import.meta.dirname, '..');
  const read = new Set<string>();
  const anywhere = new Set<string>();
  for (const file of readdirSync(src, { recursive: true, encoding: 'utf8' })) {
    if (!/\.(ts|js|cs)$/.test(file) || /vendor|settings(\.test)?\.ts$/.test(file)) continue;
    // The code of a warning is no variable (`code: 'PLAYBLOCKS_PUBLIC'`), nor is a family of them (`…_*`).
    const names = readFileSync(join(src, file), 'utf8').matchAll(
      /(code: ')?\b(PLAYBLOCKS_[A-Z0-9_]*[A-Z0-9])\b(?!_)/g,
    );
    for (const m of names) {
      if (m[1]) continue;
      anywhere.add(m[2]!);
      if (!/\.(test|e2e)\.ts$/.test(file)) read.add(m[2]!);
    }
  }
  assert.ok(read.size > 60, String(read.size));
  assert.deepEqual(unknownEnv(Object.fromEntries([...read].map((n) => [n, '1']))), []);
  assert.deepEqual(
    otherVariables().filter((n) => !anywhere.has(n)),
    [],
  );
});

test('intrusiveness and network: groups inherited one part at a time; the level in force says where it was set', (t) => {
  inProject(t, () => {
    writeMasterSettings({
      network: { proxies: { qa: { url: 'http://qa:3128' } }, proxy: 'qa' },
      intrusiveness: { softFailure: 'isolated' },
    });
    withScope('test', 't', () => {
      assert.deepEqual(reachOf('hardFailure'), { level: 'anything', part: 'hardFailure', from: 'default' });
      assert.deepEqual(reachOf('softFailure'), { level: 'isolated', part: 'softFailure', from: 'master' });
      assert.equal(reachOf('steps').level, 'isolated');
      // A block names a certificate entry: the master's proxy entry is still the one in force.
      profile({ network: { certificates: { corp: { file: 'corp.pem' } }, certificate: 'corp' } });
      const s = settingsWithSources().settings;
      assert.equal(s.network.proxy, 'qa');
      assert.deepEqual(Object.keys(s.network.proxies).sort(), ['environment', 'qa', 'system']);
      assert.equal(s.network.certificate, 'corp');
      withScope('step', 'production', () => {
        profile({ intrusiveness: { steps: 'outside' } });
        assert.deepEqual(reachOf('steps'), { level: 'outside', part: 'steps', from: 'step "production"' });
        assert.equal(settingsWithSources().settings.intrusiveness.softFailure, 'isolated');
      });
    });
    assert.throws(
      () => profile({ intrusiveness: { hardFailure: 'live' as 'page' } }),
      /"intrusiveness.hardFailure" in a step is outside, isolated, page or anything/,
    );
    assert.throws(() => profile({ network: { proxy: 3 as unknown as string } }), /network\.proxy.*is a name/);
    // One part from the environment, for a run on a live site.
    const env = envLayer({ PLAYBLOCKS_INTRUSIVENESS_STEPS: 'isolated' });
    assert.deepEqual(env.patch.intrusiveness, { steps: 'isolated' });
  });
});

test('heapValve: the heap safety valve reads its threshold from the settings in force', async () => {
  const { currentScope, heapUse, relieveHeap, resetHeapValve } = await import('../data/index.ts');
  assert.ok(heapUse() > 0 && heapUse() < 1);
  withScope('test', 'valve', () => {
    const scope = currentScope();
    scope.set('big', 'x'.repeat(100_000));
    profile({ heapValve: 'off' });
    resetHeapValve();
    assert.deepEqual(relieveHeap(scope, 0.99), [], 'off: nothing moves');
    assert.throws(() => profile({ heapValve: 2 as never }), /share between 0 and 1/);
  });
});

test('liveReport: a block names the server its events go to; off sends nothing', async () => {
  const { liveTargetNow } = await import('../records/index.ts');
  withScope('test', 'live', () => {
    assert.equal(liveTargetNow(), undefined, 'off by default');
  });
  withScope('test', 'live-on', () => {
    profile({ liveReport: 'https://dashboard.example.com' });
    assert.deepEqual(liveTargetNow(), { url: 'https://dashboard.example.com' });
    assert.throws(() => profile({ liveReport: 'dashboard' as never }), /off, an http\(s\) address/);
  });
});

test("a locale profile's settings come in under the profile that includes it: the master's under the master, a named profile's under its own", (t) => {
  inProject(t, (dir) => {
    mkdirSync(join(dir, 'profiles', 'default'), { recursive: true });
    writeFileSync(masterPath(dir), "export default profile({ includes: ['builtin:uk'] });\n");
    mkdirSync(join(dir, 'profiles', 'Sydney'), { recursive: true });
    writeFileSync(
      join(dir, 'profiles', 'Sydney', 'profile.ts'),
      "export default profile({ includes: ['builtin:au'], decimalMark: ',' });\n",
    );
    withScope('test', 'locale', () => {
      const a = settingsWithSources().settings;
      assert.deepEqual([a.dateOrder, a.decimalMark, a.currencySigns], ['day-first', '.', {}]);
      profile('Sydney');
      const b = settingsWithSources().settings;
      // au's $ is AUD; the profile's own decimal mark beats its locale's.
      assert.deepEqual([b.dateOrder, b.decimalMark, b.currencySigns], ['day-first', ',', { $: 'AUD' }]);
      // A block's own says what a sign stands for over the locale's.
      withScope('step', 'nz', () => {
        profile({ currencySigns: { $: 'NZD' } });
        assert.deepEqual(settingsWithSources().settings.currencySigns, { $: 'NZD' });
      });
    });
  });
});

test('the blanks setting: the writings that mean no value is there, extended by a profile', (t) => {
  inProject(t, () => {
    withScope('test', 'blanks', () => {
      assert.ok(settingsWithSources().settings.blanks.includes('N/A'));
      profile({ blanks: ['', 'N/A', 'n.v.'] });
      assert.deepEqual(settingsWithSources().settings.blanks, ['', 'N/A', 'n.v.']);
      assert.throws(() => profile({ blanks: 'N/A' as never }), /"blanks" .* is a list of texts/);
    });
  });
});

test('timeline: one setting, a word or its parts; each density fills the parts a block leaves unset', (t) => {
  inProject(t, () => {
    const keep = { ...process.env };
    try {
      delete process.env.PLAYBLOCKS_RUN_KIND;
      // Plain runs are onFailure: the failure recording and the deep log, kept when a test fails.
      const plain = timelineOf(settingsWithSources(new Scope('worker', 'w')).settings);
      assert.deepEqual(
        [plain.density, plain.diagnosis, plain.logDepth, plain.keepDeep, plain.bell],
        ['onFailure', 'full', 'deep', 'onFailure', 'light'],
      );
      withScope('test', 'parts', () => {
        profile({ timeline: { logDepth: 'trace' } });
        withScope('step', 'dense here', () => {
          // A word sets the density alone: the part the test set stays.
          profile({ timeline: 'dense' });
          const tl = timelineOf(settingsWithSources().settings);
          assert.deepEqual(
            [tl.density, tl.logDepth, tl.keepDeep, tl.diagnosis],
            // Dense keeps the screen at full size in the failure recording too.
            ['dense', 'trace', 'always', { level: 'full', screen: true }],
          );
        });
        const tl = timelineOf(settingsWithSources().settings);
        assert.deepEqual([tl.density, tl.logDepth, tl.keepDeep], ['onFailure', 'trace', 'onFailure']);
        // A block's light: no failure recording, the normal log.
        withScope('step', 'light here', () => {
          profile({ timeline: 'light' });
          const lt = timelineOf(settingsWithSources().settings);
          assert.deepEqual([lt.density, lt.diagnosis, lt.logDepth], ['light', 'off', 'trace']);
        });
      });
      // A Workbench run of one test is dense, of several light; your own choice (the switch) wins.
      const density = () => timelineOf(settingsWithSources(new Scope('worker', 'w')).settings).density;
      process.env.PLAYBLOCKS_RUN_KIND = 'workbench';
      process.env.PLAYBLOCKS_RUN_TESTS = '1';
      assert.equal(density(), 'dense');
      process.env.PLAYBLOCKS_RUN_TESTS = '12';
      assert.equal(density(), 'light');
      process.env[LAUNCH_ENV] = JSON.stringify({ timeline: 'dense' });
      assert.equal(density(), 'dense');
      process.env.PLAYBLOCKS_RUN_TESTS = '1';
      process.env[LAUNCH_ENV] = JSON.stringify({ timeline: 'light' });
      assert.equal(density(), 'light');
      delete process.env[LAUNCH_ENV];
      delete process.env.PLAYBLOCKS_RUN_KIND;
      delete process.env.PLAYBLOCKS_RUN_TESTS;
      // A density and one of its parts from the environment join.
      process.env.PLAYBLOCKS_TIMELINE = 'onFailure';
      process.env.PLAYBLOCKS_TIMELINE_BELL = 'heavy';
      const env = timelineOf(settingsWithSources(new Scope('worker', 'w')).settings);
      assert.deepEqual([env.density, env.bell, env.diagnosis], ['onFailure', 'heavy', 'full']);
      assert.throws(() => checkSettings({ timeline: 'heavy' }, 'a test'), /light, onFailure or dense/);
    } finally {
      for (const k of Object.keys(process.env)) if (!(k in keep)) delete process.env[k];
      Object.assign(process.env, keep);
    }
  });
});

test('pin: a setting pinned on the launch block holds a whole run, whatever a block below says', (t) => {
  inProject(t, () => {
    const keep = { ...process.env };
    try {
      writeMasterSettings({ stepPause: 5 });
      process.env.PLAYBLOCKS_TIMELINE = 'light';
      process.env.PLAYBLOCKS_PIN = 'timeline';
      withScope('test', 'pinned run', () => {
        profile({ timeline: 'dense', stepPause: 9 });
        const { settings: s, sources } = settingsWithSources();
        assert.equal(timelineOf(s).density, 'light');
        assert.equal(sources.timeline, 'environment (PLAYBLOCKS_TIMELINE)');
        // A setting nobody pinned is set below as ever.
        assert.equal(s.stepPause, 9);
        assert.deepEqual(s.pin, ['timeline']);
      });
      // A block pins for what is inside it; a pin is never taken off below.
      delete process.env.PLAYBLOCKS_PIN;
      withScope('test', 'block pin', () => {
        profile({ stepPause: 20, pin: ['stepPause'] });
        withScope('step', 'inner', () => {
          profile({ stepPause: 1 });
          assert.equal(settingsWithSources().settings.stepPause, 20);
        });
      });
      assert.throws(() => checkSettings({ pin: ['launchName'] }, 'a test'), /no setting a block can pin/);
      assert.throws(() => checkSettings({ pin: 'nothing' }, 'a test'), /no setting a block can pin/);
    } finally {
      for (const k of Object.keys(process.env)) if (!(k in keep)) delete process.env[k];
      Object.assign(process.env, keep);
    }
  });
});

test('the settings are joined once for a block and again when a layer changes: a block, the file, a variable', (t) => {
  inProject(t, () => {
    const now = () => settingsWithSources();
    withScope('test', 't', () => {
      withScope('step', 'inner', () => {
        const first = now();
        for (let i = 0; i < 60; i++) assert.equal(now(), first, 'the same settings, not joined again');
        profile({ phrasePause: 5 });
        const set = now();
        assert.notEqual(set, first);
        assert.equal(set.settings.phrasePause, 5);
        assert.equal(now(), set);
      });
      const outer = now();
      withScope('step', 'beside', () => profile({ phrasePause: 9 }));
      assert.equal(now(), outer, 'a block beside it changes nothing here');
      withScope('step', 'inside', () => {
        const before = now();
        writeMasterSettings({ stepPause: 40 });
        assert.equal(now().settings.stepPause, 40, 'the root profile was written');
        assert.notEqual(now(), before);
        process.env.PLAYBLOCKS_STEP_PAUSE = '70';
        try {
          assert.equal(now().settings.stepPause, 70, 'a variable was set');
        } finally {
          delete process.env.PLAYBLOCKS_STEP_PAUSE;
        }
        assert.equal(now().settings.stepPause, 40, 'and unset');
      });
    });
    assert.throws(() => {
      now().settings.phrasePause = 1;
    }, /read only/);
  });
});
