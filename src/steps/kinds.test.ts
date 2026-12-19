// One way to make a kind of definition (`defineKind`): a kind made here, with nothing else added
// anywhere, is drawn by the editor, checked by `defs.add`, and listed by the registry and the
// reference pages (principle 25).
import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import { main } from '../cli/index.ts';
import { type DefEntry, defineKind, kinds } from '../registry/index.ts';
import './kinds.ts';
import { referencePages } from './reference.ts';

const ROOT = join(import.meta.dirname, '..', '..');
const FILE = 'gadgets.json';
const own = (cwd: string): Record<string, { about: string }> =>
  existsSync(join(cwd, FILE)) ? JSON.parse(readFileSync(join(cwd, FILE), 'utf8')) : {};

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
  entries: (cwd) => [
    { key: 'widget', about: 'The gadget every project has.', example: 'use the widget' },
    ...Object.entries(own(cwd)).map(([key, g]) => ({
      key,
      about: g.about,
      example: `use the ${key}`,
      from: 'project',
      file: FILE,
    })),
  ],
  add: ({ cwd, key, value }) => {
    writeFileSync(join(cwd, FILE), JSON.stringify({ ...own(cwd), [key]: value }));
    return { via: FILE, file: FILE };
  },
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
    ['Gadgets', 'definitions', 'Gadget', true, false],
  );
  assert.deepEqual(
    served.parts.map((p) => [p.key, p.label, p.kind]),
    [
      ['about', 'What it is', 'text'],
      ['size', 'Its size', 'choice'],
      ['spares', 'Spares', 'number'],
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
  assert.deepEqual([added.kind, added.key, added.via, added.file], ['gadget', 'sprocket', FILE, FILE]);
  assert.deepEqual(own(dir).sprocket, { about: 'A toothed wheel.', size: 'small', spares: 2 });
  // A kind that does not say how one is switched off is never switched off.
  const off = await cli('defs.change', 'project/gadget/widget', '--action', 'off');
  assert.match(String(off.err?.msg), /a gadget is part of the program/);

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
  const page = referencePages(ROOT, [])['definitions.md'];
  assert.match(page, /## Gadgets \(1\)\n\nA thing only this test knows\./);
  assert.match(page, /\| `widget` \| The gadget every project has\. \| `use the widget` \|/);
});

test('every kind says what one of its definitions is made of, and each part what it is', () => {
  for (const k of kinds()) {
    assert.ok(k.label.trim() && k.about.trim(), k.id);
    // A kind one can be added of names its parts, or is its key alone (a whenever line).
    for (const p of k.parts) assert.ok(p.label.trim() && p.about.trim(), `${k.id}: ${p.key}`);
    if (k.read) assert.ok(k.section, `${k.id} reads a section it does not name`);
  }
});
