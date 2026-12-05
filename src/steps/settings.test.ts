import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { withScope } from '../data/index.ts';
import {
  projectSettings,
  SETTINGS_DEFAULTS,
  settings,
  settingsWithSources,
  writeProjectSettings,
} from './settings.ts';
import { tempDir } from '../../scripts/testkit.ts';

test('settings cascade: defaults, project, then each scope; the nearest wins and says where it came from', (t) => {
  const dir = tempDir(t, 'pb-settings-');
  const cwd = process.cwd();
  process.chdir(dir);
  try {
    writeProjectSettings({
      phrasePause: 120,
      focus: { normal: 'any' },
      byOs: { windows: { phrasePause: 5 }, linux: { phrasePause: 7 }, mac: { phrasePause: 9 } },
    });
    assert.equal(projectSettings().phrasePause, 120);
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
        assert.equal(sources['focus.normal'], 'project');
        assert.equal(s.focus.chained, SETTINGS_DEFAULTS.focus.chained);
        assert.match(sources.phrasePause, /^for (windows|mac|linux)$/);
      });
      assert.equal(settingsWithSources().settings.hooks.afterPhrase?.screenshot, 'off');
    });
    writeFileSync(join(dir, 'playblocks.settings.yaml'), 'phrasePaus: 1\n');
    assert.throws(() => projectSettings(), /unknown setting "phrasePaus"/);
  } finally {
    process.chdir(cwd);
  }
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
