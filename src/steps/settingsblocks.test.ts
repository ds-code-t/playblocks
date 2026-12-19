// Services of a project's own: defined in a profile (its services), secrets only from the
// environment, ReportPortal one of them; secret fields defined in profiles.
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import { maskText } from '../template/index.ts';
import {
  checkServices,
  serviceSettings,
  settingsBlocks,
  writeSecretField,
  writeSettingsBlock,
} from './settingsblocks.ts';
import { checkSettings } from '../settings/index.ts';

test('a service defined in the root profile: defaults, secrets from the environment (masked), never in a file', (t) => {
  const dir = tempDir(t, 'pb-sblocks-');
  mkdirSync(join(dir, 'profiles', 'default'), { recursive: true });
  writeFileSync(
    join(dir, 'profiles', 'default', 'profile.ts'),
    "export default profile({ services: { myReporter: { name: 'My reporter', fields: { endpoint: { type: 'text', help: 'Where results go', default: 'http://localhost:9000' }, token: { type: 'text', secret: true } } } } });\n",
  );
  const defs = settingsBlocks(dir);
  assert.deepEqual(
    defs.map((d) => d.key),
    ['reportPortal', 'myReporter'],
  );
  const mine = defs.find((d) => d.key === 'myReporter')!;
  assert.deepEqual([mine.profile, mine.file], ['default', 'profiles/default/profile.ts']);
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

test('a named profile defines its own services and secret fields in its file', (t) => {
  const dir = tempDir(t, 'pb-sblocks2-');
  mkdirSync(join(dir, 'profiles', 'Pega'), { recursive: true });
  assert.equal(
    writeSettingsBlock(dir, 'tracker', { fields: { project: { type: 'text' } } }, 'Pega'),
    'profiles/Pega/profile.ts',
  );
  writeSecretField(dir, { words: ['pin'], about: 'A PIN.' }, 'Pega');
  const text = readFileSync(join(dir, 'profiles', 'Pega', 'profile.ts'), 'utf8');
  assert.match(text, /tracker/);
  assert.match(text, /secretFields: \[/);
  assert.deepEqual(
    settingsBlocks(dir).map((d) => `${d.key} ${d.profile ?? ''}`),
    ['reportPortal ', 'tracker Pega'],
  );
  assert.throws(() => writeSecretField(dir, { colour: 'red' }, 'Pega'), /a secret field has no "colour"/);
});
