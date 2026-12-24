// Where a definition leads is told where it is written and by `check`, before a step meets it: a query
// that does not read, a name nothing gives, a way that comes back to itself. And a file that cannot be
// read hides nothing else.
import assert from 'node:assert/strict';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';
import { defineIn, tempDir } from '../../scripts/testkit.ts';
import { main } from '../cli/index.ts';
import { codeText } from '../registry/index.ts';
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
  const { dir, add, told, define } = project(t);
  define('named selector', 'icons.save', { query: 'role=img' });
  define('named selector', 'icons.drawn', { query: 'image=icons/save.png' });
  mkdirSync(join(dir, 'icons'));
  writeFileSync(join(dir, 'icons/save.png'), '');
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
    // Words with a slip in them, which a page would take for a selector of nothing it has.
    [
      ['state', 'hot', { about: 'x', meaning: { shows: 'the disabld Button' } }, 'hot.ts'],
      /its `shows` does not read: .*"disabld" is not a known word; as a CSS selector, no element is called "the"/,
    ],
    [card(css({ states: { checked: 'Dialog Button' } })), /its state `checked` does not read: .*"Dialog"/],
    [
      ['state', 'hot', { about: 'x', meaning: { shows: 'css=.x AND paint~#f00' } }, 'hot.ts'],
      /its `shows` asks for a picture \(paint~#f00\)/,
    ],
    [card(css({ states: { checked: '@icons.drawn' } })), /its state `checked` asks for a picture \(image=/],
    [
      card(css({ members: { due: { read: 'css=.due', kind: 'nmber' } } })),
      /its member `due` is of the kind "nmber", and there is no value type of that name \(is it "number"\?\)/,
    ],
    [
      card(
        css({ variants: [{ name: 'old', css: '.y', members: { due: { read: 'css=.d', kind: 'dat' } } }] }),
      ),
      /its member `due` in the variant "old" is of the kind "dat"/,
    ],
    [
      card(css({ members: { due: 'builtin:lable' } })),
      /its member `due` is read by "builtin:lable", which PlayBlocks does not know \(is it "builtin:label"\?\)/,
    ],
    [
      card(css({ verbs: { clik: 'click it' } })),
      /it does "clik" a way of its own, and there is no verb of that name \(is it "click"/,
    ],
    [card({ variants: [{ name: 'old', ref: 'Nope' }] }), /the reference "Nope" names no element type/],
    [
      ['verb', 'greet', { about: 'x', way: 'click it' }, 'greet.ts'],
      /no line can say `greet`: its `uses` says where it stands/,
    ],
    ...(
      [
        ['icon', 'fold', { names: ['fold'], example: 'clik the "fold" Icon' }],
        ['user', 'Ada', { values: { role: 'a' }, example: 'Usr "Ada" opens it' }],
        ['shortcut', 'Fold', { otherwise: 'Control+F', example: 'prss "Fold"' }],
        ['tag', 'folded', { about: 'x', example: 'clik it' }],
        ['verb way', 'click', { way: 'hover over it', example: 'clik it' }],
        ['named selector', 'a.b', { query: 'css=.x', example: 'clik the @a.b' }],
        ['tree correction', 'fix', { find: 'css=#x', role: 'button', example: 'clik it' }],
      ] as const
    ).map(
      ([kind, key, parts]) =>
        [
          [kind, key, parts, `${key.toLowerCase().replace('.', '-')}.ts`],
          /its example does not read: .*(?:is not a known word|cannot stand here)/,
        ] as const,
    ),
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

test('a type a meaning is kept to, one a way names and a file code names are asked about where nothing gives them', async (t) => {
  const { dir, add, told } = project(t);
  const meaning = (m: object) => ({ about: 'x', meaning: { shows: '.x', ...m } });
  for (const [kind, key, value] of [
    ['state', 'one', meaning({ type: 'Buton' })],
    ['state', 'two', meaning({ type: 'Card', variant: 'od' })],
    ['state', 'three', meaning({ type: 'Card', variant: 'old' })],
    ['verb way', 'click', { way: 'hover over the "a" Nopething, then click it' }],
  ] as const) {
    if (key === 'one') await add('element type', 'Card', css({ variants: [{ name: 'old', css: '.y' }] }));
    const r = await add(kind, key, value);
    assert.ok(r.ok, JSON.stringify(r.err));
  }
  mkdirSync(join(dir, 'profiles/default/fees'));
  writeFileSync(join(dir, 'profiles/default/fees/near.json'), '{}');
  writeFileSync(
    join(dir, 'profiles/default/fees/fee.ts'),
    `import { readFileSync } from 'node:fs';
import { define } from 'playblocks';
import { gone } from './gone.ts';

export default define('template function', 'fee', {
  run: async () => [
    new URL('near.json', import.meta.url),
    readFileSync(new URL('../rates.json', import.meta.url)),
    await import('./later.js'),
    new URL('https://a.b/c.json', import.meta.url),
    gone,
  ],
});
`,
  );
  assert.deepEqual(await told(), {
    'one.ts': ['? its meaning is kept to the type "Buton", which nothing defines (is it "Button"?)'],
    'two.ts': ['? its meaning is kept to the variant "od" of Card, and there is none (is it "old"?)'],
    'click.ts': [
      '? the way to click names the type "Nopething", which nothing defines: it is looked for as an element of that name',
    ],
    'fee.ts': [
      '? it names the file "./gone.ts" (line 3), and from here there is no such file',
      '? it names the file "../rates.json" (line 8), and from here there is no such file',
      '? it names the file "./later.js" (line 9), and from here there is no such file',
    ],
  });
});

test('what a definition says wrongly of keys, a unit, a route, a condition or what is known is refused as it is read', async (t) => {
  const { add, run, define } = project(t);
  for (const [kind, key, parts, says] of [
    ['shortcut', 'Fold', { otherwise: 'Contrl+F' }, /"otherwise" is no keys: unknown key "Contrl"/],
    [
      'shortcut',
      'Fold',
      { otherwise: 'Control+F', while: 'never' },
      /its `while` is "never", which is no condition/,
    ],
    [
      'user',
      'Ada',
      { values: { a: { b: '{{(1 +}}' } } },
      /what is known of the user cannot be read: \{\{\(1 \+\}\}/,
    ],
    [
      'value type',
      'heft',
      { writings: ['\\d+h'], unit: 'kg', units: { g: 1 } },
      /"unit" is one of its units \(g\), not "kg"/,
    ],
    ['template function', 'fee', { example: '$fee(' }, /its example does not read: "\$fee\("|"run"/],
    [
      'element type',
      'Card',
      css({ variants: [{ name: 'old', css: '.y', routes: ['nope'] }] }),
      /variant old": unknown route "nope"/,
    ],
  ] as const) {
    const said = JSON.stringify([kind, parts]);
    assert.match(String((await add(kind, key, parts)).err?.msg), says, said);
  }
  assert.ok((await add('shortcut', 'Fold', { otherwise: 'Control+F Control[A B]' })).ok);
  assert.ok((await add('user', 'Ada', { values: { a: { b: '{{(1 + 1)}}' } } })).ok);
  // The call of a function is read as one, and says the function.
  const fee = (example: string) => define('template function', 'fee', { example, run: codeText('() => 1') });
  for (const [example, says] of [
    ['$fee(2', /its example does not read/],
    ['$tax(2)', /its example does not call it: "\$tax\(2\)" \(\$fee\(…\) does\)/],
    ['$fee(2)', undefined],
    ['{{$fee(2)}} EUR', undefined],
  ] as const) {
    fee(example);
    const [first] = (await run('check')).items as { problem: string }[];
    if (says) assert.match(first.problem, says, example);
    else assert.equal(first, undefined, example);
  }
});

test('a selector of no element, a condition on what is not there and a way no step can do are told', async (t) => {
  const { dir, add, told, define } = project(t);
  mkdirSync(join(dir, 'profiles/Pega'), { recursive: true });
  writeFileSync(
    join(dir, 'profiles/Pega/profile.ts'),
    "import { profile } from 'playblocks';\nexport default profile({});\n",
  );
  // Asked about: a page may make an element of its own.
  define('element type', 'Pay Button', css({ css: 'buton.save', round: 'dvi' }));
  define(
    'element type',
    'Card',
    css({ css: 'app-card > li[data-a=bc]', variants: [{ name: 'red', css: 'crad.red' }] }),
  );
  define('named selector', 'save', { query: 'css=.a OR css=buton' });
  define('state', 'lit', { about: 'x', meaning: { shows: 'css=tooltip.lit' } });
  define('shortcut', 'keep', { otherwise: 'Control+S', while: '{{$INITIATOR.oss.name = "windows"}}' });
  define('shortcut', 'open', { otherwise: 'Control+O', while: '{{$INITATOR.ci}}' });
  define('shortcut', 'find', { otherwise: 'Control+F', while: '{{$INITIATOR.vars.HOMES = $USER.nme}}' });
  const none = (at: string, name: string) =>
    `? its ${at} asks for the element <${name}>, which is none of HTML's: only a page that makes one of its own has it`;
  assert.deepEqual(await told(), {
    'pay-button.ts': [none('`css`', 'buton'), none('`round`', 'dvi')],
    'card.ts': [none('`css` in the variant "red"', 'crad')],
    'save.ts': [none('`query`', 'buton')],
    'keep.ts': ['? its `while` asks "$INITIATOR.oss", which is not there (is it "$INITIATOR.os"?)'],
    'open.ts': ['? its `while` asks "$INITATOR", which is not there (is it "$INITIATOR"?)'],
  });

  // Refused, in the project and in a profile alike.
  const uses = [{ template: 'action.do', accepts: { Obj: 'ActThing' } }];
  const twice = /it is found by its "query" and by its "css"(?: in the variant "red")?, and only the query/;
  for (const at of ['project', 'project/Pega'])
    for (const [kind, key, parts, says] of [
      ['element type', 'Lid', css({ query: 'css=.y' }), twice],
      ['element type', 'Lid', css({ variants: [{ name: 'red', css: '.a', query: 'css=.y' }] }), twice],
      [
        'element type',
        'Lid',
        css({ members: { status: 'attribute:' } }),
        /"status" is read by an attribute and names none/,
      ],
      [
        'element type',
        'Lid',
        css({ while: '{{$nobody(1)}}' }),
        /its `while` does not read: unknown function "nobody"/,
      ],
      [
        'verb',
        'stow',
        { about: 'x', uses, way: 'enter "{{(1 +}}" into it' },
        /a line that no step can do: .*bad query/,
      ],
      [
        'verb',
        'stow',
        { about: 'x', uses, way: 'enter "{{$nobody(1)}}" into it' },
        /unknown function "nobody"/,
      ],
    ] as const) {
      const r = await add(kind, key, parts, at);
      assert.equal(r.ok, false, `${at} ${key}`);
      assert.match(String(r.err?.msg), says);
    }
});

test('check names what is wrong beside a word a run stops at, and a refused type is in force no more', async (t) => {
  const { run, told, define } = project(t);
  define('state', 'in progress', { about: 'x', meaning: { shows: '.x' } });
  define('state', 'stray', { about: 'x', meaning: { shows: '.x' }, colour: 'red' });
  define('element type', 'Lid', css({ tags: ['nowhere'] }));
  define('element type', 'Card', css({ css: 'buton' }));
  define('verb way', 'click', { way: 'nudge it' });
  const says = await told();
  assert.deepEqual(Object.keys(says).sort(), ['card.ts', 'click.ts', 'in-progress.ts', 'lid.ts', 'stray.ts']);
  assert.match(says['in-progress.ts'][0], /^the project's grammar does not pass the proof: .*the word "in"/);
  const { entries, refused } = (await run('profile.effective', 'default', '--inherited', 'false'))
    .items![0] as {
    entries: { key: string }[];
    refused: { key: string }[];
  };
  assert.deepEqual(entries.map((e) => e.key).sort(), ['Card', 'click']);
  assert.deepEqual(refused.map((e) => e.key).sort(), ['Lid', 'in progress', 'stray']);
});

test('a definition of PlayBlocks copied as it is has nothing wrong with it', async (t) => {
  const { run } = project(t);
  const under = async (at: string) => {
    const r = await run('defs.tree', at);
    return (r.items![0] as { nodes: { pointer: string }[] }).nodes.map((n) => n.pointer);
  };
  // Where the example is a part of a line, and where the line tells how many there are.
  const known = ['PlayBlocks/template/noun.a', 'PlayBlocks/type/Thing', 'PlayBlocks/type/Element'];
  let copied = 0;
  for (const kind of await under('PlayBlocks')) {
    const first = (await under(kind))[0];
    for (const at of [first, ...known.filter((k) => k.startsWith(`${kind}/`))]) {
      const r = await run('defs.copy', at, '--to', 'project');
      if (r.ok) copied++;
      // What is the program's alone, or needs a value of the project's own, is not copied.
      else assert.match(r.err!.msg, /has no definition to copy|none is copied|is needed|it says neither/, at);
    }
  }
  assert.ok(copied > 30, String(copied));
  assert.deepEqual(
    ((await run('check')).items as { problem: string; hint?: string }[]).filter((p) => !p.hint),
    [],
  );
});

test('a way whose line is no step is refused, and what a way runs that nothing gives is told by check', async (t) => {
  const { dir, add, define, told } = project(t);
  mkdirSync(join(dir, 'flows'));
  writeFileSync(
    join(dir, 'flows/pay.ts'),
    `import { flow } from 'playblocks';
export const pay = flow('Pay', { inputs: { card: { kind: 'text', default: 'visa' } } }, async () => {});
export const refund = flow('Refund', async () => {});
`,
  );
  mkdirSync(join(dir, 'tests'));
  writeFileSync(
    join(dir, 'tests/a.spec.ts'),
    `import { pb, test } from 'playblocks';
test('a', async () => {
  await pb('log "hello"', { name: 'greeting' });
});
`,
  );
  const way = (click: string) => css({ verbs: { click } });
  // A flow is run by its name in quotes, and the usual is a whole way of a verb there is.
  for (const no of ['run nosuch', 'run pay', 'off', 'hover over it\nusual'])
    assert.match(
      (await add('type', 'Card', way(no))).err?.msg ?? 'written',
      /the way to click has a line the grammar does not read: "(?:run nosuch|run pay|off|usual)"/,
      no,
    );
  const uses = [{ template: 'action.do', accepts: { Obj: 'ActThing' } }];
  assert.match(
    (await add('verb', 'zap', { about: 'x', uses, way: 'usual' })).err?.msg ?? 'written',
    /the way to zap has a line the grammar does not read: "usual"/,
  );
  for (const usual of ['usual', 'Do the usual']) assert.ok((await add('type', 'Card', way(usual))).ok, usual);

  const says: [string, RegExp?][] = [
    ['run "Pay"'],
    ['run "flows/pay.ts > Pay", then run "greeting"'],
    ['run flow "Refund"'],
    ['run "tests/a.spec.ts > a"'],
    ['run "{{which}}"'],
    [
      'run "nosuch"',
      /^\? the way to click runs "nosuch", and no file .* gives a flow, a step, a call or data/,
    ],
    ['hover over it\nrun flow "greeting"', /^\? the way to click runs "greeting", .* gives a flow of that/],
    ['run "flows/none.ts > Pay"', /^\? the way to click runs "flows\/none\.ts > Pay"/],
    ['run "flows/pay.ts > Return"', /^\? the way to click runs "flows\/pay\.ts > Return"/],
    ['run "Refnd"', /^the way to click has a line that no step can do: "run "Refnd"" \(.*"Refund"\?\)/],
    ['run "Pay" passing "cart" set to "x"', /^the way to click has a line that no step can do: .* no input/],
  ];
  for (const [n, [line]] of says.entries()) define('element type', `Card ${n}`, way(line));
  const all = await told();
  for (const [n, [line, why]] of says.entries()) {
    const said = all[`card-${n}.ts`] ?? [];
    if (why) assert.match(said.join('\n'), why, line);
    assert.equal(said.length, why ? 1 : 0, `${line}: ${said.join(' | ')}`);
  }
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
