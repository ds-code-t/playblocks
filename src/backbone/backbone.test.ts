// The grammar backbone, proved on itself: the proof over every example, clashes refused, variants
// narrowed and never widened, the kept proof current, the lookup, and the commands.
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { invoke, Registry, SURFACES } from '../registry/index.ts';
import {
  build,
  buildTables,
  checkExamples,
  DEFINITIONS,
  type Definitions,
  EXAMPLES,
  engineFor,
  hashOf,
  lex,
  lookup,
  ops,
  parse,
  prove,
  REFUSED,
  type ReadingNode,
  read,
  readStored,
  show,
  type TemplateDef,
  type WordDef,
} from './index.ts';

const engine = engineFor();
/** The shipped definitions with something added or changed. */
const withDefs = (change: (d: Definitions) => void): Definitions => {
  const d = structuredClone(DEFINITIONS);
  change(d);
  return d;
};
const reading = (text: string): string => {
  const r = read(engine, text);
  assert.ok(r.ok, `${text}: ${r.ok ? '' : r.message}`);
  return show(r.reading);
};
const refusal = (text: string): string => {
  const r = read(engine, text);
  assert.ok(!r.ok, `${text} should not read`);
  return r.message;
};

// ---------- the table builder ----------

const P = (lhs: string, ...rhs: string[]) => ({ lhs, rhs, id: `${lhs}→${rhs.join(' ')}` });

test('the table builder: a clean grammar has no conflict and parses; an ambiguous one is reported', () => {
  const sums = [
    P('E', 'E', '+', 'T'),
    P('E', 'T'),
    P('T', 'T', '*', 'F'),
    P('T', 'F'),
    P('F', '(', 'E', ')'),
    P('F', 'n'),
  ];
  for (const mode of ['lr1', 'lalr'] as const) {
    const t = buildTables('E', sums, { mode });
    assert.equal(t.conflicts.length, 0, mode);
    const tokens = ['n', '+', 'n', '*', '(', 'n', ')'].map((term, at) => ({ term, text: term, at }));
    assert.ok(parse(t, tokens).ok, mode);
    assert.ok(!parse(t, tokens.slice(0, 2)).ok, mode);
  }
  const ambiguous = buildTables('E', [P('E', 'E', '+', 'E'), P('E', 'n')], { mode: 'lalr' });
  assert.equal(ambiguous.conflicts[0].kind, 'shift-reduce');
  assert.equal(ambiguous.conflicts[0].on, '+');
  assert.deepEqual(ambiguous.conflicts[0].path, ['E', '+', 'E']);
});

test('the table builder: lr1 accepts a grammar that the merged tables refuse, and never the reverse', () => {
  const g = [
    P('S', 'a', 'A', 'd'),
    P('S', 'b', 'B', 'd'),
    P('S', 'a', 'B', 'e'),
    P('S', 'b', 'A', 'e'),
    P('A', 'c'),
    P('B', 'c'),
  ];
  assert.equal(buildTables('S', g, { mode: 'lr1' }).conflicts.length, 0);
  assert.ok(buildTables('S', g, { mode: 'lalr' }).conflicts.length > 0);
});

test('the table builder handles more than 32 terminals (lookahead sets span several words)', () => {
  const many = Array.from({ length: 70 }, (_, i) => P('X', `t${i}`));
  const t = buildTables('S', [P('S', 'X'), P('S', 'S', ',', 'X'), ...many], { mode: 'lalr' });
  assert.equal(t.conflicts.length, 0);
  assert.ok(
    parse(
      t,
      ['t69', ',', 't31', ',', 't32'].map((term, at) => ({ term, text: term, at })),
    ).ok,
  );
});

// ---------- the proof ----------

test('the proof: the shipped definitions have no problem of any kind', () => {
  assert.deepEqual(engine.problems, []);
  assert.equal(engine.tables.conflicts.length, 0);
});

test('the proof holds in the canonical LR(1) tables too, not only in the merged ones', () => {
  const full = build(DEFINITIONS, { mode: 'lr1' });
  assert.deepEqual(full.problems, []);
  assert.ok(full.tables.states > engine.tables.states);
  assert.deepEqual(checkExamples(full).problems, []);
});

test('the proof over every example: each reads, and each refused sentence has no reading', () => {
  const r = checkExamples(engine);
  assert.deepEqual(r.problems, []);
  assert.equal(r.read, EXAMPLES.length);
  assert.equal(r.refused, REFUSED.length);
  assert.ok(EXAMPLES.length >= 150);
});

test('the kept proof is current: after changing a definition, run `npm run backbone` and commit it', () => {
  const stored = readStored();
  assert.ok(stored, 'src/backbone/proof.json is missing');
  assert.equal(stored.hash, hashOf(DEFINITIONS), 'the definitions changed since the proof was kept');
  const r = prove();
  assert.equal(r.from, 'stored');
  assert.equal(r.ok, true);
});

test('a change to any definition reruns the proof; words that only explain do not', () => {
  const dir = mkdtempSync(join(tmpdir(), 'pb-backbone-'));
  const file = join(dir, 'proof.json');
  try {
    const first = prove(DEFINITIONS, { file, write: true });
    assert.equal(first.from, 'run');
    assert.equal(first.stored, 'current');
    assert.equal(prove(DEFINITIONS, { file }).from, 'stored');

    const added = withDefs((d) => d.words.push({ key: 'Widget', kind: 'type' }));
    assert.notEqual(hashOf(added), hashOf(DEFINITIONS));
    const again = prove(added, { file });
    assert.equal(again.from, 'run');
    assert.equal(again.stored, 'stale');
    assert.equal(again.ok, true);

    const template = withDefs((d) => {
      (d.templates.find((t) => t.id === 'repeat') as TemplateDef).pattern = "NUMBER:count 'times' 'over'";
    });
    assert.notEqual(hashOf(template), hashOf(DEFINITIONS));

    const reworded = withDefs((d) => {
      d.templates[0].about = 'said another way';
      d.words[0].about = 'a note';
    });
    assert.equal(hashOf(reworded), hashOf(DEFINITIONS));

    // A proof that fails is never kept.
    const broken = withDefs((d) => d.words.push({ key: 'open', kind: 'state' }));
    const bad = prove(broken, { file, write: true });
    assert.equal(bad.ok, false);
    assert.equal(readStored(file)?.hash, hashOf(DEFINITIONS));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// ---------- clashes are refused ----------

test('a clashing word is refused: one spelling is one word', () => {
  // `open` is a verb; it cannot also be a state.
  const twice = build(withDefs((d) => d.words.push({ key: 'open', kind: 'state' })));
  assert.equal(twice.problems.length, 1);
  assert.match(
    twice.problems[0].message,
    /the key "open" is defined twice \(as a verb and as a state\): one key is one word/,
  );
  assert.deepEqual(twice.problems[0].subjects, ['open']);
  // Nor may another word have a form spelt like it, given by hand or made by rule.
  const alias = build(
    withDefs((d) => d.words.push({ key: 'ajar', kind: 'state', aliases: [{ text: 'open', role: 'word' }] })),
  );
  assert.match(
    alias.problems[0].message,
    /"open" is a form of both "open" \(verb\) and "ajar" \(state\): one spelling is one word/,
  );
  const made = build(withDefs((d) => d.words.push({ key: 'Statu', kind: 'type' })));
  assert.match(
    made.problems[0].message,
    /"Status" is a form of both "Status" \(type\) and "Statu" \(type\): one spelling is one word/,
  );
});

test('a clashing word is refused: an ordering word as a bare filter collides with its own count form', () => {
  // The reason `greater than`, `at least` … take `that is` after a noun: in `… and at least 3 …`
  // the joiner could not tell a second filter from a second thing.
  const e = build(
    withDefs((d) => {
      d.templates.push({
        id: 'order.bare',
        makes: 'Filter',
        boundTo: 'order',
        pattern: '<word> Value1:obj',
        about: 'test',
      });
      (d.words.find((w) => w.key === 'at least') as WordDef).uses?.push({ template: 'order.bare' });
    }),
  );
  const p = e.problems.find((x) => x.kind === 'join');
  assert.ok(p, 'no join problem reported');
  assert.match(p.message, /the word "at" could begin (Item or Filter|Filter or Item)/);
  assert.deepEqual(p.subjects.slice().sort(), ['Filter', 'Item', 'at']);
});

test('a clashing word is refused: a verb that may stand alone and may take a number', () => {
  // `return 3 times`: the value 3, or three times.
  const e = build(
    withDefs((d) => {
      (d.words.find((w) => w.key === 'return') as WordDef).uses?.push({
        template: 'action.do',
        accepts: { Obj: '-' },
      });
    }),
  );
  const p = e.problems.find((x) => x.kind === 'conflict');
  assert.ok(p, 'no conflict reported');
  assert.match(p.message, /after "return", the next word "3" can be read two ways/);
  assert.ok(p.subjects.includes('action.do'));
});

test('a clashing template is refused, and the report names it', () => {
  // A list right inside a claim: `contains a Row and a Cell` would be one check or two.
  const e = build(
    withDefs((d) =>
      d.templates.push({ id: 'bad.inner-list', makes: 'Any1', pattern: 'Any1 and~Item Any1', about: 'test' }),
    ),
  );
  const conflicts = e.problems.filter((x) => x.kind === 'conflict');
  assert.ok(conflicts.length > 0, 'no conflict reported');
  assert.ok(conflicts.some((p) => p.subjects.includes('bad.inner-list')));
  assert.ok(conflicts.every((p) => /can be read two ways|is both/.test(p.message)));

  // The same parts under two names.
  const twice = build(
    withDefs((d) =>
      d.templates.push({
        id: 'repeat.again',
        makes: 'Repeat',
        pattern: "NUMBER:count 'times'",
        about: 'test',
      }),
    ),
  );
  const same = twice.problems.find((x) => x.subjects.includes('repeat.again'));
  assert.match(same?.message ?? '', /repeat and repeat\.again both make Repeat from the same parts/);
});

test('two names side by side are refused: a run of capitals must be one name', () => {
  const e = build(
    withDefs((d) =>
      d.templates.push({ id: 'bad.pair', makes: 'NounT', pattern: 'TYPE:owner TYPE:type', about: 'test' }),
    ),
  );
  assert.ok(e.problems.some((p) => p.kind === 'names' || p.kind === 'conflict'));
});

test("a tag's explanation says what it means and lists no words: the words that carry it say so themselves", () => {
  // An example in brackets is an example; two or more of its own words outside brackets is a list,
  // and a list beside the words' own tags goes out of date.
  const listed = (d: Definitions) =>
    Object.entries(d.tags ?? {}).flatMap(([tag, { about }]) => {
      const plain = ` ${about
        .replace(/\([^)]*\)/g, '')
        .replace(/[^\w-]+/g, ' ')
        .toLowerCase()} `;
      const own = d.words.filter((w) => w.needs === tag || w.tags?.includes(tag)).map((w) => w.key);
      const named = own.filter((w) => plain.includes(` ${w.toLowerCase()} `));
      return named.length > 1 ? [`${tag}: ${named.join(', ')}`] : [];
    });
  assert.deepEqual(listed(DEFINITIONS), []);
  const d = structuredClone(DEFINITIONS);
  d.tags!.order.about = 'Compares by order: before, after.';
  assert.deepEqual(listed(d), ['order: before, after']);
});

test('definitions that are not complete are refused, each with the word it is about', () => {
  const problems = (change: (d: Definitions) => void): string[] =>
    build(withDefs(change)).problems.map((p) => p.message);
  // A relation must be a claim, a filter and an opener: a word that fills none is not complete.
  assert.ok(
    problems((d) => d.words.push({ key: 'beside', kind: 'relation' })).some((m) =>
      /"beside" fills no template that makes ClaimCore, which every relation needs/.test(m),
    ),
  );
  // A form its kind needs and no rule can make.
  assert.ok(
    problems((d) => d.words.push({ key: 'was-ish', kind: 'be' })).some((m) =>
      /"was-ish" has no past form/.test(m),
    ),
  );
  // A type in lower case.
  assert.ok(
    problems((d) => d.words.push({ key: 'widget', kind: 'type' })).some((m) =>
      /must start with a capital letter/.test(m),
    ),
  );
  // A key twice, a kind that does not exist, a template that does not exist.
  assert.ok(
    problems((d) => d.words.push({ key: 'click', kind: 'verb' })).some((m) =>
      /"click" is defined twice/.test(m),
    ),
  );
  assert.ok(
    problems((d) => d.words.push({ key: 'x', kind: 'nope' })).some((m) =>
      /kind "nope", which is not defined/.test(m),
    ),
  );
  assert.ok(
    problems((d) => d.words.push({ key: 'poke', kind: 'verb', uses: [{ template: 'action.nope' }] })).some(
      (m) => /"action\.nope", which is not a template or a family/.test(m),
    ),
  );
  // Something nothing takes: it could never be written.
  assert.ok(
    problems((d) =>
      d.templates.push({ id: 't.y', makes: 'Orphan', pattern: "'poke' TEXT", about: 'test' }),
    ).some((m) => /t\.y makes Orphan, which no template takes/.test(m)),
  );
  // A slot nothing builds.
  assert.ok(
    problems((d) =>
      d.templates.push({ id: 't.x', makes: 'Step', pattern: "'poke' Nothing", about: 'test' }),
    ).some((m) => /t\.x names "Nothing", which no template builds/.test(m)),
  );
});

// ---------- variants ----------

test('a variant that narrows its parent is accepted, and reads only what it was narrowed to', () => {
  const defs = withDefs((d) => {
    // Inherits everything from its parent.
    d.words.push({ key: 'tap', kind: 'verb', variantOf: 'click' });
    // `wait for` takes a thing or a value; this one only a thing.
    d.words.push({
      key: 'await',
      kind: 'verb',
      variantOf: 'wait for',
      uses: [{ template: 'action.do', accepts: { Obj: 'ActThing' } }],
    });
    // `contains` takes a thing or a value; this one only a value, in every position of the family.
    d.words.push({
      key: 'mentions',
      kind: 'claimverb',
      variantOf: 'contains',
      uses: [{ template: 'claimverb', accepts: { Obj: 'Value' } }],
    });
  });
  const e = build(defs);
  assert.deepEqual(e.problems, []);
  assert.ok(read(e, 'tap the "Save" Button').ok);
  assert.ok(read(e, 'await the Dialog').ok);
  assert.ok(!read(e, 'await 2 seconds').ok);
  assert.ok(read(e, 'wait for 2 seconds').ok);
  assert.ok(read(e, 'ensure the Row mentions "Dan"').ok);
  assert.ok(read(e, 'click the Row mentioning "Dan"').ok);
  assert.ok(!read(e, 'ensure the Row mentions a Link').ok);
  assert.ok(read(e, 'ensure the Row contains a Link').ok);
});

test('a variant that widens its parent is refused, whichever way it widens', () => {
  const narrowing = (w: WordDef): string[] =>
    build(withDefs((d) => d.words.push(w)))
      .problems.filter((p) => p.kind === 'narrowing')
      .map((p) => p.message);
  // A wider slot: `click` takes things, the variant things or values.
  assert.match(
    narrowing({
      key: 'tap',
      kind: 'verb',
      variantOf: 'click',
      uses: [{ template: 'action.do', accepts: { Obj: 'ActAny' } }],
    })[0],
    /"tap" takes ActAny in the slot Obj of action\.do, where its parent "click" takes ActThing: a variant may narrow a slot, never widen it/,
  );
  // A sideways slot: a value where the parent takes a thing.
  assert.equal(
    narrowing({
      key: 'tap',
      kind: 'verb',
      variantOf: 'click',
      uses: [{ template: 'action.do', accepts: { Obj: 'Value' } }],
    }).length,
    1,
  );
  // A template its parent does not fill.
  assert.match(
    narrowing({
      key: 'tap',
      kind: 'verb',
      variantOf: 'click',
      uses: [{ template: 'action.put', accepts: { A: 'ActThing', B: 'ActThing' }, words: { link: 'onto' } }],
    })[0],
    /fills the template action\.put, which its parent "click" does not/,
  );
  // Another fixed word: that is a new word, not a variant.
  assert.match(
    narrowing({
      key: 'key in',
      kind: 'verb',
      variantOf: 'enter',
      uses: [
        { template: 'action.put.optional', accepts: { A: 'Value', B: 'ActThing' }, words: { link: 'onto' } },
      ],
    })[0],
    /changes the fixed word of action\.put\.optional from "into" to "onto"/,
  );
  // Something where the parent takes nothing.
  assert.match(
    narrowing({
      key: 'go home',
      kind: 'verb',
      variantOf: 'go back',
      uses: [{ template: 'action.do', accepts: { Obj: 'ActThing' } }],
    })[0],
    /takes ActThing in the slot Obj of action\.do, where its parent "go back" takes nothing/,
  );
  // Another kind.
  assert.match(
    narrowing({ key: 'tapped', kind: 'state', variantOf: 'click' })[0],
    /a variant keeps its parent's kind/,
  );
});

// ---------- before and after ----------

test('before and after on the page, in a Data list and in a written list', () => {
  // On the page: both sides are things.
  assert.equal(
    reading('ensure the "Save" Button is before the "Cancel" Button'),
    'step.check(mode=ensure checks=check(subject=noun.thing(det=the name="Save" type=Button) claims=relation.claim(tense=is/now word=before obj=noun.thing(det=the name="Cancel" type=Button))))',
  );
  assert.equal(
    reading('click the Row after the "Totals" Row'),
    'step.act(action=action.do(word=click obj=noun.thing(det=the type=Row filters=[relation.filter(word=after obj=noun.thing(det=the name="Totals" type=Row))])))',
  );
  // In a Data list: the opener names the stored list, both sides are values.
  assert.equal(
    reading('in {{letters}}, ensure "b" is before "c"'),
    'chain.opener(opener=opener(head=noun.ref(word=anything filters=[relation.filter(word=in obj={{letters}})])) mark=mark.opener/comma then=step.check(mode=ensure checks=check(subject="b" claims=relation.claim(tense=is/now word=before obj="c"))))',
  );
  // In a list written in the text: the opener holds the list as a group.
  assert.equal(
    reading('in ("a" and "b" and "c"), ensure "b" is before "c", and "c" is after "a"'),
    'chain.opener(opener=opener(head=noun.ref(word=anything filters=[relation.filter(word=in obj=noun.group(group=anys(join=and items=["a" "b" "c"])))])) mark=mark.opener/comma then=step.check(mode=ensure checks=checks(join=and items=[check(subject="b" claims=relation.claim(tense=is/now word=before obj="c")) check(subject="c" claims=relation.claim(tense=is/now word=after obj="a"))])))',
  );
  // Each is one word with one template family, whatever stands on its sides.
  for (const w of ['before', 'after']) {
    const hit = lookup(w).hits.find((h) => h.is === 'word');
    assert.ok(hit?.is === 'word');
    assert.deepEqual(
      hit.fills.map((f) => f.id),
      ['relation.claim', 'relation.filter'],
    );
    assert.deepEqual(hit.fills[0].takes, { Obj: 'Any' });
  }
});

// ---------- one reading: where things attach ----------

test('a filter describes the nearest noun; after `and` the first noun of the phrase; `and that` the same as `that`', () => {
  const filtersOf = (text: string): { row: string[]; cell: string[] } => {
    const r = read(engine, text);
    assert.ok(r.ok, text);
    const row = ((r.reading as ReadingNode).action as ReadingNode).obj as ReadingNode;
    const rowFilters = (row.filters as ReadingNode[]) ?? [];
    const cell = rowFilters[0].obj as ReadingNode;
    const objects = (fs: ReadingNode[]): string[] =>
      fs.map((f) =>
        f.claim
          ? `that ${show((f.claim as ReadingNode).obj)}`
          : typeof f.obj === 'string'
            ? f.obj
            : ((f.obj as ReadingNode).type as string),
      );
    return { row: objects(rowFilters), cell: objects((cell.filters as ReadingNode[]) ?? []) };
  };
  assert.deepEqual(filtersOf('click the Row with a Cell containing "A" with a Button'), {
    row: ['Cell'],
    cell: ['"A"', 'Button'],
  });
  assert.deepEqual(filtersOf('click the Row with a Cell containing "A" and with a Button'), {
    row: ['Cell', 'Button'],
    cell: ['"A"'],
  });
  assert.deepEqual(filtersOf('click the Row with a Cell containing "A" and containing "B"'), {
    row: ['Cell', '"B"'],
    cell: ['"A"'],
  });
  assert.deepEqual(filtersOf('click the Row with a Cell that contains "A" and that contains "B"'), {
    row: ['Cell'],
    cell: ['that "A"', 'that "B"'],
  });
  // A claim's object starts a phrase of its own.
  assert.match(
    reading('ensure the Table contains a Row containing "A" and containing "B"'),
    /obj=noun\.thing\(det=a type=Row filters=\[claimverb\.filter\(word=contains obj="A"\) claimverb\.filter\(word=contains obj="B"\)\] join=and\)/,
  );
  // `or` joins filters by the same rule, and the noun keeps the joiner that was written.
  assert.match(
    reading('click the Row in the Table or above the Footer'),
    /type=Row filters=\[relation\.filter\(word=in obj=noun\.thing\(det=the type=Table\)\) relation\.filter\(word=above obj=noun\.thing\(det=the type=Footer\)\)\] join=or\)/,
  );
  assert.match(
    reading('click the Row with a Cell that is checked or that is enabled'),
    /type=Cell filters=\[that\(claim=claim\.state\(tense=is\/now states=checked\)\) that\(claim=claim\.state\(tense=is\/now states=enabled\)\)\] join=or\)/,
  );
  assert.match(
    reading('in the Table or in the List, click the Link'),
    /word=anything filters=\[.*\] join=or\)\)/,
  );
  // All that describes one thing is one list: one joiner. Two descriptions with no word between
  // them both hold, so `or` after them would mix.
  assert.match(
    refusal('click the Row with a Cell and with a Link or in the Table'),
    /mixes two joiners in what describes one thing/,
  );
  assert.match(refusal('click the Row containing "A" in the Table or with a Link'), /mixes two joiners/);
  assert.match(
    reading('click the Row containing "A" in the Table and with a Link'),
    /filters=\[claimverb\.filter\(word=contains obj="A"\) relation\.filter\(word=in .*claimverb\.filter\(word=with .*\] join=and\)/,
  );
  assert.match(
    refusal('click the Row with a Cell and that is checked'),
    /`and that` needs a `that` before it/,
  );
  // A written value takes no filter: there is no noun for it to describe.
  assert.ok(refusal('ensure the Row contains "A" in the Table'));
  // An opener is a filter with nothing before it: it describes anything, and `and` goes back to that.
  assert.match(
    reading('in the Table and above the Footer, click the Link'),
    /opener=opener\(head=noun\.ref\(word=anything filters=\[relation\.filter\(word=in obj=noun\.thing\(det=the type=Table\)\) relation\.filter\(word=above/,
  );
  assert.match(
    reading('in the Table with a Checkbox, click the Link'),
    /filters=\[relation\.filter\(word=in obj=noun\.thing\(det=the type=Table filters=\[claimverb\.filter\(word=with/,
  );
  // What follows a part describes the thing the part is read from.
  assert.equal(
    reading(`log the Button's label in the Table`),
    'step.act(action=action.do(word=log obj=noun.part(of=noun.thing(det=the type=Button filters=[relation.filter(word=in obj=noun.thing(det=the type=Table))]) parts=part.member(member=label))))',
  );
  // After a filter with two ends, the nearest noun is the second end.
  assert.match(
    reading('click the Row between the Header and the Footer in the Table'),
    /to=noun\.thing\(det=the type=Footer filters=\[relation\.filter\(word=in/,
  );
});

test('`and` joins like with like: a thing, a claim, a state, a step, each told by the word after it', () => {
  assert.match(reading('click the "Save" Button and the "Cancel" Button'), /obj=things\(join=and items=\[/);
  assert.match(reading('ensure the Row and the Cell are visible'), /subject=anys\(join=and items=\[/);
  // A check with its own subject comes after a comma; with no comma, `and` goes on with a list.
  assert.match(
    reading('ensure the Row is checked, and the Cell is visible'),
    /checks=checks\(join=and items=\[check\(/,
  );
  assert.match(refusal('ensure the Row is checked and the Cell is visible'), /"and" cannot stand here/);
  assert.match(
    reading('ensure the Cell contains a number or a date'),
    /obj=anys\(join=or items=\[noun\.value\(det=a type=number\) noun\.value\(det=a type=date\)\]\)/,
  );
  // Inside `that`, a claim takes one object, so `and` goes back to the list of the action.
  assert.match(
    reading('click the Row that contains "A" and the Cell'),
    /obj=things\(join=and items=\[noun\.thing\(det=the type=Row filters=\[that\(.*\)\]\) noun\.thing\(det=the type=Cell\)\]\)/,
  );
  // Verbs that fill their template alike are a list too, and share what follows them.
  assert.match(
    reading('hover over and click the "Save" Button'),
    /action=action\.do\(word=words\(join=and items=\[hover over click\]\) obj=noun\.thing/,
  );
  assert.match(
    reading('go back and reload the page'),
    /^steps\(items=\[step\.act\(action=action\.do\(word=go back\)\)/,
  );
  assert.ok(refusal('press and click the "Save" Button'));
  assert.match(
    reading('ensure the Row is checked and is enabled'),
    /claims=claims\(join=and items=\[claim\.state/,
  );
  assert.match(
    reading('ensure the Row is checked and enabled'),
    /states=states\(join=and items=\[checked enabled\]\)/,
  );
  assert.match(
    reading('click the "Save" Button and click the "Next" Button'),
    /^steps\(items=\[step\.act.* mark\.step\/join\(join=and\) step\.act/,
  );
  // An adverb is passed over: the joiner looks at the word it belongs to.
  assert.match(reading('ensure the Row is checked and loosely contains "dan"'), /claims=claims\(join=and/);
  // One joiner per list.
  assert.ok(refusal('ensure the Row is visible and checked or enabled'));
  assert.match(refusal('click the Row and'), /nothing follows "and"/);
});

test('`else` answers the nearest free `if`; at the start of a line it asks for one on the line before', () => {
  const r = read(engine, 'if the Row is checked then click it, else click the Cell');
  assert.ok(r.ok && !r.needsBefore);
  const alone = read(engine, 'else click the Cell');
  assert.ok(alone.ok);
  assert.deepEqual(alone.needsBefore, ['cond.branch']);
  assert.match(refusal('click the Row, else click the Cell'), /`else` needs an `if` before it/);
  assert.match(
    refusal('if the Row is checked then click it, else click the Cell, else click the Link'),
    /`else` needs an `if` before it/,
  );
  // `until` is not an `if`: nothing answers it.
  assert.ok(refusal('until the Row is checked then click it, else click the Cell'));
  // Two ifs, two elses: each else takes the nearest free one.
  assert.ok(
    read(
      engine,
      'if the Row is checked then if the Cell is visible then click it, else click the Cell, else click the Link',
    ).ok,
  );
});

// ---------- words ----------

test('written text is cut into words one way: names, quotes, picks, members, counts', () => {
  const terms = (text: string): string[] => {
    const r = lex(engine, text);
    assert.ok(r.ok, text);
    return r.tokens.map((t) => t.term);
  };
  // A run of capitals is one name: the longest known one.
  assert.deepEqual(terms('the Active Element').slice(1), ['TYPE']);
  assert.deepEqual(terms('the Root Context').slice(1), ['TYPE']);
  // Fenced single quotes hold single quotes.
  assert.deepEqual(terms("''it's 'x' here''"), ['VALUE']);
  assert.deepEqual(terms('[~raw: a "b" c~]'), ['VALUE']);
  // A dot right after a word reads a member; with a space before or nothing after, it ends a sentence.
  assert.deepEqual(terms('{{user}}.name'), ['REF', 'DOTTED']);
  assert.deepEqual(terms('click it.').slice(-1), ["'.'"]);
  // A pick takes "from last" and a range with it; a number right before `of` counts.
  assert.deepEqual(terms('Row #2 from last'), ['TYPE', 'PICK']);
  assert.deepEqual(terms('Rows #1 to #3'), ['TYPE', 'PICK']);
  assert.deepEqual(terms('2 of the Rows')[0], 'COUNTOF');
  assert.deepEqual(terms('2nd'), ['ORDINAL']);
  // A comma right before a joiner belongs to it.
  assert.ok(terms('click it, and click it').includes(',and~Phrase'));
  assert.ok(terms('click it, click it').includes("','"));
  // What is not a word is said plainly.
  const unknown = lex(engine, 'clik the Row');
  assert.ok(!unknown.ok && /"clik" is not a known word/.test(unknown.message) && unknown.unknown === 'clik');
  const name = lex(engine, 'click the Wibble');
  assert.ok(!name.ok && /"Wibble" is not a known name/.test(name.message) && name.unknown === 'Wibble');
  // A known word that cannot stand where it is written is no unknown word.
  const mark = lex(engine, 'click the Row ?');
  assert.ok(!mark.ok && mark.unknown === undefined);
});

test('every form is made from its key: plurals, tenses and the forms of two-word verbs', () => {
  const forms = (key: string): Record<string, string> =>
    Object.fromEntries(
      engine.compiled.forms.filter((f) => f.key === key && !f.tags).map((f) => [f.role, f.text]),
    );
  assert.deepEqual(forms('contains'), {
    one: 'contains',
    many: 'contain',
    ing: 'containing',
    past: 'contained',
  });
  assert.deepEqual(forms('starts with'), {
    one: 'starts with',
    many: 'start with',
    ing: 'starting with',
    past: 'started with',
  });
  assert.deepEqual(forms('overlaps'), {
    one: 'overlaps',
    many: 'overlap',
    ing: 'overlapping',
    past: 'overlapped',
  });
  assert.deepEqual(forms('with'), { one: 'has', many: 'have', ing: 'with', past: 'had' });
  assert.deepEqual(forms('go back'), { base: 'go back', s: 'goes back' });
  assert.deepEqual(forms('press the mouse on'), { base: 'press the mouse on', s: 'presses the mouse on' });
  assert.deepEqual(forms('Active Element'), { one: 'Active Element', many: 'Active Elements' });
  assert.deepEqual(forms('Checkbox'), { one: 'Checkbox', many: 'Checkboxes' });
  assert.deepEqual(forms('greater than'), { word: 'greater than', count: 'more than' });
  // No spelling is two words: every written form belongs to one key. A member is told by its place.
  const owners = new Map<string, Set<string>>();
  for (const f of engine.compiled.forms.filter((x) => x.kind !== 'member'))
    owners.set(f.text, (owners.get(f.text) ?? new Set()).add(f.key));
  assert.deepEqual(
    [...owners].filter(([, keys]) => keys.size > 1).map(([text]) => text),
    [],
  );
});

// ---------- lookup ----------

test('lookup answers what any word, form, alias, fixed word, template, family, kind or slot is', () => {
  const one = (q: string) => lookup(q).hits;
  const containing = one('containing')[0];
  assert.ok(containing.is === 'word');
  assert.equal(containing.key, 'contains');
  assert.equal(containing.kind, 'claimverb');
  assert.equal(containing.role, 'ing');
  assert.equal(containing.made, true);
  assert.deepEqual(
    containing.fills.map((f) => f.id),
    ['claimverb.claim', 'claimverb.filter'],
  );

  const are = one('are')[0];
  assert.ok(are.is === 'word' && are.key === 'is' && are.tags?.includes('many'));
  const more = one('more than')[0];
  assert.ok(more.is === 'word' && more.key === 'greater than' && more.role === 'count');
  const rows = one('Rows')[0];
  assert.ok(rows.is === 'word' && rows.key === 'Row' && rows.kind === 'type');

  const then = one('then')[0];
  assert.ok(then.is === 'fixed word');
  assert.ok(then.templates.some((t) => t.id === 'chain.cond'));
  assert.ok(one('and').some((h) => h.is === 'fixed word'));
  assert.ok(one(',').some((h) => h.is === 'fixed word'));

  const template = one('action.put.optional')[0];
  assert.ok(template.is === 'template');
  assert.ok(template.words.some((w) => w.key === 'enter' && w.fixedWords.link === 'into'));
  // `relation` is a kind of word and the family of templates its words fill: both are found.
  const family = one('relation').find((h) => h.is === 'family');
  assert.ok(family?.is === 'family' && family.words.includes('in') && family.templates.length === 2);
  const kind = one('relation').find((h) => h.is === 'kind');
  assert.ok(kind?.is === 'kind' && kind.words.includes('before') && kind.complete?.includes('Filter'));
  assert.ok(one('Claim').some((h) => h.is === 'slot'));
  assert.ok(one('"Save"').some((h) => h.is === 'lexeme' && h.name === 'TEXT'));
  assert.ok(one('Item').some((h) => h.is === 'joiner class'));

  // A word that does not exist: nothing, and what is close.
  const miss = lookup('contians');
  assert.equal(miss.hits.length, 0);
  assert.ok(miss.near.includes('contains'));
  assert.equal(lookup('zzzzqq').near.length, 0);
});

// ---------- the commands ----------

test('the operations: grammar.prove, grammar.lookup, grammar.read and grammar.templates', async () => {
  const reg = new Registry().add(...ops);
  const run = async (name: string, input: Record<string, unknown>): Promise<any> =>
    ((await invoke(reg, name, input, { surface: SURFACES.agent })) as any).items[0];

  const proved = await run('grammar.prove', {});
  assert.equal(proved.ok, true);
  assert.equal(proved.from, 'stored');
  const forced = await run('grammar.prove', { force: true });
  assert.equal(forced.ok, true);
  assert.equal(forced.from, 'run');
  assert.equal(forced.hash, proved.hash);
  assert.deepEqual(forced.problems, []);
  assert.match(forced.examples, /^\d+ of \d+ read; \d+ of \d+ refused/);
  const exact = await run('grammar.prove', { tables: 'lr1' });
  assert.equal(exact.ok, true);
  assert.equal(exact.mode, 'lr1');
  assert.ok(exact.counts.states > forced.counts.states);

  const found = await run('grammar.lookup', { word: 'has' });
  assert.equal(found.found, 1);
  assert.match(found.brief[0], /"has": the one form of the claimverb "with"/);
  const missing = await run('grammar.lookup', { word: 'hass' });
  assert.match(missing.brief[0], /nothing is called "hass"; close: .*has/);

  const ok = await run('grammar.read', { line: 'click the "Save" Button' });
  assert.equal(ok.ok, true);
  assert.equal(
    ok.shown,
    'step.act(action=action.do(word=click obj=noun.thing(det=the name="Save" type=Button)))',
  );
  const stops = await run('grammar.read', { line: 'click the Row "Dan"' });
  assert.equal(stops.ok, false);
  assert.equal(stops.at, 14);
  assert.ok(stops.couldBe.includes('containing'));

  const all = await run('grammar.templates', {});
  assert.equal(all.count, DEFINITIONS.templates.length);
  const claims = await run('grammar.templates', { makes: 'ClaimCore' });
  assert.ok(claims.templates.some((t: { id: string }) => t.id === 'claimverb.claim'));
  const verbs = await run('grammar.templates', { kind: 'verb' });
  assert.deepEqual(
    verbs.templates.map((t: { id: string }) => t.id),
    [
      'action.do',
      'action.put',
      'action.put.optional',
      'action.flag',
      'action.options',
      'action.options.after',
    ],
  );
});

// ---------- the prover itself, checked another way ----------

/** How many ways `sym` derives tokens[i..j): plain counting over spans, with no tables involved. */
function derivations(productions: { lhs: string; rhs: string[] }[], start: string, tokens: string[]): number {
  const byLhs = new Map<string, string[][]>();
  for (const p of productions) byLhs.set(p.lhs, [...(byLhs.get(p.lhs) ?? []), p.rhs]);
  const memo = new Map<string, number>();
  const count = (sym: string, i: number, j: number): number => {
    const rules = byLhs.get(sym);
    if (!rules) return j === i + 1 && tokens[i] === sym ? 1 : 0;
    const key = `${sym}|${i}|${j}`;
    const have = memo.get(key);
    if (have !== undefined) return have;
    memo.set(key, 0);
    let total = 0;
    for (const rhs of rules) total += rest(rhs, 0, i, j);
    memo.set(key, total);
    return total;
  };
  const rest = (rhs: string[], k: number, i: number, j: number): number => {
    const left = rhs.length - k - 1;
    if (left === 0) return count(rhs[k], i, j);
    let total = 0;
    for (let m = i + 1; m <= j - left; m++) {
      const head = count(rhs[k], i, m);
      if (head) total += head * rest(rhs, k + 1, m, j);
    }
    return total;
  };
  return count(start, 0, tokens.length);
}

test('the prover checked another way: sentences made at random from the rules each have exactly one derivation', () => {
  const { productions, start } = engine.compiled;
  const byLhs = new Map<string, string[][]>();
  for (const p of productions) byLhs.set(p.lhs, [...(byLhs.get(p.lhs) ?? []), p.rhs]);
  // The shortest sentence of each symbol, to close a derivation that has grown long enough.
  const short = new Map<string, number>();
  for (let changed = true; changed; ) {
    changed = false;
    for (const p of productions) {
      const n = p.rhs.reduce(
        (sum, s) => sum + (byLhs.has(s) ? (short.get(s) ?? Number.POSITIVE_INFINITY) : 1),
        0,
      );
      if (n < (short.get(p.lhs) ?? Number.POSITIVE_INFINITY)) {
        short.set(p.lhs, n);
        changed = true;
      }
    }
  }
  let seed = 20261213;
  const random = (n: number): number => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed % n;
  };
  const make = (sym: string, budget: number, out: string[]): void => {
    const rules = byLhs.get(sym);
    if (!rules) {
      out.push(sym);
      return;
    }
    const size = (rhs: string[]): number =>
      rhs.reduce((sum, s) => sum + (byLhs.has(s) ? (short.get(s) as number) : 1), 0);
    // Among the rules that fit, lean towards the longer ones, so that the budget gets used.
    const fits = rules.filter((r) => size(r) <= budget);
    let rhs = rules.reduce((a, b) => (size(b) < size(a) ? b : a));
    if (fits.length) {
      const a = fits[random(fits.length)];
      const b = fits[random(fits.length)];
      const c = fits[random(fits.length)];
      rhs = [a, b, c].reduce((x, y) => (size(y) > size(x) ? y : x));
    }
    // What is left of the budget goes to the parts that can grow, the last of them taking the rest.
    let left = budget - size(rhs);
    const growing = rhs.filter((x) => byLhs.has(x)).length;
    let seen = 0;
    for (const x of rhs) {
      if (!byLhs.has(x)) {
        out.push(x);
        continue;
      }
      seen++;
      const extra = seen === growing ? left : random(left + 1);
      left -= extra;
      make(x, (short.get(x) as number) + extra, out);
    }
  };
  let longest = 0;
  for (let n = 0; n < 400; n++) {
    const tokens: string[] = [];
    make(start, 6 + random(30), tokens);
    longest = Math.max(longest, tokens.length);
    const written = tokens.map((t) => engine.compiled.sample(t)).join(' ');
    assert.equal(derivations(productions, start, tokens), 1, written);
    assert.ok(
      parse(
        engine.tables,
        tokens.map((term, at) => ({ term, text: term, at })),
      ).ok,
      written,
    );
  }
  assert.ok(longest >= 15);
  // The counter does find two derivations where the grammar has them.
  const g = [P('E', 'E', '+', 'E'), P('E', 'n')];
  assert.equal(derivations(g, 'E', ['n', '+', 'n', '+', 'n']), 2);
});
