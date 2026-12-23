// One way to make a kind of definition (`defineKind`): a kind made here, with nothing else added
// anywhere, is drawn by the editor, checked by `defs.add`, and listed by the registry and the
// reference pages (principle 25).
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import { main } from '../cli/index.ts';
import { writeDefinitionFile } from '../data/index.ts';
import { checkDefinition, type DefEntry, defineKind, kinds } from '../registry/index.ts';
import { stepEngine } from './core.ts';
import { definitionsHere } from './defs.ts';
import './kinds.ts';
import { definitionProblem, profilesChanged } from './profilefiles.ts';
import { referencePages } from './reference.ts';

const ROOT = join(import.meta.dirname, '..', '..');
const FILE = 'profiles/default/gadgets/sprocket.ts';
const OURS = 'Ours.';

test('a data file defines nothing, whatever its name and wherever it lies, and no code file is run for what it might', async (t) => {
  const dir = tempDir(t, 'pb-nostore-');
  const lines = [
    "categories: { Zorbon Card: 'css=.z' }",
    "zorbon.box: 'css=.z'",
    "valueTypes: { zorbon-id: { writings: ['Z[0-9]+'] } }",
    "overrides: { zorbon: { find: 'css=.z', name: 'Z' } }",
    "zorbon-code: 'Z[0-9]+'",
    '',
  ].join('\n');
  const data = ['zorbon.selectors.yaml', 'categories.selectors.yaml', 'valuetypes.selectors.yaml'];
  const other = [
    'data/patterns.yaml',
    'profiles/default/types.selectors.yaml',
    'profiles/default/words.yaml',
  ];
  const files: Record<string, string> = {
    'package.json': '{ "type": "module" }\n',
    ...Object.fromEntries([...data, ...other].map((f) => [f, lines])),
    'blocks/zorbon.ts': "import { writeFileSync } from 'node:fs';\n\nwriteFileSync('ran.txt', 'x');\n",
  };
  for (const [f, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, f)), { recursive: true });
    writeFileSync(join(dir, f), text);
  }
  const cli = (...argv: string[]) => main(argv, { out: () => {}, cwd: dir, env: {} });
  const tree = await cli('defs.tree', '--find', 'zorbon', '--inherited');
  assert.ok(tree.ok, JSON.stringify(tree.err));
  assert.deepEqual((tree.items as { nodes: unknown[] }[])[0].nodes, []);
  const read = async (line: string) => String((await cli('parse', line)).err?.msg);
  assert.match(await read('select "A" from the "B" Zorbon Card'), /the Zorbon Card type does not carry/);
  assert.match(await read('save the first zorbon-id in "Z1" as "x"'), /zorbon-id/);
  assert.match(await read('save the first zorbon-code in "Z1" as "x"'), /zorbon-code/);
  const list = await cli('valuetypes.list');
  assert.ok(!JSON.stringify(list.items).includes('zorbon'));
  assert.ok(!existsSync(join(dir, 'ran.txt')));
});

defineKind({
  id: 'gadget',
  label: 'Gadgets',
  tab: 'definitions',
  about: 'A thing only this test knows.',
  keyLabel: 'Gadget',
  parts: [
    { key: 'about', label: 'What it is', kind: 'text', required: true, about: 'What the gadget is.' },
    { key: 'size', label: 'Its size', kind: 'choice', values: ['small', 'large'], about: 'How big it is.' },
    { key: 'spares', label: 'Spares', kind: 'number', about: 'How many spares come with it.', example: 2 },
  ],
  entries: () => [{ key: 'widget', about: 'The gadget every project has.', example: 'use the widget' }],
  shipped: (key) =>
    key === 'widget' ? { about: 'The gadget every project has.', size: 'large' } : undefined,
});

test('a kind made in one place is drawn by the editor, checked by defs.add and listed by the registry and the reference pages', async (t) => {
  const dir = tempDir(t, 'pb-kind-');
  writeFileSync(join(dir, 'package.json'), '{ "type": "module" }\n');
  const cli = (...argv: string[]) => main(argv, { out: () => {}, cwd: dir, env: {} });
  const one = async <T>(...argv: string[]): Promise<T> => {
    const e = await cli(...argv);
    assert.ok(e.ok, JSON.stringify(e.err));
    return e.items![0] as T;
  };

  // Drawn: the page is served the kind as it describes itself, and its form is those parts.
  type Served = {
    id: string;
    label: string;
    tab?: string;
    keyLabel?: string;
    canAdd: boolean;
    canSwitchOff: boolean;
    parts: { key: string; label: string; kind: string; values?: string[]; required?: boolean }[];
  };
  const served = (await one<{ kinds: Served[] }>('phrases.schema')).kinds.find((k) => k.id === 'gadget');
  assert.ok(served, 'the schema serves the kind');
  assert.deepEqual(
    [served.label, served.tab, served.keyLabel, served.canAdd, served.canSwitchOff],
    ['Gadgets', 'definitions', 'Gadget', true, true],
  );
  assert.deepEqual(
    served.parts.map((p) => [p.key, p.label, p.kind]),
    [
      ['about', 'What it is', 'text'],
      ['size', 'Its size', 'choice'],
      ['spares', 'Spares', 'number'],
      // Every kind has these.
      ['example', 'An example', 'text'],
      ['above', 'Starts from', 'any'],
      ['while', 'Only while', 'text'],
      ['copied', 'Copied from', 'map'],
    ],
  );
  assert.deepEqual(served.parts[1].values, ['small', 'large']);

  // Checked: a part that is not the kind's, a value that is not the part's and a missing part are refused.
  const refused = async (value: string) => {
    const e = await cli('defs.add', 'project', '--kind', 'gadget', '--key', 'sprocket', '--value', value);
    assert.equal(e.ok, false, value);
    assert.equal(e.err?.code, 'E_INPUT');
    return String(e.err?.msg);
  };
  assert.match(
    await refused('{"about":"A toothed wheel.","colour":"red"}'),
    /"colour" is no part of a gadget/,
  );
  assert.match(await refused('{"about":"A toothed wheel.","size":"huge"}'), /"size" is one of small, large/);
  assert.match(await refused('{"about":"A toothed wheel.","spares":"two"}'), /"spares" is a number/);
  assert.match(await refused('{"size":"small"}'), /"about" is needed/);
  assert.equal(existsSync(join(dir, FILE)), false);
  const added = await one<{ kind: string; key: string; via: string; file: string }>(
    'defs.add',
    'project',
    '--kind',
    'gadget',
    '--key',
    'sprocket',
    '--value',
    '{"about":"A toothed wheel.","size":"small","spares":2}',
  );
  assert.deepEqual([added.kind, added.key, added.file], ['gadget', 'sprocket', FILE]);
  assert.equal(
    readFileSync(join(dir, FILE), 'utf8'),
    "import { define } from 'playblocks';\n\nexport default define('gadget', 'sprocket', {\n  about: 'A toothed wheel.',\n  size: 'small',\n  spares: 2,\n});\n",
  );

  // Listed: the registry, the profile editor's tree and the reference page of the kinds that name none.
  const words = await one<{ entries: DefEntry[] }>('grammar.words', '--kind', 'gadget');
  assert.deepEqual(
    words.entries.map((e) => [e.key, e.where[0].from, e.where[0].file]),
    [
      ['sprocket', 'project', FILE],
      ['widget', 'PlayBlocks', undefined],
    ],
  );
  const all = await one<{ kinds: { key: string }[] }>('grammar.words');
  assert.ok(all.kinds.some((k) => k.key === 'gadget'));
  const tree = await one<{ nodes: { name: string; mark: string }[] }>(
    'defs.tree',
    'project/gadget',
    '--inherited',
  );
  assert.deepEqual(
    tree.nodes.map((n) => [n.name, n.mark]),
    [
      ['sprocket', 'own'],
      ['widget', 'locked'],
    ],
  );
  // Copied, switched off and taken back, with nothing said of it anywhere.
  await one('profile.new', 'Pega');
  await one('defs.copy', 'PlayBlocks/gadget/widget', '--to', 'project/Pega');
  const mark = async (key: string) =>
    (
      await one<{ nodes: { name: string; mark: string }[] }>(
        'defs.tree',
        'project/Pega/gadget',
        '--inherited',
      )
    ).nodes.find((n) => n.name === key)?.mark;
  assert.equal(await mark('widget'), 'overrides');
  assert.match(
    readFileSync(join(dir, 'profiles/Pega/gadgets/widget.ts'), 'utf8'),
    /size: 'large',\n {2}copied: \{\n {4}from: 'PlayBlocks',/,
  );
  await one('defs.change', 'project/Pega/gadget/sprocket', '--action', 'off');
  assert.equal(await mark('sprocket'), 'removed');
  await one('defs.change', 'project/Pega/gadget/sprocket', '--action', 'inherit');
  assert.equal(await mark('sprocket'), 'inherited');

  const page = referencePages(ROOT, [])['definitions.md'];
  assert.match(page, /## Gadgets \(1\)\n\nA thing only this test knows\./);
  assert.match(page, /\| `widget` \| The gadget every project has\. \| `use the widget` \|/);
});

test('every kind says what one of its definitions is made of, and each part what it is', () => {
  for (const k of kinds()) {
    assert.ok(k.label.trim() && k.about.trim(), k.id);
    // A kind one can be added of names its parts, or is its key alone (a whenever line).
    for (const p of k.parts) assert.ok(p.label.trim() && p.about.trim(), `${k.id}: ${p.key}`);
  }
});

test('what PlayBlocks ships of a kind is made of the parts the kind says, so a project can start from any of it', async (t) => {
  const dir = tempDir(t, 'pb-shipped-');
  const shipped = definitionsHere(dir, undefined);
  let checked = 0;
  for (const k of kinds()) {
    if (!k.shipped) continue;
    for (const { key } of shipped.filter((e) => e.kind === k.id)) {
      const parts = k.shipped(key);
      // A tag of the program's own is not a project's to change.
      if (!parts || definitionProblem(k, key, { above: true })) continue;
      assert.deepEqual(checkDefinition(k, parts), [], `${k.id} ${key}`);
      checked++;
    }
  }
  assert.ok(checked > 600, `${checked} definitions checked`);
  const problems = (id: string, parts: Record<string, unknown>) =>
    checkDefinition(kinds().find((k) => k.id === id)!, parts);
  assert.deepEqual(problems('verb', { above: true, needs: 'typeable' }), []);
  assert.deepEqual(problems('verb', { above: true, needs: ['typeable'] }), [
    '"needs" is text or a map, not ["typeable"]',
  ]);
  assert.deepEqual(problems('verb', { above: true, needs: { thnig: 'typeable' } }), [
    '"needs" has no "thnig" (it takes thing, value)',
  ]);
});

test("a project that says of every word, template and tag of PlayBlocks' what it is in its own words has PlayBlocks' grammar", async (t) => {
  const dir = tempDir(t, 'pb-above-');
  const ours = stepEngine(dir, ['default']).defs;
  const parts = new Map(kinds().map((k) => [k.id, k]));
  const folder = join(dir, 'profiles', 'default');
  mkdirSync(folder, { recursive: true });
  let n = 0;
  // An element type's and a value type's explanation is the catalog's and the lexicon's, not the word's.
  let types = 0;
  for (const { kind, key } of definitionsHere(dir, undefined)) {
    const k = parts.get(kind)!;
    if (!(k.layer || kind === 'template' || kind === 'tag')) continue;
    if (!k.shipped?.(key) || definitionProblem(k, key, { above: true })) continue;
    const word = ours.words.find((w) => w.kind === kind && w.key === key);
    // What a project may never change stays PlayBlocks'.
    if (word?.fixed || k.layer === 'structure') continue;
    if (kind === 'type' || kind === 'valuetype') types++;
    writeDefinitionFile(join(folder, `d${n++}.ts`), {
      kind: k.said ?? kind,
      name: key,
      parts: { above: true, about: OURS },
    });
  }
  assert.ok(n > 250, `${n} definitions`);
  profilesChanged();
  const now = stepEngine(dir, ['default']).defs;
  const all = (d: typeof now) => [
    ...d.words.map((w) => ({ ...w, id: `${w.kind} ${w.key}` })),
    ...d.templates.map((x) => ({ ...x, id: `template ${x.id}` })),
    ...Object.entries(d.tags ?? {}).map(([key, x]) => ({ ...x, id: `tag ${key}` })),
  ];
  assert.equal(all(now).filter((x) => x.about === OURS).length, n - types);
  const butForAbout = (d: typeof now) =>
    Object.fromEntries(
      all(d)
        .map(({ about: _a, ...x }): [string, object] => [x.id, x])
        .sort(([a], [b]) => (a < b ? -1 : 1)),
    );
  assert.deepEqual(butForAbout(now), butForAbout(ours));
});

test('no kind says where a project keeps its definitions, but for the named few', () => {
  // Settings, signals and whenever rows are on the profile's block, since any block may set them.
  assert.deepEqual(
    kinds()
      .filter((k) => k.keeps)
      .map((k) => k.id)
      .sort(),
    ['setting', 'signal', 'trigger'],
  );
});
