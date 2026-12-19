import assert from 'node:assert/strict';
import { test } from 'node:test';
import { holdsMark, markTestsIn } from './check-references.ts';

const found = (code: string, file = 'src/demo/x.ts') =>
  markTestsIn(file, code).map((t) => `${t.line}: ${t.how}`);

test('a test for the braces written outside the template module fails, in every form it takes', () => {
  const code = [
    "const a = s.includes('{{');",
    'const b = /^\\{\\{[\\s\\S]*\\}\\}$/.test(s);',
    'const c = new RegExp(`\\\\{\\\\{\\\\s*${name}`).test(s);',
    "const d = s.slice(0, 2) === '{{';",
    "const e = s.split('}}');",
    'const f = s.startsWith(`{{${key}`);',
  ].join('\n');
  assert.deepEqual(found(code), [
    '1: a string test (includes)',
    '2: a pattern',
    '3: a pattern',
    '4: a comparison',
    '5: a string test (split)',
    '6: a string test (startsWith)',
  ]);
  // A page script is read the same way.
  assert.deepEqual(found("if (t.includes('{{')) check(t);", 'src/demo/site/page.js'), [
    '1: a string test (includes)',
  ]);
});

test('what only shows or writes a reference, or matches one written out, is not a test of the marks', () => {
  const code = [
    '// a comment that says s.includes("{{") is not code',
    'const help = \'type {{name}} or {{$default(x, "y")}} here\';',
    'const written = `{{${name}}}`;',
    'log(`save "{{table}}" as "t"`);',
    'const one = /^\'save "\\{\\{table\\}\\}" as "(.*)"\'$/.exec(s);',
    'const same = s.includes(`{{${key}}}`);',
    'const count = /signals\\s*:\\s*(\\{[\\s\\S]*?\\n {2}\\})/.exec(s);',
  ].join('\n');
  assert.deepEqual(found(code), []);
});

test('the marks: {{ or }} in text, escaped in a pattern', () => {
  assert.equal(holdsMark('{{'), true);
  assert.equal(holdsMark('a}}'), true);
  assert.equal(holdsMark('{{order.id}}'), false);
  assert.equal(holdsMark('\\{\\{', true), true);
  assert.equal(holdsMark('\\{\\{table\\}\\}', true), false);
  assert.equal(holdsMark('a{2}\\}', true), false);
});
