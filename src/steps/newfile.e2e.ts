// A file a step makes on the spot: the page is given what the step says, a plain one stays with the
// test's output, and one that holds a secret stands in no file of the run and is gone with the test.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { filesLeft, freshProject } from '../../scripts/testkit.ts';
import { runTests } from '../config/index.ts';

const SPEC = `import { writeFileSync } from 'node:fs';
import { expect } from '@playwright/test';
import { data, pb, test } from 'playblocks';
// Put together here, so the test's own source, which a report quotes, does not hold it.
const secret = ['kestrel', 'moon'].join('-');
test('files', async ({ page }) => {
  await page.setContent('<label>Upload <input type="file" id="up"></label>');
  const given = () => page.locator('#up').evaluate(async (e) => { const f = e.files[0]; return [f.name, await f.text()]; });
  await pb('attach a new "plain.txt" File containing "hello" to the "Upload" File Upload');
  expect(await given()).toEqual(['plain.txt', 'hello']);
  await pb('attach a new "key.txt" File containing "{{secret:KEY}}" to the "Upload" File Upload, then save it as "made"');
  expect(await given()).toEqual(['key.txt', secret]);
  writeFileSync('where.json', JSON.stringify(data.get('made').file));
});
`;

test('a new file that holds a secret goes with the test; a plain one stays with its output', async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1, preserveOutput: 'always' });\n",
    'files.spec.ts': SPEC,
  });
  await runTests(dir, {}, { ...process.env, PLAYBLOCKS_SECRET_KEY: 'kestrel-moon' });
  const files = filesLeft(dir);
  assert.deepEqual(
    files.filter(([, text]) => text.includes('kestrel-moon')).map(([p]) => p),
    [],
  );
  assert.ok(files.some(([p, text]) => p.endsWith('/plain.txt') && text === 'hello'));
  const where = JSON.parse(readFileSync(join(dir, 'where.json'), 'utf8')) as string;
  assert.match(where, /key\.txt$/);
  assert.equal(existsSync(where), false);
});
