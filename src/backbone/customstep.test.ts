// A custom step in a line and in its definition: where one is, what its words and its slots are, which one it
// is, and what may fill each slot.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  customKey,
  customRead,
  customSlots,
  type CustomStep,
  customStepsWritten,
  customStepWords,
} from './customstep.ts';
import { DEFINITIONS } from './definitions.ts';
import { type Engine, read, type ReadingNode, show } from './engine.ts';
import { indexOf, lookup } from './lookup.ts';
import { readPieces, phraseText } from './pieces.ts';
import { engineFor } from './prove.ts';
import { customStepAt, quotedIn, slotsAlone } from './quoted.ts';
import { slotsIn } from './slots.ts';
import { writeReading } from './write.ts';

const shipped = engineFor(DEFINITIONS);
const steps = [
  'apply discount to (row: Row) in (colour: red/blue)',
  'archive the order',
  'pay (amount: number) by (how: data)',
  `open Ada's page`,
  'turn (how: on/off/all/it)',
  'note (what: text)',
].map((said) => customStepWords(said) as CustomStep);
/** As a project's engine is: its custom steps, and what a line tells of a type and of a written value. */
const engine: Engine = {
  ...shipped,
  customSteps: new Map(steps.map((s) => [s.key, s])),
  mayBe: (said, { things, values, listed }) =>
    'thing' in said
      ? values.length > 0 || listed.length > 0 || things.includes(said.thing)
      : 'type' in said
        ? values.includes(said.type) || values.includes('data')
        : 'number' in said
          ? listed.includes(said.number) || values.some((v) => v !== 'text')
          : listed.includes(said.written) ||
            values.some((v) => v === 'data' || v === 'text') ||
            (values.includes('number') && /^\d+$/.test(said.written)),
};
const says = (line: string): string => {
  const r = read(engine, line);
  assert.ok(!r.ok, `${line} reads`);
  return r.message;
};
const tried = (line: string): string[] => {
  const r = read(engine, line);
  return (!r.ok && r.tryThis) || [];
};
const custom = (line: string) => {
  const r = read(engine, line);
  assert.ok(r.ok, r.ok ? '' : `${line}: ${r.message}`);
  return customRead((r.reading as ReadingNode).action as ReadingNode)!;
};

test('one opens where a quote mark and a parenthesis are closed together', () => {
  const whole = (line: string, i = 0) => {
    const s = customStepAt(line, i);
    return s && line.slice(i, s.end);
  };
  assert.equal(whole(`'(a (b) c)' as "x"`), `'(a (b) c)'`);
  for (const no of [`'(555) 123-4567'`, `'(a) and (b)'`, `''(x)''`, `'(a (b)'`, `'(a`, `'(a) '`])
    assert.equal(whole(no), undefined, no);
  // What stands in quotes, in a reference or in a slot closes nothing.
  for (const line of [
    `'(a (")'") b)'`,
    `'(a ({{x[")'"]}}) b)'`,
    `'(a ('(') b)'`,
    `'(see ((the Row) in it))'`,
  ])
    assert.equal(whole(line), line);
  // A mark right after a letter is an apostrophe, and the slots of a line are found inside a custom step.
  const line = `'(open Ada's page (the '~state: {{s}}' Row) by ('number: {{n}}'))'`;
  assert.equal(whole(line), line);
  assert.deepEqual(
    slotsIn(line).map((s) => s.slot.written),
    [`'~state: {{s}}'`, `'number: {{n}}'`],
  );
  assert.deepEqual(
    quotedIn(`'(pay ('$5'))'`).map((q) => [q.at, q.end]),
    [[7, 11]],
  );
  assert.equal(
    slotsAlone(`'(pay (the Row) in (red))'`, (step, k) => step[k].text === '(red)'),
    `       the Row            `,
  );
});

test('two parentheses in quotes of their own are no custom step, and a value among its words is told of', () => {
  for (const line of [
    `click the '(' Button, then click the ')' Button`,
    `ensure the "Formula" Text contains '(' and ')'`,
  ]) {
    const r = read(engine, line);
    assert.ok(r.ok, r.ok ? '' : `${line}: ${r.message}`);
  }
  assert.match(says(`'(note "Ada")'`), /"Ada" stands among the words of a custom step: .*, \("Ada"\)/);
  assert.deepEqual(tried(`'(pay {{n}} by (cash))'`), [`'(pay ({{n}}) by (cash))'`]);
});

test('its words with each slot emptied say which one it is', () => {
  assert.deepEqual(customStepsWritten(`click the Row, then '(apply  discount to(the "A" Row) in (red))'`), [
    'apply discount to () in ()',
  ]);
  assert.equal(customKey('apply discount to (row: Row) in (colour: red/blue)'), 'apply discount to () in ()');
  assert.equal(customKey('move (a: Row) , then (b: data) !'), 'move (), then ()!');
  const c = custom(`'(apply discount to (the "Ada" Row) in (red))'`);
  assert.equal(c.key, 'apply discount to () in ()');
  assert.deepEqual(
    c.fills.map((f) => ('plain' in f ? f.plain : show(f.piece))),
    ['noun.thing(det=the name="Ada" type=Row)', 'red'],
  );
  // A letter's case counts, and a near one is named and written in its place.
  assert.match(
    says(`'(Archive the order)'`),
    /no custom step "Archive the order"; did you mean "archive the order"\?/,
  );
  assert.deepEqual(tried(`if '(aply discount to (it) in (red))' then go back`), [
    `if '(apply discount to (it) in (red))' then go back`,
  ]);
  assert.match(says(`'(sell the order)'`), /no custom step "sell the order" is defined/);
});

test('a slot holds what it takes: a thing, a value, or plain words as they are', () => {
  for (const line of [
    `'(apply discount to (it) in (red))'`,
    `'(apply discount to ({{row}}) in ("blue"))'`,
    `'(apply discount to (every Row with a "Late" Cell) in (the "Colour" Cell))'`,
    `'(apply discount to ('Row: {{x}}') in ('red'))'`,
    `'(pay (3) by (the "Card" Button))'`,
    `'(pay (the "Total" Cell) by (cash in hand))'`,
  ])
    custom(line);
  assert.equal(
    says(`'(apply discount to (the "A" Button) in (red))'`),
    '(row) takes a Row, and this is a Button',
  );
  assert.equal(
    says(`'(apply discount to ('Button: {{x}}') in (red))'`),
    `(row) takes a Row, and this is what fills 'Button: {{x}}'`,
  );
  assert.equal(
    says(`'(apply discount to (it) in (green))'`),
    '(colour) takes "red" or "blue", and this is the value "green"',
  );
  assert.equal(says(`'(pay (lots) by (card))'`), '(amount) takes a number, and this is the value "lots"');
  // Words that begin a thing are read as one, so a text that begins so goes in quotes.
  assert.deepEqual(tried(`'(pay (3) by (the usual way))'`), [`'(pay (3) by ("the usual way"))'`]);
  assert.equal(tried(`'(note (all day))'`)[0], `'(note ("all day"))'`);
  assert.deepEqual(tried(`click it, then '(note (Not yet!))'`), [`click it, then '(note ("Not yet!"))'`]);
  // But words the slot lists itself are its own, whatever they begin elsewhere.
  for (const how of ['on', 'all', 'it'])
    assert.deepEqual(
      custom(`'(turn ( ${how} ))'`).fills.map((f) => 'plain' in f && f.plain),
      [how],
    );
  assert.match(says(`'(turn (none))'`), /cannot stand here|takes "on"/);
  // A bare number is no text.
  assert.equal(says(`'(note (5))'`), '(what) takes a text, and this is the number 5');
  // So may a number, a date and an amount be, where the slot takes a text, or the line reads no such thing bare.
  for (const said of ['5', '2026-01-02', '$5.00', '5.00', '-5'])
    assert.deepEqual(tried(`'(note (${said}))'`), [`'(note ("${said}"))'`], said);
  custom(`'(note ("5"))'`);
  assert.match(says(`'(pay () by (card))'`), /this one is empty/);
  assert.match(says(`'(pay (teh Row) by (card))'`), /"teh" is not a known word/);
});

test('it is an action, and no value', () => {
  assert.match(says(`ensure '(archive the order)' is "5"`), /"is" cannot stand after a custom step/);
  assert.match(says(`enter '(archive the order)' into the Textbox`), /it is an action/);
  assert.deepEqual(tried(`enter '(555)' into the Textbox`), [`enter "(555)" into the Textbox`]);
  assert.deepEqual(tried(`ensure the 1st Cell is '(1)' or '(2)'`), [`ensure the 1st Cell is "(1)" or "(2)"`]);
});

test('an edited one is written in its own words', () => {
  const line = `try '(apply   discount to (the "Ada" Row) in (red))' as "x"`;
  const r = read(engine, line);
  assert.ok(r.ok);
  const reading = r.reading as ReadingNode;
  const action = reading.action as ReadingNode;
  const [words, slot, ...rest] = (action.parts as ReadingNode).items as ReadingNode[];
  const other = read(engine, `'(archive the order)' as "y"`);
  assert.ok(other.ok);
  const edited = {
    ...reading,
    naming: (other.reading as ReadingNode).naming,
    action: {
      ...action,
      parts: {
        ...(action.parts as ReadingNode),
        items: [words, { ...slot, fill: { ...(slot.fill as ReadingNode), name: '"Bo"' } }, ...rest],
      },
    },
  } as ReadingNode;
  assert.equal(
    writeReading(engine, edited, [{ line, reading }]),
    `try '(apply   discount to (the "Bo" Row) in (red))' as "y"`,
  );
  // Its pieces give the line back.
  const cut = readPieces(engine, line);
  assert.ok(cut.ok);
  assert.equal(cut.pieces.phrases.map(phraseText).join(''), line);
  const filling = cut.pieces.phrases[0].pieces.flatMap((p) =>
    p.t === 'word' ? [] : [phraseText({ kind: 'do', pieces: [p] })],
  );
  assert.deepEqual(filling, ['the "Ada" Row', 'red', '"x"']);
});

test('the words of a definition: fixed words, and slots with a kind each', () => {
  assert.deepEqual(customSlots(steps[0]), [
    { name: 'row', kind: 'Row' },
    { name: 'colour', kind: 'red/blue' },
  ]);
  const wrong = (said: string) => (customStepWords(said) as { problem: string }).problem;
  assert.match(wrong('pay (x)'), /its slot "x" says no kind/);
  assert.match(wrong('pay (x y: Row)'), /is no slot/);
  assert.match(wrong('pay (x: Row) (x: Row)'), /two of its slots are called "x"/);
  assert.match(wrong('pay (x: Row'), /opens or closes no slot/);
  assert.match(wrong('pay (it: Row)'), /no slot is called "it": that is what the phrase before gave/);
  assert.match(wrong('mark as (new: data)'), /"new" is a word of JavaScript/);
  assert.match(wrong('say "hi"'), /its fixed words hold "/);
  assert.match(wrong(`say 'hi'`), /its fixed words hold '/);
  assert.match(wrong('pay {{x}}'), /its fixed words hold \{\{/);
  assert.match(wrong('(x: Row)'), /no words of its own/);
});

test('it is looked up by a line that writes it, or by its words', () => {
  const index = { ...indexOf(DEFINITIONS), customSteps: engine.customSteps };
  const found = (q: string) => lookup(q, index).hits.find((h) => h.is === 'custom step');
  assert.deepEqual(found(`'(pay (3) by (cash))'`)?.slots, [
    { name: 'amount', kind: 'number' },
    { name: 'how', kind: 'data' },
  ]);
  assert.ok(found('archive the order'));
  assert.equal(found('archive'), undefined);
  assert.ok(lookup('archive teh order', index).near.includes('archive the order'));
});
