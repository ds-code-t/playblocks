// A line that is given a profile of its own runs under it to its end, and nothing after it does: a step kept
// for the run asks its check under it, who acts by it goes with it, what it knows as a secret is one, and
// a line that would lose it, or that names a profile there is none of, is a failed step like any other.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';
import { defineIn, filesLeft, freshProject, standsIn } from '../../scripts/testkit.ts';
import { runTests } from '../config/index.ts';
import { listRecords, readLog, resultsDir } from '../records/index.ts';

const SPEC = `import { expect, log, pb, resolve, test } from 'playblocks';

const PAGE = '<label>Shopcode <input></label><table>' + ['Ada', 'Bo', 'Cy'].map((n) =>
  '<tr aria-label="' + n + '"><td>' + n + '</td><td><button>Pick</button></td></tr>').join('') + '</table>';
const pega = { profile: 'Pega' };
const refused = (line: string, opts = {}) => pb(line, { timeout: 500, ...opts }).then(() => 'it ran', (e: Error) => e.message);
test.beforeEach(({ page }) => page.setContent(PAGE));

for (const n of [1, 2, 3])
  test('kept ' + n, async () => {
    const kept = (name: string, check: string) =>
      pb('save the cheap Row as "row", then log "ran ' + name + '"', { ...pega, name, reuse: 'run', check });
    await kept('one', 'ensure the "Bo" Row is cheap');
    await kept('each', 'ensure the "Cy" Row is cheap');
    expect(resolve('{{one.row.label}}')).toBe('Bo');
    expect(await refused('ensure the "Bo" Row is cheap')).toContain('"cheap" is not a known word');
  });

test('a given line and a whenever line hold no profile', async () => {
  const lost = 'with no steps under it holds no settings';
  expect(await refused('given "z" is the cheap Row', pega)).toContain('a given line ' + lost);
  expect(await refused('whenever a step ends, log "x"', pega)).toContain('a whenever line ' + lost);
  // With steps under it, it is theirs.
  await pb('given "z" is the cheap Row', pega, () => pb('ensure {{z}} is the "Bo" Row'));
  // What it names is looked for where it is used, and what no profile there tells is no "there is none".
  await log('in', async () => {
    await pb('given "z" is the cheap Row');
    await pb('ensure {{z}} exists');
    for (const line of ['ensure {{z}} does not exist', 'click {{z}}']) {
      await pb('given "z" is the cheap Row');
      expect(await refused(line, { profile: 'Shop' })).toContain('nothing says how \`cheap\` shows here');
    }
    await pb('given "z" is the "Pick" Button in the cheap Row');
    expect(await refused('ensure {{z}} is not visible', { profile: 'Shop' })).toContain('nothing says how \`cheap\`');
  }, { type: 'container', ...pega });
});

test('no such profile', async () => {
  expect(await refused('log "never"', { profile: 'Nope' })).toBe('no profile "Nope"');
});

test('who acts by it goes with it', async () => {
  await pb('User "Vera" saves "{{$USER.role}}" as "role"', pega);
  expect(resolve('{{role}}')).toBe('boss');
  expect(resolve('{{$USER.name}}')).toBeNull();
  await pb('log "nobody acts"');
  await pb('User "Vera" clicks the "Pick" Button in the "Bo" Row', pega, async () => {
    expect(resolve('{{$USER.name}}')).toBe('Vera');
    await pb('ensure "{{$USER.role}}" is "boss"');
  });
  expect(resolve('{{$USER.name}}')).toBeNull();
  // One that the project has acts on, as after any line.
  await pb('User "Alice" clicks the "Pick" Button in the "Bo" Row', pega);
  expect(resolve('{{$USER.role}}')).toBe('admin');
  await pb('User "Vera" clicks the "Pick" Button in the "Bo" Row', pega);
  expect(resolve('{{$USER.role}}')).toBe('admin');
});

// Joined here, so that no file of the project holds one.
const code = (n: number) => ['Kv7', 'Mz' + n, 'qZ9'].join('x');
test('a secret that a check says', async () => {
  await refused('try the "Shopcode" Textbox is "' + code(4) + '"', pega);
});
test('a secret that it types', async () => {
  await pb('enter "' + code(5) + '" into the "Shopcode" Textbox', pega);
  await pb('clear the "Shopcode" Textbox');
});

test('what is at its head and in its body holds for the line', async () => {
  await pb('log "a step"', { profile: 'Loud' });
  expect(resolve('{{heard}}')).toBe('loud');
  await pb('log "another"');
  expect(resolve('{{$all(heard)}}')).toEqual(['loud']);
});
`;

test('a line under a profile of its own', async (t) => {
  const dir = freshProject(t, {
    'package.json': '{ "type": "module" }\n',
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    'tests/own.spec.ts': SPEC,
    'profiles/Shop/profile.ts': "import { profile } from 'playblocks';\n\nexport default profile({});\n",
    'profiles/Loud/profile.ts':
      'import { pb, profile } from \'playblocks\';\n\nexport default profile({}, async () => {\n  await pb(\'whenever a step starts, save "loud" to the test as "heard"\');\n});\n',
  });
  defineIn(
    dir,
    'state',
    'cheap',
    { about: 'Its price is low.', meaning: { shows: '[aria-label=Bo]' } },
    'Pega',
  );
  defineIn(dir, 'secret field', 'code', { words: ['shopcode'] }, 'Pega');
  defineIn(dir, 'user', 'Vera', { values: { role: 'boss' } }, 'Pega');
  defineIn(dir, 'user', 'Alice', { values: { role: 'admin' } });
  const { failures, passed } = await runTests(dir, {});
  assert.deepEqual({ failures, passed }, { failures: [], passed: 9 });
  // The one whose check holds ran once, and the one whose check does not ran in each test, and says why.
  const runs = listRecords(resultsDir(dir));
  const said = (title: string, words: RegExp) =>
    readLog(join(resultsDir(dir), runs.find((r) => r.test.title === title)!.id)).filter((e) =>
      words.test(String(e.msg)),
    );
  const ran = [1, 2, 3].map((n) => said(`kept ${n}`, /^ran |works no more/).map((e) => String(e.msg)));
  const again =
    'what "each" left earlier in this run works no more (ensure the "Cy" Row is cheap): it runs again';
  assert.deepEqual(ran, [
    ['ran one', 'ran each'],
    [again, 'ran each'],
    [again, 'ran each'],
  ]);
  // The line that could not run is a step that failed.
  const [none] = said('no such profile', /log "never"/).filter((e) => e.k === 'step');
  assert.match(JSON.stringify(none), /no profile/);
  assert.deepEqual(standsIn(filesLeft(dir), /Kv7xMz\dxqZ9/g), []);
});
