// What a change of one definition does to the others: the profiles inside the one changed and those that
// include it, what a copy and an export take with them, and what a definition over PlayBlocks' own keeps.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test, type TestContext } from 'node:test';
import { defineIn, tempDir } from '../../scripts/testkit.ts';
import { main } from '../cli/index.ts';
import { convert, readAsOf } from '../lexicon/index.ts';
import { codeText } from '../registry/index.ts';
import { type Backend, select } from '../select/index.ts';
import { loadDefinitions } from './profiles.ts';

function project(t: TestContext) {
  const dir = tempDir(t, 'pb-reach-');
  const home = process.cwd();
  process.chdir(dir);
  t.after(() => {
    process.chdir(home);
    loadDefinitions(home);
  });
  const run = (...a: string[]) => main(a, { out: () => {}, cwd: dir, env: {} });
  const add = (at: string, kind: string, key: string, value: object) =>
    run('defs.add', at, '--kind', kind, '--key', key, '--value', JSON.stringify(value));
  const change = (at: string, action: string) => run('defs.change', at, '--action', action);
  const put = (file: string, text: string) => {
    mkdirSync(dirname(join(dir, file)), { recursive: true });
    writeFileSync(join(dir, file), text);
  };
  const text = (file: string) => readFileSync(join(dir, 'profiles', file), 'utf8');
  /** A profile of its own, with what its block says. */
  const profile = (name: string, says = '{}') =>
    put(
      `profiles/${name}/profile.ts`,
      `import { profile } from 'playblocks';\nexport default profile(${says});\n`,
    );
  const define = (kind: string, key: string, parts: object | 'off', at = 'default') =>
    defineIn(dir, kind, key, parts as never, at);
  const count = (file: string) => existsSync(join(dir, 'profiles', file));
  return { dir, run, add, change, put, text, profile, define, there: count };
}
const css = (more: object = {}) => ({ css: '.x', formsConfirmed: true, ...more });
const refused = (r: { ok: boolean; err?: { msg?: string } }, why: RegExp) => {
  assert.equal(r.ok, false, 'it is refused');
  assert.match(String(r.err?.msg), why);
};

test('a change that would stop a run under another profile is taken back, and names the profile and the file', async (t) => {
  const { add, change, profile, define, text, there } = project(t);
  define('element type', 'Order Row', { css: '.row' });
  define('tag', 'filed', { about: 'What the archive holds.' });
  define('element type', 'Filed Row', { css: '.filed', tags: ['filed'] });
  profile('Pega');
  profile('Pega/Claims');
  profile('Shop', "{ includes: ['Pega'] }");
  define('element type', 'Order Row', { above: true, about: 'Ours.' }, 'Pega/Claims');
  define('value type', 'urgent', { writings: ['u\\d+'], reads: { u1: 'u1' } }, 'Pega');
  define('element type', 'Case Row', { css: '.case' }, 'Pega');
  define('element type', 'Case Row', 'off', 'Shop');

  // Inside it, two levels down.
  refused(
    await change('project/type/Order Row', 'inherit'),
    /^not changed: under the profile Pega\/Claims, profiles\/Pega\/Claims\/element-types\/order-row\.ts: it starts from the element type "Order Row" above it, and there is none/,
  );
  assert.match(text('default/element-types/order-row.ts'), /\.row/);
  // A name another kind has there.
  refused(
    await add('project', 'state', 'urgent', { about: 'x', meaning: { shows: '.u' } }),
    /^not changed: under the profile Pega, .*"urgent" is/,
  );
  assert.equal(there('default/states'), false);
  // One that includes it.
  refused(
    await change('project/Pega/type/Case Row', 'inherit'),
    /^not changed: under the profile Shop, profiles\/Shop\/element-types\/case-row\.ts: there is no element type "Case Row"/,
  );
  // Beside it, in the profile itself.
  refused(
    await change('project/tag/filed', 'inherit'),
    /^not changed: profiles\/default\/element-types\/filed-row\.ts: .*carries the tag "filed"/,
  );
  // What is right for all of them stands.
  assert.ok((await add('project', 'element type', 'Order Row', { css: '.line' })).ok);
  assert.ok((await change('project/Pega/Claims/type/Order Row', 'inherit')).ok);
  assert.ok((await change('project/type/Order Row', 'inherit')).ok);
});

test('a change that would make the words of another profile clash is taken back, with no type there to ask', async (t) => {
  const { add, change, profile, define } = project(t);
  profile('Pega');
  const uses = [{ template: 'action.do', accepts: { Obj: 'ActThing' } }];
  define('verb', 'settle', { about: 'Settles it.', uses, way: 'click it' }, 'Pega');
  refused(
    await add('project', 'state', 'settle', { about: 'x', meaning: { shows: '.s' } }),
    /^not changed: under the profile Pega, profiles\/Pega\/verbs\/settle\.ts: "settle" is already a state \(profiles\/default\/states\/settle\.ts\)/,
  );
  define('tag', 'slow', { about: 'What takes long.' });
  define('verb', 'archive', { about: 'Archives it.', uses, way: 'click it', tags: ['slow'] }, 'Pega');
  refused(
    await change('project/tag/slow', 'inherit'),
    /^not changed: under the profile Pega, profiles\/Pega\/verbs\/archive\.ts: .*slow/,
  );
});

test('what was wrong before stops no change, neither here nor in a profile inside', async (t) => {
  const { add, change, profile, define } = project(t);
  profile('Pega');
  define('element type', 'Odd Row', { above: true, about: 'Of nothing.' }, 'Pega');
  define('named selector', 'not a name', { query: 'css=.x' });
  define('element type', 'Order Row', { css: '.row' });
  assert.ok((await add('project', 'element type', 'New Row', { css: '.new' })).ok);
  assert.ok((await change('project/type/Order Row', 'inherit')).ok);
  // One the tools alone read is tried beside the others of its kind, and is not written where it clashes.
  const command = { title: 'Mine', menu: 'View', click: '#save', shortcut: 'Ctrl+Shift+L' };
  assert.ok((await add('project', 'command', 'mine', command)).ok);
  refused(
    await add('project', 'command', 'again', { ...command, title: 'Again' }),
    /^not changed: .*Ctrl\+Shift\+L/,
  );
});

test('a word a run stops at is shown as refused beside the others, and each can be mended by itself', async (t) => {
  const { run, add, change, define, profile } = project(t);
  profile('Pega');
  const shows = { about: 'x', meaning: { shows: '.x' } };
  define('state', 'fine', shows);
  define('element type', 'Crate', css());
  define('state', 'inside', shows, 'Pega');
  // An alias of a role there is none of, a verb's name, a part no state has, and a way of no verb.
  define('state', 'filed', { ...shows, aliases: [{ text: 'put away', role: 'nope' }] });
  define('state', 'click', shows);
  define('state', 'stray', { ...shows, colour: 'red' });
  define('verb way', 'clik', { way: 'click it' });
  define('state', 'stray', { ...shows, colour: 'red' }, 'Pega');
  const wrong = ['click', 'clik', 'filed', 'stray'];

  type Node = { name: string; mark?: string; refused?: string; file?: string };
  const own = async (at: string) => {
    const r = await run('defs.tree', at, '--all');
    assert.ok(r.ok, JSON.stringify(r.err));
    return (r.items![0] as { nodes: Node[] }).nodes.filter((n) => n.mark === 'own');
  };
  const names = (nodes: Node[], refused: boolean) =>
    nodes
      .filter((n) => !!n.refused === refused)
      .map((n) => n.name)
      .sort();
  assert.deepEqual(names(await own('project'), true), wrong);
  assert.deepEqual(names(await own('project'), false), ['Crate', 'fine']);
  assert.deepEqual(names(await own('project/Pega'), true), ['stray']);
  assert.deepEqual(names(await own('project/Pega'), false), ['inside']);
  const why = Object.fromEntries((await own('project')).map((n) => [n.name, n.refused]));
  assert.match(String(why.filed), /^profiles\/default\/states\/filed\.ts: .*names the role nope/);
  assert.match(String(why.click), /^profiles\/default\/states\/click\.ts: "click" is already a verb/);
  assert.match(String(why.stray), /"colour" is no part of a state/);
  assert.match(String(why.clik), /`clik` is no verb of PlayBlocks'/);

  // The profile's view says the same: what is in force, and what is not, with its file.
  type View = { entries: { key: string }[]; refused?: { key: string; file: string }[] };
  const view = async (name: string, ...more: string[]) => {
    const r = await run('profile.effective', name, '--inherited', 'false', ...more);
    assert.ok(r.ok, JSON.stringify(r.err));
    return r.items![0] as View;
  };
  const whole = await view('default');
  assert.deepEqual(whole.entries.map((e) => e.key).sort(), ['Crate', 'fine']);
  assert.deepEqual(whole.refused?.map((x) => x.key).sort(), wrong);
  assert.ok(whole.refused?.every((x) => x.file.startsWith('profiles/default/')));

  // A right one is opened and written beside them, a wrong one is mended, and a change that is wrong is not made.
  assert.ok((await run('defs.show', 'project/state/fine')).ok);
  assert.ok((await add('project', 'state', 'fine', { ...shows, about: 'Better.' })).ok);
  refused(await add('project', 'state', 'worse', { ...shows, colour: 1 }), /"colour" is no part of a state/);
  refused(await add('project', 'state', 'press', shows), /"press" is already a verb/);
  assert.ok((await add('project', 'state', 'stray', shows)).ok);
  for (const at of ['project/state/click', 'project/verb-way/clik', 'project/Pega/state/stray']) {
    const r = await change(at, 'inherit');
    assert.ok(r.ok, `${at}: ${JSON.stringify(r.err)}`);
  }
  assert.deepEqual(names(await own('project'), true), ['filed']);
  assert.ok((await add('project', 'state', 'filed', shows)).ok);
  assert.equal((await view('default')).refused, undefined);
  assert.deepEqual((await run('check')).items, []);
});

test('a definition called "Profile" is one of its folder, which stays no profile', async (t) => {
  const { run, add, define, text, there } = project(t);
  define('element type', 'Order Row', { css: '.row', formsConfirmed: true });
  const r = await add('project', 'element type', 'Profile', { css: '.p', formsConfirmed: true });
  assert.ok(r.ok, JSON.stringify(r.err));
  assert.equal(there('default/element-types/profile.ts'), false);
  // One written by hand is read as what it says.
  const shortcut = text('default/element-types/order-row.ts').replace(
    /define\([\s\S]*/,
    "define('shortcut', 'Profile', { otherwise: 'Control+P' });\n",
  );
  mkdirSync('profiles/default/shortcuts');
  writeFileSync('profiles/default/shortcuts/profile.ts', shortcut);
  await undefined;
  const list = (await run('profile.list')).items as { name: string; own: number }[];
  assert.deepEqual(
    list.map((p) => [p.name, p.own]),
    [['default', 3]],
  );
  assert.deepEqual((await run('check')).items, []);
});

const FEE = { inputs: { total: { kind: 'number' } }, run: codeText('({ total }) => twice(total) * rate') };

test('a copy and an export take the code of a definition with all it needs, wherever it is written', async (t) => {
  const { dir, run, profile, define, put, text, change } = project(t);
  const beside = (file: string, more: string) =>
    writeFileSync(
      file,
      readFileSync(file, 'utf8').replace("from 'playblocks';\n", `from 'playblocks';\n${more}`),
    );
  put('lib/twice.ts', 'export const twice = (n: number) => n * 2;\n');
  beside(
    define('template function', 'fee', FEE),
    "import { twice } from '../../../lib/twice.ts';\n\n/** What it adds. */\nconst rate = 0.05;\n",
  );
  profile('Pega', "{ includes: ['Shop'], waitTime: 7000 }");
  profile('Shop');
  define('element type', 'SSN Note', { css: '.n' }, 'Shop');
  // Its code is in the one above, and it holds only while something does.
  define('template function', 'fee', { above: true, while: '{{(1 = 1)}}', about: 'Ours.' }, 'Pega');
  define('template function', 'late', { while: '{{(1 = 2)}}', run: codeText('() => 1') }, 'Pega');
  const whole =
    /import \{ twice \} from '\.\.\/\.\.\/\.\.\/lib\/twice\.ts';\n\n\/\*\* What it adds\. \*\/\nconst rate = 0\.05;\n\nexport default define\('template function', 'fee', \{[\s\S]*twice\(total\) \* rate[\s\S]*while: '\{\{\(1 = 1\)\}\}'/;

  const r = await run('profile.export', 'Pega', '--to', 'Flat');
  assert.ok(r.ok, JSON.stringify(r.err));
  assert.match(text('Flat/template-functions/fee.ts'), whole);
  // A type it includes is there, as its own file spells it.
  assert.match(text('Flat/element-types/ssn-note.ts'), /'SSN Note'[\s\S]*from: 'Shop'/);
  // What is not in it is said.
  assert.deepEqual((r.items![0] as { left: string[] }).left, [
    'profiles/Pega/profile.ts: its settings (waitTime)',
    'profiles/Pega/template-functions/late.ts: in force only while {{(1 = 2)}}, which does not hold here now',
    'profiles/default/template-functions/fee.ts: what is in force while {{(1 = 1)}} does not hold',
  ]);

  // One that starts from another with a condition of its own holds only while both do.
  profile('Pega/Claims');
  define('template function', 'fee', { above: true, while: '{{$count([1]) = 1}}' }, 'Pega/Claims');
  const both = await run('defs.show', 'project/Pega/Claims/template function/fee');
  assert.ok(both.ok);
  assert.ok((await run('profile.export', 'Pega/Claims', '--to', 'Flatter')).ok);
  assert.match(
    text('Flatter/template-functions/fee.ts'),
    /while: '\{\{\(\(\$count\(\[1\]\) = 1\) and \(\(1 = 1\)\)\)\}\}'/,
  );

  // The same over a file that is there, which keeps what else it says.
  writeFileSync(
    define('template function', 'fee', FEE, 'Shop'),
    "import { define } from 'playblocks';\n// Shop's.\nexport default define('template function', 'fee', { run: () => 1 });\n",
  );
  const copy = await run('defs.copy', 'project/Pega/template function/fee', '--to', 'project/Shop');
  assert.ok(copy.ok, JSON.stringify(copy.err));
  assert.match(
    text('Shop/template-functions/fee.ts'),
    /lib\/twice\.ts[\s\S]*const rate = 0\.05;[\s\S]*\/\/ Shop's\.[\s\S]*twice\(total\)/,
  );
  // A name that is another thing there refuses it, and nothing is written.
  assert.ok((await change('project/Shop/template function/fee', 'inherit')).ok);
  const other =
    "import { define } from 'playblocks';\nconst rate = 2;\nexport default define('template function', 'fee', { run: () => rate });\n";
  put('profiles/Shop/fee.ts', other);
  refused(
    await run('defs.copy', 'project/template function/fee', '--to', 'project/Shop'),
    /profiles\/Shop\/fee\.ts says something else by "rate" \(line 2\) than profiles\/default\/template-functions\/fee\.ts \(line 5\)/,
  );
  assert.equal(readFileSync(join(dir, 'profiles/Shop/fee.ts'), 'utf8'), other);
});

test('a type a profile includes is copied from there, switched off there, and back again', async (t) => {
  const { run, change, profile, define } = project(t);
  profile('Pega', "{ includes: ['Shop'] }");
  profile('Shop');
  define('element type', 'Shop Note', { css: '.n' }, 'Shop');
  const inPega = async () => {
    const { entries } = (await run('profile.effective', 'Pega', '--kind', 'element type')).items![0] as {
      entries: { key: string; value: unknown }[];
    };
    return entries.find((e) => e.key.toLowerCase() === 'shop note')?.value;
  };
  assert.ok(await inPega());
  assert.ok((await change('project/Pega/type/Shop Note', 'off')).ok);
  assert.equal((await inPega()) ?? undefined, undefined);
  assert.ok((await change('project/Pega/type/Shop Note', 'inherit')).ok);
  assert.ok(await inPega());
  refused(
    await change('project/Shop/type/Nobody Note', 'off'),
    /there is no element type "Nobody Note" above it/,
  );
  const copy = await run('defs.copy', 'project/Pega/type/Shop Note', '--to', 'project');
  assert.ok(copy.ok, JSON.stringify(copy.err));
});

test("a signal and a whenever line are copied as they are; a row of PlayBlocks' is switched by its name", async (t) => {
  const { run, profile, text } = project(t);
  profile('default', "{ signals: { oops: { on: { text: ['Oops'] }, about: 'An oops.' } } }");
  profile('Pega');
  const line = 'whenever the page loads, log "loaded"';
  assert.ok((await run('defs.add', 'project', '--kind', 'trigger', '--key', line)).ok);
  for (const from of ['project/signal/oops', 'PlayBlocks/signal/access-denied', `project/trigger/${line}`]) {
    const r = await run('defs.copy', from, '--to', 'project/Pega');
    assert.ok(r.ok, `${from}: ${JSON.stringify(r.err)}`);
  }
  assert.match(
    text('Pega/profile.ts'),
    /oops: \{\s+on: \{\s+text: \['Oops'\][\s\S]*'access-denied': \{[\s\S]*whenever the page loads/,
  );
  refused(
    await run('defs.copy', 'PlayBlocks/trigger/pause', '--to', 'project/Pega'),
    /is PlayBlocks' own, and none is copied/,
  );
});

test('the parts of a type are what they are written as, and a word only the program reads starts nothing', async (t) => {
  const { add, run, define } = project(t);
  for (const [parts, says] of [
    [{ aliases: [{ text: 'Order Line' }] }, /"aliases" is a list of texts, not \[\{"text":"Order Line"\}\]/],
    [{ routes: { a: 1 } }, /"routes" is a list of texts/],
    [{ variants: [null] }, /"variants" is a list or a map of variants/],
    [
      { variants: { old: { css: '.o', roles: 'row' } } },
      /"roles" in the variant "old" is a list of texts, not "row"/,
    ],
    [{ states: ['checked'] }, /"states" is a map/],
  ] as const) {
    refused(await add('project', 'element type', 'Order Row', { css: '.x', ...parts }), says);
    define('element type', 'Order Row', { css: '.x', ...parts });
    const said = (await run('check')).items as { file: string; problem: string }[];
    assert.match(said.find((p) => p.file.endsWith('order-row.ts'))!.problem, says);
    define('element type', 'Order Row', { css: '.x' });
  }
  for (const [kind, key] of [
    ['element type', 'Status'],
    ['value type', 'mask'],
  ] as const)
    refused(
      await add('project', kind, key, { above: true, about: 'x' }),
      /reads the .* by code of its own: there is no definition to start from/,
    );
});

test("a value type over PlayBlocks' own keeps what no definition says: how it is kept, and why it could be two", (t) => {
  const { define, dir } = project(t);
  for (const key of ['uppercase', 'key', 'date']) define('value type', key, { above: true, about: 'Ours.' });
  loadDefinitions(dir);
  assert.equal(convert('ada', 'uppercase'), 'ADA');
  assert.equal(readAsOf(convert('ab', 'key')), undefined);
  assert.throws(
    () => convert('03/04/2026', 'date'),
    (e: { possibleCause?: string }) => /no locale/.test(String(e.possibleCause)),
  );
});

test("a named selector's likeness is what a picture in it has to be, unless the picture says its own", (t) => {
  const { define, dir } = project(t);
  define('named selector', 'icons.save', { query: 'image=save.png', threshold: 0.7 });
  define('named selector', 'icons.any', { query: 'image=save.png' });
  loadDefinitions(dir);
  const asked: (number | undefined)[] = [];
  const page: Backend<string> = {
    all: () => ['a'],
    inside: () => [],
    order: () => 0,
    label: (n) => n,
    cost: () => 'pixels',
    operand: (_src, scope, hints) => {
      asked.push(hints?.threshold);
      return { nodes: scope };
    },
  };
  for (const q of ['@icons.save', '@icons.any', 'image=save.png']) select(page, q);
  assert.deepEqual(asked, [0.7, undefined, undefined]);
});
