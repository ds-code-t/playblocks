// A definition's file: read without being run, whatever kind of value a part holds, and written back
// with everything that did not change kept as it was.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import { codeText, isCode } from '../registry/index.ts';
import { importsOf, readDefinitionFile, writeDefinitionFile } from './index.ts';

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

test('a definition written back changes only what changed; off parks its parts; a copy takes its imports', (t) => {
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

  assert.match(
    importsOf(own, join(dir, 'other', 'deep', 'x.ts')),
    /import \{ bare \} from '\.\.\/\.\.\/text\.ts';/,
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
