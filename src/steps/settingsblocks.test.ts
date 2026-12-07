// Settings blocks of a project's own (batch 4, G99): plain data definitions, secrets only from the
// environment, ReportPortal one of them.
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import { maskText } from '../template/index.ts';
import { checkServices, serviceSettings, settingsBlocks } from './settingsblocks.ts';
import { checkSettings } from './settings.ts';

test('a project block: defaults, secrets from the environment (masked), never in a file', (t) => {
  const dir = tempDir(t, 'pb-sblocks-');
  mkdirSync(join(dir, 'pb_settings', 'blocks'), { recursive: true });
  writeFileSync(
    join(dir, 'pb_settings', 'blocks', 'myReporter.yaml'),
    'name: My reporter\nfields:\n  endpoint: { type: text, help: Where results go, default: "http://localhost:9000" }\n  token: { type: text, secret: true }\n',
  );
  const defs = settingsBlocks(dir);
  assert.deepEqual(
    defs.map((d) => d.key),
    ['reportPortal', 'myReporter'],
  );
  const mine = defs.find((d) => d.key === 'myReporter')!;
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
  assert.ok(checkSettings({ services: { anything: { a: 1 } } }, 'a test'));
});
