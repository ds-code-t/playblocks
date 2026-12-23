// What a run is handed from somewhere else, and one that goes on past its line: a thing kept in or named in
// another browser or app is that very thing in the flow, and a clean-up left for the test's end reads and
// saves where its line stood.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { test } from 'node:test';
import { freshProject, REPO } from '../../scripts/testkit.ts';
import { runTests } from '../config/index.ts';

const SPEC = `import { expect } from '@playwright/test';
import { afterTest, flow, pb, profile, resolve, step, test } from 'playblocks';

const is = (ref, want) => expect(resolve('{{' + ref + '}}'), ref).toEqual(want);
const rows = (names) => '<table>' + names
  .map((x) => '<tr><td>' + x + '</td><td><button onclick="this.textContent = 1">Edit</button></td></tr>')
  .join('') + '</table>';
const open = (name, names) =>
  pb('open a new Browser as "' + name + '", then navigate to "data:text/html,' + encodeURIComponent(rows(names)) + '"');
/** That one row of a browser was edited, and none in another. */
const edited = async (browser, row, other) => {
  await pb('in the "' + browser + '" Browser, ensure the "' + row + ' 1" Row is visible, then ensure exactly 1 "1" Button is visible');
  await pb('in the "' + other + '" Browser, ensure no "1" Button is visible');
};

flow('Edit', { inputs: { buyer: { kind: 'Row' } } }, async () => {
  const was = resolve('{{buyer.type}}: {{buyer.text}}');
  await pb('click the "Edit" Button in {{buyer}}');
  return was;
});
flow('Hand on', { inputs: { buyer: { kind: 'Row' } } }, async () => pb('run "Edit" passing "buyer" set to {{buyer}}'));
flow('Size', { inputs: { what: { kind: 'text' } } }, async ({ what }) => what);
flow('Type', { inputs: { what: { kind: 'data' } } }, async ({ what }) =>
  Array.isArray(what) ? what.map(String) : resolve('{{what.type}}: {{what.text}}'));

// Two browsers with rows of one name, so a row taken by its name in the line's own would be pressed there.
for (const [how, line] of Object.entries({
  'a saved row': 'run "Edit" passing "buyer" set to {{row}}',
  'a saved row in quotes': 'run "Edit" passing "buyer" set to "{{row}}"',
  'a part of a map': 'run "Edit" passing "buyer" set to {{m.buyer}}',
  'a whole map': 'run "Edit" passing "{{m}}"',
  'handed on by a flow': 'run "Hand on" passing "buyer" set to {{row}}',
  'said where it is': 'run "Edit" passing "buyer" set to (the 3rd Row in the "One" Browser)',
  'found in one that is there': 'run "Edit" passing "buyer" set to (the last Row in {{table}})',
}))
  test('from another browser: ' + how, async () => {
    await open('One', ['Ada', 'Bo', 'Cy']);
    await pb('save the 3rd Row as "row", then save the Table as "table"');
    await pb('save {{({"buyer": row})}} as "m"');
    await open('Two', ['Ada', 'Bo', 'Cy']);
    expect(await pb(line)).toBe('Row: Cy Edit');
    await edited('One', 'Cy', 'Two');
  });

test('what a loop goes through is handed over as it is, and a line in no browser that has one', async () => {
  await open('One', ['Ada', 'Bo']);
  await pb('for every Row as "r", run "Edit" passing "buyer" set to {{r}}');
  await pb('ensure exactly 2 "1" Buttons are visible');
  await open('Two', ['Cy']);
  await open('None', []);
  expect(await pb('run "Edit" passing "buyer" set to (the 1st Row in the "Two" Browser)')).toBe('Row: Cy Edit');
  expect(await pb('run "Type" passing "what" set to (every Row in the "One" Browser)')).toEqual(['Ada 1', 'Bo 1']);
  // Where the flow asks for a value, a thing over there is what it holds.
  expect(await pb('run "Size" passing "what" set to (the 1st Row in the "Two" Browser)')).toBe('Cy 1');
  expect(await pb('run "Size" passing "what" set to (the 2nd Row text in the "One" Browser)')).toBe('Bo 1');
  await expect(pb('run "Type" passing "what" set to (the "Nobody" Row in the "Two" Browser)', { timeout: 300 })).rejects.toThrow(
    /no Row is called "Nobody"/,
  );
  // The line is where it was.
  await pb('ensure no Row is visible');
});

test('from an app, and into one', async () => {
  await open('One', ['Ada']);
  await pb('open the "Orders" App');
  const bread = await pb('run "Type" passing "what" set to the 1st Row');
  expect(bread).toMatch(/^Row: Bread/);
  expect(await pb('run "Type" passing "what" set to (the 1st Row in the "One" Browser)')).toBe('Row: Ada Edit');
  await pb('switch to the "One" Browser');
  expect(await pb('run "Type" passing "what" set to (the 1st Row in the "Orders" App)')).toBe(bread);
  expect(await pb('in the "Orders" App, run "Type" passing "what" set to (the 1st Row in the "One" Browser)')).toBe('Row: Ada Edit');
});

const told = [];
flow('Clean up', { inputs: { id: { kind: 'text', default: 'none' } } }, async ({ id }) => {
  told.push(id + ' ' + (resolve('{{mine}}') ?? '-'));
  await pb('save "gone {{id}}" as "cleaned"');
});
test('left for the end, it reads and saves where its line stood', async () => {
  // Told last, once every one of them has run: the last that is left runs first.
  afterTest('see', () => {
    expect(told).toEqual(['7 -', 'none the test', 'none -', 'none the group', 'b the test', 'a the test', 'none the test', '5 the test']);
    is('$all(cleaned)', ['gone b', 'gone a', 'gone none', 'gone 5']);
    is('session.cleaned', 'gone none');
    is('session.key.cleaned', null);
    is('kept.cleaned', 'gone 7');
  });
  await pb('save "the test" as "mine"');
  await step('a group with an id', async () => {
    await pb('save "5" to the parent as "id"');
    await pb('run "Clean up" passing the current context when the test ends');
    await pb('run "Clean up" when the test ends');
    // Each pass of a loop leaves its own.
    await pb('for {{(["a", "b"])}} as "id", run "Clean up" passing the current context when the test ends');
  });
  await step('with a key', async () => {
    await pb('save "the group" as "mine"');
    await pb('run "Clean up" when the test ends');
  }, { name: 'session' });
  await step('in isolation', async () => {
    profile({ isolated: true });
    await pb('run "Clean up" when the test ends');
    // By the settings of its line, so this one leaves nothing in the test either.
    await pb('run "Clean up" passing the current context when the test ends');
    await pb('run "Clean up" passing "id" set to "7" when the test ends as "kept"');
  });
});

test('in the background, a pass of a loop reads what it was started with', async () => {
  const seen = [];
  flow('Later', async () => {
    await new Promise((r) => setTimeout(r, 300));
    seen.push(resolve('{{n}}'));
  });
  await step('a group', async () => {
    await pb('for {{(["a", "b"])}} as "n":', async () => {
      await pb('run "Later" passing the current context in the background as "' + resolve('{{n}}') + '"');
    });
  });
  await pb('wait for the "a" Step, then wait for the "b" Step');
  expect(seen).toEqual(['a', 'b']);
});

flow('Change', async () => {
  await pb('wait for "{{go}}"');
  const before = [resolve('{{id}}'), resolve('{{late}}')];
  await pb('set "id" to "changed", then insert "b" into {{order.items}}, then save "paid" as "order.status", then forget "old"');
  return before;
});
for (const how of ['', ' in the background'])
  test('what a run changes in the context it is passed is changed in the group' + how, async () => {
    await step('a group', async () => {
      await pb('save "1" to the parent as "id", then save "o" to the parent as "old"');
      await pb('save {{({"items": ["a"], "status": "open"})}} to the parent as "order"');
      if (!how) await pb('save "now" as "go"');
      await pb('run "Change" passing the current context' + how + ' as "change"');
      await pb('save "x" to the parent as "late"');
      if (how) await pb('save "now" as "go"');
      // It has what the group held as its line ran, and none of what came later.
      expect(await pb('wait for "{{change.$RETURN}}"')).toEqual(['1', null]);
      is('id', 'changed');
      is('order', { items: ['a', 'b'], status: 'paid' });
      is('old', null);
    });
  });

test('a value a line gives by its name fills the input of a run that is passed the context', async () => {
  await pb('given "what" is "2"');
  expect(await pb('run "Size" passing the current context')).toBe('2');
  await pb('given "what" is the 1st Row');
  await expect(pb('run "Size" passing the current context')).rejects.toThrow(
    /"what" names a thing.*handed it by its name \\(passing "what" set to \\{\\{what\\}\\}\\)/s,
  );
});
`;

test('what a run is handed from elsewhere, and what goes on past its line', async (t) => {
  const dir = freshProject(t, {
    'package.json': '{ "type": "module" }\n',
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1, reporter: 'line' });\n",
    'flowplaces.spec.ts': SPEC,
  });
  const window = join(REPO, 'src', 'driver-windows', 'fixtures', 'orders.uia.json');
  const s = await runTests(dir, {}, { ...process.env, PLAYBLOCKS_UIA_FIXTURE: window }).catch((e) => {
    console.log((e as Error).message);
    throw e;
  });
  assert.deepEqual([s.passed, s.failed, s.flaky], [14, 0, 0], JSON.stringify(s.failures, null, 1));
});

test('a test run by a line, in a new project that keeps no records', (t) => {
  const dir = freshProject(t, {
    'package.json': '{ "type": "module" }\n',
    'playwright.config.ts': "import { defineConfig } from 'playblocks';\nexport default defineConfig({});\n",
    'one.spec.ts': `import { pb, test } from 'playblocks';\ntest('one', async () => { await pb('save "1" as "a"'); });\n`,
    'runs.spec.ts': `import { expect } from '@playwright/test';
import { pb, test } from 'playblocks';
test('runs it', async () => {
  expect(await pb('run test "one.spec.ts > one"')).toEqual({ a: '1' });
});
`,
  });
  const cli = ['node_modules/@playwright/test/cli.js', 'test', 'runs.spec.ts', '--reporter=line'];
  const r = spawnSync(process.execPath, cli, { cwd: dir, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout + r.stderr);
});
