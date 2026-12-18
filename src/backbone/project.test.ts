// A project's own definitions on top of the shipped ones: what loads, what is refused and why, and
// the proof kept beside the project's file.
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { invoke, Registry, SURFACES } from '../registry/index.ts';
import {
  DEFINITIONS,
  loadProject,
  ops,
  type ProjectDefinitions,
  proofFileOf,
  proveProject,
  read,
  readProject,
  readStored,
  show,
  hashOf,
  tagLibrary,
  withProject,
  wordsTagged,
} from './index.ts';

const SHOP: ProjectDefinitions = {
  words: [
    { key: 'Basket', kind: 'type' },
    { key: 'Price Tag', kind: 'type' },
    { key: 'nudge', kind: 'verb', uses: [{ template: 'action.do', accepts: { Obj: 'ActThing' } }] },
    {
      key: 'refund',
      kind: 'verb',
      uses: [{ template: 'action.put', accepts: { A: 'Value', B: 'ActThing' }, words: { link: 'to' } }],
    },
    { key: 'outweighs', kind: 'claimverb', uses: [{ template: 'claimverb', accepts: { Obj: 'Thing' } }] },
    { key: 'sold out', kind: 'state' },
  ],
  examples: [
    'nudge the Basket',
    'refund "5" to the Basket',
    'ensure the Basket outweighs the Price Tag',
    'click the Basket outweighing a Row',
    'ensure the "Shoes" Price Tag is sold out',
  ],
  refused: ['nudge', 'ensure the Basket outweighs'],
};

const messages = (p: ProjectDefinitions): string[] => {
  const r = loadProject(DEFINITIONS, p);
  return r.ok ? [] : r.problems.map((x) => x.message);
};

test("a project's words load on top of the shipped ones: each fills a shipped template, in every form", () => {
  const loaded = loadProject(DEFINITIONS, SHOP);
  assert.ok(loaded.ok);
  const line = (text: string): string => {
    const r = read(loaded.engine, text);
    assert.ok(r.ok, `${text}: ${r.ok ? '' : r.message}`);
    return show(r.reading);
  };
  assert.equal(
    line('nudge the Basket that outweighs a Price Tag'),
    'step.act(action=action.do(word=nudge obj=noun.thing(det=the type=Basket filters=[that(claim=claimverb.claim/now(word=outweighs obj=noun.thing(det=a type=Price Tag)))])))',
  );
  // The filter form came with the word: a claim verb is not complete without it.
  assert.match(line('click the Basket outweighing the Row'), /claimverb\.filter\(word=outweighs/);
  assert.match(line('ensure the Baskets do not outweigh the Row'), /claimverb\.claim\/not/);
  assert.match(line('User "Dan" refunds "5" to the Basket'), /action\.put\(word=refund/);
  // A verb's object is narrowed as the project said: `nudge` takes a thing, not a text.
  assert.equal(read(loaded.engine, 'nudge "abc"').ok, false);

  const proof = proveProject(DEFINITIONS, SHOP);
  assert.equal(proof.ok, true);
  assert.deepEqual(proof.examples, { read: 5, of: 5, refused: 2, refusedOf: 2, problems: [] });
  assert.deepEqual(proof.changed, []);
  assert.equal(proof.counts.words, DEFINITIONS.words.length + 6);
});

test('a project adds a kind and a template of its own, and the proof covers them', () => {
  const money: ProjectDefinitions = {
    kinds: [
      {
        id: 'currency',
        layer: 'vocabulary',
        about: 'the unit of an amount of money',
        roles: [
          { id: 'one', what: 'after 1', make: 'key' },
          { id: 'many', what: 'after any other number', make: 'plural' },
        ],
      },
    ],
    templates: [
      {
        id: 'lit.money',
        makes: 'Lit0',
        pattern: 'NUMBER:count Currency:in | NUMBER:count Currency.many:in',
        about: 'An amount of money.',
        example: '5 kronas',
      },
    ],
    words: [
      { key: 'krona', kind: 'currency' },
      { key: 'euro', kind: 'currency' },
    ],
    examples: ['ensure the "Total" Text is 5 kronas', 'enter 1 euro into the "Tip" Textbox'],
  };
  const proof = proveProject(DEFINITIONS, money);
  assert.deepEqual(proof.problems, []);
  assert.deepEqual(proof.examples.problems, []);
  assert.equal(proof.ok, true);
  assert.equal(proof.counts.kinds, DEFINITIONS.kinds.length + 1);
  assert.equal(proof.counts.templates, DEFINITIONS.templates.length + 1);
});

test('a clashing word or template of a project is refused, and nothing loads', () => {
  // A key that is already a word: nothing is replaced unless it is taken out by name.
  assert.deepEqual(messages({ words: [{ key: 'contains', kind: 'state' }] }), [
    '"contains" is already a word (a claimverb); to replace it, list it under remove as well',
  ]);
  // A made form that lands on a shipped word: the past form of `checks` is the state `checked`.
  const made = messages({ words: [{ key: 'checks', kind: 'claimverb', uses: [{ template: 'alone' }] }] });
  assert.ok(
    made.some((m) => m.includes('"checked" is a form of both "checked" (state) and "checks" (claimverb)')),
    made.join('\n'),
  );
  // A template that gives a second way to read what the shipped ones already read.
  assert.deepEqual(
    messages({
      templates: [{ id: 'lit.span', makes: 'Lit0', pattern: 'NUMBER:count Unit:unit', about: 'Again.' }],
    }),
    ['the templates lit.amount and lit.span both make Lit0 from the same parts'],
  );
  // A template under a name that is taken, and one that nothing could ever reach.
  assert.deepEqual(
    messages({
      templates: [{ id: 'lit.amount', makes: 'Lit0', pattern: 'NUMBER:count Unit:unit', about: 'Again.' }],
    }),
    ['the template lit.amount is already defined; a project adds templates under names of its own'],
  );
  const loose = messages({
    templates: [{ id: 'claim.odd', makes: 'Oddity', pattern: "Is:tense 'odd'", about: 'Nothing takes it.' }],
  });
  assert.ok(
    loose.some((m) => m.includes('claim.odd makes Oddity, which no template takes')),
    loose.join('\n'),
  );
  // A claim verb written without its s.
  const stem = messages({
    words: [
      { key: 'outweigh', kind: 'claimverb', uses: [{ template: 'claimverb', accepts: { Obj: 'Thing' } }] },
    ],
  });
  assert.ok(
    stem.some((m) => m.includes('written in the form that ends in s ("outweighs")')),
    stem.join('\n'),
  );
  // A word that asks its template for something the template does not take.
  assert.deepEqual(
    messages({
      words: [{ key: 'nudge', kind: 'verb', uses: [{ template: 'action.do', accepts: { Obj: 'Check' } }] }],
    }),
    [
      '"nudge" narrows the slot Obj of action.do to Check, which is not one of its choices (ActAny, ActThing, Value, Text, -)',
    ],
  );
});

test('a project may replace or take out a shipped word, except a fixed one or one of the structure', () => {
  // Taking a vocabulary word out: allowed; the shipped lines it costs are listed, not failed.
  const without = proveProject(DEFINITIONS, { remove: ['double-click'] });
  assert.equal(without.ok, true);
  assert.equal(without.counts.words, DEFINITIONS.words.length - 1);
  assert.ok(without.changed.some((c) => c.text === 'double-click the Row' && c.kind === 'no reading'));

  // Replacing one: taken out by name and given again; the project's definition stands in its place.
  const mine: ProjectDefinitions = {
    remove: ['hover over'],
    words: [{ key: 'hover over', kind: 'verb', uses: [{ template: 'action.do', accepts: { Obj: 'Text' } }] }],
  };
  const swapped = withProject(DEFINITIONS, mine);
  assert.deepEqual(swapped.problems, []);
  assert.equal(swapped.defs.words.length, DEFINITIONS.words.length);
  assert.equal(swapped.defs.words.filter((w) => w.key === 'hover over').length, 1);
  const hover = loadProject(DEFINITIONS, mine);
  assert.ok(hover.ok);
  assert.equal(read(hover.engine, 'hover over "Help"').ok, true);
  assert.equal(read(hover.engine, 'hover over the Menuitem').ok, false);

  // A name the project adds can make a refused shipped line read: listed too.
  const named = proveProject(DEFINITIONS, { words: [{ key: 'Table Row', kind: 'type' }] });
  assert.equal(named.ok, true);
  assert.ok(named.changed.some((c) => c.text === 'click the Table Row' && c.kind === 'reads'));

  // Fixed words and the words of the structure stay as shipped.
  for (const key of ['return', 'is', 'does', 'it', 'Element', 'Match']) {
    const replaced = withProject(DEFINITIONS, { words: [{ key, kind: 'state' }] });
    assert.ok(
      replaced.problems.some((p) => p.kind === 'fixed' && p.message.includes(`may not redefine "${key}"`)),
      key,
    );
    assert.deepEqual(replaced.defs.words, DEFINITIONS.words, `${key} is left as shipped`);
    const removed = withProject(DEFINITIONS, { remove: [key] });
    assert.ok(
      removed.problems.some((p) => p.kind === 'fixed' && p.message.includes(`may not take out "${key}"`)),
      key,
    );
    assert.equal(loadProject(DEFINITIONS, { remove: [key] }).ok, false);
  }
  const unknown = withProject(DEFINITIONS, { remove: ['wibble'] });
  assert.match(unknown.problems[0].message, /"wibble" is not a shipped word/);
});

test("a project's proof is kept beside its file, answers while nothing changed, and runs again after a change", async () => {
  const dir = mkdtempSync(join(tmpdir(), 'pb-backbone-project-'));
  try {
    const file = join(dir, 'shop.json');
    writeFileSync(file, JSON.stringify(SHOP));
    const kept = proofFileOf(file);
    assert.equal(kept, join(dir, 'shop.proof.json'));
    assert.deepEqual(readProject(file), SHOP);

    const first = proveProject(DEFINITIONS, SHOP, { file: kept });
    assert.equal(first.from, 'run');
    assert.equal(first.stored, 'missing');
    assert.equal(readStored(kept), undefined, 'a proof is kept only when asked');

    const reg = new Registry().add(...ops);
    const run = async (name: string, input: Record<string, unknown>): Promise<any> =>
      await invoke(reg, name, input, { surface: SURFACES.agent, cwd: dir });
    const keep = (await run('grammar.keep', { definitions: 'shop.json' })).items[0];
    assert.equal(keep.ok, true);
    assert.equal(keep.stored, 'current');
    assert.equal(readStored(kept)?.hash, first.hash);

    const again = (await run('grammar.prove', { definitions: 'shop.json' })).items[0];
    assert.equal(again.from, 'stored');
    assert.equal(again.hash, first.hash);

    // The commands read with the project's words.
    const line = (await run('grammar.read', { line: 'nudge the Basket', definitions: 'shop.json' })).items[0];
    assert.equal(line.ok, true);
    const word = (await run('grammar.lookup', { word: 'outweighing', definitions: 'shop.json' })).items[0];
    assert.match(word.brief[0], /the ing form of the claimverb "outweighs"/);
    const without = (await run('grammar.read', { line: 'nudge the Basket' })).items[0];
    assert.equal(without.ok, false, 'the shipped definitions do not know the project');

    // One more line of the project: the hash changes, and the proof runs again.
    const more = { ...SHOP, examples: [...(SHOP.examples ?? []), 'nudge the "Fruit" Basket'] };
    writeFileSync(file, JSON.stringify(more));
    const changed = (await run('grammar.prove', { definitions: 'shop.json' })).items[0];
    assert.equal(changed.from, 'run');
    assert.equal(changed.stored, 'stale');
    assert.equal(changed.ok, true);

    // A failing set: reported, never kept, never loaded.
    writeFileSync(
      file,
      JSON.stringify({ ...SHOP, words: [...(SHOP.words ?? []), { key: 'visible', kind: 'type' }] }),
    );
    const failing = (await run('grammar.keep', { definitions: 'shop.json' })).items[0];
    assert.equal(failing.ok, false);
    assert.ok(failing.problems.length > 0);
    assert.equal(readStored(kept)?.hash, first.hash, 'the kept proof is untouched');
    const refused = await run('grammar.read', { line: 'nudge the Basket', definitions: 'shop.json' });
    assert.equal(refused.ok, false);
    assert.equal(refused.err.code, 'E_CONFIG');
    assert.match(refused.err.msg, /do not pass the proof, so they are not loaded/);

    // A file with a part that is not one.
    writeFileSync(file, JSON.stringify({ verbs: [] }));
    const bad = await run('grammar.prove', { definitions: 'shop.json' });
    assert.equal(bad.err.code, 'E_INPUT');
    assert.match(bad.err.msg, /"verbs" is not a part of a project's definitions/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

/** The shipped tags offered to people (the hidden ones left out), in order. */
const SHOWN = [
  'attachable',
  'choosable',
  'dismissible',
  'draggable',
  'expandable',
  'orderable',
  'quiet',
  'repeats',
  'settable',
  'sized',
  'typeable',
];

test("word tags: a tag library per profile, many tags per word, locked tags are PlayBlocks' own", () => {
  // The shipped library: `metadata`, hidden and locked, on the key a value is saved under.
  assert.deepEqual(wordsTagged(DEFINITIONS, 'metadata'), ['key']);
  // The editor's look tags and the tags of what can be done to a thing are offered (a project tags
  // its own words and types with them); hidden ones are not.
  assert.deepEqual(
    tagLibrary(DEFINITIONS).map((t) => t.name),
    SHOWN,
    'hidden tags are not offered',
  );
  const merged = withProject(DEFINITIONS, {
    tags: { money: { about: 'An amount of money.' }, page: { about: 'On the page.' } },
    tagged: { Price: ['money', 'page'], dollar: ['money'] },
  });
  assert.deepEqual(merged.problems, []);
  assert.deepEqual(
    tagLibrary(merged.defs)
      .filter((t) => !SHOWN.includes(t.name))
      .map((t) => [t.name, t.words]),
    [
      ['money', ['dollar', 'Price']],
      ['page', ['Price']],
    ],
  );
  // A tag never changes how a line reads: the proof's hash stays.
  assert.equal(hashOf(merged.defs), hashOf(DEFINITIONS));
  assert.deepEqual(
    messages({
      tags: { metadata: { about: 'mine' }, own: { about: 'x', locked: true } },
      tagged: { Price: ['metadata', 'nothing'], Nowhere: ['own'] },
    }),
    [
      'a project may not change the tag "metadata": PlayBlocks locks it',
      'the tag "own" cannot be locked: only PlayBlocks\' own tags are',
      '"Nowhere" is tagged, but it is not a word',
      'a project may not give "Price" the tag "metadata": PlayBlocks locks it',
      '"Price" is tagged "nothing", which is not in the tag library',
    ],
  );
});

test('grammar.tags lists the tag library in force and the tags of one word', async () => {
  const reg = new Registry().add(...ops);
  const run = async (input: Record<string, unknown>): Promise<any> =>
    (await invoke(reg, 'grammar.tags', input, { surface: SURFACES.agent, cwd: tmpdir() })).items?.[0];
  assert.deepEqual(
    (await run({})).tags.map((t: { name: string }) => t.name),
    SHOWN,
  );
  assert.deepEqual(
    (await run({ hidden: true })).tags
      .filter((t: { name: string }) => t.name === 'metadata')
      .map((t: { name: string; words: string[] }) => [t.name, t.words]),
    [['metadata', ['key']]],
  );
  assert.deepEqual(await run({ word: 'key', hidden: true }), { word: 'key', tags: ['metadata'] });
});
