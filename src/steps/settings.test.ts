import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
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

test('settings cascade: defaults, project, then each scope; the nearest wins and says where it came from', () => {
  const dir = mkdtempSync(join(tmpdir(), 'pb-settings-'));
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
      settings({ screenshots: 'never' });
      withScope('step', 'inner', () => {
        settings({ screenshots: 'waits', stepPause: 10 });
        const { settings: s, sources } = settingsWithSources();
        assert.equal(s.screenshots, 'waits');
        assert.equal(sources.screenshots, 'step "inner"');
        assert.equal(s.focus.normal, 'any');
        assert.equal(sources['focus.normal'], 'project');
        assert.equal(s.focus.chained, SETTINGS_DEFAULTS.focus.chained);
        assert.match(sources.phrasePause, /^for (windows|mac|linux)$/);
      });
      assert.equal(settingsWithSources().settings.screenshots, 'never');
    });
    writeFileSync(join(dir, 'playblocks.settings.yaml'), 'phrasePaus: 1\n');
    assert.throws(() => projectSettings(), /unknown setting "phrasePaus"/);
  } finally {
    process.chdir(cwd);
  }
});
