// Definitions that lead somewhere, in a plain run: a state told by a query of any kind is so where the
// query finds the element and is not where it does not; a correction holds from the moment its condition
// does, on a page that stands still; one that cannot be asked, and code that cannot be run, name their
// file; and a profile exported as one of its own has its code with all it needs.
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { defineIn, freshProject } from '../../scripts/testkit.ts';
import { main } from '../cli/index.ts';
import { runTests } from '../config/index.ts';
import { codeText } from '../registry/index.ts';

const WAYS: Record<string, string> = {
  bycss: '.hot',
  byrole: 'role=button[name="Go"]',
  bytext: 'text=Go',
  byname: '@checkout.go',
  bothways: '@checkout.go AND role=button',
  byquery: 'css=.hot AND NOT css=.b2',
  bywords: 'the "Go" Button',
};

const SPEC = `import { expect } from '@playwright/test';
import { pb, profile, test } from 'playblocks';

const said = (line: string) => pb(line, { timeout: 400 }).then(() => 'it held', (e: Error) => e.message);
test.beforeEach(async ({ page }) => {
  await page.setContent(\`<button class="hot">Go</button><button class="b2">Stay</button>
    <div class="deal"><b>Ada</b></div><div class="deal">Bo</div><span id="save">Send it</span>\`);
});

for (const state of ${JSON.stringify(Object.keys(WAYS))})
  test('a state told ' + state, async () => {
    await pb('ensure the "Go" Button is ' + state + ', and ensure the "Stay" Button is not ' + state);
    await pb('ensure exactly 1 ' + state + ' Button exists');
    for (const line of ['ensure the "Go" Button is not ' + state, 'ensure the "Stay" Button is ' + state])
      expect(await said(line), line).not.toBe('it held');
  });

test('a type tells a state of its own by a query', async () => {
  await pb('ensure the 1st Deal Card is settled, and ensure the 2nd Deal Card is not settled');
  expect(await said('ensure the 2nd Deal Card is settled')).not.toBe('it held');
});

test('a correction holds from when its condition does, and no longer', async () => {
  await pb('ensure no "Send it" Button exists');
  // At once: a page that stands still is not read again for a while by itself.
  await pb('save "on" as "mended"');
  await pb('ensure the "Send it" Button is visible', { timeout: 1000 });
  await pb('save "off" as "mended"');
  await pb('ensure no "Send it" Button exists', { timeout: 1000 });
});

test('a correction that cannot be asked names its file', async () => {
  profile('Lost');
  expect(await said('click the "Go" Button')).toMatch(/profiles\\/Lost\\/tree-corrections\\/lost\\.ts: unknown named selector @nope/);
});

test('code that cannot be run names its file', async () => {
  profile('Broken');
  expect(await said('click the "Go" Button')).toMatch(/profiles\\/Broken\\/template-functions\\/fee\\.ts cannot be run: .*nowhere/);
});

test('code copied into a profile of its own runs there', async () => {
  profile('Flat');
  await pb('save "{{$fee(2)}}" as "cost", and ensure "{{cost}}" equals "4.2"');
  expect(await said('save "{{$fee()}}" as "none"')).toMatch(/the total of \\$fee is/);
  expect(await said('save "{{$told()}}" as "none"')).toMatch(/the what of \\$told is any value, and this is nothing/);
});
`;

test('states, corrections and code lead where their definitions say, in a plain run', async (t) => {
  const dir = freshProject(t, {
    'package.json': '{ "type": "module" }\n',
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    'tests/leads.spec.ts': SPEC,
    'lib/twice.ts': 'export const twice = (n: number) => n * 2;\n',
  });
  defineIn(dir, 'named selector', 'checkout.go', { query: 'role=button[name="Go"]' });
  for (const [state, shows] of Object.entries(WAYS))
    defineIn(dir, 'state', state, { about: 'It is hot.', meaning: { shows } });
  defineIn(dir, 'state', 'settled', { about: 'It is done with.' });
  defineIn(dir, 'element type', 'Deal Card', {
    css: '.deal',
    formsConfirmed: true,
    states: { settled: 'css=.deal AND (css=.deal:has(b))' },
  });
  defineIn(dir, 'tree correction', 'send', {
    find: 'css=#save',
    role: 'button',
    while: '{{($default(mended, "off") = "on")}}',
  });
  const needing = (file: string, more: string) =>
    writeFileSync(
      file,
      readFileSync(file, 'utf8').replace("from 'playblocks';\n", `from 'playblocks';\n${more}`),
    );
  const inputs = { total: { kind: 'number' } };
  needing(
    defineIn(dir, 'template function', 'fee', {
      inputs,
      run: codeText('({ total }) => twice(total) * (1 + rate)'),
    }),
    "import { twice } from '../../../lib/twice.ts';\n\nconst rate = 0.05;\n",
  );
  defineIn(dir, 'template function', 'told', {
    inputs: { what: { kind: 'data' } },
    run: codeText('({ what }) => String(what)'),
  });
  defineIn(dir, 'tree correction', 'lost', { find: '@nope', role: 'button' }, 'Lost');
  needing(
    defineIn(dir, 'template function', 'fee', { inputs, run: codeText('() => gone()') }, 'Broken'),
    "import { gone } from './nowhere.ts';\n",
  );
  mkdirSync(join(dir, 'profiles/Pega'), { recursive: true });
  defineIn(dir, 'template function', 'fee', { above: true, about: 'Ours.' }, 'Pega');
  const out = await main(['profile.export', 'Pega', '--to', 'Flat'], { out: () => {}, cwd: dir, env: {} });
  assert.ok(out.ok, JSON.stringify(out.err));
  const { passed } = await runTests(dir, {});
  assert.equal(passed, Object.keys(WAYS).length + 5);
});
