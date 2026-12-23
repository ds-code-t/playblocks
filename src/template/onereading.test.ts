// One reading of references: the resolver, the check, the pills and every caller's question agree.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkTemplate, hasReference, isReference, reference, referenceRoots, resolve } from './index.ts';

const values = { name: 'Ada', a: 1 };

/** What each reader makes of a text: a reference, plain text, or refused. */
function readings(text: string) {
  let resolved: unknown;
  let refused: string | undefined;
  try {
    resolved = resolve(text, { values });
  } catch (e) {
    refused = (e as Error).message;
  }
  return {
    resolved,
    refused,
    check: checkTemplate(text),
    pill: reference.parse(text),
    has: hasReference(text),
    one: isReference(text),
  };
}

test('a space just inside a brace is plain text, to every reader', () => {
  for (const text of ['{{ name}}', '{{name }}', '{{ name }}', 'Hi {{ name }}']) {
    const r = readings(text);
    assert.equal(r.resolved, text, text);
    assert.deepEqual(r.check, [], text);
    assert.equal(r.pill.kind, 'plain', text);
    assert.equal(r.has, false, text);
  }
  // A space outside the braces is outside the reference.
  const r = readings('Hi {{name}}');
  assert.equal(r.resolved, 'Hi Ada');
  assert.equal(r.has, true);
  assert.equal(r.one, false);
  assert.equal(reference.parse('Hi {{name}}').kind, 'mixed');
});

test('a tab, a non-breaking space or a line break inside is refused with one message', () => {
  for (const text of ['{{$uppercase(\tname)}}', '{{$uppercase(name)\u00a0& "x"}}', 'say {{a +\u00a0a}}']) {
    const r = readings(text);
    assert.match(r.refused ?? '', /only an ordinary space may stand inside \{\{ \}\}/, text);
    assert.equal(r.check.length, 1, text);
    assert.match(r.check[0]!, /only an ordinary space may stand inside/, text);
    assert.equal(r.pill.problem, reference.ODD_SPACE, text);
    assert.equal(r.has, true, text);
  }
  // A pairing spread over lines is no reference at all (a step is one line).
  const lines = readings('{{name\n}} and {{a\nb}}');
  assert.equal(lines.resolved, '{{name\n}} and {{a\nb}}');
  assert.equal(lines.has, false);
  assert.equal(lines.pill.kind, 'plain');
});

test('a tagged literal hides what is in it', () => {
  const text = '[~raw: {{name}}~]';
  const r = readings(text);
  assert.equal(r.resolved, text);
  assert.deepEqual(r.check, []);
  assert.equal(r.has, false);
});

test('a quoted string inside an expression is data: it may hold braces and any space', () => {
  assert.equal(readings('{{"a}}b"}}').resolved, 'a}}b');
  assert.equal(readings('{{"x\ty"}}').resolved, 'x\ty');
  assert.equal(readings('{{"x\ty"}}').pill.kind, 'value');
  assert.deepEqual(readings('{{$uppercase("a\u00a0b")}}').check, []);
  assert.equal(readings('{{"line\\nbreak"}}').resolved, 'line\nbreak');
});

test("the names a text's references start from", () => {
  assert.deepEqual(referenceRoots('type {{order.id}} and {{$x + total}} "{{a}}" {{"lit"}} {{ b }}'), [
    'order',
    'total',
    'a',
  ]);
});

test('a `|` in a name of a path is told how a path writes it, and what is told to write reads', () => {
  const r = readings(String.raw`{{a.x\|y.z}}`);
  assert.match(r.refused ?? '', /goes in backticks, as in \{\{a\.`x\|y`\.z\}\}/);
  assert.equal(r.check[0], r.refused);
  assert.equal(resolve('{{a.`x|y`.z}}', { values: { a: { 'x|y': { z: 7 } } } }), 7);
});

test('a name in backticks is read whole, whatever is in it, and may come from a reference', () => {
  const people = {
    "O'Neil": { email: 'o' },
    'a"b': { email: 'q' },
    'c}}d': { email: 'b' },
    'A B': { email: 's' },
  };
  const values = { people, who: "O'Neil", ab: 'A B' };
  const read = (text: string) => resolve(text, { values });
  assert.equal(read("to {{people.`O'Neil`.email}} and {{who}}"), "to o and O'Neil");
  assert.equal(read('{{people.`a"b`.email}}{{people.`c}}d`.email}}'), 'qb');
  assert.equal(read('{{people.`{{who}}`.email}}{{people.`{{ab}}`.email}}'), 'os');
  assert.equal(read("{{$join([people.`O'Neil`.email, '{{ab}}'], '-')}}"), 'o-A B');
});

test('the head of a reference has one reading: layers, a source, or none', () => {
  assert.deepEqual(reference.readHead('run,test: x.y'), { layers: ['run', 'test'], rest: 'x.y', at: 9 });
  assert.equal(reference.readHead('env:HOME').source, 'env');
  assert.equal(reference.readHead('step: click the "A" Button').source, 'step');
  assert.deepEqual(reference.readHead('users.ada'), { rest: 'users.ada', at: 0 });
  assert.match(reference.readHead('run,nope:x').bad ?? '', /known layers/);
  // The pills and the resolver read the same pin.
  assert.deepEqual(reference.parse('{{run,test:x}}').layers, ['run', 'test']);
  assert.match(checkTemplate('{{run,nope:x}}')[0] ?? '', /known layers/);
  assert.throws(() => resolve('{{step: return "1"}}'), /is read where a step runs/);
});

test("words between a step's double quotes: a backslash makes a quote or a backslash plain, and is itself elsewhere", () => {
  for (const [written, words] of [
    [String.raw`pa\"ss`, 'pa"ss'],
    [String.raw`C:\temp`, String.raw`C:\temp`],
    [String.raw`ends in \\`, 'ends in \\'],
    [String.raw`\\\\server`, String.raw`\\server`],
    [String.raw`\\\"`, String.raw`\"`],
  ]) {
    assert.equal(reference.quotedWords(written), words, written);
    assert.equal(reference.quotedWords(reference.inQuotes(words)), words, words);
  }
  assert.equal(
    reference.inQuotes(String.raw`C:\temp`),
    String.raw`C:\temp`,
    'written with no more than it needs',
  );
});
