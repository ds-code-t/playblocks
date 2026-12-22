import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Page } from '@playwright/test';
import { compositeAt } from './failurecopy.ts';
import { SETTINGS_DEFAULTS, timelineOf } from '../settings/index.ts';

test('timeline.failureDiagnosis: on at every density', () => {
  for (const density of ['light', 'onFailure', 'dense'] as const)
    assert.equal(timelineOf({ timeline: { density } }).failureDiagnosis, 'on');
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

test('timeline.failureDiagnosis is checked; an unknown setting name is refused', async () => {
  const { checkSettings, settingsWithSources } = await import('../settings/index.ts');
  assert.deepEqual(checkSettings({ timeline: { failureDiagnosis: 'off' } }, 'a test'), {
    timeline: { failureDiagnosis: 'off' },
  });
  assert.throws(() => checkSettings({ failureDiagnosis: 'off' }, 'a test'), /unknown setting/);
  assert.throws(
    () => checkSettings({ timeline: { failureDiagnosis: { budgetMs: 800 } } }, 'a test'),
    /timeline.failureDiagnosis/,
  );
  assert.equal(typeof settingsWithSources, 'function');
});

test('diagnosis below the level page reads the composite from outside only: a page that cannot be read from outside has none, and says why', async () => {
  // A browser without DevTools: no session can be opened, so only the reader in the page is left.
  const inPage: string[] = [];
  const page = {
    isClosed: () => false,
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
    /^PbError: reading this page in the page \(no DevTools in this browser\) needs the level page, and the level in force here is outside \(level.softFailure, from default\)$/,
  );
  assert.deepEqual(inPage, [], 'below page the reader in the page is never asked');
  // At page: the reader in the page is used.
  await assert.rejects(
    compositeAt(page, { level: 'page', part: 'hardFailure', from: 'default' }),
    /the reader in the page was asked/,
  );
  assert.ok(inPage.length > 0);
});
