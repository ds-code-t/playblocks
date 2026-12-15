import assert from 'node:assert/strict';
import { test } from 'node:test';
import { failureCopyOf } from './failurecopy.ts';
import { SETTINGS_DEFAULTS } from './settings.ts';

test('failureDiagnosis: on by default with a 3 s budget; off; or a budget and a cut (G38)', () => {
  assert.equal(SETTINGS_DEFAULTS.failureDiagnosis, 'on');
  assert.deepEqual(failureCopyOf('on'), { on: true, budgetMs: 3000, cut: 500 });
  assert.deepEqual(failureCopyOf('off'), { on: false, budgetMs: 0, cut: 0 });
  assert.deepEqual(failureCopyOf({ budgetMs: 800 }), { on: true, budgetMs: 800, cut: 500 });
});

test('composite: the step recipe by default, an ordinary setting', () => {
  assert.equal(SETTINGS_DEFAULTS.composite, 'step');
});

test('visibility and reveal: settings with defaults, set one part at a time', async () => {
  const { checkSettings, REVEAL_DEFAULTS } = await import('./settings.ts');
  assert.equal(SETTINGS_DEFAULTS.visibility.opacity, 0.05);
  assert.equal(REVEAL_DEFAULTS.scroll, true);
  assert.equal(REVEAL_DEFAULTS.expand, false);
  assert.throws(() => checkSettings({ visibility: { opacity: 'low' } }, 'a test'), /visibility.opacity/);
  assert.throws(() => checkSettings({ reveal: { teleport: true } }, 'a test'), /reveal.teleport/);
});

test('failureDiagnosis is checked; an unknown setting name is refused', async () => {
  const { checkSettings, settingsWithSources } = await import('./settings.ts');
  assert.deepEqual(checkSettings({ failureDiagnosis: 'off' }, 'a test'), { failureDiagnosis: 'off' });
  assert.throws(() => checkSettings({ failureCopy: 'off' }, 'a test'), /unknown setting/);
  assert.throws(() => checkSettings({ failureDiagnosis: 'maybe' }, 'a test'), /on, off or/);
  assert.equal(typeof settingsWithSources, 'function');
});
