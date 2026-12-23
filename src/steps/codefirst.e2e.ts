// What a profile defines by code is there for the test's own code from where its block begins: the first thing
// read there, in front of any line, reads as it does after one. Where a block begins with no wait
// (`profile('Shop')` in the middle of a test) the first read that can wait brings it, and one that cannot says
// so. Each case has a profile of its own, since a file is imported once in a process.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { test } from 'node:test';
import { codeText } from '../registry/index.ts';
import { defineIn, freshProject } from '../../scripts/testkit.ts';
import { runTests } from '../config/index.ts';

const SPEC = `import { expect } from '@playwright/test';
import { flow, log, pb, profile, repeat, resolve, resolveAsync, test } from 'playblocks';

const read = (is: string) => async () => { expect(resolve('{{$fee()}}')).toBe(is); };
const block = (name: string) => ({ type: 'container', profile: name }) as const;
const message = (run: () => unknown) => { try { run(); return ''; } catch (e) { return (e as Error).message; } };
flow('Its own', { profile: 'Flow' }, read('Flow fee'));
flow('Its caller', read('Caller fee'));

test('the first thing a test reads in code', async () => {
  expect(resolve('{{$fee()}} {{$oddId("13")}}')).toBe('default fee 13');
  expect(() => resolve('{{$oddId("12")}}')).toThrow('it is even');
});
test('a group', () => log('a group', read('Group fee'), block('Group')));
test('a flow of a profile', () => pb('run "Its own"'));
test('a flow in a block of one', () => log('a group', () => pb('run "Its caller"'), block('Caller')));
test('a loop', () => repeat({ times: 1, profile: 'Loop' }, read('Loop fee')));
test('steps under a line', () => pb('2 times:', { profile: 'Line' }, read('Line fee')));
test("a profile's body", async () => {
  await log('a group', async () => { expect(resolve('{{seen}}')).toBe('Body fee'); }, block('Body'));
});

test('a profile switched on in the middle of a test', async () => {
  profile('Middle');
  expect(message(() => resolve('{{$fee()}}'))).toBe('the \`run\` of "fee" is code (profiles/Middle/template-functions/fee.ts), and it is not here yet');
  expect(await resolveAsync('{{$fee()}}')).toBe('Middle fee');
  expect(resolve('{{$fee()}}')).toBe('Middle fee');
});

test('what a user is known by', async () => {
  expect(message(() => resolve('{{$USERS.Ada.role}}'))).toContain('profiles/default/users/ada.ts), and it is not here yet');
  expect(await resolveAsync('{{$USERS.Ada.role}}')).toBe('admin');
  expect(resolve('{{$USERS.Ada.role}}')).toBe('admin');
});

test('a file that cannot be run is told by what reads it, and stops nothing else', async () => {
  await log('a group', async () => {
    expect(resolve('{{$total()}}')).toBe('a total');
    const why = /profiles\\/Broken\\/template-functions\\/fee\\.ts cannot be run: .*nowhere/;
    expect(message(() => resolve('{{$fee()}}'))).toMatch(why);
    await expect(resolveAsync('{{$fee()}}')).rejects.toThrow(why);
    await expect(pb('save "1" as "x"')).rejects.toThrow(why);
  }, block('Broken'));
});

test('a value type whose code does not do what its examples say stops each line, not the first alone', async () => {
  profile('Wrong');
  for (const _ of [1, 2]) await expect(pb('save "1" as "x"')).rejects.toThrow('the value type "even-id" does not do what its examples say');
});
`;

test("a definition's code is there for what a test's own code reads first", async (t) => {
  const dir = freshProject(t, {
    'package.json': '{ "type": "module" }\n',
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    'tests/codefirst.spec.ts': SPEC,
  });
  const fee = (profile: string) =>
    defineIn(dir, 'template function', 'fee', { run: codeText(`() => '${profile} fee'`) }, profile);
  for (const p of ['default', 'Group', 'Flow', 'Caller', 'Loop', 'Line', 'Body', 'Middle', 'Wrong']) fee(p);
  writeFileSync(
    `${dir}/profiles/Body/profile.ts`,
    "import { data, profile, resolve } from 'playblocks';\n\nexport default profile({}, async () => {\n  data.set('seen', resolve('{{$fee()}}'));\n});\n",
  );
  const id = (is: number, why: string) => ({
    writings: ['\\d+'],
    reads: { 13: '13' },
    narrows: codeText(`(plain) => (Number(plain) % 2 === ${is} ? undefined : '${why}')`),
  });
  defineIn(dir, 'value type', 'odd-id', id(1, 'it is even'));
  defineIn(dir, 'value type', 'even-id', id(0, 'it is odd'), 'Wrong');
  defineIn(dir, 'user', 'Ada', { values: codeText("() => ({ role: 'admin' })") });
  defineIn(dir, 'template function', 'total', { run: codeText("() => 'a total'") }, 'Broken');
  const broken = fee('Broken');
  writeFileSync(broken, `import './nowhere.ts';\n${readFileSync(broken, 'utf8')}`);
  const { failures, passed } = await runTests(dir, {});
  assert.deepEqual({ failures, passed }, { failures: [], passed: 11 });
});
