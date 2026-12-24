import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { defineIn, REPO, tempDir } from '../../scripts/testkit.ts';
import { main } from '../cli/index.ts';

interface CheckProblem {
  file: string;
  line: number;
  problem: string;
}

test('keys, check, and bookmark through the CLI', async (t) => {
  const cwd = tempDir(t, 'pb-keys-');
  mkdirSync(join(cwd, 'data', 'deep'), { recursive: true });
  writeFileSync(join(cwd, 'data', 'users.yaml'), 'admin:\n  name: Ada\n');
  writeFileSync(join(cwd, 'orders.call.json'), '{"method":"GET","url":"/x"}');
  writeFileSync(join(cwd, 'package.json'), '{"name":"x"}');
  writeFileSync(
    join(cwd, 'a.spec.ts'),
    [
      "import { test, pb } from 'playblocks';",
      "test('t', async () => {",
      `  await pb('enter "{{users.admin.name}}" into the "Name" Textbox');`,
      `  await pb('save the "Id" Text as "id"');`,
      `  await pb('dance with the "Save" Button');`,
      `  await pb('enter "{{$nope(users)}}" into the "Name" Textbox');`,
      '});',
      '',
    ].join('\n'),
  );
  const cli = (...a: string[]) => main(a, { out: () => {}, cwd, env: {} });
  const keys = (await cli('keys.list')).items as { key: string; kind: string; file: string }[];
  assert.deepEqual(
    keys.map((k) => `${k.kind}:${k.key}`),
    ['call:orders', 'data:users'],
  );
  assert.deepEqual(((await cli('keys.show', 'users')).items![0] as { value: unknown }).value, {
    admin: { name: 'Ada' },
  });
  const where = (await cli('keys.where', 'users')).items![0] as { used: { line: number }[] };
  assert.deepEqual(
    where.used.map((u) => u.line),
    [3, 6],
  );
  const ex = (await cli('keys.explain', '{{users.admin.name}}')).items![0] as {
    value: string;
    refs: { layers: string[] }[];
  };
  assert.equal(ex.value, 'Ada');
  assert.deepEqual(ex.refs[0].layers, ['data']);
  const problems = (await cli('check')).items as { line: number; problem: string }[];
  assert.ok(
    problems.some((p) => p.line === 5 && /^cannot read "dance with the "Save" Button": /.test(p.problem)),
  );
  assert.ok(problems.some((p) => p.line === 6 && /unknown function "nope"/.test(p.problem)));
  // keys.write changes one value and keeps comments.
  writeFileSync(join(cwd, 'data', 'users.yaml'), '# people\nadmin:\n  name: Ada # the owner\n');
  assert.ok((await cli('keys.write', 'users.admin.name', '"Bo"')).ok);
  assert.equal(
    readFileSync(join(cwd, 'data', 'users.yaml'), 'utf8'),
    '# people\nadmin:\n  name: Bo # the owner\n',
  );
  const b = (await cli('bookmark', 'a.spec.ts', '4', '--name', 'saveId')).items![0] as { id: string };
  assert.match(b.id, /^s[a-z0-9]{5}$/);
  const text = readFileSync(join(cwd, 'a.spec.ts'), 'utf8');
  assert.ok(
    text.includes(`await pb('save the "Id" Text as "id"', { id: '${b.id}', name: 'saveId' });`),
    text,
  );
  const again = (await cli('bookmark', 'a.spec.ts', '4')).items![0] as { id: string; changed: boolean };
  assert.deepEqual([again.id, again.changed], [b.id, false]);
  // Other options survive (commas inside strings too); names are quoted safely.
  writeFileSync(
    join(cwd, 'b.spec.ts'),
    `  await pb('click the "Save" Button', { timeout: 500, note: 'a, b' });\n`,
  );
  const c = (await cli('bookmark', 'b.spec.ts', '1', '--name', "Bo's id")).items![0] as { id: string };
  assert.equal(
    readFileSync(join(cwd, 'b.spec.ts'), 'utf8'),
    `  await pb('click the "Save" Button', { timeout: 500, note: 'a, b', id: '${c.id}', name: 'Bo\\'s id' });\n`,
  );
  // A call over several lines, with nested options and steps nested under it.
  writeFileSync(
    join(cwd, 'c.spec.ts'),
    `  await pb(\n    'click the "Save" Button',\n    { profile: { stepPause: 5 } },\n    async () => {\n      await pb('click the "OK" Button');\n    },\n  );\n`,
  );
  const d = (await cli('bookmark', 'c.spec.ts', '1')).items![0] as { id: string };
  assert.equal(
    readFileSync(join(cwd, 'c.spec.ts'), 'utf8'),
    `  await pb(\n    'click the "Save" Button',\n    { profile: { stepPause: 5 }, id: '${d.id}' },\n    async () => {\n      await pb('click the "OK" Button');\n    },\n  );\n`,
  );
  // keys.write refuses prototype keys, and a whole-file write keeps the file's own key line.
  const bad = await cli('keys.write', 'users.__proto__.x', '1');
  assert.match(JSON.stringify(bad), /not a writable key path/);
  writeFileSync(join(cwd, 'data', 'deep', 'people.yaml'), '$key: staff\nadmin: Ada\n');
  assert.ok((await cli('keys.write', 'staff', '{"admin":"Bo"}')).ok);
  assert.equal(readFileSync(join(cwd, 'data', 'deep', 'people.yaml'), 'utf8'), '$key: staff\nadmin: Bo\n');
  // A nested "key" field in JSON data does not rename the file's key.
  writeFileSync(join(cwd, 'data', 'deep', 'cfg.json'), '{"a":{"key":"zzz"}}');
  assert.ok(((await cli('keys.list')).items as { key: string }[]).some((k) => k.key === 'cfg'));
});

test('the spec list is in natural order: 2 before 10', async () => {
  const { mkdirSync, writeFileSync } = await import('node:fs');
  const { join } = await import('node:path');
  const { tmpdir } = await import('node:os');
  const { mkdtempSync, rmSync } = await import('node:fs');
  const dir = mkdtempSync(join(tmpdir(), 'pb-natural-'));
  try {
    mkdirSync(join(dir, 'tests'));
    for (const n of ['1-a', '10-b', '2-c', '11-d']) writeFileSync(join(dir, 'tests', `${n}.spec.ts`), '');
    const { main } = await import('../cli/index.ts');
    const e = await main(['spec', 'list'], { out: () => {}, cwd: dir, env: {} });
    assert.deepEqual(e.items, [
      'tests/1-a.spec.ts',
      'tests/2-c.spec.ts',
      'tests/10-b.spec.ts',
      'tests/11-d.spec.ts',
    ]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("check reads each step with the grammar of the blocks around it: a block's own profile that changes words is proved like any profile", async (t) => {
  const cwd = tempDir(t, 'pb-blockgrammar-');
  writeFileSync(join(cwd, 'package.json'), '{"name":"x"}');
  const archived =
    "{ grammar: { words: [{ key: 'archived', kind: 'state', about: 'Moved to the archive.' }], meanings: { 'state:archived': { shows: '.archived' } } } }";
  writeFileSync(
    join(cwd, 'a.spec.ts'),
    [
      "import { test, pb, log, profile } from 'playblocks';",
      "test('t', async () => {",
      "  await log('Archive', async () => {",
      `    await pb('ensure the "Case" Row is archived');`,
      `  }, { type: 'container', profile: ${archived} });`,
      `  await pb('ensure the "Case" Row is archived');`,
      '});',
      "test('u', async () => {",
      `  profile(${archived});`,
      `  await pb('ensure the "Case" Row is archived');`,
      '});',
      "test('v', async () => {",
      "  profile({ grammar: { words: [{ key: 'click', kind: 'state' }] } });",
      `  await pb('click the "Save" Button');`,
      '});',
      '',
    ].join('\n'),
  );
  const r = await main(['check'], { out: () => {}, cwd, env: {} });
  const problems = (r.items as { line: number; problem: string }[]).map(
    (p) => `${p.line} ${p.problem.slice(0, 60)}`,
  );
  // Inside the block and after the statement it reads; outside the block it does not; the clash is refused.
  assert.equal(problems.length, 2, JSON.stringify(problems));
  assert.match(problems[0], /^6 cannot read /);
  assert.match(problems[1], /^14 /);
  assert.match(
    (r.items as { problem: string }[])[1].problem,
    /^the own profile of block 1 from the outside's grammar does not load: "click" is already a word/,
  );
});

test("check asks about a type's name spelt nearly like one there is, and says it is a question", async (t) => {
  const cwd = tempDir(t, 'pb-slip-');
  writeFileSync(join(cwd, 'package.json'), '{"name":"x"}');
  defineIn(cwd, 'element type', 'Promo Card', { query: 'css=.promo' });
  writeFileSync(
    join(cwd, 'a.spec.ts'),
    [
      "import { test, pb } from 'playblocks';",
      "test('t', async () => {",
      `  await pb('click the "Go" Chekbox');`,
      `  await pb('click the "Go" Checkbox');`,
      `  await pb('click the "Spring" Promo Card, then click the "Mine" Octopus');`,
      `  if (await pb.test('the "Go" Buton is visible')) await pb('click the "Go" Button');`,
      '});',
      '',
    ].join('\n'),
  );
  const items = (await main(['check'], { out: () => {}, cwd, env: {} })).items as {
    line: number;
    problem: string;
    hint?: string;
  }[];
  assert.deepEqual(
    items.map((p) => [p.line, p.hint, /\(is it (.*?)\?\)/.exec(p.problem)?.[1]]),
    [
      [3, 'unknown-type', '"Checkbox"'],
      [6, 'unknown-type', '"Button"'],
    ],
  );
});

test('check names a definition that is wrong, one in no profile, and what stands beside one', async (t) => {
  const cwd = tempDir(t, 'pb-defs-');
  const files: Record<string, string> = {
    'package.json': '{ "type": "module" }\n',
    // Only a folder: no profile.ts in it, nor around it.
    'profiles/Loose/shortcuts/paste.ts': "export default define('shortcut', 'Paste', 'off');\n",
    'profiles/Loose/card.ts': "export default define('element type', 'Card', { css: '.card' });\n",
    'profiles/Shop/profile.ts': 'export default profile({});\n',
    'profiles/Shop/wrong.ts': "export default define('shortcut', 'Wave', { keys: 'Control+W' });\n",
    'profiles/default/words/beside.ts':
      "export default define('shortcut', 'Paste', 'off');\n\nconsole.log('never read');\n",
    // A type a run refuses, though no spec names it.
    'profiles/default/card.ts':
      "export default define('element type', 'Order Card', { css: '.card', nonsense: 3 });\n",
    // A file that is no TypeScript says what it is wrong in, and no other is kept from being read.
    'profiles/default/broken.ts': "export default define('state', 'dim', {\n",
  };
  for (const [file, text] of Object.entries(files)) {
    mkdirSync(dirname(join(cwd, file)), { recursive: true });
    writeFileSync(join(cwd, file), text);
  }
  const said = ((await main(['check'], { out: () => {}, cwd, env: {} })).items as CheckProblem[]).map(
    (p) => `${p.file}:${p.line} ${p.problem}`,
  );
  const none = 'this definition lies in no profile';
  assert.ok(said.some((s) => s.startsWith(`profiles/Loose/shortcuts/paste.ts:0 ${none}`)));
  assert.ok(said.some((s) => s.startsWith(`profiles/Loose/card.ts:0 ${none}`)));
  assert.ok(said.some((s) => /^profiles\/Shop\/wrong\.ts:0 .*keys/.test(s)));
  assert.ok(said.some((s) => /^profiles\/default\/words\/beside\.ts:3 .*console\.log/.test(s)));
  const once = (what: RegExp) => assert.equal(said.filter((s) => what.test(s)).length, 1, said.join('\n'));
  once(/^profiles\/default\/card\.ts:0 not an element type: "nonsense" is no part/);
  once(/^profiles\/default\/broken\.ts.* cannot be read/);
});

test("another name of a project's own Row or Dropdown reads as the type, tags and all, and check tells two included profiles that define one type", async (t) => {
  const cwd = tempDir(t, 'pb-othernames-');
  const problems = async () =>
    (
      (await main(['check'], { out: () => {}, cwd, env: {} })).items as { line: number; problem: string }[]
    ).map((p) => `${p.line} ${p.problem}`);
  writeFileSync(join(cwd, 'package.json'), '{"name":"x"}');
  defineIn(cwd, 'element type', 'Dropdown', { css: '.pick', aliases: ['Picker'], tags: ['choosable'] });
  defineIn(cwd, 'element type', 'Row', { css: '.line', aliases: ['Line'], tags: ['draggable'] });
  writeFileSync(
    join(cwd, 'a.spec.ts'),
    [
      "import { test, pb } from 'playblocks';",
      "test('t', async () => {",
      `  await pb('select "A" from the "Mine" Picker, then ensure exactly 2 Pickers are visible');`,
      `  await pb('drag the 1st Line to the 2nd Line, then click every Row');`,
      `  await pb('select "A" from the 1st Line');`,
      '});',
      '',
    ].join('\n'),
  );
  const [only, ...more] = await problems();
  assert.match(only!, /^5 .*"select" needs the tag choosable/);
  assert.deepEqual(more, []);
  const known = await main(['grammar.lookup', 'Picker'], { out: () => {}, cwd, env: {} });
  assert.match(JSON.stringify(known.items), /"key":"Dropdown"/);
  mkdirSync(join(cwd, 'profiles', 'Shop'), { recursive: true });
  writeFileSync(
    join(cwd, 'profiles', 'Shop', 'profile.ts'),
    "import { profile } from 'playblocks';\nexport default profile({ includes: ['builtin:ag-grid', 'builtin:mui'] });\n",
  );
  assert.match(
    (await problems()).join('\n'),
    /"Shop": the element type "row" is defined by "builtin:ag-grid"/,
  );
});

test('check says of a line it refuses why, as the run does', async (t) => {
  const cwd = tempDir(t, 'pb-cause-');
  writeFileSync(
    join(cwd, 'a.spec.ts'),
    `import { test, pb } from 'playblocks';\ntest('a', async () => {\n  await pb('set the "priority" setting to "9"');\n});\n`,
  );
  const [only, ...more] = (await main(['check'], { out: () => {}, cwd, env: {} })).items as {
    line: number;
    problem: string;
    cause?: string;
  }[];
  assert.deepEqual([only!.line, more.length], [3, 0]);
  assert.match(only!.cause!, /set it on the block that opens the browser or the app/);
});

test("check, grammar.lookup and grammar.read know a named profile's own types where it is switched on", async (t) => {
  const cwd = tempDir(t, 'pb-namedtypes-');
  const cli = async (...a: string[]) => main(a, { out: () => {}, cwd, env: {} });
  writeFileSync(join(cwd, 'package.json'), '{"name":"x"}');
  defineIn(
    cwd,
    'element type',
    'Dropdown',
    { css: '.pick', aliases: ['Chooser'], tags: ['choosable'] },
    'Shop',
  );
  defineIn(cwd, 'element type', 'Promo Card', { css: '.promo', tags: ['draggable'] }, 'Shop');
  const line = 'select "A" from the "Size" Chooser';
  writeFileSync(
    join(cwd, 'a.spec.ts'),
    [
      "import { test, pb, profile } from 'playblocks';",
      "test('shop', async () => {",
      "  profile('Shop');",
      `  await pb('${line}');`,
      `  await pb('drag the 1st Promo Card to the "Size" Chooser');`,
      `  await pb('select "A" from the 1st Promo Card');`,
      '});',
      "test('none', async () => {",
      `  await pb('${line}');`,
      `  await pb('${line}', { profile: 'Shop' });`,
      '});',
      "test('lost', async () => {",
      "  profile('Shpo');",
      `  await pb('${line}');`,
      '});',
      '',
    ].join('\n'),
  );
  const problems = (await cli('check')).items as { line: number; problem: string }[];
  assert.deepEqual(
    problems.map((p) => p.line),
    [6, 9, 14],
  );
  assert.match(problems[0]!.problem, /"select" needs the tag choosable, which the Promo Card type/);
  assert.match(problems[2]!.problem, /no profile "Shpo"/);
  const said = async (...a: string[]) => JSON.stringify((await cli(...a)).items);
  assert.match(await said('grammar.lookup', 'Chooser', '--profile', 'Shop'), /"key":"Dropdown"/);
  assert.match(await said('grammar.lookup', 'Chooser'), /"found":0/);
  for (const read of [line, 'click the 1st Promo Card'])
    assert.match(await said('grammar.read', read, '--profile', 'Shop'), /^\[\{"ok":true/, read);
});

test('check tells each mistake of a definition once, whatever steps the project has, and those no step waits on', async (t) => {
  const cwd = tempDir(t, 'pb-defs-');
  const put = (file: string, text: string) => {
    mkdirSync(dirname(join(cwd, file)), { recursive: true });
    writeFileSync(join(cwd, file), text);
  };
  const define = "import { define } from 'playblocks';\n\n";
  put('package.json', '{ "type": "module" }\n');
  const steps = ['click the "Save" Button', 'ensure the "Name" Textbox is visible', 'dance with the Button'];
  put(
    'tests/a.spec.ts',
    `import { pb, test } from 'playblocks';\n\ntest('a', async () => {\n${steps.map((s) => `  await pb('${s}');\n`).join('')}});\n`,
  );
  const verb = (way: string) =>
    `{ uses: [{ template: 'action.do', accepts: { Obj: 'ActThing' } }], way: '${way}' }`;
  put('profiles/default/a.ts', `${define}define('state', 'archived', { about: 'x' });\n`);
  put('profiles/default/b.ts', `${define}export const kept = define('state', 'archived', { about: 'x' });\n`);
  put('profiles/default/c.ts', `${define}export default define('verb', 'tidy', ${verb('clikc it')});\n`);
  put('profiles/default/d.ts', `${define}export default define('style', 'anchor', 'off');\n`);
  put('profiles/default/e.ts', `${define}export default define('state', 'dim', { example: 'dim it' });\n`);
  // In a process of its own: a step is read with the project of the folder it runs in.
  const check = (...a: string[]) => {
    const bin = join(REPO, 'src', 'cli', 'bin.ts');
    const { items } = JSON.parse(
      execFileSync(process.execPath, [bin, 'check', ...a], { cwd, encoding: 'utf8' }),
    );
    return (items as CheckProblem[]).map((p) => `${p.file}:${p.line} ${p.problem}`);
  };
  const quiet = check();
  const told = (list: string[], what: RegExp) => list.filter((s) => what.test(s)).length;
  for (const what of [
    /^tests\/a\.spec\.ts:6 cannot read "dance/,
    /^profiles\/default\/a\.ts:3 this definition is not exported/,
    /^profiles\/default\/b\.ts:3 this definition is not exported/,
    /^profiles\/default\/c\.ts:0 the way to tidy has a line the grammar does not read: "clikc it"/,
    /^profiles\/default\/d\.ts:0 the style "anchor" is never switched off/,
    /^profiles\/default\/e\.ts:0 its example does not read: "dim it"/,
  ])
    assert.equal(told(quiet, what), 1, `${what}\n${quiet.join('\n')}`);
  assert.equal(quiet.length, 6, quiet.join('\n'));
  // One that keeps every step from reading: once for itself, never for a step, in one file or in all.
  put('profiles/default/f.ts', `${define}export default define('shortcut', 'Glow', { keys: 'x' });\n`);
  for (const all of [check(), check('tests/a.spec.ts')]) {
    assert.equal(told(all, /"keys" is no part of a shortcut/), 1, all.join('\n'));
    assert.equal(told(all, /^tests\//), 0, all.join('\n'));
  }
});

test('check tells a line that runs a flow by a name spelt nearly like one, and asks nothing of any other', async (t) => {
  const cwd = tempDir(t, 'pb-runs-');
  const files = {
    'package.json': '{"name":"x"}',
    'data/calls/checkouts.yaml': 'method: GET\nurl: /x\n',
    'flows/shop.ts': `import { flow, pb } from 'playblocks';
flow('Checkout', { inputs: { size: { kind: 'text' }, note: { kind: 'text', default: 5 } } }, async () => pb('log "x"'));
flow('Upload', async () => pb('log "x"'));
`,
    'a.spec.ts': `import { pb, step, test } from 'playblocks';
test('t', async () => {
  await pb('run "Chekcout" passing "size" set to "Large"');
  await pb('run flow "Checkuot"');
  await pb('run "Checkout" passing "size" set to "Large" and "note" set to "x"');
  await pb('run "Checkout" passing "size" set to "Large"');
  await pb('run "Uplod"');
  await step('sending', async () => pb('log "x"'), { name: 'Uploads' });
  await pb('run "Uploads", then run "checkouts", then run "Nobody"');
  await pb('run "Upload" as "loads", then run "loads"');
});
`,
  };
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(dirname(join(cwd, name)), { recursive: true });
    writeFileSync(join(cwd, name), text);
  }
  const { items } = await main(['check'], { out: () => {}, cwd, env: {} });
  assert.deepEqual(
    (items as CheckProblem[]).map((p) => [p.line, p.problem]),
    [
      [3, 'nothing to run called "Chekcout" (did you mean "Checkout"?)'],
      [4, 'no flow called "Checkuot" (did you mean "Checkout"?)'],
      // A default of another kind than its input fails each run that does not fill it: said there, and at the flow.
      [6, 'the note of "Checkout" is a text, and this is the number 5'],
      [7, 'nothing to run called "Uplod" (did you mean "Upload"?)'],
      [2, 'the note of "Checkout" is a text, and this is the number 5 (its default)'],
    ],
  );
});

test('check says at a flow what its declaration gets wrong, whichever profile reads its kinds', async (t) => {
  const cwd = tempDir(t, 'pb-flows-');
  writeFileSync(join(cwd, 'package.json'), '{"name":"x"}');
  defineIn(cwd, 'element type', 'Ticket', { query: 'css=.ticket' }, 'Shop');
  mkdirSync(join(cwd, 'flows'));
  writeFileSync(
    join(cwd, 'flows', 'pay.ts'),
    `import { flow, pb } from 'playblocks';
import { KIND, SETS } from './shared.ts';
const steps = async () => pb('log "x"');
flow('Names', { inputs: { 'n.x': { kind: 'text' }, page: { kind: 'text' } } }, steps);
flow('Kinds', { inputs: { a: { kind: '' }, b: { kind: 'Tickte' }, c: { kind: 'Ticket' } } }, steps);
flow('Sets', { inputs: { n: { kind: 'number' } }, sets: { one: { size: 1 }, two: { n: 'x' } } }, steps);
flow('Worked', { inputs: { n: { kind: KIND, default: 2 }, m: { kind: 'number', default: 'x' } } }, steps);
flow('Shared', { inputs: { n: { kind: 'number' } }, sets: SETS }, steps);
flow('Right', { inputs: { n: { kind: 'text', default: '2' } }, sets: { a: { n: 'x' } } }, steps);
`,
  );
  const ask = async (...a: string[]) => (await main(a, { out: () => {}, cwd, env: {} })).items!;
  assert.deepEqual(
    ((await ask('check')) as CheckProblem[]).map((p) => [p.line, p.problem]),
    [
      [4, 'flow "Names": "n.x" is no name of an input'],
      [5, 'flow "Kinds": its input "a" says no kind'],
      [5, 'flow "Kinds": its input "b": no kind is called Tickte: with a capital it is an element type'],
      [6, 'flow "Sets": the set "one" fills "size", which it does not take'],
      [6, 'the n of "Sets" is a number, and this is "x" (in its set "two")'],
    ],
  );
  // The flow's own block asks the same of its rows as they stand.
  assert.deepEqual(
    await ask('flows.check', 'Pay', '{ "n": { "kind": "text", "default": 2 }, "t": { "kind": "Ticket" } }'),
    [{ input: 'n', problem: 'the n of "Pay" is a text, and this is the number 2 (its default)' }],
  );
});

test('a name nothing in the project gives, and one that was another line’s own, are asked about', async (t) => {
  const cwd = tempDir(t, 'pb-names-');
  writeFileSync(join(cwd, 'package.json'), '{"name":"x"}');
  mkdirSync(join(cwd, 'data'));
  writeFileSync(join(cwd, 'data', 'shop.yaml'), 'name: Corner\n');
  mkdirSync(join(cwd, 'flows'));
  writeFileSync(
    join(cwd, 'flows', 'login.ts'),
    `import { flow, pb } from 'playblocks';
export const login = flow('Log in', async () => {
  await pb('save "A1" as "token"');
});
`,
  );
  const lines = [
    `ensure the "Saving" Dialog is visible as "d"`,
    `ensure {{d}} does not exist`, // over with the line before
    `ensure {{eror}} does not exist`, // nowhere
    `ensure {{token}} is not "x" and {{shop.name}} is "Corner"`,
    `enter "{{shop.name}} {{token}} {{total}} {{$USER.name}}" into the "Note" Textbox`,
    `ensure {{coupon}} has no value`,
    `enter "{{$default(coupon, 'none')}}" into the "Code" Textbox`,
    `click the "Go" Button as "b", then click {{b}}`,
    `whenever a step ends, save "x" as "late"`,
    `ensure "{{late}}" is "x"`,
  ];
  writeFileSync(
    join(cwd, 'a.spec.ts'),
    `import { data, pb, test } from 'playblocks';
test('t', async () => {
  data.set('total', 5);
${lines.map((l) => `  await pb(${JSON.stringify(l)});`).join('\n')}
  await pb('for every Row as "r":', async () => {
    await pb('click the "Pick" Button in {{r}}');
  });
  await pb('click the "Pick" Button in {{r}}');
});
`,
  );
  const items = (await main(['check', 'a.spec.ts'], { out: () => {}, cwd, env: {} }))
    .items as (CheckProblem & {
    hint?: string;
  })[];
  assert.deepEqual(
    items.filter((p) => p.hint === 'unknown-key').map((p) => [p.line, p.problem.slice(0, 44)]),
    [
      [5, '{{d}} is a name another line gave with `as`,'],
      [6, 'nothing in the project saves "eror" or gives'],
      [17, '{{r}} is a name another line gave with `as`,'],
    ],
  );
});

test('a name any script of the project gives is known, and a slip is asked about however it is written', async (t) => {
  const cwd = tempDir(t, 'pb-given-');
  const write = (file: string, text: string) => {
    mkdirSync(dirname(join(cwd, file)), { recursive: true });
    writeFileSync(join(cwd, file), text);
  };
  write('package.json', '{"name":"x","type":"module"}');
  write(
    'fixtures.ts',
    `import { data, test as base } from 'playblocks';
export const test = base.extend({ shop: async ({}, use) => { data.set('byFixture', 1); await use(1); } });
`,
  );
  write(
    'helper.ts',
    `import { pb } from 'playblocks';\nexport const help = () => pb('save "x" as "byHelper"');\n`,
  );
  write(
    'profiles/default/profile.ts',
    `import { pb, profile } from 'playblocks';
export default profile({}, async () => { await pb('whenever a step starts, save "w" as "byBody"'); });
`,
  );
  write(
    'profiles/default/custom-steps/mark.ts',
    `import { define, pb } from 'playblocks';
export default define('custom step', 'mark (what: text)', {
  about: 'Marks what is given.',
  example: \`'(mark ("a"))'\`,
  inputs: { what: { help: 'What it marks.' } },
  run: async () => { await pb('save "x" as "byStep"'); },
});
`,
  );
  write('ui/a/b/c/d/e/f/g/panel.tsx', `import { data } from 'playblocks';\ndata.set('byPanel', <b>1</b>);\n`);
  write(
    'names.ts',
    `import { data, pb } from 'playblocks';
// The coupon is given by hand; /* so is the voucher */
export async function keep(n: number) {
  data.set(\`made-\${n}\`, 1);
  data.set('cat-' + n, 1);
  await pb('click the "Go" Button as "zip"');
}
`,
  );
  const given = [
    'ensure {{byPanel}} is 1',
    'ensure {{made-1}} is 1',
    'ensure {{cat-1}} is 1',
    'given "zip" is "85003"',
    'ensure {{zip}} is "85003"',
    // Whether one is there yet is asked, in whichever place it is looked for.
    'wait for "{{run: later}}"',
    'ensure {{run: sooner}} has a value',
    'ensure {{(gone)}} has no value',
    'ensure {{byFixture}} is 1',
    'ensure {{byHelper}} is "x"',
    'ensure {{byBody}} is "w"',
    'ensure {{byStep}} is "x"',
    'insert "x" into {{basket}}',
    'ensure {{basket}} is "x"',
    'set {{fresh}} to "1"',
    'ensure {{fresh}} is "1"',
    'ensure {{row-1}} is "x"',
    'save "u" as "user"',
    'save "x" as "total-{{user}}"',
    'ensure {{total-u}} is "x"',
    'save "x" as "zurück"',
    'ensure {{`zurück`}} is "x"',
    'ensure {{$default(`my-coupon`, "")}} is empty',
  ];
  const slips = [
    ...['`byHelpr`', '$count(byHelpr)', '(byHelpr[id=1].x)', 'zurùck', 'test: byHelpr', 'raw-1'],
    ...['coupon', 'voucher'],
  ];
  write(
    'a.spec.ts',
    `import { pb } from 'playblocks';
import { test } from './fixtures';
import { help } from './helper';
test('t', async () => {
  await help();
  for (const n of [1, 2]) await pb(\`save "x" as "row-\${n}"\`);
${[...given, ...slips.map((s) => `ensure {{${s}}} is "x"`)].map((l) => `  await pb(${JSON.stringify(l)});`).join('\n')}
});
`,
  );
  const items = (await main(['check'], { out: () => {}, cwd, env: {} })).items as CheckProblem[];
  assert.deepEqual(
    items.map((p) => [
      p.line - 7 - given.length,
      /^nothing in the project saves "(.*?)"/.exec(p.problem)?.[1],
    ]),
    ['byHelpr', 'byHelpr', 'byHelpr', 'zurùck', 'byHelpr', 'raw-1', 'coupon', 'voucher'].map((n, i) => [
      i,
      n,
    ]),
  );
});

test("the steps in a definition's code are read as a test's are: by the check, for the names and for the uses", async (t) => {
  const cwd = tempDir(t, 'pb-codesteps-');
  const step = (words: string, ...lines: string[]) =>
    `import { define, pb } from 'playblocks';

export default define('custom step', '${words}', {
  run: async () => {
${lines.map((l) => `    await pb(${JSON.stringify(l)});`).join('\n')}
  },
});
`;
  const files: Record<string, string> = {
    'package.json': '{ "type": "module" }\n',
    'profiles/default/pay.ts': step('pay (n: number)', 'save "{{n}}" as "paid"'),
    'profiles/default/wrong.ts': step('go wrong', 'click it', 'clik the "Save" Button', 'log "{{payd}}"'),
    'profiles/default/twice.ts': step('pay twice', `'(pay (1))', then '(pay (2))'`),
    'profiles/Shop/profile.ts': "import { profile } from 'playblocks';\n\nexport default profile({});\n",
    'profiles/Shop/lit.ts':
      "import { define } from 'playblocks';\n\nexport default define('state', 'lit', { about: 'It is on.', meaning: { shows: '.lit' } });\n",
    // Read under its own profile, which alone knows the word.
    'profiles/Shop/ask.ts': step('ask whether it is on', 'ensure the "Lamp" Button is lit'),
    // A helper beside them, whatever its ending.
    'profiles/Shop/help.mts': `import { pb } from 'playblocks';\nexport const lamp = () => pb('click the lit Button');\n`,
    'a.spec.ts': `import { pb, test } from 'playblocks';
const SHOP = { profile: 'Shop', timeout: 100 };
test('t', async () => {
  await pb("'(pay (3))'");
  await pb('ensure {{paid}} is 3');
  await pb('ensure the "Lamp" Button is lit', { profile: 'Shop' });
  await pb('ensure the 1st Button is lit', SHOP);
});
`,
    'profiles/Shop/if.ts': step('ask it as a claim').replace(
      'async () => {',
      `async () => {\n    if (await pb.test('the "Lamp" Button is lit')) await pb('log "lit"');`,
    ),
  };
  for (const [file, text] of Object.entries(files)) {
    mkdirSync(dirname(join(cwd, file)), { recursive: true });
    writeFileSync(join(cwd, file), text);
  }
  const run = (...a: string[]) => main(a, { out: () => {}, cwd, env: {} });
  const items = (await run('check')).items as CheckProblem[];
  assert.deepEqual(
    items.map((p) => [p.file, p.line, p.problem.slice(0, 40)]),
    [
      ['profiles/default/wrong.ts', 6, 'cannot read "clik the "Save" Button": "c'],
      ['profiles/default/wrong.ts', 7, 'nothing in the project saves "payd" or g'],
    ],
  );
  // The file of one alone is asked as the whole is.
  assert.deepEqual((await run('check', 'profiles/Shop/ask.ts')).items, []);
  const uses = async (at: string) => {
    const [u] = (await run('defs.usage', at, '--uses')).items as { uses: { file: string; line: number }[] }[];
    return u.uses.map((x) => `${x.file}:${x.line}`);
  };
  assert.deepEqual(await uses('project/custom-step/pay (n: number)'), [
    'a.spec.ts:4',
    'profiles/default/twice.ts:5',
  ]);
  // Under the profile a line has for itself, and as the claim it is where the code only asks.
  assert.deepEqual(await uses('project/Shop/state/lit'), [
    'a.spec.ts:6',
    'a.spec.ts:7',
    'profiles/Shop/ask.ts:5',
    'profiles/Shop/help.mts:2',
    'profiles/Shop/if.ts:5',
  ]);
});

test('a given or a whenever line with nothing under it loses the profile it is given, and the check says so', async (t) => {
  const cwd = tempDir(t, 'pb-lost-');
  mkdirSync(join(cwd, 'profiles/Shop'), { recursive: true });
  writeFileSync(
    join(cwd, 'profiles/Shop/profile.ts'),
    "import { profile } from 'playblocks';\n\nexport default profile({});\n",
  );
  writeFileSync(
    join(cwd, 'a.spec.ts'),
    `import { pb, test } from 'playblocks';
test('t', async () => {
  await pb('given "x" is the 1st Row', { profile: 'Shop' });
  await pb('given "x" is the 1st Row', { profile: 'Shop' }, async () => pb('click {{x}}'));
  await pb('given "x" is the 1st Row. click {{x}}', { profile: 'Shop' });
  await pb('whenever a step ends, log "over"', { profile: 'Shop' });
  await pb('click {{x}}', { profile: 'Shop' });
});
`,
  );
  const items = (await main(['check'], { out: () => {}, cwd, env: {} })).items as CheckProblem[];
  assert.deepEqual(
    items.filter((p) => /holds no settings/.test(p.problem)).map((p) => [p.line, p.problem]),
    [
      [3, 'a given line with no steps under it holds no settings: given "x" is the 1st Row'],
      [6, 'a whenever line with no steps under it holds no settings: whenever a step ends, log "over"'],
    ],
  );
});

test('check names what the settings of a profile say that there is none of', async (t) => {
  const cwd = tempDir(t, 'pb-names-');
  const profile = (name: string, settings: string) => {
    mkdirSync(join(cwd, 'profiles', name), { recursive: true });
    writeFileSync(
      join(cwd, 'profiles', name, 'profile.ts'),
      `import { profile } from 'playblocks';\nexport default profile(${settings});\n`,
    );
  };
  writeFileSync(join(cwd, 'package.json'), '{"name":"x"}');
  const problems = async () =>
    ((await main(['check'], { out: () => {}, cwd, env: {} })).items as CheckProblem[]).map(
      (p) => `${p.file}: ${p.problem}`,
    );
  profile('default', "{ comparison: 'losely', signals: { 'page-not-fond': 'off' } }");
  profile('Shop', "{ composite: 'nosuch' }");
  const wrong = await problems();
  assert.equal(wrong.length, 3, wrong.join('\n'));
  assert.match(
    wrong.join('\n'),
    /default\/profile\.ts: no comparison is called "losely"; did you mean "loosely"\?/,
  );
  assert.match(wrong.join('\n'), /default\/profile\.ts: .*there is no signal "page-not-fond"/);
  assert.match(wrong.join('\n'), /Shop\/profile\.ts: there is no composite recipe "nosuch": light, step/);
  profile('default', "{ comparison: 'loosely', signals: { 'page-not-found': 'off' } }");
  profile('Shop', "{ composite: 'light', waitTime: '{{pause}}' }");
  assert.deepEqual(await problems(), []);
});
