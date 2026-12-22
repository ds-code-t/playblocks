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
  engineFor,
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

test('a state taken out takes what rests on it: no word keeps it as its opposite or the state it ends in', () => {
  // enabled says its opposite is disabled; close ends in not visible.
  const r = loadProject(DEFINITIONS, { remove: ['disabled', 'visible'] });
  assert.ok(r.ok, r.ok ? '' : r.problems[0]?.message);
  const word = (key: string) => r.engine.defs.words.find((w) => w.key === key);
  assert.equal(word('enabled')?.opposite, undefined);
  assert.equal(word('invisible')?.opposite, undefined);
  assert.ok(!r.engine.defs.words.some((w) => w.ends?.replace(/^not /, '') === 'visible'));
  // Given again, it keeps its place.
  const again = loadProject(DEFINITIONS, {
    remove: ['disabled'],
    words: [{ ...DEFINITIONS.words.find((w) => w.key === 'disabled')! }],
  });
  assert.ok(again.ok, again.ok ? '' : again.problems[0]?.message);
  assert.equal(again.engine.defs.words.find((w) => w.key === 'enabled')?.opposite, 'disabled');
});

test('a definition that is not made as one is refused, naming its file, its entry and what is wrong', () => {
  const dir = mkdtempSync(join(tmpdir(), 'pb-backbone-project-'));
  try {
    const file = join(dir, 'grammar.json');
    const wrong = (text: string) => {
      writeFileSync(file, text);
      try {
        readProject(file);
      } catch (e) {
        const { message } = e as Error;
        assert.ok(message.startsWith(file), message);
        return message.slice(file.length);
      }
      return undefined;
    };
    const words = (...w: unknown[]) => wrong(JSON.stringify({ words: w }));
    assert.equal(words({ key: 'blindly', kind: 'adverb', appliesTo: { comparison: '' } }), undefined);
    assert.equal(
      words({ word: 'blindly', kind: 'adverb' }),
      ': words[0] has no "key", which every word needs (it says word, kind)',
    );
    assert.match(words({ key: 'a', kind: 'state' }, 'b') ?? '', /^: words\[1\] is "b", where a word goes/);
    assert.match(
      words({ key: 'a', kind: 'state', abuot: 'x' }) ?? '',
      /words\[0\], "a", says "abuot", which is no part of a word \(its parts: key, kind, /,
    );
    assert.match(
      words({ key: 'a', kind: 'adverb', appliesTo: ['comparison'] }) ?? '',
      /"a", gives its "appliesTo" as \["comparison"\], where a map goes/,
    );
    assert.match(wrong('{ "words": {} }') ?? '', /it gives its "words" as \{\}, where a list goes/);
    assert.match(
      wrong('{ "wrods": [] }') ?? '',
      /it says "wrods", which is no part of a project's definitions/,
    );
    assert.match(wrong('{ "templates": [{ "id": "x" }] }') ?? '', /templates\[0\] has no "makes"/);
    assert.match(wrong('{ "words": [') ?? '', / is no JSON: /);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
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
    assert.match(bad.err.msg, /says "verbs", which is no part of a project's definitions/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("word tags: a tag library per profile, many tags per word, locked tags are PlayBlocks' own", () => {
  // The shipped library: `metadata`, hidden and locked, on the key a value is saved under.
  assert.deepEqual(wordsTagged(DEFINITIONS, 'metadata'), ['key']);
  // A hidden tag is not offered to people; every other tag is, with words saying what it means.
  const shown = tagLibrary(DEFINITIONS);
  const hidden = Object.entries(DEFINITIONS.tags ?? {})
    .filter(([, t]) => t.hidden)
    .map(([name]) => name);
  assert.ok(hidden.includes('metadata'));
  for (const t of shown) assert.ok(!hidden.includes(t.name) && t.about, t.name);
  assert.equal(shown.length + hidden.length, Object.keys(DEFINITIONS.tags ?? {}).length);
  const merged = withProject(DEFINITIONS, {
    tags: { money: { about: 'An amount of money.' }, page: { about: 'On the page.' } },
    tagged: { Price: ['money', 'page'], dollar: ['money'] },
  });
  assert.deepEqual(merged.problems, []);
  // A word of the project's is listed with the tag's words; an element type with its types.
  const of = (name: string) => tagLibrary(merged.defs).find((t) => t.name === name);
  assert.deepEqual([of('money')?.words, of('money')?.types], [['dollar'], ['Price']]);
  assert.deepEqual([of('page')?.words, of('page')?.types], [[], ['Price']]);
  // A tag never changes which words a line is cut into: the proof's hash stays.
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

test('the tag library lists, for each tag, the words and types carrying it, the words needing it, and the pairs it holds', () => {
  const of = (name: string) => tagLibrary(DEFINITIONS).find((t) => t.name === name);
  // Made up for the test: a tag, a verb needing it that ends in a state, and the state's opposite.
  const merged = withProject(DEFINITIONS, {
    tags: { lockable: { about: 'It can be locked and unlocked.' } },
    words: [
      { key: 'Vault', kind: 'type', tags: ['lockable'] },
      { key: 'locked', kind: 'state', needs: 'lockable', opposite: 'unlocked' },
      { key: 'unlocked', kind: 'state', needs: 'lockable', opposite: 'locked' },
      {
        key: 'lock',
        kind: 'verb',
        uses: [{ template: 'action.do', accepts: { Obj: 'ActThing' } }],
        needs: 'lockable',
        ends: 'locked',
      },
    ],
  });
  assert.deepEqual(merged.problems, []);
  const t = tagLibrary(merged.defs).find((x) => x.name === 'lockable');
  assert.deepEqual(t?.types, ['Vault']);
  assert.deepEqual(t?.needs, ['state locked', 'state unlocked', 'verb lock']);
  assert.deepEqual(t?.verbs, [{ verb: 'lock', ends: 'locked', opposite: 'unlocked' }]);
  assert.deepEqual(t?.states, [
    { state: 'locked', opposite: 'unlocked' },
    { state: 'unlocked', opposite: 'locked' },
  ]);
  // The shipped library pairs its own the same way, from each word's own line.
  assert.deepEqual(of('expandable')?.verbs, [
    { verb: 'expand', ends: 'expanded', opposite: 'collapsed' },
    { verb: 'collapse', ends: 'collapsed', opposite: 'expanded' },
  ]);
  // A tag of values says so; a value type's variant is listed with its parent's tag.
  assert.equal(of('orderable')?.of, 'value');
  assert.ok(of('orderable')?.types.includes('integer'));
  // A word that names a state as its opposite, or as where it ends, names a state of the grammar.
  const bad = withProject(DEFINITIONS, {
    words: [{ key: 'ajar', kind: 'state', opposite: 'shut' }],
  });
  assert.match(
    engineFor(bad.defs)
      .problems.map((p) => p.message)
      .join('; '),
    /"ajar" says its opposite is "shut", which is no state/,
  );
});

test('grammar.tags lists the tag library in force and the tags of one word', async () => {
  const reg = new Registry().add(...ops);
  const run = async (input: Record<string, unknown>): Promise<any> =>
    (await invoke(reg, 'grammar.tags', input, { surface: SURFACES.agent, cwd: tmpdir() })).items?.[0];
  assert.deepEqual(
    (await run({})).tags.map((t: { name: string }) => t.name),
    tagLibrary(DEFINITIONS).map((t) => t.name),
  );
  assert.deepEqual(
    (await run({ hidden: true })).tags
      .filter((t: { name: string }) => t.name === 'metadata')
      .map((t: { name: string; types: string[] }) => [t.name, t.types]),
    [['metadata', ['key']]],
  );
  assert.deepEqual(await run({ word: 'key', hidden: true }), {
    word: 'key',
    tags: ['metadata', 'view'],
    needs: [],
  });
  assert.deepEqual(await run({ word: 'drag' }), {
    word: 'drag',
    tags: ['input', 'mouse'],
    needs: ['draggable'],
  });
});
