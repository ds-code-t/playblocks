// The ReportPortal block's own parts: the agent's options, the key from a secret, the mask.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { agentConfig, maskConsole } from './reportportal.ts';
import { checkSettings, envLayer } from '../settings/index.ts';

test('the agent gets every option, the key from the named secret, the launch name and steps on', () => {
  const r = agentConfig(
    {
      endpoint: 'https://rp/api/v1',
      project: 'shop',
      pictures: 'every',
      attributes: [{ value: 'x' }],
      mode: 'DEBUG',
    },
    { launchName: 'Nightly' },
    (n) => (n === 'reportPortalApiKey' ? 'k-1' : undefined),
  );
  assert.ok('config' in r);
  assert.deepEqual(r.config, {
    endpoint: 'https://rp/api/v1',
    project: 'shop',
    attributes: [{ value: 'x' }],
    mode: 'DEBUG',
    apiKey: 'k-1',
    launch: 'Nightly',
    includeTestSteps: true,
  });
  const named = agentConfig(
    { endpoint: 'e', project: 'p', apiKeySecret: 'rpKey', launch: 'Own' },
    { launchName: 'x' },
    (n) => (n === 'rpKey' ? 'k-2' : undefined),
  );
  assert.ok('config' in named && named.config.apiKey === 'k-2' && named.config.launch === 'Own');
});

test('the block is off for the run, with the reason, when a part is missing', () => {
  const none = () => undefined;
  assert.deepEqual(agentConfig({ project: 'p' }, { launchName: 'x' }, none), {
    problem: 'reportPortal.endpoint is not set',
  });
  const r = agentConfig({ endpoint: 'e', project: 'p' }, { launchName: 'x' }, none);
  assert.ok('problem' in r);
  assert.match(r.problem, /PLAYBLOCKS_SECRET_REPORT_PORTAL_API_KEY/);
});

test('the key is never written in settings', () => {
  assert.throws(
    () => checkSettings({ reportPortal: { endpoint: 'e', apiKey: 'abc' } }, 'master'),
    /never written in settings/,
  );
  assert.throws(
    () => checkSettings({ reportPortal: { pictures: 'some' } }, 'master'),
    /failure, failureOnly, every or none/,
  );
  assert.doesNotThrow(() => checkSettings({ reportPortal: 'off' }, 'master'));
});

test('one part at a time from the environment, as written', () => {
  const { patch } = envLayer({
    PLAYBLOCKS_REPORT_PORTAL_ENDPOINT: 'https://rp/api/v1',
    PLAYBLOCKS_REPORT_PORTAL_PROJECT: 'true',
    PLAYBLOCKS_REPORT_PORTAL_INCLUDE_TEST_STEPS: 'false',
  });
  assert.deepEqual(patch.reportPortal, {
    endpoint: 'https://rp/api/v1',
    project: 'true',
    includeTestSteps: false,
  });
});

test('the key is masked in what is printed while the agent runs, objects included', () => {
  const lines: unknown[][] = [];
  const keep = console.log;
  const keepDir = console.dir;
  console.log = (...a: unknown[]) => void lines.push(a);
  console.dir = (...a: unknown[]) => void lines.push(a);
  const undo = maskConsole('sk-secret-99');
  try {
    console.log('Bearer sk-secret-99 failed');
    console.dir({ config: { headers: { Authorization: 'Bearer sk-secret-99' } } });
    console.log('nothing here', { n: 1 });
  } finally {
    undo();
  }
  console.log = keep;
  console.dir = keepDir;
  const text = JSON.stringify(lines);
  assert.ok(!text.includes('sk-secret-99'));
  assert.match(text, /Bearer \*\*\*\*\*\*/);
  assert.deepEqual(lines[2], ['nothing here', { n: 1 }]);
});
