// Tags: a word says the tag it needs of what it is said of, a type says the tags it carries, and
// one function answers whether a word fits. The reader refuses a line with a word that does not
// fit, and the menus grey exactly what the reader would refuse: asked here for every word of the
// grammar that has a need, on a type made up for the test.
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { misfits, read, wordsTagged } from '../backbone/index.ts';
import { main } from '../cli/index.ts';
import { CATALOG, registerCategory, typeTags, unregisterCategory } from '../element-types/index.ts';
import { defineValueType, removeValueType, valueTypeTags } from '../lexicon/index.ts';
import { defineIn, tempDir } from '../../scripts/testkit.ts';
import { stepDefinitions, stepEngine, useGrammar } from './core.ts';
import { parseSentence, said } from './grammar.ts';
import { checkType, tagFits } from './tags.ts';

const dir = mkdtempSync(join(tmpdir(), 'pb-tags-'));
// A project of its own for the operations test: nothing another test writes is in force in it.
const bare = mkdtempSync(join(tmpdir(), 'pb-tags-bare-'));
after(() => {
  for (const d of [dir, bare]) rmSync(d, { recursive: true, force: true });
});
const run = (...a: string[]) => main(a, { out: () => {}, cwd: dir, env: {} });

/** The type of the first thing a reading names by its type. */
function firstType(r: unknown): string | undefined {
  if (Array.isArray(r)) return r.map(firstType).find(Boolean);
  if (!r || typeof r !== 'object') return undefined;
  const n = r as Record<string, unknown>;
  if (n.is === 'noun.thing' && typeof n.type === 'string') return n.type;
  return Object.entries(n)
    .filter(([k]) => k !== 'is' && k !== 'at')
    .map(([, v]) => firstType(v))
    .find(Boolean);
}

/** Why the grammar in force refuses a line, or undefined when it reads. */
const refusal = (line: string) => {
  const r = read(stepEngine(), line, { hints: false });
  return r.ok ? undefined : r;
};

test('every tag a word needs or carries is in the tag library, with words saying what it means', () => {
  const defs = stepDefinitions();
  for (const w of defs.words) {
    for (const t of typeof w.needs === 'string' ? [w.needs] : Object.values(w.needs ?? {}).flat())
      assert.ok(defs.tags?.[t]?.about, `${w.key} needs ${t}`);
    for (const t of w.tags ?? []) assert.ok(defs.tags?.[t]?.about, `${w.key} carries ${t}`);
  }
});

test('only what the browser uses for the person can be added to it or used: a Passkey, or a type that says so', () => {
  assert.equal(parseSentence('use the "{{keys}}" Passkeys').actions[0].passkey, 'use');
  assert.equal(parseSentence('add a Passkey to the Browser').actions[0].passkey, 'add');
  for (const line of ['use the "Ada" Row', 'use the "Pega" Profile', 'add a Button to the Browser'])
    assert.match(refusal(line)?.message ?? '', /needs the tag usable/, line);
  // What a reference holds is known only when the step runs, so the type is written.
  assert.throws(() => parseSentence('use {{keys}}'), /what a step uses is named by its type/);
  registerCategory('Voucher', { query: 'css=.voucher', tags: ['usable'] } as never);
  try {
    // One of the project's own is used its type's way, never as a passkey.
    const [a] = parseSentence('use the "V1" Voucher').actions;
    assert.equal(a.passkey, undefined);
    assert.equal((a.target as { category?: string }).category, 'Voucher');
  } finally {
    unregisterCategory('Voucher');
  }
});

test('a type carries the tags of the type it is a kind of, and a variant those of its type; each may add', () => {
  registerCategory('Kanban Card', {
    query: 'css=.kcard',
    tags: ['draggable'],
    variants: [{ name: 'editable', query: 'css=.kcard.edit', tags: ['typeable'] }],
  } as never);
  registerCategory('Ledger Line', { query: 'css=.line', base: 'thing' } as never);
  try {
    // Anything on a screen is a kind of Element, which is placed; what says `thing` is not.
    assert.deepEqual(typeTags('Element'), ['placed']);
    assert.deepEqual(typeTags('Kanban Card'), ['placed', 'draggable']);
    assert.deepEqual(typeTags('Kanban Card', 'editable'), ['placed', 'draggable', 'typeable']);
    assert.deepEqual(typeTags('Ledger Line'), []);
    assert.equal(refusal('drag the "A" Kanban Card to the "Done" List'), undefined);
    assert.match(refusal('enter "x" into the "A" Kanban Card')?.message ?? '', /needs the tag typeable/);
    assert.match(refusal('ensure the "A" Ledger Line is visible')?.message ?? '', /needs the tag placed/);
    assert.equal(refusal('ensure the "A" Ledger Line is empty'), undefined);
  } finally {
    unregisterCategory('Kanban Card');
    unregisterCategory('Ledger Line');
  }
  assert.throws(
    () => registerCategory('Odd Card', { query: 'css=.odd', base: 'gizmo' } as never),
    /its base "gizmo" is no element type/,
  );
});

test('for every word with a need, on a type with no tag: the reader refuses the line and the menus grey the word, alike', () => {
  registerCategory('Plain Card', { query: 'css=.plain', base: 'thing' } as never);
  try {
    const engine = stepEngine();
    const thing = 'the "X" Plain Card';
    const greyed = tagFits({ thing }).words;
    const needing = engine.defs.words.filter((w) => w.needs && w.kind !== 'adverb');
    for (const kind of ['verb', 'state', 'relation', 'claimverb', 'order'])
      assert.ok(
        needing.some((w) => w.kind === kind),
        `a ${kind} has a need`,
      );
    let refused = 0;
    for (const w of needing) {
      // The word's own example, with the tagless type where its first thing stands.
      const example = w.example ?? '';
      const r = read(engine, example, { hints: false });
      assert.ok(r.ok, `${w.key}: its example reads: ${example}`);
      const type = firstType(r.reading);
      if (!type) continue;
      const line = example.replace(type, 'Plain Card');
      const stop = refusal(line);
      const key = `${w.kind}:${w.key}`;
      // Nothing is offered that is then refused, and nothing refused is offered: the line is
      // refused for this word exactly when the menus grey it (an example may hold a second word
      // with a need of its own, which stops the line first).
      const plain = read(engine, line, { hints: false, fits: false });
      const forIt = plain.ok && misfits(engine, plain.reading).some((m) => m.word === w.key);
      assert.equal(forIt, !!greyed[key], `${line}: refused ${forIt}, greyed ${!!greyed[key]}`);
      if (forIt) {
        refused++;
        assert.ok(stop, line);
        assert.match(stop.message, /needs the tag \S+, which the Plain Card type does not carry/);
        assert.match(greyed[key], /^the Plain Card type does not carry the tag /);
        // The other way round, the phrase greys the type.
        assert.ok(tagFits({ phrase: example }).types['plain card'], line);
      }
    }
    assert.ok(refused > 30, `${refused} words refused`);
    // The menus grey no word the reader takes.
    assert.deepEqual(
      Object.keys(greyed).sort(),
      needing
        .filter((w) => greyed[`${w.kind}:${w.key}`])
        .map((w) => `${w.kind}:${w.key}`)
        .sort(),
    );
  } finally {
    unregisterCategory('Plain Card');
  }
});

test('a word is asked for itself, wherever the line holds it', () => {
  // `dismiss` and `close` on a thing are one verb to the runner; only `dismiss` needs a tag.
  assert.match(
    refusal('dismiss the "Name" Textbox')?.message ?? '',
    /^"dismiss" needs the tag dismissible, which the Textbox type does not carry/,
  );
  assert.equal(refusal('close the "Name" Textbox'), undefined);
  assert.equal(refusal('dismiss the "Saved" Toast'), undefined);
  // The plan is never built from a line the reader refuses.
  assert.throws(() => parseSentence('dismiss the "Name" Textbox'), /needs the tag dismissible/);
  // A verb inside a condition, after `or`, on one thing of a list, a state in front of a type or
  // in a filter, a place word in a filter: each is asked.
  for (const [line, word] of [
    ['if able to dismiss the "Go" Button, click the "Go" Button', 'dismiss'],
    ['click or dismiss the "Go" Button', 'dismiss'],
    ['enter "x" into the 2nd to 4th Buttons', 'enter'],
    ['drag the "A" Row and the "B" Textbox to the "Bin" Section', 'drag'],
    ['click the checked Heading', 'checked'],
    ['click the Row with a checked Heading', 'checked'],
    ['click the Rows that are pressed', 'pressed'],
    ['click the Data Cell near the "Ada" Text', 'near'],
    [`ensure the "Save" Button's likeness is at least 95`, 'likeness'],
  ])
    assert.equal(refusal(line)?.lacks?.word, word, line);
  // The Item of a thing is an Item, which a drag moves.
  assert.equal(refusal('drag the Item of the "Sizes" Dropdown to the "Bin" Section'), undefined);
  // What a reference stands for is known only when the step runs, and so is a thing named by
  // where it sits: nothing is said of them.
  for (const line of [
    'click the "Name" Textbox, then dismiss it',
    'ensure {{row}} is checked',
    'expand the Parent of the "Ada" Text',
  ])
    assert.equal(refusal(line), undefined, line);
  // A verb acts on things; what it does to a member, the member says it may.
  assert.equal(refusal(`clear the Browser's "token" cookie`), undefined);
});

test('a member is read off what has it: another type, a missing name and a change it does not take are refused', () => {
  const says = (line: string) => refusal(line)?.message ?? '';
  for (const line of [
    `ensure the "Email" Textbox's label is "Email address"`,
    `ensure the "Color" Dropdown's options contain "Blue"`,
    'click the Row, then ensure its label is "Ada"',
    'ensure their labels contain "A"',
    'click the Textbox whose label is "Name" and whose error is not empty',
    `ensure "{{due}}" date's month is 12`,
    `save the Row address's zip as "z"`,
    `ensure the "Color" Dropdown's options' count is 3`,
    `ensure {{row}}'s label is "Ada"`,
    'ensure the title is "Shop"',
    `clear the Browser's cookies`,
    `clear the Browser's local-storage`,
    'ensure the url contains "/cart"',
    // A name no definition has may be a type of the project's, and an element has these.
    `ensure the Invoice's label is "x"`,
  ])
    assert.equal(says(line), '', line);
  assert.match(
    says(`ensure the "Save" Button's options contain "Blue"`),
    /the Button type has no member options \(it has .*label/,
  );
  assert.match(
    says(`click the Button whose options contain "Blue"`),
    /the Button type has no member options/,
  );
  assert.match(
    says(`ensure "{{due}}" date's street is "x"`),
    /the value type date has no member street \(it has year, month, day\)/,
  );
  assert.match(says(`ensure the "Home" Link's attribute is "x"`), /which attribute is not said/);
  // Every one of them is cleared by its plural; one of them, by its name.
  assert.match(says(`clear the Browser's cookie`), /which cookie is not said/);
  assert.match(says(`save the Browser's cookies as "x"`), /which cookie is not said/);
  assert.match(says(`ensure the "Home" Link's "x" label is "y"`), /"label" takes no name in front of it/);
  assert.match(says(`set the "Email" Textbox's label to "x"`), /a label is read, never changed/);
  assert.match(
    says(`clear the Browser's "Locale" setting`),
    /a step may set the Browser's setting, not clear it/,
  );
  assert.match(says('ensure the label is "x"'), /the line says whose it is/);
  assert.match(
    says('ensure the "Upload" Step duration is less than 5 seconds'),
    /duration is a member of the Step type/,
  );
  // A line that writes one without its possessive is refused, and shown with it.
  const bare = read(stepEngine(), 'ensure the "Email" Textbox label is "x"');
  assert.ok(
    !bare.ok && bare.tryThis?.includes(`ensure the "Email" Textbox's label is "x"`),
    JSON.stringify(bare),
  );
  const several = read(stepEngine(), 'ensure the Rows count is 3');
  assert.ok(!several.ok && several.tryThis?.includes(`ensure the Rows' count is 3`), JSON.stringify(several));
});

test('a comparing word asks its need of a value; a thing stands for the value read from it', () => {
  const stop = refusal('ensure "Bob" is greater than "Al"');
  assert.match(
    stop?.message ?? '',
    /^"greater than" needs the tag orderable, which the value "Bob" does not carry; alphabetically gives it one/,
  );
  // The value on the right is asked the same: these could never hold.
  assert.match(
    refusal('click the Link after "Billing"')?.message ?? '',
    /"after" needs the tag dated, which the value "Billing" does not carry; an element is named with its type \(after the "Billing" Element\)/,
  );
  assert.match(
    refusal('ensure the "Total" Text is at least "x"')?.message ?? '',
    /which the value "x" does not carry/,
  );
  // An amount in a unit is of the kind the unit measures, wherever it stands: 40 dollars is money.
  for (const line of [
    'ensure the "Total" Text is before 40 dollars',
    'ensure the "Total" Text is not after about 40 dollars',
    'click the Row containing a Cell before 40 dollars',
    'ensure "2026-12-24" date is before 40 dollars plus 2 dollars',
  ])
    assert.match(
      refusal(line)?.message ?? '',
      /needs the tag dated, which the value "40 dollars" does not carry; what orders it is greater than or/,
    );
  for (const line of [
    'ensure the "Total" Text is less than 40 dollars',
    'ensure the "Total" Text is between 30 seconds and 5 minutes',
    'ensure the "Due" Text date is after "2026-12-24" date plus 3 months',
  ])
    assert.equal(refusal(line), undefined, line);
  assert.match(
    refusal('ensure the "Due" Text is before about 40 seconds')?.message ?? '',
    /needs the tag dated, which the value "40 seconds" does not carry/,
  );
  // Months are no kind of value that a text alone is read as: what they are, their unit says as the line runs.
  assert.equal(refusal('ensure the "Term" Text is at least 3 months'), undefined);
  // `between` has no place for an adverb, so none is offered.
  assert.doesNotMatch(
    refusal('ensure the "Total" Text is between "a" and "b"')?.message ?? 'alphabetically',
    /alphabetically/,
  );
  for (const line of [
    'click the Row after "2026-01-01"',
    'ensure "Bob" is alphabetically greater than "Al"',
    'ensure "12" is greater than "3"',
    'ensure "$40" is greater than "$30"',
    // A reference inside the quotes is filled when the step runs.
    'ensure "{{count}}" is greater than "3"',
    // Written text has a length: the root value type carries `sized`.
    'ensure "Bob" is longer than 2',
    // What a thing shows is read when the step runs: a number or not.
    'ensure the "Total" Text is greater than 10',
    `ensure the "Email" Textbox's label is longer than 3`,
    // Between two values a thing is compared as its value; between two things it is placed.
    'ensure the "status" Data Cell is between 1 and 5',
    'ensure the "Ada" Row is between the "A" Row and the "B" Row',
  ])
    assert.equal(refusal(line), undefined, line);
  // A value type named says what its values carry: a number has an order and no length.
  assert.match(
    refusal('ensure the "Total" Text number is longer than 2')?.message ?? '',
    /the value type number/,
  );
  assert.match(
    refusal('ensure the "Ada" Data Row is between the "A" Row and the "B" Row')?.message ?? '',
    /placed/,
  );
  // What is asked of a thing is never carried by a value.
  assert.match(refusal('ensure "abc" is checked')?.message ?? '', /the value "abc"/);
});

test('a path adverb needs a verb that moves the mouse', () => {
  assert.equal(refusal('straight click the "Save" Button'), undefined);
  assert.equal(refusal('horizontally hover over the "Settings" Menu Item'), undefined);
  assert.equal(refusal('vertically shift-click the 3rd Row'), undefined);
  assert.match(
    refusal('straight save "x" as "y"')?.message ?? '',
    /^"straight" needs the tag mouse, which the verb save does not carry/,
  );
});

test('the reader and sentence.fits give one answer through the operations', async () => {
  const items = async (...a: string[]) => {
    const r = await main(a, { out: () => {}, cwd: bare, env: {} });
    assert.ok(r.ok, JSON.stringify(r.err));
    return (r.items ?? []) as { ok?: boolean; message?: string; words?: Record<string, string> }[];
  };
  const fits = (await items('sentence.fits', '--thing', 'the "Name" Textbox'))[0]?.words ?? {};
  for (const [w, line] of [
    ['verb:dismiss', 'dismiss the "Name" Textbox'],
    ['verb:drag', 'drag the "Name" Textbox to the "Bin" Section'],
    ['state:checked', 'ensure the "Name" Textbox is checked'],
  ]) {
    const [r] = await items('grammar.read', line);
    assert.equal(r.ok, false, line);
    assert.match(r.message ?? '', /which the Textbox type does not carry/);
    assert.ok(fits[w], `sentence.fits greys ${w}`);
  }
  // A word the Textbox takes is in neither answer.
  assert.equal((await items('grammar.read', 'enter "Ada" into the "Name" Textbox'))[0].ok, true);
  assert.equal(fits['verb:enter'], undefined);
  assert.equal(fits['state:required'], undefined);
});

test('Element is judged like any type: the reader, the thing and the phrase give one answer for every verb with a need', () => {
  const engine = stepEngine();
  const greyed = tagFits({ thing: 'the "X" Element' }).words;
  const verbs = engine.defs.words.filter((w) => w.kind === 'verb' && w.needs);
  assert.ok(verbs.length >= 10);
  for (const w of verbs) {
    const example = w.example ?? '';
    const r = read(engine, example, { hints: false });
    const type = r.ok ? firstType(r.reading) : undefined;
    if (!type) continue;
    const line = example.replace(type, 'Element');
    const plain = read(engine, line, { hints: false, fits: false });
    const forIt = plain.ok && misfits(engine, plain.reading).some((m) => m.word === w.key);
    assert.equal(forIt, !!greyed[`verb:${w.key}`], `${line}: the thing`);
    assert.equal(forIt, !!tagFits({ phrase: example }).types.element, `${line}: the phrase`);
    // Element carries only placed, so a verb that needs another tag is refused on it.
    assert.equal(forIt, w.needs !== 'placed', line);
  }
});

test("a value type's variant keeps the tags of the type it is a variant of; the root's own are not handed down", () => {
  defineValueType({ name: 'ticket-ref', writings: ['T-\\d+'], tags: ['sized'], from: 'a test' });
  defineValueType({
    name: 'loose-ticket-ref',
    writings: ['t-?\\d+'],
    of: 'ticket-ref',
    tags: ['orderable'],
    from: 'a test',
  });
  try {
    assert.deepEqual(valueTypeTags('loose-ticket-ref'), ['orderable', 'sized']);
    // The grammar in force gives the value type's word the tags of its definition.
    assert.equal(refusal('ensure "{{t}}" ticket-ref is longer than 2'), undefined);
    assert.match(refusal('ensure "{{t}}" ticket-ref is greater than 2')?.message ?? '', /orderable/);
    assert.equal(refusal('ensure "{{t}}" loose-ticket-ref is greater than 2'), undefined);
  } finally {
    removeValueType('loose-ticket-ref');
    removeValueType('ticket-ref');
  }
  // A written value with no type named is one of the root, which has a length; a number under the
  // root reads the writing as a number, and takes only its own tags.
  const data = stepDefinitions().words.find((w) => w.kind === 'valuetype' && w.key === 'data');
  assert.deepEqual(data?.tags, ['sized']);
  assert.deepEqual(valueTypeTags('number'), ['orderable']);
});

test('a type carrying a tag the library does not have is refused as it loads; a project adds tags in its grammar', async () => {
  writeFileSync(join(dir, 'package.json'), '{ "type": "module" }\n');
  defineIn(dir, 'element type', 'Promo Card', { query: 'css=.promo', tags: ['pinnable'] });
  const bad = await run('parse', 'click the Promo Card');
  assert.equal(bad.ok, false);
  assert.match(String(bad.err?.msg), /carries the tag "pinnable", which is not in the tag library/);
  defineIn(dir, 'tag', 'pinnable', { about: 'It can be pinned to the top.' });
  const ok = await run('parse', 'click the Promo Card');
  assert.ok(ok.ok, JSON.stringify(ok.err));
});

test("a type's mouse path is a word of the grammar tagged path, checked as it loads; a project's own path word is a choice with nothing else changed", async (t) => {
  // Two projects: one with no types of its own, and one with a type whose path is no word.
  const cwd = tempDir(t, 'pb-paths-');
  const typed = tempDir(t, 'pb-paths-typed-');
  for (const d of [cwd, typed]) writeFileSync(join(d, 'package.json'), '{ "type": "module" }\n');
  defineIn(typed, 'element type', 'Slide Menu', { query: 'css=.slide', mousePath: 'diagonally' });
  const call = (...a: string[]) => main(a, { out: () => {}, cwd, env: {} });
  const callTyped = (...a: string[]) => main(a, { out: () => {}, cwd: typed, env: {} });
  const served = async () => {
    const r = (await call('phrases.schema')) as {
      ok: boolean;
      items?: {
        typeParts: { key: string; values?: string[] }[];
        kinds: { id: string; parts: { key: string; values?: string[] }[] }[];
      }[];
    };
    assert.ok(r.ok, JSON.stringify(r));
    const { typeParts, kinds } = r.items![0];
    const values = typeParts.find((p) => p.key === 'mousePath')!.values!;
    // The editor's part and the kind's part (what defs.add checks) offer the same choices.
    const ofKind = kinds.find((k) => k.id === 'type')!.parts.find((p) => p.key === 'mousePath')!;
    assert.deepEqual(ofKind.values, values);
    return values;
  };
  const shipped = await served();
  assert.deepEqual(shipped, wordsTagged(stepDefinitions(cwd), 'path'));
  // Every built-in type's path is one of them.
  for (const [name, def] of Object.entries(CATALOG)) checkType(name, def, 'the catalog', cwd);
  // A path the grammar does not have is refused as the type loads, on the type and on a variant.
  const bad = await callTyped('parse', 'hover over the Slide Menu');
  assert.equal(bad.ok, false);
  assert.ok(
    String(bad.err?.msg).includes(
      `the type "Slide Menu" says the mouse goes to it "diagonally", which is no word of the grammar tagged path (${shipped.join(', ')})`,
    ),
    String(bad.err?.msg),
  );
  assert.throws(
    () =>
      checkType(
        'Slide Menu',
        { variants: [{ name: 'slanted', query: 'css=.x', mousePath: 'diagonally' }] },
        'a file',
        cwd,
      ),
    /the type "Slide Menu", variant slanted says the mouse goes to it "diagonally"/,
  );
  // A project's own adverb tagged path: a choice of the part as served, the type loads, the line
  // keeps the word as its path and is written back as read.
  useGrammar({
    words: [
      {
        kind: 'adverb',
        key: 'diagonally',
        about: 'The mouse moves on a slant to what it acts on.',
        example: 'diagonally hover over the "Settings" Menu Item',
        tags: ['path'],
        appliesTo: { action: '' },
        needs: 'mouse',
      },
    ],
  });
  t.after(() => useGrammar(undefined));
  assert.deepEqual(await served(), [...shipped, 'diagonally']);
  const ok = await callTyped('parse', 'diagonally hover over the Slide Menu');
  assert.ok(ok.ok, JSON.stringify(ok.err));
  const [a] = parseSentence('diagonally hover over the "Settings" Menu Item').actions;
  assert.equal(a.path, 'diagonally');
  assert.equal(said(a), 'diagonally hover over the "Settings" Menu Item');
});
