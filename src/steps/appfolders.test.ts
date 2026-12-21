// An app folder's flows are the flows its files define, whatever was imported before: a worker that
// ran a flow by name first (which imports every flow file) still finds the app's "values" flow, and
// two apps may each have a flow of that name.
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { tempDir } from '../../scripts/testkit.ts';
import { appFlow, appValues, prepareApp } from './appfolders.ts';

const DATA = pathToFileURL(join(import.meta.dirname, '../data/index.ts')).href;

const valuesFlow = (account: string) =>
  `import { flow } from '${DATA}';\nexport const values = flow('values', async () => ({ account: '${account}' }));\nexport const logIn = flow('log in', async () => {});\n`;

test('an app folder finds its flows by the file that defines them, after that file was imported', async (t) => {
  const cwd = tempDir(t, 'pb-apps-');
  writeFileSync(join(cwd, 'package.json'), '{ "type": "module" }\n');
  for (const [app, account] of [
    ['Portal', 'qa-user'],
    ['Billing', 'billing-user'],
  ]) {
    mkdirSync(join(cwd, 'apps', app), { recursive: true });
    writeFileSync(join(cwd, 'apps', app, 'flows.ts'), valuesFlow(account));
  }
  // As a run of a flow by name does: every flow file is imported before the app is prepared.
  await import(pathToFileURL(join(cwd, 'apps', 'Portal', 'flows.ts')).href);
  await import(pathToFileURL(join(cwd, 'apps', 'Billing', 'flows.ts')).href);
  assert.equal(await prepareApp('Portal', undefined, cwd), true);
  assert.equal(await prepareApp('Billing', undefined, cwd), true);
  assert.equal(appValues('Portal').account, 'qa-user');
  assert.equal(appValues('Billing').account, 'billing-user');
  assert.ok(appFlow('Portal', 'log in'));
  assert.notEqual(appFlow('Portal', 'values'), appFlow('Billing', 'values'));
});
