// Services of a project's own: defined in a profile (its services), secrets only from the
// environment, ReportPortal one of them; secret fields defined in profiles.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { defineIn, tempDir } from '../../scripts/testkit.ts';
import { maskText } from '../template/index.ts';
import './kinds.ts';
import { layersOf } from './profilefiles.ts';
import { checkServices, serviceSettings, settingsBlocks } from './settingsblocks.ts';
import { checkSettings } from '../settings/index.ts';

test('a service defined in the root profile: defaults, secrets from the environment (masked), never in a file', (t) => {
  const dir = tempDir(t, 'pb-sblocks-');
  defineIn(dir, 'service', 'myReporter', {
    name: 'My reporter',
    fields: {
      endpoint: { type: 'text', help: 'Where results go', default: 'http://localhost:9000' },
      token: { type: 'text', secret: true },
    },
  });
  const defs = settingsBlocks(dir);
  assert.deepEqual(
    defs.map((d) => d.key),
    ['reportPortal', 'myReporter'],
  );
  const mine = defs.find((d) => d.key === 'myReporter')!;
  assert.deepEqual([mine.profile, mine.file], ['default', 'profiles/default/services/myreporter.ts']);
  assert.equal(mine.fields.token!.env, 'PLAYBLOCKS_MY_REPORTER_TOKEN');
  process.env.PLAYBLOCKS_MY_REPORTER_TOKEN = 'tok-123456-secret';
  t.after(() => delete process.env.PLAYBLOCKS_MY_REPORTER_TOKEN);
  const v = serviceSettings('myReporter', dir);
  assert.equal(v.endpoint, 'http://localhost:9000');
  assert.equal(v.token, 'tok-123456-secret');
  assert.equal(maskText('sent tok-123456-secret'), 'sent ******');
  assert.throws(
    () => checkServices({ myReporter: { token: 'x' } }, 'the master block', dir),
    /never written in a file/,
  );
  checkServices({ myReporter: { endpoint: 'https://x' } }, 'the master block', dir);
  assert.ok(checkSettings({ serviceValues: { anything: { a: 1 } } }, 'a test'));
  assert.throws(() => checkSettings({ services: {} }, 'a test'), /unknown setting "services"/);
});

test('a named profile defines a service of its own; one that is none is refused, naming its file', async (t) => {
  const dir = tempDir(t, 'pb-sblocks2-');
  defineIn(dir, 'service', 'tracker', { fields: { project: { type: 'text' } } }, 'Pega');
  assert.deepEqual(
    settingsBlocks(dir).map((d) => `${d.key} ${d.profile ?? ''}`),
    ['reportPortal ', 'tracker Pega'],
  );
  for (const [kind, key, parts, why] of [
    ['service', 'tracker', {}, /it says no fields/],
    ['service', 'reportPortal', { fields: {} }, /shipped with PlayBlocks/],
    ['service', 'two words', { fields: {} }, /not a service key/],
    ['secret field', 'pin', { colour: 'red' }, /"colour" is no part of a secret field/],
    ['secret field', 'pin', { about: 'A PIN.' }, /it says no field/],
    [
      'secret field',
      'pin',
      { attribute: { 'data-kind': '(pin' } },
      /attribute "data-kind" is no regular expression/,
    ],
    ['secret field', 'password', { words: ['pass'] }, /PlayBlocks' own/],
  ] as const) {
    defineIn(dir, kind, key, parts, 'Bad');
    await undefined;
    assert.throws(() => layersOf(dir, ['default', 'Bad']), why, `${kind} ${key}`);
    assert.throws(() => layersOf(dir, ['default', 'Bad']), /^PbError: profiles\/Bad\//);
    defineIn(dir, kind, key, 'off', 'Bad');
    const { rmSync } = await import('node:fs');
    rmSync(`${dir}/profiles/Bad`, { recursive: true });
    await undefined;
  }
});
