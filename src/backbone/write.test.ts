// The one writer: every reading of the grammar's examples is written back, as typed when it is
// unedited and in the grammar's wording when it is filled from the templates alone, and an edited
// reading keeps the words of each part that was not edited.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EXAMPLES } from './examples.ts';
import { engineFor } from './prove.ts';
import { read, type Reading, type ReadingNode, show } from './engine.ts';
import { TEMPLATES } from './definitions.ts';
import { writeNode, writeReading } from './write.ts';

const engine = engineFor();
const lines = [
  ...new Set([...TEMPLATES.flatMap((t) => (t.example ? [t.example] : [])), ...EXAMPLES.map((x) => x.text)]),
].filter((l) => read(engine, l).ok);

const readingOf = (line: string): Reading => {
  const r = read(engine, line);
  assert.ok(r.ok, line);
  return r.reading;
};

test('an unedited reading gives its line exactly', () => {
  for (const line of lines) {
    const reading = readingOf(line);
    assert.equal(writeReading(engine, reading, [{ line, reading }]), line);
  }
});

test("every reading is written from the templates alone in a line that reads the same, in the grammar's wording", () => {
  assert.ok(lines.length > 300, 'the examples are read');
  for (const line of lines) {
    const reading = readingOf(line);
    const written = writeReading(engine, reading);
    assert.equal(show(readingOf(written)), show(reading), `${line} => ${written}`);
  }
  // The forms that agree with what they are said of: the plural, the form after a named actor, a
  // unit after a number other than 1, `an` before a vowel.
  const fresh = (line: string) => writeReading(engine, readingOf(line));
  assert.equal(fresh('ensure exactly 3 Rows exist'), 'ensure exactly 3 Rows exist');
  assert.equal(fresh('User "Bob" verifies the Row is checked'), 'User "Bob" verifies the Row is checked');
  assert.equal(fresh('whenever every 5 seconds, log "tick"'), 'whenever every 5 seconds, log "tick"');
  assert.equal(fresh('ensure all of the Rows are checked'), 'ensure all of the Rows are checked');
  assert.equal(
    fresh('ensure the Row has an "is required" error'),
    'ensure the Row has an "is required" error',
  );
  // An alias is written as the word itself.
  assert.equal(fresh('click the Text Box'), 'click the Textbox');
});

test('an edited reading changes what was edited and keeps the words of the rest', () => {
  const line = 'enter "Ada"  into the   "Name" Textbox';
  const reading = readingOf(line) as ReadingNode;
  const action = reading.action as ReadingNode;
  const edited = { ...reading, action: { ...action, a: '"Lovelace"' } };
  assert.equal(
    writeReading(engine, edited, [{ line, reading }]),
    'enter "Lovelace" into the   "Name" Textbox',
  );
  // Made several, what is said of it agrees.
  const check = 'ensure the "Total" Row is checked';
  const r2 = readingOf(check) as ReadingNode;
  const checks = r2.checks as ReadingNode;
  const { name: _name, ...subject } = checks.subject as ReadingNode;
  const many = { ...r2, checks: { ...checks, subject: { ...subject, number: 'many' } as ReadingNode } };
  assert.equal(writeReading(engine, many, [{ line: check, reading: r2 }]), 'ensure the Rows are checked');
});

test('a reading no line reads as is refused, never written another way', () => {
  const reading = readingOf('click the "Save" Button') as ReadingNode;
  assert.throws(
    () =>
      writeReading(engine, { ...reading, action: { is: 'action.do', at: 0, word: 'click', obj: 'nothing' } }),
    /has no wording in the grammar/,
  );
});

test('a piece of a reading is written in the wording of its template', () => {
  const reading = readingOf(
    'ensure the "Saved" Toast is visible, then click the "Save" Button',
  ) as ReadingNode;
  const [check, , act] = reading.items as ReadingNode[];
  assert.equal(writeNode(engine, check), 'ensure the "Saved" Toast is visible');
  assert.equal(writeNode(engine, act), 'click the "Save" Button');
});

test('a thing with filters is written alone, its filters after it as a run has them', () => {
  const step = readingOf('click the Link in the Row containing "Bo"') as ReadingNode;
  const link = (step.action as ReadingNode).obj as ReadingNode;
  const row = ((link.filters as ReadingNode[])[0] as ReadingNode).obj as ReadingNode;
  assert.equal(writeNode(engine, link), 'the Link in the Row containing "Bo"');
  assert.equal(writeNode(engine, row), 'the Row containing "Bo"');
});
