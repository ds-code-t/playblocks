// A definition's file: read without being run, whatever kind of value a part holds, and written back
// with everything that did not change kept as it was.
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import { type CodeText, codeText, isCode } from '../registry/index.ts';
import { codeGiven, readDefinitionFile, unexportedDefinition, writeDefinitionFile } from './index.ts';

const FILE = `// The team's own word.
import { define, parked } from 'playblocks';
import { bare } from './text.ts';

const later = 1;

export default define('adverb', 'blindly', {
  about: 'Accents do not count.', // said to people
  tags: ['how'],
  // What it does.
  meaning: { holds: 'text', compare: (have, want) => bare(have) === bare(want), act(items) { return items; } },
  level: -2,
});

parked({ example: 'loose' });
`;

test('a definition is read without running its file: plain parts, code as its text, loose parts, what is outside', (t) => {
  const dir = tempDir(t, 'pb-def-');
  const file = join(dir, 'blindly.ts');
  writeFileSync(file, FILE);
  const d = readDefinitionFile(file, 'blindly.ts')!;
  assert.deepEqual([d.kind, d.name, d.off], ['adverb', 'blindly', undefined]);
  assert.deepEqual([d.parts.about, d.parts.tags, d.parts.level], ['Accents do not count.', ['how'], -2]);
  const meaning = d.parts.meaning as Record<string, { code: string; method?: true }>;
  assert.equal(meaning.holds, 'text');
  assert.ok(isCode(meaning.compare) && isCode(meaning.act));
  assert.equal(meaning.compare.code, '(have, want) => bare(have) === bare(want)');
  assert.equal(meaning.act.method, true);
  assert.deepEqual(d.parked, [{ example: 'loose' }]);
  assert.deepEqual(d.outside, [{ line: 5, text: 'const later = 1;' }]);

  writeFileSync(file, "export const x = 1; // define('verb', 'x', {})\n");
  assert.equal(readDefinitionFile(file), undefined);
  for (const [text, why] of [
    ["export default define('verb', name, {});", /says its name as text/],
    ["export default define('verb', 'x');", /its kind, its name and its parts/],
    ["export default define('verb', 'x', { ...more });", /a plain map/],
    ["export default define('verb', 'x', 'gone');", /a plain map/],
    ['export default define(', /cannot be read/],
  ] as const) {
    writeFileSync(file, `${text}\n`);
    assert.throws(() => readDefinitionFile(file, 'x.ts'), why, text);
  }
});

test('a definition written back changes only what changed; off parks its parts, and on again they are parked no more', (t) => {
  const dir = tempDir(t, 'pb-def-');
  const file = join(dir, 'words', 'save-all.ts');
  writeDefinitionFile(file, { kind: 'shortcut', name: 'Save all', parts: { otherwise: 'Control+Shift+S' } });
  assert.equal(
    readFileSync(file, 'utf8'),
    "import { define } from 'playblocks';\n\nexport default define('shortcut', 'Save all', {\n  otherwise: 'Control+Shift+S',\n});\n",
  );
  const own = join(dir, 'blindly.ts');
  writeFileSync(own, FILE);
  const { parts } = readDefinitionFile(own)!;
  const { tags: _t, ...rest } = parts;
  writeDefinitionFile(own, { kind: 'adverb', name: 'blindly', parts: { ...rest, level: 3, example: 'x' } });
  assert.equal(
    readFileSync(own, 'utf8'),
    FILE.replace("  tags: ['how'],\n", '').replace('level: -2,', "level: 3,\n  example: 'x',"),
  );
  // Nothing changed: not a byte.
  writeFileSync(own, FILE);
  writeDefinitionFile(own, { kind: 'adverb', name: 'blindly', parts });
  assert.equal(readFileSync(own, 'utf8'), FILE);
  // The last part taken out as another comes in, and a map written on one line.
  const line = join(dir, 'one.ts');
  writeFileSync(
    line,
    "import { define } from 'playblocks';\nexport default define('icon', 'x', { a: 1, b: 2 });\n",
  );
  writeDefinitionFile(line, { kind: 'icon', name: 'x', parts: { a: 1, c: [3] } });
  assert.deepEqual(readDefinitionFile(line)!.parts, { a: 1, c: [3] });

  writeDefinitionFile(file, { kind: 'shortcut', name: 'Save all', parts: 'off' });
  const off = readDefinitionFile(file)!;
  assert.deepEqual([off.off, off.parts, off.parked], [true, {}, [{ otherwise: 'Control+Shift+S' }]]);
  assert.match(readFileSync(file, 'utf8'), /import \{ define, parked \} from 'playblocks'/);
  writeDefinitionFile(file, { kind: 'shortcut', name: 'Save all', parts: { mac: 'Meta+S' } });
  assert.deepEqual(readDefinitionFile(file)!.parts, { mac: 'Meta+S' });
  // What it had stays parked beside it, unless it is what it is given again.
  assert.deepEqual(readDefinitionFile(file)!.parked, [{ otherwise: 'Control+Shift+S' }]);
  writeDefinitionFile(file, { kind: 'shortcut', name: 'Save all', parts: 'off' });
  writeDefinitionFile(file, { kind: 'shortcut', name: 'Save all', parts: { mac: 'Meta+S' } });
  assert.deepEqual(readDefinitionFile(file)!.parked, [{ otherwise: 'Control+Shift+S' }]);
});

test('a definition is read and told of by whatever name its file takes define, and with a type said of its parts', (t) => {
  const file = join(tempDir(t, 'pb-def-'), 'x.ts');
  const put = (text: string) => writeFileSync(file, `${text}\n`);
  for (const text of [
    "import { define as d } from 'playblocks';\nexport default d('icon', 'x', { names: ['cart'] });",
    "import * as pb from 'playblocks';\nexport default pb.define('icon', 'x', { names: ['cart'] });",
    "import { define } from 'playblocks';\nexport default define('icon', 'x', { names: ['cart'] } satisfies object);",
  ]) {
    put(text);
    assert.deepEqual(readDefinitionFile(file)?.parts, { names: ['cart'] }, text);
    writeDefinitionFile(file, { kind: 'icon', name: 'x', parts: { names: ['bag'] } });
    assert.equal(readFileSync(file, 'utf8'), `${text.replace('cart', 'bag')}\n`);
    writeDefinitionFile(file, { kind: 'icon', name: 'x', parts: 'off' });
    assert.deepEqual(readDefinitionFile(file)?.parked, [{ names: ['bag'] }], text);
    put(text.replace('export default ', 'export const x = '));
    assert.equal(readDefinitionFile(file), undefined);
    assert.equal(unexportedDefinition(file), 2, text);
  }
  // Another module's function of that name is none of ours.
  put(
    "import { define as d } from 'elsewhere';\nimport { pb } from 'playblocks';\nexport default d('icon', 'x', {});",
  );
  assert.equal(readDefinitionFile(file), undefined);
});

test('code is taken as an expression or as the method the part is written as; loose code stays where it is', (t) => {
  assert.deepEqual(
    { ...codeGiven(' (v) => v ', 'read') },
    { ...(codeGiven('(v) => v', 'read') as CodeText) },
  );
  for (const code of ['read(v) { return v; }', 'async read({ v }) { return v; }', '*read(v) { yield v; }'])
    assert.equal(codeGiven(code, 'read').method, true, code);
  assert.throws(
    () => codeGiven('write(v) { return v; }', 'read'),
    /the code of "write", and "read" is asked for/,
  );
  for (const bad of ['const a = 1;', 'get read() { return 1; }', 'a: 1, b: 2', ''])
    assert.throws(() => codeGiven(bad, 'read'), /no piece of code/, bad);

  const file = join(tempDir(t, 'pb-def-'), 'fee.ts');
  const text = `import { define, parked } from 'playblocks';

export default define('template function', 'fee', {
  async run({ total }) {
    return total;
  },
});

parked(async () => {
  await expect(1).toBe(1);
});

parked({ about: 'Before.' });
`;
  writeFileSync(file, text);
  const { parts, parked, outside } = readDefinitionFile(file)!;
  assert.deepEqual([parked, outside.map((x) => x.line)], [[{ about: 'Before.' }], [9]]);
  // Saved as it is, and with another method and other loose parts: the loose code is there.
  writeDefinitionFile(file, { kind: 'template function', name: 'fee', parts, parked });
  assert.equal(readFileSync(file, 'utf8'), text);
  const run = codeGiven('async run({ total }) {\n    return total * 2;\n  }', 'run');
  writeDefinitionFile(file, { kind: 'template function', name: 'fee', parts: { run }, parked: [] });
  assert.equal(
    readFileSync(file, 'utf8'),
    text.replace('return total;', 'return total * 2;').replace("\nparked({ about: 'Before.' });\n", ''),
  );
});

test('what the code of a definition names of playblocks and its file does not give is imported', (t) => {
  const file = join(tempDir(t, 'pb-def-'), 'buyer.ts');
  const code = `cache.oncePerTest(async ({ now }, ...rest) => {
    const { body: made, id = now } = (await call('createBuyer', { at: rest })).body;
    try { return { email: made.cache, id, when: new Date(), json: JSON.stringify(made) }; } catch (e) { throw e as TypeError; }
  })`;
  writeDefinitionFile(file, { kind: 'user', name: 'New buyer', parts: { values: codeText(code) } });
  const head = () => readFileSync(file, 'utf8').split('\n').slice(0, 2);
  assert.deepEqual(head(), ["import { cache, call, define } from 'playblocks';", '']);
  // Written again with other code, it takes what that needs, once; plain parts need nothing, and a name
  // playblocks does not have is left for whoever writes the file.
  const { parts } = readDefinitionFile(file)!;
  writeDefinitionFile(file, { kind: 'user', name: 'New buyer', parts: { ...parts, about: 'Somebody new.' } });
  writeDefinitionFile(file, {
    kind: 'user',
    name: 'New buyer',
    parts: { values: { id: codeText('ours(generate.guid())') } },
  });
  assert.deepEqual(head(), ["import { cache, call, define, generate } from 'playblocks';", '']);
});

test('a file keeps its line ends, and every sign of a name and a text is written', (t) => {
  const file = join(tempDir(t, 'pb-def-'), 'path.ts');
  const parts = {
    reads: { 'C:\\temp': 'C:\\temp', "O'Hara": "O'Hara", 'a\r\nb': 'a\r\nb' },
    writings: ['[A-Z]:\\\\\\w+'],
  };
  writeDefinitionFile(file, { kind: 'value type', name: 'path', parts });
  assert.deepEqual(readDefinitionFile(file)!.parts, parts);

  writeFileSync(file, FILE.replaceAll('\n', '\r\n'));
  const was = readDefinitionFile(file)!;
  writeDefinitionFile(file, { kind: 'adverb', name: 'blindly', parts: was.parts });
  assert.equal(readFileSync(file, 'utf8'), FILE.replaceAll('\n', '\r\n'));
  writeDefinitionFile(file, {
    kind: 'adverb',
    name: 'blindly',
    parts: { ...was.parts, level: 3, forms: { word: 'blindly', other: 'blind' } },
    parked: [{ example: 'loose' }, { about: 'More.', level: 1 }],
  });
  const now = readFileSync(file, 'utf8');
  assert.doesNotMatch(now, /[^\r]\n/);
  assert.match(now, /level: 3,\r\n {2}forms: \{\r\n/);
  writeDefinitionFile(file, { kind: 'adverb', name: 'blindly', parts: 'off' });
  assert.doesNotMatch(readFileSync(file, 'utf8'), /[^\r]\n/);
  assert.equal(readDefinitionFile(file)!.parked.length, 3);
});

test('code copied into another file brings what it needs from its own, once, and refuses a name taken there', (t) => {
  const dir = tempDir(t, 'pb-def-');
  const from = join(dir, 'fees', 'fee.ts');
  mkdirSync(join(dir, 'fees'));
  writeFileSync(
    from,
    `import { define, parked, resolve } from 'playblocks';
import './setup.ts';
import type { Money } from './money.ts';
import whole, { bare as plain, other } from './text.ts';
import * as fs from 'node:fs';

/** What it costs. */
const rates = new Map<string, number>();
rates.set('US', 5);
rates.set('CA', perhaps(4));
const unused = other;

export default define('template function', 'fee', {
  run: ({ total }) => plain(total) + rates.get('US') + resolve('x').rates,
});

function perhaps(n: Money) {
  return whole(n);
}
console.log('beside');
parked({ about: 'Before.' });
`,
  );
  const code = [{ code: readDefinitionFile(from)!.parts.run as CodeText, path: from, file: 'fees/fee.ts' }];
  const parts = { run: code[0].code };
  const to = join(dir, 'other', 'deep', 'fee.ts');
  const fee = { kind: 'template function', name: 'fee', parts, code };
  writeDefinitionFile(to, fee);
  const text = `import { define, resolve } from 'playblocks';
import '../../fees/setup.ts';
import type { Money } from '../../fees/money.ts';
import whole, { bare as plain } from '../../fees/text.ts';

/** What it costs. */
const rates = new Map<string, number>();
rates.set('US', 5);
rates.set('CA', perhaps(4));
function perhaps(n: Money) {
  return whole(n);
}

export default define('template function', 'fee', {
  run: ({ total }) => plain(total) + rates.get('US') + resolve('x').rates,
});
`;
  assert.equal(readFileSync(to, 'utf8'), text);
  // Again over itself: nothing is taken twice.
  writeDefinitionFile(to, fee);
  assert.equal(readFileSync(to, 'utf8'), text);
  // Over a file that is there: what it lacks is put in, beside what it has.
  const there =
    "import { define } from 'playblocks';\n// Ours.\nexport default define('template function', 'fee', {\n  run: () => 1,\n});\n";
  writeFileSync(to, there);
  writeDefinitionFile(to, fee);
  const now = readFileSync(to, 'utf8');
  assert.match(
    now,
    /import whole, \{ bare as plain \} from '\.\.\/\.\.\/fees\/text\.ts';[\s\S]*\/\/ Ours\.\nexport default/,
  );
  assert.deepEqual(readDefinitionFile(to)!.outside.length, 4);
  // A name that is something else there refuses it, and the file is as it was.
  const taken = there.replace('// Ours.', 'const rates = [1];');
  writeFileSync(to, taken);
  assert.throws(
    () => writeDefinitionFile(to, fee, 'other/deep/fee.ts'),
    /other\/deep\/fee\.ts says something else by "rates" \(line 2\) than fees\/fee\.ts \(line 8\)/,
  );
  assert.equal(readFileSync(to, 'utf8'), taken);
});

test("a line that writes a custom step needs no backslash, and the step's code has what it calls", (t) => {
  const step = join(tempDir(t, 'pb-def-'), 'step.ts');
  const run = codeGiven("async () => pb('click the 1st Button')", 'run');
  const said = { example: `'(tidy the "A" Row)'`, run };
  writeDefinitionFile(step, { kind: 'custom step', name: 'tidy (row: Row)', parts: said });
  const text = readFileSync(step, 'utf8');
  assert.match(text, /^import \{ define, pb \} from 'playblocks';\n/);
  assert.ok(text.includes('example: `\'(tidy the "A" Row)\'`,'), text);
  assert.equal(readDefinitionFile(step)!.parts.example, said.example);
});

test('a line that works on what the code imports comes with the code, with what it takes itself', (t) => {
  const dir = tempDir(t, 'pb-def-');
  const from = join(dir, 'days', 'local.ts');
  mkdirSync(join(dir, 'days'));
  writeFileSync(
    from,
    `import { define } from 'playblocks';
import { registry } from './registry.ts';
import { plugin } from './plugin.ts';
import settings from './settings.ts';
import { other } from './other.ts';

// It speaks of days.
registry.extend(plugin);
settings.rate = 3;
other.clear();

export default define('template function', 'local', {
  run: ({ n }) => registry.tripled(n) * settings.rate,
});
`,
  );
  const run = readDefinitionFile(from)!.parts.run as CodeText;
  const to = join(dir, 'local.ts');
  writeDefinitionFile(to, {
    kind: 'template function',
    name: 'local',
    parts: { run },
    code: [{ code: run, path: from, file: 'days/local.ts' }],
  });
  assert.equal(
    readFileSync(to, 'utf8'),
    `import { define } from 'playblocks';
import { registry } from './days/registry.ts';
import { plugin } from './days/plugin.ts';
import settings from './days/settings.ts';

// It speaks of days.
registry.extend(plugin);
settings.rate = 3;

export default define('template function', 'local', {
  run: ({ n }) => registry.tripled(n) * settings.rate,
});
`,
  );
});

test('a map of a definition is edited entry by entry, and one with code in it is not written anew for its order', (t) => {
  const file = join(tempDir(t, 'pb-def-'), 'alice.ts');
  const text = `import { define } from 'playblocks';

export default define('user', 'Alice', {
  values: {
    // Who may pay.
    role: 'admin', // for now
    email: () => 'a@x.org',
    n: 7,
    home: { city: 'Rome' },
    // Where she works.
    work: {
      city: 'Oslo', // the north
      floor: 2,
    },
  },
  inputs: { a: 1, b: 2 },
});
`;
  for (const lined of [text, text.replaceAll('\n', '\r\n')]) {
    const write = (parts: Record<string, unknown>) => {
      writeFileSync(file, lined);
      writeDefinitionFile(file, { kind: 'user', name: 'Alice', parts });
      return readFileSync(file, 'utf8').replaceAll('\r\n', '\n');
    };
    writeFileSync(file, lined);
    const { values, inputs } = readDefinitionFile(file)!.parts as Record<string, Record<string, unknown>>;
    const { email, ...plain } = values;
    // An editor gives code beside the plain values, so it comes last.
    assert.equal(write({ values: { ...plain, email }, inputs }), text);
    const { n: _n, ...left } = plain;
    assert.equal(
      write({
        values: { ...left, role: 'clerk', work: { city: 'Oslo', floor: 3, desk: 'B' }, email, age: 9 },
        inputs,
      }),
      text
        .replace("role: 'admin'", "role: 'clerk'")
        .replace('    n: 7,\n', '')
        .replace('floor: 2,', "floor: 3,\n      desk: 'B',")
        .replace('    },\n  },\n  inputs', '    },\n    age: 9,\n  },\n  inputs'),
    );
    // One line that takes one more is written as a map is, and so is one whose entries change places.
    assert.equal(
      write({ values, inputs: { ...inputs, c: 3 } }),
      text.replace('{ a: 1, b: 2 }', '{\n    a: 1,\n    b: 2,\n    c: 3,\n  }'),
    );
    assert.equal(
      write({ values, inputs: { b: 2, a: 1 } }),
      text.replace('{ a: 1, b: 2 }', '{\n    b: 2,\n    a: 1,\n  }'),
    );
    assert.equal(write({ values, inputs: { a: 1, b: 5 } }), text.replace('b: 2', 'b: 5'));
    assert.equal(write({ values, inputs: {} }), text.replace('{ a: 1, b: 2 }', '{}'));
  }
});

test('a list keeps its text where nothing in it changed, code in its maps too; a new entry stands in line with the others', (t) => {
  const file = join(tempDir(t, 'pb-def-'), 'above.ts');
  const text = `import { define } from 'playblocks';

export default define('comparing word', 'tops', {
  meaning: [
    // Two numbers.
    { compare: (have, want) => have > want, type: 'number' }, // first
    { type: 'text', shows: { a: 1, b: 2 } },
  ],
});
`;
  writeFileSync(file, text);
  const write = (parts: Record<string, unknown>) => {
    writeDefinitionFile(file, { kind: 'comparing word', name: 'tops', parts });
    return readFileSync(file, 'utf8');
  };
  const [one, two] = readDefinitionFile(file)!.parts.meaning as Record<string, unknown>[];
  const { compare, ...plain } = one;
  assert.equal(write({ meaning: [{ ...plain, compare }, two] }), text);
  // What is plain is in the order it is given, and what changed is written.
  assert.notEqual(write({ meaning: [one, { ...two, shows: { b: 2, a: 1 } }] }), text);
  writeFileSync(file, text);
  assert.match(write({ meaning: [{ ...plain, type: 'money', compare }, two] }), /type: 'money'/);

  for (const pad of ['\t', '    ']) {
    writeFileSync(
      file,
      `import { define } from 'playblocks';\n\nexport default define('user', 'Alice', {\n${pad}values: {\n${pad}${pad}role: 'admin',\n${pad}},\n});\n`,
    );
    writeDefinitionFile(file, {
      kind: 'user',
      name: 'Alice',
      parts: { values: { role: 'admin', age: 9 }, about: 'x' },
    });
    assert.equal(
      readFileSync(file, 'utf8'),
      `import { define } from 'playblocks';\n\nexport default define('user', 'Alice', {\n${pad}values: {\n${pad}${pad}role: 'admin',\n${pad}${pad}age: 9,\n${pad}},\n${pad}about: 'x',\n});\n`,
    );
  }
});
