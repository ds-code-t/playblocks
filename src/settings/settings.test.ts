import assert from 'node:assert/strict';
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import {
  currentScope,
  data,
  defineValue,
  flow,
  getWorkerScope,
  runInScope,
  Scope,
  undefineValue,
  withScope,
} from '../data/index.ts';
import { registerSource, resolve, takeHoles } from '../template/index.ts';
import { MASTER_FILE, masterPath, readMaster } from './master.ts';
import { spelledProfile } from './profilefolder.ts';
import {
  clearByLine,
  currentSettings,
  envLayer,
  holdSettings,
  LAUNCH_ENV,
  launchProfile,
  launchBodies,
  launchRows,
  masterSettings,
  profile,
  reachOf,
  rowsInForce,
  neededSetting,
  onBlockProfile,
  runReachOf,
  runSettings,
  setByLine,
  setSettings,
  settingsByBlocks,
  settingsWithSources,
  startProfile,
  startSettings,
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
    assert.deepEqual(readMaster(dir), { header: {} });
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
      assert.throws(() => profile('Pega'), /profiles\/Pega\/profile\.ts: machines is run-wide/);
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
    assert.throws(
      () => profile({ dialogWait: 'long' as never }),
      /"dialogWait" in the test "slow app" is a number of ms/,
    );
  });
});

test("a flow takes its caller's settings, the groups it is called in included, or its own blocks' alone", async () => {
  const seen = () => settingsWithSources().settings.stepPause;
  const f = flow('Peek settings', async () => [seen(), data.has('near')]);
  await withScope('test', 'caller', async () => {
    profile({ stepPause: 77 });
    await withScope('step', 'a group', async () => {
      profile({ stepPause: 78 });
      data.step.set('near', 'x');
      // Its settings reach the flow; what it holds does not, unless the context is passed.
      assert.deepEqual(await f({}), [78, false]);
      assert.deepEqual(await f({}, { as: 'peek' }), [78, false]);
      assert.deepEqual(await f({}, { isolated: true }), [78, false]);
      assert.deepEqual(await f({}, { context: true }), [78, true]);
      assert.deepEqual(await f({}, { ownSettings: true }), [SETTINGS_DEFAULTS.stepPause, false]);
      assert.deepEqual(await f({}, { ownSettings: true, context: true }), [
        SETTINGS_DEFAULTS.stepPause,
        true,
      ]);
    });
  });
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
    // The rule follows what the block sets, also after it has been asked there.
    profile({ maskShortValues: true });
    assert.equal(maskText('pin k9'), 'pin ******');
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

test('level and network: groups inherited one part at a time; the level in force says where it was set', (t) => {
  inProject(t, () => {
    writeMasterSettings({
      network: { proxies: { qa: { url: 'http://qa:3128' } }, proxy: 'qa' },
      level: { softFailure: 'isolated' },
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
        profile({ level: 'outside' });
        assert.deepEqual(reachOf('steps'), { level: 'outside', part: 'steps', from: 'step "production"' });
        assert.equal(settingsWithSources().settings.level.softFailure, 'isolated');
      });
    });
    assert.throws(
      () => profile({ level: { hardFailure: 'live' as 'page' } }),
      /"level.hardFailure" in a block outside every test is outside, isolated, page or anything/,
    );
    assert.throws(() => profile({ network: { proxy: 3 as unknown as string } }), /network\.proxy.*is a name/);
    // One part from the environment, for a run on a live site.
    const env = envLayer({ PLAYBLOCKS_LEVEL: 'isolated' });
    assert.deepEqual(env.patch.level, 'isolated');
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
    // A block that has been asked already follows what it sets next, at once.
    profile({ liveReport: 'https://dash.example.com' });
    assert.deepEqual(liveTargetNow(), { url: 'https://dash.example.com' });
  });
  withScope('test', 'live-on', () => {
    profile({ liveReport: 'https://dashboard.example.com' });
    assert.deepEqual(liveTargetNow(), { url: 'https://dashboard.example.com' });
    assert.throws(() => profile({ liveReport: 'dashboard' as never }), /off, an http\(s\) address/);
  });
});

test('a named profile is found in any letter case, the folder called just that first', (t) => {
  inProject(t, (dir) => {
    const make = (name: string, header: string): void => {
      mkdirSync(join(dir, 'profiles', ...name.split('/')), { recursive: true });
      writeFileSync(
        join(dir, 'profiles', ...name.split('/'), 'profile.ts'),
        `export default profile(${header});\n`,
      );
    };
    const here = () => settingsWithSources();
    withScope('test', 'spelled', () => {
      profile('shop/TILL');
      assert.equal(here().settings.stepPause, SETTINGS_DEFAULTS.stepPause);
      // One made after its name was asked for is there too.
      make('Shop', '{ stepPause: 30, dialogWait: 900 }');
      make('Shop/Till', '{ stepPause: 40 }');
      assert.deepEqual([here().settings.stepPause, here().settings.dialogWait], [40, 900]);
      assert.equal(here().sources.stepPause, 'profile Shop/Till');
      // A level a block around has given, in whatever case, is given once.
      withScope('step', 'inner', () => {
        profile({ dialogWait: 100 });
        withScope('step', 'innermost', () => {
          profile('SHOP');
          assert.equal(here().settings.dialogWait, 100);
        });
      });
    });
    assert.deepEqual(
      [' shop / till ', 'Shop\\Till', 'none/till', 'DEFAULT'].map((n) => spelledProfile(dir, n)),
      ['Shop/Till', 'Shop/Till', 'none/till', 'DEFAULT'],
    );
    // Two folders that differ in the case alone, where the system tells them apart.
    mkdirSync(join(dir, 'profiles', 'shop'), { recursive: true });
    if (readdirSync(join(dir, 'profiles')).includes('shop'))
      assert.deepEqual(
        ['shop', 'Shop', 'SHOP'].map((n) => spelledProfile(dir, n)),
        ['shop', 'Shop', 'Shop'],
      );
  });
});

test("the launch switches one named profile on: the Workbench's, else the variable's", (t) => {
  inProject(t, (dir) => {
    for (const [name, pause] of [
      ['Shop', 30],
      ['Other', 40],
    ] as const) {
      mkdirSync(join(dir, 'profiles', name), { recursive: true });
      writeFileSync(
        join(dir, 'profiles', name, 'profile.ts'),
        `export default profile({ stepPause: ${pause}${name === 'Other' ? ', dialogWait: 700' : ''} });\n`,
      );
    }
    writeMasterSettings({ stepPause: 10 });
    const was = { env: process.env.PLAYBLOCKS_PROFILE, own: process.env[LAUNCH_ENV] };
    t.after(() => {
      for (const [k, v] of [
        ['PLAYBLOCKS_PROFILE', was.env],
        [LAUNCH_ENV, was.own],
      ] as const)
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
    });
    process.env.PLAYBLOCKS_PROFILE = 'Other';
    assert.equal(launchProfile(), 'Other');
    withScope('test', 'by the variable', () =>
      assert.deepEqual(
        [settingsWithSources().settings.stepPause, settingsWithSources().settings.dialogWait],
        [40, 700],
      ),
    );
    process.env[LAUNCH_ENV] = JSON.stringify({ profile: 'Shop' });
    assert.equal(launchProfile(), 'Shop');
    withScope('test', 'by the Workbench', () => {
      const { settings, sources } = settingsWithSources();
      assert.deepEqual([settings.stepPause, sources.stepPause], [30, 'profile Shop']);
      assert.equal(settings.dialogWait, SETTINGS_DEFAULTS.dialogWait);
    });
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
      assert.deepEqual([a.dateOrder, a.decimalMark, a.currencySigns], ['day-first', '.', { '£': 'GBP' }]);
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
      // It holds on its own block too, from the call that sets it: the value given beside it, or the
      // one from above.
      withScope('test', 'own block', () => {
        profile({ waitTime: 1200, pin: 'waitTime' });
        profile({ waitTime: 300, stepPause: 3 });
        profile({ pin: 'stepPause' });
        profile({ stepPause: 9, pin: 'dialogWait' });
        const { settings: s, sources } = settingsWithSources();
        assert.deepEqual([s.waitTime, s.stepPause], [1200, 3]);
        assert.deepEqual(s.pin, ['waitTime', 'stepPause', 'dialogWait']);
        assert.equal(sources.waitTime, 'test "own block"');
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

/** Files of a project: each path with its text. */
function files(dir: string, all: Record<string, string>): void {
  for (const [path, text] of Object.entries(all)) {
    mkdirSync(join(dir, path, '..'), { recursive: true });
    writeFileSync(join(dir, path), text);
  }
}

test('a value given by a reference is filled once, when its block starts, and read as the kind its setting takes', (t) => {
  inProject(t, (dir) => {
    files(dir, {
      'data/shop.yaml': 'level: page\nslow: 10 seconds\nhost: dash.example.com\nshare: "0.75"\n',
    });
    withScope('test', 'checkout', () => {
      data.set('pause', '250');
      data.set('on', 'true');
      profile({
        waitTime: '{{shop.slow}}',
        phrasePause: '{{pause}}',
        level: '{{shop.level}}',
        canvasText: '{{on}}',
        heapValve: '{{shop.share}}',
        visibility: { opacity: '{{(0.05 * 2)}}' },
        liveReport: 'https://{{shop.host}}/live',
        blanks: ['', '{{shop.host}}'],
        whenever: { screenshot: '{{(on = "true" ? "off" : "on")}}' },
      });
      const { settings: s, sources } = settingsWithSources();
      assert.deepEqual(
        [s.waitTime, s.phrasePause, s.level.steps, s.level.softFailure, s.canvasText, s.heapValve],
        [10_000, 250, 'page', 'outside', true, 0.75],
      );
      assert.deepEqual([s.visibility.opacity, s.visibility.size], [0.1, 1]);
      assert.equal(s.liveReport, 'https://dash.example.com/live');
      assert.deepEqual(s.blanks, ['', 'dash.example.com']);
      assert.deepEqual(s.whenever, { screenshot: 'off' });
      // Where each came from says both the block and what gave it.
      assert.equal(sources.waitTime, 'test "checkout" ({{shop.slow}})');
      assert.equal(reachOf('steps').from, 'test "checkout" ({{shop.level}})');
      assert.equal(sources['visibility.opacity'], 'test "checkout" ({{(0.05 * 2)}})');
      assert.equal(sources.liveReport, 'test "checkout" (https://{{shop.host}}/live)');
      // Filled once: what is saved after changes nothing, until the block is given it again.
      data.set('pause', '9');
      assert.equal(settingsWithSources().settings.phrasePause, 250);
      profile({ phrasePause: 40 });
      assert.equal(settingsWithSources().settings.phrasePause, 40);
      assert.equal(settingsWithSources().sources.phrasePause, 'test "checkout"', 'no reference gives it now');
    });
  });
});

test('a value that does not fit, or a reference that finds nothing, stops the block, naming the setting and what it takes', (t) => {
  inProject(t, (dir) => {
    files(dir, { 'data/shop.yaml': 'level: pgae\nwait: soon\namount: "1,234"\nmany: { a: 1 }\n' });
    withScope('test', 'checkout', () => {
      const says = (p: Parameters<typeof profile>[0], text: string) =>
        assert.throws(
          () => profile(p as string),
          (e: Error) => {
            assert.equal(e.message, text);
            return true;
          },
        );
      says(
        { level: { softFailure: '{{shop.level}}' } },
        'setting "level.softFailure" in the test "checkout" is outside, isolated, page or anything; {{shop.level}} gave "pgae"',
      );
      says(
        { waitTime: '{{shop.wait}}' },
        'setting "waitTime" in the test "checkout" is a number of ms; {{shop.wait}} gave "soon"',
      );
      says(
        { waitTime: '{{(0 - 5)}}' },
        'setting "waitTime" in the test "checkout" is a number of ms; {{(0 - 5)}} gave -5',
      );
      says(
        { visibility: { size: '{{shop.many}}' } },
        'setting "visibility.size" in the test "checkout" is a number of 0 or more; {{shop.many}} gave {"a":1}',
      );
      assert.throws(
        () => profile({ visibility: { size: '{{shop.amount}}' } }),
        (e: { possibleCause?: string }) => /locale/.test(e.possibleCause ?? ''),
        'a number that reads two ways says so',
      );
      // Whatever unresolved says: a block cannot start with a setting it does not know.
      profile({ unresolved: 'off' });
      says({ waitTime: '{{slow}}' }, 'setting "waitTime" in the test "checkout": {{slow}} finds nothing');
      says(
        { liveReport: 'https://{{host}}' },
        'setting "liveReport" in the test "checkout": {{host}} finds nothing',
      );
      assert.equal(settingsWithSources().settings.waitTime, undefined, 'nothing of it was set');
    });
  });
});

test("the root profile's references are filled for each test, in the test's reach; a setting read meanwhile is the one above", async (t) => {
  const dir = tempDir(t, 'pb-settings-');
  const cwd = process.cwd();
  process.chdir(dir);
  try {
    files(dir, {
      'data/shop.yaml': 'slow: 2000\n',
      'profiles/default/profile.ts':
        "export default profile({ includes: ['builtin:uk'], dialogWait: '{{shop.slow}}', stepPause: '{{pause}}', phrasePause: '{{settings: (phrasePause * 2)}}', maskShortValues: true });\n",
      'profiles/Pega/profile.ts': "export default profile({ stepPause: '{{settings: (stepPause + 1)}}' });\n",
    });
    // As the fixture does: a test starts, and its settings are filled then.
    const start = (name: string, pause: number, body: () => void | Promise<void>) =>
      withScope('test', name, async () => {
        data.set('pause', pause);
        await startSettings(currentScope());
        await body();
      });
    await start('one', 5, () => {
      const { settings: s, sources } = settingsWithSources();
      assert.deepEqual([s.dialogWait, s.stepPause, s.phrasePause], [2000, 5, 100]);
      assert.equal(sources.stepPause, 'master ({{pause}})');
      // Once for the test.
      data.set('pause', 70);
      withScope('step', 'inner', () => {
        assert.equal(settingsWithSources().settings.stepPause, 5);
        // A named profile is filled where it is switched on, over what is in force there.
        profile('Pega');
        const inner = settingsWithSources();
        assert.equal(inner.settings.stepPause, 6);
        assert.equal(inner.sources.stepPause, 'profile Pega ({{settings: (stepPause + 1)}})');
      });
    });
    // Another test, a retry included, fills them again.
    await start('two', 8, () => assert.equal(settingsWithSources().settings.stepPause, 8));
    // One that cannot be filled does not start, and says which file.
    await withScope('test', 'three', () =>
      assert.rejects(
        startSettings(currentScope()),
        /^PbError: setting "stepPause" in profiles\/default\/profile\.ts: \{\{pause\}\} finds nothing$/,
      ),
    );
  } finally {
    process.chdir(cwd);
  }
});

test("a reference of the root profile reads what is above that profile, never the launch's variables, which come after it", (t) => {
  inProject(t, (dir) => {
    files(dir, {
      'profiles/default/profile.ts':
        "export default profile({ chainedPause: 4, stepPause: '{{settings: (dialogWait + 1)}}' });\n",
    });
    process.env.PLAYBLOCKS_DIALOG_WAIT = '70';
    try {
      withScope('test', 't', () => {
        const { stepPause, dialogWait } = settingsWithSources().settings;
        assert.deepEqual([stepPause, dialogWait], [SETTINGS_DEFAULTS.dialogWait + 1, 70]);
      });
    } finally {
      delete process.env.PLAYBLOCKS_DIALOG_WAIT;
    }
  });
});

test('a signal, a whenever row or a built-in profile nobody has is refused where it is switched', (t) => {
  inProject(t, (dir) => {
    files(dir, {
      'profiles/default/profile.ts':
        "export default profile({ signals: { 'sold-out': { about: 'x', on: { text: ['Sold out'] } } } });\n",
    });
    withScope('test', 't', () => {
      profile({ signals: { 'page-not-found': 'off', 'sold-out': 'off' }, whenever: { screenshot: 'off' } });
      profile({ whenever: { 'whenever a step ends, log "x"': 'off' }, builtInProfiles: { pega: 'on' } });
      assert.throws(
        () => profile({ signals: { 'page-not-fond': 'off' } }),
        /"signals.page-not-fond" in the test "t": there is no signal "page-not-fond"; did you mean "page-not-found"\?/,
      );
      assert.throws(
        () => line('signals.sold-oot', 'off'),
        /there is no signal "sold-oot"; did you mean "sold-out"\?/,
      );
      assert.throws(
        () => line('whenever.screenshoot', 'off'),
        /no whenever row "screenshoot"; did you mean "screenshot"\?/,
      );
      assert.throws(
        () => profile({ builtInProfiles: { nosuch: 'on' } }),
        /there is no built-in profile "nosuch"/,
      );
      assert.equal(currentSettings().signals['sold-out'], 'off');
    });
  });
});

test('outside every test a reference that finds nothing leaves the value above it, but where that would act wrongly in silence', (t) => {
  inProject(t, (dir) => {
    files(dir, {
      'data/shop.yaml': 'level: isolated\n',
      'profiles/default/profile.ts':
        "export default profile({ dialogWait: '{{pause}}', level: { agents: '{{shop.level}}' }, runOn: '{{machine}}' });\n",
    });
    const said: string[] = [];
    const warn = process.emitWarning;
    process.emitWarning = ((m: string) => void said.push(m)) as typeof process.emitWarning;
    try {
      assert.equal(runSettings(dir).dialogWait, SETTINGS_DEFAULTS.dialogWait);
      assert.deepEqual(runReachOf('agents', dir), {
        level: 'isolated',
        part: 'agents',
        from: 'master ({{shop.level}})',
      });
      assert.throws(() => neededSetting('runOn', dir), /"runOn" .*\{\{machine\}\} finds nothing/);
      // A line that reads what the root profile reads too is no loop, and what the profile lacks is
      // not what the line lacks.
      assert.equal(resolve('{{shop.level}} {{nope}}'), 'isolated {{nope}}');
      assert.deepEqual(takeHoles(), ['{{nope}}']);
      // Another project's profile reads that project's files, whatever folder this process is in.
      const other = tempDir(t, 'pb-settings-');
      files(other, {
        'data/shop.yaml': 'level: page\n',
        'profiles/default/profile.ts': "export default profile({ level: { agents: '{{shop.level}}' } });\n",
      });
      assert.equal(runReachOf('agents', other).level, 'page');
    } finally {
      process.emitWarning = warn;
    }
    // Said once each, however often they are read.
    assert.deepEqual(
      said.map((m) => /setting "(\w+)"/.exec(m)?.[1] ?? m),
      ['dialogWait', 'runOn'],
    );
  });
});

test('a setting filled while a line is resolved is no part of that line', () => {
  let paused: unknown;
  registerSource('pausing', { about: 'x', example: '{{pausing: a}}' }, () => {
    // As a source that asks for a setting, or runs a block of its own, does.
    withScope('step', 'inside', () => {
      assert.throws(() => profile({ stepPause: '{{nothing}}' }), /\{\{nothing\}\} finds nothing$/);
      profile({ stepPause: '{{pace}}' });
      paused = settingsWithSources().settings.stepPause;
    });
    return resolve('{{pace}}');
  });
  withScope('test', 'apart', () => {
    data.set('pace', '{{(3 * 4)}}');
    assert.equal(resolve('{{missing}} {{pausing: a}}'), '{{missing}} 12');
    assert.deepEqual(takeHoles(), ['{{missing}}']);
    assert.equal(paused, 12);
  });
});

test('{{settings: …}} reads the setting in force where the line stands; a plain name is always data', () => {
  withScope('test', 'reads', () => {
    data.set('level', 'the third floor');
    profile({ level: 'page', stepPause: 20 });
    withScope('step', 'inner', () => {
      profile({ level: 'anything' });
      assert.equal(resolve('{{settings: level}}'), 'anything');
      assert.equal(resolve('{{settings: level.softFailure}}'), 'outside');
      assert.equal(
        resolve('{{settings: (level = "anything" ? level.steps : level.softFailure)}}'),
        'anything',
      );
      assert.equal(resolve('{{settings: (stepPause * 2)}}'), 40);
      assert.equal(resolve('{{level}}'), 'the third floor');
      // A setting's new value is not in force while it is filled.
      profile({ stepPause: '{{settings: (stepPause * 2)}}' });
      profile({ stepPause: '{{settings: (stepPause * 2)}}' });
      assert.equal(resolve('{{settings: stepPause}}'), 80);
    });
    assert.equal(resolve('{{settings: level}}'), 'page');
    assert.throws(
      () => resolve('{{settings: waitTime}}'),
      /the setting "waitTime" is not set here, so Playwright's own wait applies/,
    );
    assert.equal(resolve('{{settings: $default(waitTime, 5000)}}'), 5000);
    assert.throws(() => resolve('{{settings: timeline}}'), /not read by a step/);
    assert.throws(() => resolve('{{settings: (stepPaus * 2)}}'), /unknown setting "stepPaus"/);
    // A setting that is not set, given to another one, says so with the setting it was for.
    assert.throws(
      () => profile({ dialogWait: '{{settings: waitTime}}' }),
      /setting "dialogWait" in the test "reads": .*"waitTime" is not set here/,
    );
  });
});

test('what a secret gives a setting is masked where the failure shows it', () => {
  process.env.PLAYBLOCKS_SECRET_PACE = 'hunter2-pace';
  try {
    withScope('test', 'secret', () =>
      assert.throws(
        () => profile({ stepPause: '{{secret: pace}}' }),
        (e: Error) => /gave "\*+"$/.test(e.message) && !e.message.includes('hunter2'),
      ),
    );
  } finally {
    delete process.env.PLAYBLOCKS_SECRET_PACE;
  }
});

test('a step, a group and a flow wait for what async code works out; profile(…) says that it does not', async () => {
  defineValue('pace', async () => 30);
  try {
    await withScope('test', 'waits', async () => {
      assert.throws(
        () => profile({ stepPause: '{{pace}}' }),
        /a setting in the test "waits": \{\{pace\}\} is worked out by an async definition/,
      );
      await withScope('step', 'group', async () => {
        await startProfile(currentScope(), { stepPause: '{{pace}}' });
        assert.equal(settingsWithSources().settings.stepPause, 30);
      });
    });
  } finally {
    undefineValue('pace');
  }
});

test("a variable, and a run's own choices, hold no reference: they give the value from outside already", () => {
  assert.throws(
    () => envLayer({ PLAYBLOCKS_WAIT_TIME: '{{slow}}' }),
    /PLAYBLOCKS_WAIT_TIME takes no reference: it is given from outside the run already/,
  );
});

// ---------- a setting changed by a line ----------

/** A line sets a setting where the code stands. */
const line = (key: string, given: unknown, from = 'line 1') =>
  setByLine(key, { given, written: String(given), from });
const waitNow = () => currentSettings().waitTime;

test('a line changes a setting on the nearest block that sets it itself, else on the test; a flow keeps it to itself', async () => {
  await runInScope(new Scope('test', 't'), async () => {
    withScope('step', 'a group', () => {
      const c = withScope('step', 'the line', () => line('waitTime', '10 seconds', 'line 4'));
      assert.deepEqual(
        [c.key, c.was, c.now, c.block.name, c.held],
        ['waitTime', undefined, 10_000, 't', undefined],
      );
      assert.equal(settingsWithSources().sources.waitTime, 'line 4');
    });
    assert.equal(waitNow(), 10_000, 'to the end of the test, after the group too');
    withScope('step', 'its own', () => {
      profile({ waitTime: 300 });
      withScope('step', 'inside', () => assert.equal(line('waitTime', 400).block.name, 'its own'));
      assert.equal(waitNow(), 400);
    });
    assert.equal(waitNow(), 10_000, 'the group had its own');
    // Another setting of the group's, or another part of the same map, hides nothing.
    withScope('step', 'other', () => {
      profile({ reveal: { scroll: false } });
      assert.equal(line('reveal.expand', 'true').block.name, 't');
      assert.deepEqual([currentSettings().reveal.expand, currentSettings().reveal.scroll], [true, false]);
    });
    assert.deepEqual([currentSettings().reveal.expand, currentSettings().reveal.scroll], [true, true]);
    // A word alone and the part it stands for are one setting.
    withScope('step', 'level', () => {
      profile({ level: 'page' });
      assert.equal(line('level.steps', 'outside').block.name, 'level');
      assert.equal(line('level.softFailure', 'page').block.name, 't');
    });
    const inFlow = flow('Slow', async () => {
      assert.equal(line('waitTime', 50).block.name, 'Slow');
      return waitNow();
    });
    assert.equal(await inFlow({}), 50);
    assert.equal(waitNow(), 10_000, 'its caller keeps its own');
  });
});

test("what a named profile sets where a block switches it on is that block's: a line there changes it there", (t) => {
  inProject(t, (dir) => {
    mkdirSync(join(dir, 'profiles', 'Slow'), { recursive: true });
    writeFileSync(
      join(dir, 'profiles', 'Slow', 'profile.ts'),
      "import { profile } from 'playblocks';\nexport default profile({ waitTime: 9000 });\n",
    );
    withScope('test', 't', () => {
      withScope('step', 'group', () => {
        profile('Slow');
        assert.equal(waitNow(), 9000);
        assert.equal(line('waitTime', 20).block.name, 'group');
        assert.equal(waitNow(), 20);
      });
      assert.equal(waitNow(), undefined);
    });
  });
});

test('a named profile switched on after a line sets again what it says, and leaves the rest of the lines', (t) => {
  inProject(t, (dir) => {
    for (const [name, header] of [
      ['Slow', '{ waitTime: 1900 }'],
      ['Slow/Night', '{ reveal: { expand: true } }'],
    ]) {
      mkdirSync(join(dir, 'profiles', name!), { recursive: true });
      writeFileSync(
        join(dir, 'profiles', name!, 'profile.ts'),
        `import { profile } from 'playblocks';\nexport default profile(${header});\n`,
      );
    }
    const linesThen = (name: string, before?: () => void) =>
      withScope('test', 't', () => {
        before?.();
        line('waitTime', 500);
        line('reveal.expand', 'false');
        line('dialogWait', 7);
        profile(name);
        const { waitTime, reveal, dialogWait } = currentSettings();
        return [waitTime, reveal.expand, dialogWait];
      });
    assert.deepEqual(linesThen('Slow'), [1900, false, 7]);
    assert.deepEqual(linesThen('Slow/Night'), [1900, true, 7], 'each of its levels');
    assert.deepEqual(
      linesThen('Slow', () => profile({ waitTime: 40 })),
      [40, false, 7],
      "over it stands the block's own",
    );
    withScope('test', 't', () => {
      line('waitTime', 500);
      profile({ pin: 'waitTime' });
      profile('Slow');
      assert.equal(waitNow(), 500, 'pinned as the line left it');
    });
  });
});

test('clear takes off what a line set, and the value is again what the blocks give', () => {
  withScope('test', 't', () => {
    profile({ waitTime: 700, reveal: { expand: true } });
    line('waitTime', 1);
    line('waitTime', 2, 'line 9');
    line('reveal.open', 'true');
    assert.deepEqual([waitNow(), currentSettings().reveal.open], [2, true]);
    const c = clearByLine('waitTime');
    assert.deepEqual([c.was, c.wasFrom, c.now, c.nowFrom], [2, 'line 9', 700, 'test "t"']);
    assert.deepEqual(
      [waitNow(), currentSettings().reveal.open],
      [700, true],
      'and nothing else of the lines',
    );
    assert.equal(clearByLine('waitTime').held, 'no line set it here');
    assert.equal(waitNow(), 700);
    // A block below cannot take off what the test's line set where it sets its own.
    line('waitTime', 3);
    withScope('step', 'own', () => {
      profile({ waitTime: 5 });
      assert.equal(clearByLine('waitTime').held, 'no line set it here');
    });
    assert.equal(waitNow(), 3);
    // What the block itself sets again is the block's.
    profile({ waitTime: 800 });
    assert.equal(waitNow(), 800);
    assert.equal(clearByLine('waitTime').held, 'no line set it here');
  });
});

test('a pin holds against a line, which passes and says what holds it', (t) => {
  inProject(t, () => {
    withScope('test', 't', () => {
      profile({ waitTime: 5000 });
      withScope('step', 'pinned', () => {
        profile({ pin: 'waitTime' });
        const c = line('waitTime', 10);
        assert.deepEqual([c.now, c.held], [5000, 'it is pinned by the step "pinned"']);
        assert.match(clearByLine('waitTime').held!, /pinned/);
      });
      assert.equal(line('waitTime', 10).now, 10, 'outside it nothing holds');
      process.env.PLAYBLOCKS_PIN = 'waitTime';
      try {
        assert.equal(line('waitTime', 20).held, 'it is pinned by the launch block (PLAYBLOCKS_PIN)');
      } finally {
        delete process.env.PLAYBLOCKS_PIN;
      }
      // Pinned after a line set it, it keeps what the line gave.
      line('waitTime', 30);
      profile({ pin: 'waitTime' });
      assert.equal(waitNow(), 30);
      profile({ waitTime: 40 });
      assert.equal(waitNow(), 30);
    });
  });
});

test('a line that no test is there for, or that a setting does not take, is refused and changes nothing', () => {
  assert.throws(
    () => runInScope(getWorkerScope(), () => line('waitTime', 5)),
    /there is no test here to set "waitTime" for/,
  );
  withScope('test', 't', () => {
    assert.throws(() => line('runOn', 'x'), /a line does not set "runOn": it is read once/);
    assert.throws(
      () => line('waitTime', 'soon'),
      /"waitTime" in line 1 is a number of ms; it is given "soon"/,
    );
    assert.equal(waitNow(), undefined);
  });
});

test('what a test started with is told without what lines changed since', () => {
  const test = new Scope('test', 't');
  runInScope(test, () => {
    profile({ timeline: 'light' });
    line('timeline', 'dense');
    line('signals.page-not-found', 'off');
    assert.equal(timelineOf(currentSettings()).density, 'dense');
    assert.equal(timelineOf(settingsByBlocks(test)).density, 'light');
    assert.deepEqual(settingsByBlocks(test).signals, {});
  });
});

test('whoever follows the settings hears what a block or a line changed, each piece once, with where it came from', () => {
  const heard: unknown[] = [];
  onBlockProfile((block, changes, by) =>
    heard.push([block.name, by, ...changes.map((c) => [c.key, c.was, c.now, c.wasFrom])]),
  );
  withScope('test', 'heard', () => {
    profile({ waitTime: 7, reveal: { expand: true, scroll: true } });
    line('waitTime', 8);
    clearByLine('waitTime');
    clearByLine('waitTime');
  });
  assert.deepEqual(heard, [
    ['heard', undefined, ['waitTime', undefined, 7, 'default'], ['reveal.expand', false, true, 'default']],
    ['heard', 'set', ['waitTime', 7, 8, 'test "heard"']],
    ['heard', 'clear', ['waitTime', 8, 7, 'line 1']],
  ]);
});

test("the launch's rows say what a run goes by: a named profile's settings, and what a pin holds", (t) => {
  inProject(t, (dir) => {
    const header = (name: string, settings: string) => {
      mkdirSync(join(dir, 'profiles', name), { recursive: true });
      writeFileSync(join(dir, 'profiles', name, 'profile.ts'), `export default profile(${settings});\n`);
    };
    header('default', "{ profile: 'Other', stepPause: 5, dialogWait: 4000, pin: 'dialogWait' }");
    header('Other', "{ phrasePause: 11, stepPause: 12, focus: { normal: 'never' } }");
    header('Shop', "{ phrasePause: 21, comparison: 'loosely' }");
    const said = (env: Record<string, string>) => {
      const keep = { ...process.env };
      Object.assign(process.env, env);
      try {
        // What a run with these variables goes by, where no block sets anything.
        const { settings } = settingsWithSources(new Scope('worker', 'w'));
        const rows = launchRows(dir, { ...process.env });
        for (const { key, value } of rows) {
          const [top, ...parts] = key.split('.');
          const got = parts.reduce<unknown>(
            (v, part) => (v as Record<string, unknown> | undefined)?.[part],
            settings[top as keyof typeof settings],
          );
          assert.deepEqual(got, key === 'pin' ? [value].flat() : value, key);
        }
        return Object.fromEntries(rows.map((r) => [r.key, `${r.from}${r.launch ? ', the launch' : ''}`]));
      } finally {
        for (const k of Object.keys(process.env)) if (!(k in keep)) delete process.env[k];
      }
    };
    const usual = said({});
    assert.equal(usual.phrasePause, 'profile Other');
    assert.equal(usual.stepPause, 'master');
    assert.equal(usual['focus.normal'], 'profile Other');
    assert.ok(!Object.values(usual).some((from) => from.endsWith('the launch')));
    const shop = said({
      PLAYBLOCKS_PROFILE: 'Shop',
      PLAYBLOCKS_DIALOG_WAIT: '9000',
      PLAYBLOCKS_STEP_PAUSE: '7',
    });
    assert.equal(shop.phrasePause, 'profile Shop, the launch');
    assert.equal(shop.comparison, 'profile Shop, the launch');
    assert.equal(shop.stepPause, 'environment, the launch');
    assert.equal(shop.dialogWait, 'master', 'pinned there');
    const chosen = said({ [LAUNCH_ENV]: JSON.stringify({ profile: 'Shop', phrasePause: 31 }) });
    assert.deepEqual(
      [chosen.phrasePause, chosen.comparison],
      ['Workbench, the launch', 'profile Shop, the launch'],
    );
  });
});

test("a launch's row given by a reference says what that gives, and the reference; one only a test can fill says so", (t) => {
  inProject(t, (dir) => {
    const file = (name: string, text: string) => {
      mkdirSync(dirname(join(dir, name)), { recursive: true });
      writeFileSync(join(dir, name), text);
    };
    file('data/pace.yaml', 'slow: 44\nfocus: never\n');
    file(
      'profiles/default/profile.ts',
      "export default profile({ profile: 'Shop', phrasePause: '{{pace.slow}}', stepPause: '{{later}}', dialogWait: 4000 }, async () => {});\n",
    );
    file(
      'profiles/Shop/profile.ts',
      "export default profile({ phrasePause: 21, focus: { normal: '{{pace.focus}}' }, waitTime: '{{setting:phrasePause}}' });\n",
    );
    const said = (key: string, env = {}) => {
      const row = launchRows(dir, { ...process.env, ...env }).find((r) => r.key === key)!;
      return { ...row, layers: row.layers.filter((l) => l.layer !== 'default') };
    };
    const slow = { value: 44, by: '{{pace.slow}}' };
    assert.deepEqual(said('focus.normal'), {
      key: 'focus.normal',
      from: 'profile Shop',
      value: 'never',
      by: '{{pace.focus}}',
      layers: [{ layer: 'profile Shop', value: 'never', by: '{{pace.focus}}' }],
    });
    assert.deepEqual(said('phrasePause').layers, [
      { layer: 'profile Shop', value: 21 },
      { layer: 'master', ...slow },
    ]);
    assert.deepEqual(said('phrasePause', { PLAYBLOCKS_PHRASE_PAUSE: '7' }).value, 7);
    assert.deepEqual(said('stepPause'), {
      key: 'stepPause',
      from: 'master',
      value: '{{later}}',
      atStart: true,
      layers: [{ layer: 'master', value: '{{later}}', atStart: true }],
    });
    assert.equal('by' in said('dialogWait'), false);
    // What the bodies set as a test starts is in no row: which run is said.
    assert.deepEqual(launchBodies(dir), ['profiles/default/profile.ts']);
  });
});

test('a line goes by the settings it began with and by what is set from inside it; the others see both', (t) => {
  inProject(t, () => {
    withScope('test', 't', () => {
      const block = currentScope();
      const wait = () => currentSettings().waitTime;
      const set = (n: number) => setByLine('waitTime', { given: n, written: String(n), from: 'a line' });
      const line = (name: string) => {
        const hold = holdSettings();
        const scope = new Scope('step', name, block);
        hold(scope);
        return <T>(fn: () => T): T => runInScope(scope, fn);
      };
      profile({ waitTime: 100, stepPause: 1 });
      const [a, b] = [line('a'), line('b')];
      a(() => set(200));
      // What a sets is the block's, and a's own; b goes on as it began.
      assert.deepEqual([wait(), a(wait), b(wait)], [200, 200, 100]);
      b(() => set(300));
      assert.deepEqual([wait(), a(wait), b(wait)], [300, 200, 300]);
      // Of what it did not set itself, each has what it began with; one that begins now has it all.
      profile({ stepPause: 2 });
      const pause = () => currentSettings().stepPause;
      assert.deepEqual([pause(), a(pause), b(pause), line('c')(pause)], [2, 1, 1, 2]);
      // A line inside a line began in it: what it sets reaches both, and no line beside them.
      a(() => {
        const hold = holdSettings();
        const inner = new Scope('step', 'inner', currentScope());
        hold(inner);
        runInScope(inner, () => {
          assert.equal(wait(), 200);
          set(400);
          assert.equal(wait(), 400);
        });
      });
      assert.deepEqual([wait(), a(wait), b(wait)], [400, 400, 300]);
      // To clear is for what the line itself finds set there.
      const d = line('d');
      d(() => clearByLine('waitTime'));
      assert.deepEqual([wait(), a(wait), b(wait), d(wait)], [100, 400, 300, 100]);
      // What runs on after its line, a flow left in the background, is in the line's blocks still.
      const left = b(() => {
        const flowScope = new Scope('step', 'a flow', block);
        flowScope.settingsParent = currentScope();
        return flowScope;
      });
      setSettings(block, { waitTime: 500 });
      assert.deepEqual([wait(), runInScope(left, wait)], [500, 300]);
    });
  });
});
