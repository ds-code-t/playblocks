// Where a definition leads is told where it is written and by `check`, before a step meets it: a query
// that does not read, a name nothing gives, a way that comes back to itself. And a file that cannot be
// read hides nothing else.
import assert from 'node:assert/strict';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';
import { defineIn, tempDir } from '../../scripts/testkit.ts';
import { main } from '../cli/index.ts';
import { rolesLike } from '../snapshot/index.ts';

function project(t: TestContext) {
  const dir = tempDir(t, 'pb-leads-');
  const home = process.cwd();
  process.chdir(dir);
  t.after(() => process.chdir(home));
  const run = (...a: string[]) => main(a, { out: () => {}, cwd: dir, env: {} });
  const add = (kind: string, key: string, value: object, at = 'project') =>
    run('defs.add', at, '--kind', kind, '--key', key, '--value', JSON.stringify(value));
  /** What `check` says of each file, its asking apart (`?`). */
  const told = async () => {
    const out: Record<string, string[]> = {};
    for (const p of (await run('check')).items as { file: string; problem: string; hint?: string }[]) {
      const name = p.file.split('/').at(-1)!;
      (out[name] ??= []).push(`${p.hint ? '? ' : ''}${p.problem}`);
    }
    return out;
  };
  return {
    dir,
    run,
    add,
    told,
    define: (kind: string, key: string, parts: object) => defineIn(dir, kind, key, parts as never),
  };
}

const css = (x: object = {}) => ({ css: '.x', formsConfirmed: true, ...x });

test('a query that does not read, a role that is none and a way back to itself are refused, and check names their files', async (t) => {
  const { add, told, define } = project(t);
  define('named selector', 'icons.save', { query: 'role=img' });
  const card = (x: object) => ['element type', 'Card', { formsConfirmed: true, ...x }, 'card.ts'] as const;
  for (const [[kind, key, parts, file], says] of [
    [
      card({ query: 'role=bottun' }),
      /its `query` asks for the role "bottun", and there is none \(is it "button"\?\)/,
    ],
    [card({ roles: ['lnk'] }), /it is found by the role "lnk", and there is none \(is it "link"/],
    [card({ query: 'css=.x AND (' }), /its `query` does not read: query: expected an operand/],
    [card({ query: 'css=.x', keep: 'fg~nocolour' }), /its `keep` does not read: not a colour/],
    [card({ css: '.a:nope(' }), /its `css` does not read/],
    [card(css({ states: { checked: '.b[' } })), /its state `checked` does not read/],
    [card(css({ states: { checked: 'builtin:nope' } })), /its state `checked` names the state "nope"/],
    [card(css({ members: { due: 'xpath=//a[' } })), /its member `due` does not read/],
    [
      card(css({ variants: [{ name: 'old', query: 'role=lnk' }] })),
      /its `query` in the variant "old" asks for the role "lnk"/,
    ],
    [card({ query: 'the "x" Card >> role=button' }), /its `query` leads back to itself: Card -> Card/],
    [
      ['named selector', 'a.b', { query: '@a.b' }, 'a-b.ts'],
      /its `query` leads back to itself: @a\.b -> @a\.b/,
    ],
    [
      ['state', 'hot', { about: 'x', meaning: { shows: 'the hot Button' } }, 'hot.ts'],
      /its `shows` leads back to itself/,
    ],
    [
      ['tree correction', 'fix', { find: 'css=#x AND (', role: 'button' }, 'fix.ts'],
      /its `find` does not read/,
    ],
    [
      ['tree correction', 'fix', { find: 'css=#x', role: 'bottun' }, 'fix.ts'],
      /it gives the role "bottun", and there is none \(is it "button"\?\)/,
    ],
    [
      ['value type', 'part-no', { of: 'nope' }, 'part-no.ts'],
      /it is a variant of "nope", and there is no value type of that name/,
    ],
    [
      ['value type', 'part-no', { of: 'part-no' }, 'part-no.ts'],
      /it is a variant of itself: part-no of part-no/,
    ],
    [
      ['value type', 'part-no', { writings: ['P(?<no>\\d)'], members: { no: 'nmber' } }, 'part-no.ts'],
      /its member `no` is of the kind "nmber", and there is no value type of that name \(is it "number"\?\)/,
    ],
    [
      ['value type', 'part-no', { writings: ['P(?<no>\\d)'], members: { size: 'number' } }, 'part-no.ts'],
      /its member `size` is in none of its writings/,
    ],
    [
      ['value type', 'part-no', { writings: ['P\\d'], example: 'Q1' }, 'part-no.ts'],
      /its example is no value of it, and no line: "Q1"/,
    ],
  ] as const) {
    const said = JSON.stringify(parts);
    assert.match(String((await add(kind, key, parts)).err?.msg), says, said);
    // Written by hand, the check says the same of the file, once.
    const written = define(kind, key, parts);
    const all = await told();
    assert.equal(
      all[file]?.filter((p) => says.test(p) && !p.startsWith('? ')).length,
      1,
      `${said}: ${JSON.stringify(all)}`,
    );
    rmSync(written);
  }
});

test('a selector, a type or a picture no definition gives is asked about, and is no reason to refuse', async (t) => {
  const { add, told, define } = project(t);
  define('named selector', 'icons.save', { query: 'role=img' });
  for (const [key, query] of [
    ['One Card', '@icons.sav'],
    ['Two Card', 'the "A" Nopething >> role=button'],
    ['Three Card', 'the "A" Buton'],
    ['Four Card', 'image=icons/later.png'],
    ['Five Card', '@icons.save AND NOT css=.y'],
  ] as const) {
    const r = await add('element type', key, { query, formsConfirmed: true });
    assert.ok(r.ok, JSON.stringify(r.err));
  }
  assert.deepEqual(await told(), {
    'one-card.ts': [
      '? its `query` names the selector "@icons.sav", and no definition gives one (is it "@icons.save"?): only a test\'s own code may (selector)',
    ],
    'two-card.ts': [
      '? its `query` names the type "Nopething", which nothing defines: it is looked for as an element of that name',
    ],
    'three-card.ts': [
      '? its `query` names the type "Buton", which nothing defines (is it "Button"?): it is looked for as an element of that name',
    ],
    'four-card.ts': ['? its `query` names the picture "icons/later.png", and there is no such file yet'],
  });
});

test('what is taken away and still named is said by the change, and by check', async (t) => {
  const { run, define, told } = project(t);
  define('named selector', 'icons.save', { query: 'role=img' });
  define('element type', 'Save Card', css({ states: { checked: '@icons.save' } }));
  define('value type', 'part-no', { writings: ['P\\d'], reads: { P1: 'P1' } });
  define('value type', 'big-part-no', { of: 'part-no', writings: ['P\\d{4}'] });
  const taken = async (at: string, action: string) => {
    const r = await run('defs.change', at, '--action', action);
    assert.ok(r.ok, JSON.stringify(r.err));
    return (r.items![0] as { leaves?: string[] }).leaves;
  };
  assert.match(
    String(await taken('project/named-selector/icons.save', 'inherit')),
    /^profiles\/default\/element-types\/save-card\.ts: its state `checked` names the selector "@icons\.save", and no definition gives one/,
  );
  assert.match(
    String(await taken('project/value-type/part-no', 'off')),
    /^profiles\/default\/value-types\/big-part-no\.ts: it is a variant of "part-no", and there is no value type of that name/,
  );
  assert.deepEqual(Object.keys(await told()).sort(), ['big-part-no.ts', 'save-card.ts']);
  assert.equal(await taken('project/value-type/part-no', 'inherit'), undefined);
});

test('what PlayBlocks ships leads somewhere, and a value type given as PlayBlocks has it is told nothing of', async (t) => {
  const { add, told } = project(t);
  for (const [kind, key] of [
    ['element type', 'Dropdown'],
    ['element type', 'Page'],
    ['value type', 'date'],
    ['value type', 'zip-code'],
  ] as const) {
    const r = await add(kind, key, { above: true, about: 'Ours.' });
    assert.ok(r.ok, `${key}: ${JSON.stringify(r.err)}`);
  }
  assert.deepEqual(await told(), {});
});

test('a file that cannot be read hides no other: check goes on, and names each', async (t) => {
  const { dir, define, told, run } = project(t);
  mkdirSync(join(dir, 'tests'));
  writeFileSync(
    join(dir, 'tests/a.spec.ts'),
    "import { pb } from 'playblocks';\nawait pb('clik the Button');\n",
  );
  writeFileSync(join(dir, 'package.json'), '{ "type": "module" }\n');
  define('named selector', 'a.b', { query: '@a.b' });
  define('elment type', 'Card', css());
  writeFileSync(
    join(dir, 'profiles/default/broken.ts'),
    "import { define } from 'playblocks';\nexport default define('state', 'x', {\n",
  );
  const all = await told();
  assert.match(all['broken.ts'][0], /cannot be read/);
  assert.match(all['a-b.ts'][0], /leads back to itself/);
  assert.match(all['card.ts'][0], /there is no kind of definition "elment type"/);
  assert.match(all['a.spec.ts'][0], /"clik" is not a known word/);
  // The panel of the profile opens too.
  const tree = await run('defs.tree', 'project');
  assert.ok(tree.ok, JSON.stringify(tree.err));
});

test('a role is known, near one there is, or a word of the page', () => {
  for (const known of ['button', 'BUTTON', 'log', 'doc-chapter', 'window'])
    assert.equal(rolesLike(known), undefined, known);
  assert.deepEqual(rolesLike('bottun'), ['button']);
  assert.equal(rolesLike('listitm')![0], 'listitem');
  assert.deepEqual(rolesLike('order-card'), []);
});
