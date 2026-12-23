// A slot of a line: how it is written, what its kinds are, what may stand there, and the words that fill one.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEFINITIONS } from './definitions.ts';
import { filledIn, type Reading, type ReadingNode, read, show, wordsThatRead } from './engine.ts';
import { engineFor } from './prove.ts';
import { readPieces } from './pieces.ts';
import { kindsThatRead } from './readsas.ts';
import { quotedIn } from './quoted.ts';
import { slotText, writeSlot } from './slottext.ts';
import { kindNames, kindsWritten, slotsIn, slotTakes, slotWritten, takes } from './slots.ts';
import { writeReading } from './write.ts';

const engine = engineFor(DEFINITIONS);
const reading = (line: string, words?: (string | undefined)[]): string => {
  const r = read(engine, line, words ? { words } : {});
  assert.ok(r.ok, r.ok ? '' : `${line}: ${r.message}`);
  return show(r.reading);
};
const refused = (line: string): string => {
  const r = read(engine, line);
  assert.ok(!r.ok, `${line} reads`);
  return r.message;
};
const tried = (line: string): string[] => {
  const r = read(engine, line);
  return (!r.ok && r.tryThis) || [];
};

test('a slot is one reference in single quotes, its kinds in front of a colon', () => {
  assert.deepEqual(slotWritten(`'{{x}}'`), { written: `'{{x}}'`, ref: 'x', kinds: [] });
  assert.deepEqual(slotWritten(`'Menu Item/@typeable/number: {{a.b}}'`)?.kinds, [
    'Menu Item',
    '@typeable',
    'number',
  ]);
  // A quote inside the reference ends nothing.
  assert.equal(slotWritten(`'Row: {{rows["it's"]}}'`)?.ref, `rows["it's"]`);
  for (const no of [`"{{x}}"`, `'x'`, `'a {{x}}'`, `'{{x}} b'`, `'{{x}}{{y}}'`, `'Row: 5'`, `'Row {{x}}'`])
    assert.equal(slotWritten(no), undefined, no);
  // The text form a page reads and writes a slot by.
  assert.equal(writeSlot('x', []), `'{{x}}'`);
  assert.deepEqual(slotText(writeSlot('x', ['Button', 'Link'])), {
    kinds: ['Button', 'Link'],
    rest: '{{x}}',
  });
});

test('the slots of a line are found by their marks: a possessive opens none', () => {
  const at = (line: string) => slotsIn(line).map((s) => s.slot.written);
  assert.deepEqual(at(`ensure the "A" Row's label is 'text: {{x}}'`), [`'text: {{x}}'`]);
  assert.deepEqual(at(`ensure 'Row: {{r}}'s label is '{{x}}'`), [`'Row: {{r}}'`, `'{{x}}'`]);
  assert.deepEqual(at(`enter "it's '{{x}}'" into {{y}}`), []);
  // What else stands in single quotes is sealed too, so nothing is put in for a reference inside.
  const line = `enter 'a {{x}}' into the "It's" Row's {{y}}`;
  assert.deepEqual(
    quotedIn(line).map((q) => line.slice(q.at, q.end)),
    [`'a {{x}}'`],
  );
});

test('a slot for a thing or a value is one piece of the line, whatever fills it', () => {
  assert.equal(
    reading(`click 'Button/Link: {{x}}'`),
    reading(`click 'Button: {{x}}'`).replace('Button:', 'Button/Link:'),
  );
  assert.match(reading(`ensure 'Row: {{r}}'s label contains "A"`), /of='Row: \{\{r\}\}'/);
  assert.match(reading(`click the 'text: {{n}}' Button`), /name='text: \{\{n\}\}'/);
  assert.match(reading(`ensure the "T" Text equals 5 within 'number: {{m}}'`), /by='number: \{\{m\}\}'/);
});

test('a kind nothing is called by is refused, and the nearest is offered', () => {
  assert.match(refused(`click 'Butten/Link: {{x}}'`), /no kind is called Butten.*did you mean Button/);
  assert.deepEqual(tried(`click 'Butten/Link: {{x}}'`), [`click 'Button/Link: {{x}}'`]);
  assert.match(refused(`enter "a" into '@typable: {{x}}'`), /did you mean @typeable/);
  assert.match(refused(`'~vreb: {{x}}' the Row`), /did you mean ~verb/);
  // What only looks like a kind is the text's own.
  assert.deepEqual(tried(`enter 'Total: {{x}}' into the Textbox`), [`enter "Total: {{x}}" into the Textbox`]);
  // Words that are no kind of their own.
  assert.match(refused(`enter 'mask: {{x}}' into the Textbox`), /a way of handing a value on/);
  assert.match(refused(`click 'Child: {{x}}'`), /where a thing sits/);
  assert.match(refused(`click '@quiet: {{x}}'`), /is one of words/);
});

test('single quotes hold a value or one reference; a value written out has its type after it', () => {
  assert.deepEqual(tried(`enter 'a {{x}}' into the Textbox`), [`enter "a {{x}}" into the Textbox`]);
  assert.deepEqual(tried(`enter 'number: 5' into the Textbox`), [`enter "5" number into the Textbox`]);
  assert.deepEqual(tried(`click 'Button: Save'`), [`click the "Save" Button`]);
  // A colon in a plain value is the value's own.
  assert.ok(read(engine, `enter 'note: 5' into the Textbox`).ok);
});

test('a slot none of whose kinds may stand in its place is refused when the line is read', () => {
  assert.match(refused(`click 'number: {{x}}'`), /a thing stands after "click"/);
  assert.match(refused(`enter 'Row: {{x}}' into the Textbox`), /a value stands after "enter"/);
  assert.match(refused(`enter "a" into '@sized: {{x}}'`), /thing/);
  // One of several that may is enough.
  assert.ok(read(engine, `click 'number/Button: {{x}}'`).ok);
  // The tags a word needs are asked of the kinds too.
  assert.match(refused(`enter "a" into 'Row: {{x}}'`), /Row/);
  assert.match(refused(`ensure 'date: {{x}}'s label is "a"`), /no member label/);
});

test('a slot for a word is that word: a line reads with each listed one, and with one of a kind', () => {
  assert.equal(
    reading(`'click/double-click: {{h}}' the Row`, ['double-click']),
    reading('double-click the Row'),
  );
  assert.equal(
    reading(`ensure the Row is '~state: {{s}}'`, ['visible']),
    reading('ensure the Row is visible'),
  );
  assert.equal(
    reading(`click the Row '~adverb/~none: {{h}}'`.replace('click', 'ensure').concat(' equals "a"'), ['']),
    reading('ensure the Row equals "a"'),
  );
  assert.match(refused(`'click/enter: {{h}}' the Row`), /with "enter" in 'click\/enter/);
  assert.match(refused(`ensure the Row is '~verb: {{h}}'`), /reads with no word of its slot/);
  // Beside a kind of thing, a word must read as well as the thing.
  assert.ok(read(engine, `click '{{x}}'`).ok);
  assert.match(refused(`click 'it/Row/~none: {{x}}'`), /with nothing in/);
});

test('the kinds of word a slot may ask by are those the templates build with', () => {
  const words = (name: string) => takes(DEFINITIONS, kindsWritten(DEFINITIONS, name)).words.sort();
  assert.deepEqual(words('~verb'), ['verb']);
  assert.deepEqual(words('~claim'), ['claimverb', 'order', 'relation', 'state']);
  assert.ok(words('~any').length > 8);
  assert.ok(!words('~any').includes('structure'));
  assert.throws(() => kindsWritten(DEFINITIONS, 'a b/'), /is no kind/);
  assert.throws(() => kindsWritten(DEFINITIONS, 'Butten'), /did you mean Button/);
});

test('a tag stands for what carries it', () => {
  const t = slotTakes(DEFINITIONS, slotWritten(`'@typeable: {{x}}'`)!);
  assert.ok(t.things.includes('Textbox') && !t.things.includes('Row'), t.things.join());
  const names = kindNames(DEFINITIONS);
  assert.ok(names.tags.includes('@typeable') && !names.tags.includes('@quiet'));
  assert.ok(!names.values.includes('mask') && !names.things.includes('Child'));
  for (const k of Object.values(names).flat()) assert.ok(kindsWritten(DEFINITIONS, k).length, k);
});

test('a menu offers the kinds a value may be read as where it stands, and the words of a slot', () => {
  const kinds = (line: string, written: string) =>
    kindsThatRead(engine, line, line.indexOf(written), written, (text, type) =>
      type === 'number' ? /^\d+$/.test(text) : type === 'text',
    );
  const at = kinds(`click "{{x}}"`.replace(/"/g, "'"), `'{{x}}'`);
  assert.ok(at.some((x) => x.kind === 'Button' && x.text === `'Button: {{x}}'`));
  assert.ok(!at.some((x) => x.group === 'values'));
  // A text written out is read as what it is alone.
  assert.deepEqual(
    kinds('ensure "5" is less than 7', '"5"').map((x) => x.text),
    ['"5" number'],
  );
  const [verb] = wordsThatRead(engine, `'~verb: {{h}}' the "Save" Button`);
  assert.ok(verb.words.includes('double-click') && !verb.words.includes('enter'), verb.words.join());
  assert.ok(!verb.words.includes('clicks'), 'a word is offered once');
  assert.ok(wordsThatRead(engine, `click the Row '~claimverb: {{h}}' "A"`)[0].words.includes('containing'));
  // A Match is one in a text, so it is offered only where one is named.
  const types = (line: string) => wordsThatRead(engine, line)[0].words;
  const pressed = types(`click the "Go" '~type: {{t}}'`);
  assert.ok(pressed.includes('Button') && !pressed.includes('Match'), pressed.join());
  assert.ok(types(`save the first "Go" '~type: {{t}}' in "{{note}}" as "x"`).includes('Match'));
});

test('a slot of words is a piece of its line, and stays when the line is written again', () => {
  const pieces = readPieces(engine, `'~verb: {{h}}' the Row`);
  assert.ok(pieces.ok);
  assert.deepEqual(pieces.pieces.phrases[0].pieces[0], { t: 'value', text: `'~verb: {{h}}'` });
  const again = (line: string, edit: (r: Record<string, any>) => void): string => {
    const r = read(engine, line);
    assert.ok(r.ok);
    const to = structuredClone(r.reading) as Record<string, any>;
    edit(to);
    return writeReading(engine, to as Reading, [{ line, reading: r.reading }]);
  };
  assert.equal(
    again(`'~verb: {{h}}' the "Save" Button`, (r) => {
      r.action.obj.name = '"Cancel"';
    }),
    `'~verb: {{h}}' the "Cancel" Button`,
  );
  assert.equal(
    again(`ensure the "Name" Text '~adverb/~none: {{h}}' equals "ada"`, (r) => {
      r.checks.claims.obj = '"bob"';
    }),
    `ensure the "Name" Text '~adverb/~none: {{h}}' equals "bob"`,
  );
  const r = read(engine, `'~verb: {{h}}' the Row`);
  assert.ok(r.ok);
  assert.deepEqual(Object.values(filledIn((r.reading as any).action as ReadingNode) ?? {}), [
    `'~verb: {{h}}'`,
  ]);
});
