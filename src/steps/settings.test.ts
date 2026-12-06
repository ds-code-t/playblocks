import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { getTestScope, Scope, withScope } from '../data/index.ts';
import { master, masterPath, readMaster } from './master.ts';
import {
  diagnosisMay,
  envLayer,
  LAUNCH_ENV,
  launchRows,
  masterSettings,
  SETTINGS_DEFAULTS,
  settingEnvName,
  settings,
  settingsWithSources,
  writeMasterSettings,
} from './settings.ts';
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
      settings({ hooks: { afterPhrase: { screenshot: 'off' } } });
      withScope('step', 'inner', () => {
        settings({
          hooks: { afterPhrase: { screenshot: { do: 'screenshot', when: { kinds: ['page', 'wait'] } } } },
          stepPause: 10,
        });
        const { settings: s, sources } = settingsWithSources();
        assert.deepEqual(s.hooks.afterPhrase?.screenshot, {
          do: 'screenshot',
          when: { kinds: ['page', 'wait'] },
        });
        assert.equal(sources['hooks.afterPhrase.screenshot'], 'step "inner"');
        assert.equal(s.focus.normal, 'any');
        assert.equal(sources['focus.normal'], 'master');
        assert.equal(s.focus.chained, SETTINGS_DEFAULTS.focus.chained);
        assert.equal(s.phrasePause, 120);
        assert.equal(sources.phrasePause, 'master');
      });
      assert.equal(settingsWithSources().settings.hooks.afterPhrase?.screenshot, 'off');
    });
  });
});

test('the master block file: plain values in its header, written back keeping its body and comments', (t) => {
  inProject(t, (dir) => {
    assert.deepEqual(readMaster(dir), { header: {}, body: false });
    writeMasterSettings({ phrasePause: 80, hooks: { afterPhrase: { screenshot: 'off' } } });
    const first = readFileSync(masterPath(dir), 'utf8');
    assert.match(first, /import \{ master \} from 'playblocks';/);
    assert.match(first, /export default master\(\{\n {2}phrasePause: 80,/);
    // A body and a comment of the person's own stay when the panel writes the header again.
    writeFileSync(
      masterPath(dir),
      first
        .replace('export default', '// mine\nexport default')
        .replace(
          /\}\);\n$/,
          "}, async ({ system }) => {\n  if (system.os === 'windows') settings({ phrasePause: 5 });\n});\n",
        ),
    );
    writeMasterSettings({ phrasePause: 90 });
    const again = readFileSync(masterPath(dir), 'utf8');
    assert.match(again, /\/\/ mine/);
    assert.match(again, /if \(system\.os === 'windows'\)/);
    assert.deepEqual(readMaster(dir).header, { phrasePause: 90 });
    assert.equal(readMaster(dir).body, true);
    // Only plain values in the header; worked-out values belong in the body.
    writeFileSync(
      masterPath(dir),
      "import { master } from 'playblocks';\nexport default master({ phrasePause: 2 * 50 });\n",
    );
    assert.throws(() => masterSettings(), /plain values only/);
    writeFileSync(
      masterPath(dir),
      "import { master } from 'playblocks';\nexport default master({ phrasePaus: 1 });\n",
    );
    assert.throws(() => masterSettings(), /unknown setting "phrasePaus"/);
  });
  assert.deepEqual(master({ stepPause: 1 }).header, { stepPause: 1 });
});

test('the launch block: master, then PLAYBLOCKS_ variables, then the Workbench; a step beats them all', (t) => {
  inProject(t, () => {
    writeMasterSettings({ dialogWait: 4000, stepPause: 5, diagnosis: 'light' });
    assert.equal(settingEnvName('dialogWait'), 'PLAYBLOCKS_DIALOG_WAIT');
    assert.equal(settingEnvName('focus.normal'), 'PLAYBLOCKS_FOCUS_NORMAL');
    const keep = { ...process.env };
    try {
      process.env.PLAYBLOCKS_DIALOG_WAIT = '6000';
      process.env.PLAYBLOCKS_DIAGNOSIS = 'full';
      process.env.PLAYBLOCKS_FOCUS_NORMAL = 'never';
      process.env[LAUNCH_ENV] = JSON.stringify({ dialogWait: 7000 });
      const { settings: s, sources } = settingsWithSources(new Scope('worker', 'w'));
      assert.equal(s.dialogWait, 7000);
      assert.equal(sources.dialogWait, 'Workbench');
      assert.equal(s.diagnosis, 'full');
      assert.equal(sources.diagnosis, 'environment (PLAYBLOCKS_DIAGNOSIS)');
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
        settings({ dialogWait: 100 });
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

test('hooks merge by name: add, merge into an inherited item, switch off, start a moment empty', () => {
  const d = SETTINGS_DEFAULTS.hooks;
  assert.ok(d.afterPhrase?.screenshot && d.beforePhrase?.['freeze page']);
  withScope('test', 'hooks', () => {
    settings({ hooks: { afterStep: { cart: { step: 'log "cart"' } } } });
    withScope('step', 'a', () => {
      settings({ hooks: { afterPhrase: { screenshot: { when: { position: 'last' } } } } });
      const h = settingsWithSources().settings.hooks;
      assert.deepEqual(h.afterPhrase?.screenshot, { do: 'screenshot', when: { position: 'last' } });
      assert.deepEqual(h.afterStep?.cart, { step: 'log "cart"' });
      assert.ok(h.beforePhrase?.['freeze page']);
      withScope('step', 'b', () => {
        settings({ hooks: { afterStep: { inherit: false }, beforePhrase: { 'freeze page': 'off' } } });
        const g = settingsWithSources().settings.hooks;
        assert.deepEqual(g.afterStep, {});
        assert.equal(g.beforePhrase?.['freeze page'], 'off');
      });
    });
  });
  assert.throws(
    () => withScope('test', 'bad', () => settings({ hooks: { afterClick: {} } as never })),
    /no hook moment "afterClick"/,
  );
  assert.throws(
    () =>
      withScope('test', 'bad2', () =>
        settings({ hooks: { afterStep: { x: { doo: 'screenshot' } as never } } }),
      ),
    /unknown field "doo"/,
  );
});

test('dialogWait is an ordinary setting: 3 s by default, set on a scope, a number of ms', () => {
  assert.equal(SETTINGS_DEFAULTS.dialogWait, 3000);
  withScope('test', 'slow app', () => {
    settings({ dialogWait: 8000 });
    const { settings: s, sources } = settingsWithSources();
    assert.equal(s.dialogWait, 8000);
    assert.equal(sources.dialogWait, 'test "slow app"');
    assert.throws(
      () => settings({ dialogWait: 'long' as never }),
      /"dialogWait" in a step is a number of ms/,
    );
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
    settings({ stepPause: 77 });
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
      settings({ maskShortValues: true, maskScreenshots: false });
      assert.equal(maskText('pin k9'), 'pin ******');
      assert.equal(settingsWithSources().settings.maskScreenshots, false);
    });
    assert.throws(() => settings({ maskScreenshots: 'yes' as never }), /true or false/);
  });
});

test('a mistyped PLAYBLOCKS_ variable is named, with the closest known one (R12-9)', async () => {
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

test('intrusiveness and network: groups inherited one part at a time; never makes diagnosis quiet', (t) => {
  inProject(t, () => {
    writeMasterSettings({
      network: { proxies: { qa: { url: 'http://qa:3128' } }, proxy: 'qa' },
      intrusiveness: { softFailure: 'quiet' },
    });
    withScope('test', 't', () => {
      assert.equal(diagnosisMay('hard'), 'live');
      assert.equal(diagnosisMay('soft'), 'quiet');
      // A block names a certificate entry: the master's proxy entry is still the one in force.
      settings({ network: { certificates: { corp: { file: 'corp.pem' } }, certificate: 'corp' } });
      const s = settingsWithSources().settings;
      assert.equal(s.network.proxy, 'qa');
      assert.deepEqual(Object.keys(s.network.proxies).sort(), ['environment', 'qa', 'system']);
      assert.equal(s.network.certificate, 'corp');
      withScope('step', 'production', () => {
        settings({ intrusiveness: { never: true } });
        assert.equal(diagnosisMay('hard'), 'quiet');
        assert.equal(diagnosisMay('agent'), 'quiet');
        assert.equal(settingsWithSources().settings.intrusiveness.softFailure, 'quiet');
      });
    });
    assert.throws(
      () => settings({ intrusiveness: { hardFailure: 'loud' as 'live' } }),
      /live or copy or quiet/,
    );
    assert.throws(
      () => settings({ network: { proxy: 3 as unknown as string } }),
      /network\.proxy.*is a name/,
    );
    // One part from the environment, for a run on a live site.
    const env = envLayer({ PLAYBLOCKS_INTRUSIVENESS_NEVER: 'true' });
    assert.deepEqual(env.patch.intrusiveness, { never: true });
  });
});
