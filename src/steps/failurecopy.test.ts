import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Page } from '@playwright/test';
import { compositeAt, failureCopyOf } from './failurecopy.ts';
import { SETTINGS_DEFAULTS } from '../settings/index.ts';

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
  const { checkSettings } = await import('../settings/index.ts');
  assert.equal(SETTINGS_DEFAULTS.visibility.opacity, 0.05);
  assert.equal(SETTINGS_DEFAULTS.reveal.scroll, true);
  assert.equal(SETTINGS_DEFAULTS.reveal.expand, false);
  assert.throws(() => checkSettings({ visibility: { opacity: 'low' } }, 'a test'), /visibility.opacity/);
  assert.throws(() => checkSettings({ reveal: { teleport: true } }, 'a test'), /reveal.teleport/);
});

test('failureDiagnosis is checked; an unknown setting name is refused', async () => {
  const { checkSettings, settingsWithSources } = await import('../settings/index.ts');
  assert.deepEqual(checkSettings({ failureDiagnosis: 'off' }, 'a test'), { failureDiagnosis: 'off' });
  assert.throws(() => checkSettings({ failureCopy: 'off' }, 'a test'), /unknown setting/);
  assert.throws(
    () => checkSettings({ failureDiagnosis: 'maybe' }, 'a test'),
    /on or off, or \{ budgetMs, cut \}/,
  );
  assert.equal(typeof settingsWithSources, 'function');
});

test('diagnosis below the level page reads the composite from outside only: a page that cannot be read from outside has none, and says why', async () => {
  // A browser without DevTools: no session can be opened, so only the reader in the page is left.
  const inPage: string[] = [];
  const page = {
    context: () => ({
      newCDPSession: async () => {
        throw new Error('no DevTools here');
      },
    }),
    frames: () => [],
    mainFrame: () => ({
      evaluate: async () => {
        inPage.push('read');
        throw new Error('the reader in the page was asked');
      },
    }),
  } as unknown as Page;
  await assert.rejects(
    compositeAt(page, { level: 'outside', part: 'softFailure', from: 'default' }),
    /^PbError: reading this page in the page \(no DevTools in this browser\) needs the level page, and the level in force here is outside \(intrusiveness.softFailure, from default\)$/,
  );
  assert.deepEqual(inPage, [], 'below page the reader in the page is never asked');
  // At page: the reader in the page is used.
  await assert.rejects(
    compositeAt(page, { level: 'page', part: 'hardFailure', from: 'default' }),
    /the reader in the page was asked/,
  );
  assert.ok(inPage.length > 0);
});
