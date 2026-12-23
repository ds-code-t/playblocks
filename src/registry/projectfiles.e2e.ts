// The files of a project a run loads (a flow, a definition with code, the bodies of a profile and of the one it
// is nested in, a data file) import as its specs do, by a path alias of its tsconfig.json and with the ending
// left out, whatever package.json says a file of it is; and what they and a spec import alike is one file.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { freshProject } from '../../scripts/testkit.ts';
import { runTests } from '../config/index.ts';

const READS = `  expect(resolve('{{shop.main.name}} {{plain.name}} {{named.name}}')).toBe('helped plain named');
`;
const LOADS = `  await pb('run "Order", then ensure "{{ordered}} {{$fee()}}" is "helped helped"');
  profile('Pega/Claims');
  await pb('ensure "{{outer}} {{inner}}" is "helped helped"');
`;
const spec = (more: string, body: string) => `import { expect } from '@playwright/test';
import { pb, profile, resolve, test } from 'playblocks';
${more}
test('its files', async () => {
${body}  expect(globalThis.loads, 'run once, whoever asks for it').toBe(1);
});
`;
const saves = (name: string) => `import { pb, profile } from 'playblocks';
import { word } from '@help/word';

export default profile({}, async () => {
  await pb(\`save "\${word}" to the test as "${name}"\`);
});
`;
const FILES = {
  'tsconfig.json': '{ "compilerOptions": { "module": "preserve", "paths": { "@help/*": ["./help/*"] } } }\n',
  'playwright.config.ts':
    "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
  'help/word.ts': "export const word: string = 'helped';\nglobalThis.loads = (globalThis.loads ?? 0) + 1;\n",
  'data/shop/main.ts': "import { word } from '../../help/word';\n\nexport default { name: word };\n",
  'data/plain.ts': "export default { name: 'plain' };\n",
  'data/named.ts': "export const name = 'named';\n",
  'flows/order.ts': `import { flow, pb } from 'playblocks';
import { word } from '@help/word';

export default flow('Order', async () => {
  await pb(\`save "\${word}" to the test as "ordered"\`);
});
`,
  'profiles/default/template-functions/fee.ts': `import { define } from 'playblocks';
import { word } from '@help/word';

export default define('template function', 'fee', { about: 'What is owed.', inputs: {}, run: () => word });
`,
  'profiles/Pega/profile.ts': saves('outer'),
  'profiles/Pega/Claims/profile.ts': saves('inner'),
  // Each in a worker of its own: what is loaded first says how the rest is.
  'tests/own/both.spec.ts': spec(
    "import { word } from '../../help/word';\n\nexpect(word).toBe('helped');\n",
    READS + LOADS,
  ),
  'tests/own/data.spec.ts': spec('', READS + LOADS),
  'tests/own/files.spec.ts': spec('', LOADS + READS),
};

for (const [kind, pkg] of [
  ['that is a module', '{ "type": "module" }\n'],
  ['that is not one', '{ "type": "commonjs" }\n'],
  ['with no package.json', undefined],
])
  test(`the files of a project ${kind} import as its specs do`, async (t) => {
    const dir = freshProject(t, { ...FILES, ...(pkg ? { 'package.json': pkg } : {}) });
    const failures: string[] = [];
    for (const name of ['both', 'data', 'files'])
      await runTests(dir, { files: [`tests/own/${name}.spec.ts`] }).catch((e: Error) =>
        failures.push(`${name}: ${e.message}`),
      );
    assert.deepEqual(failures, []);
  });
