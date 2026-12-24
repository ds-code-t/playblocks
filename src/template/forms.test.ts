// The template forms of a step; the value types raw, mask and key; the save check never resolving.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { data, NamedElement, nameElement } from '../data/index.ts';
import {
  asKey,
  checkTemplate,
  convertDataType,
  fillWildcards,
  forUse,
  isKey,
  KeyName,
  lazyValue,
  onTemplateNote,
  registerName,
  resolve,
} from './index.ts';
import { templateForms } from './forms.ts';

const refs = (s: string, sealed: { at: number; end: number }[] = []) =>
  templateForms(s, sealed).flatMap((p) => (p.kind === 'ref' ? [[p.form, p.raw]] : []));

test('the forms are told apart by where the reference sits; what the grammar seals is left', () => {
  assert.deepEqual(refs('click {{x}} then "{{y}}"'), [
    ['bare', 'x'],
    ['string', 'y'],
  ]);
  const line = `click 'Button: {{t}}' {{x}}`;
  assert.deepEqual(refs(line, [{ at: 6, end: 21 }]), [['bare', 'x']]);
  assert.deepEqual(templateForms(line, [{ at: 6, end: 21 }])[0], { kind: 'text', text: line.slice(0, 22) });
  // Inside a longer double-quoted string, a reference is of the string form; apostrophes are text.
  assert.deepEqual(refs(`don't type "Hi {{name}}!" now`), [['string', 'name']]);
});

test('templateForms only parses: nothing resolves (save checks and previews)', () => {
  let n = 0;
  registerName('pbFormsProbe', () => ++n);
  templateForms(`{{pbFormsProbe}} "{{pbFormsProbe}}"`);
  lazyValue(`"{{pbFormsProbe}}"`);
  assert.deepEqual(
    checkTemplate('{{pbFormsProbe}} and {{(pbFormsProbe ?? 1)}} {{(pbFormsProbe && true)}}'),
    [],
  );
  assert.equal(n, 0);
});

test('bare wildcards are spliced before the step is read; filled with nothing, they vanish', () => {
  const v = { neg: 'not', none: '', verb: 'double click' };
  assert.equal(
    fillWildcards('ensure the Box is {{neg}} checked', { values: v }).text,
    'ensure the Box is not checked',
  );
  assert.equal(
    fillWildcards('ensure the Box is {{none}} checked', { values: v }).text,
    'ensure the Box is checked',
  );
  assert.equal(
    fillWildcards('{{verb}} the "Save" Button', { values: v }).text,
    'double click the "Save" Button',
  );
  // Quoted forms are left for the piece that uses them.
  assert.equal(
    fillWildcards('enter "{{verb}}" into {{neg}}', { values: v }).text,
    'enter "{{verb}}" into not',
  );
});

test('a reference to a kept element is no words of a line: it stays as it is written, wherever it is filled', () => {
  const el = (value: string) =>
    new NamedElement({ type: 'Row', description: 'the 1st Row', key: { where: {} }, value, parts: {} });
  const v = { b: el('Bread'), all: [el('Bread'), el('Milk')], neg: 'not', none: '', m: { buyer: el('Ada') } };
  const fill = (s: string) => fillWildcards(s, { values: v });
  const got = fill('  ensure {{none}} the {{neg}} "a  b" {{b}}');
  assert.equal(got.text, 'ensure the not "a  b" {{b}}', 'what is written in quotes keeps its spaces');
  assert.deepEqual(
    [...got.filled, ...got.things].map((f) => [f.raw, got.text.slice(f.at, f.end)]),
    [
      ['none', ''],
      ['neg', 'not'],
      ['b', '{{b}}'],
    ],
  );
  for (const line of ['no {{b}}', 'no {{b.live}}', 'no {{all}}', 'no {{m.buyer}}']) {
    assert.equal(fill(line).text, line);
    assert.equal(resolve(line, { values: v, asLine: true }), line);
  }
  // Anywhere else it is its value.
  assert.equal(resolve('no {{b}}', { values: v }), 'no Bread');
  // One among the words that another reference holds stays there too.
  nameElement('ptBread', el('Bread'), data.scope);
  data.set('ptLine', 'ensure no {{ptBread}} exists');
  assert.equal(fillWildcards('{{ptLine}}').text, 'ensure no {{ptBread}} exists');
  assert.equal(resolve('{{ptLine}}', { asLine: true }), 'ensure no {{ptBread}} exists');
  // In an expression it is its value, in a stored text too.
  data.set('ptSays', 'Got {{ptBread}}');
  for (const when of ['ptBread = "Bread"', '$contains(ptSays, "Got Bread")', `'{{ptSays}}' = "Got Bread"`])
    assert.equal(fillWildcards(`is {{(${when} ? "not" : "never")}} visible`).text, 'is not visible', when);
});

test('a string form filled with nothing is the empty string; a missing one is noted apart', () => {
  const notes: string[] = [];
  onTemplateNote((n) => notes.push(`${n.kind}: ${n.message}`));
  assert.equal(lazyValue('"{{x}}"', { values: { x: '' } }).get().value, '');
  assert.ok(notes.some((n) => n.startsWith('empty:')));
  assert.equal(lazyValue('"{{pbNoSuchThing}}"').get().value, '');
  assert.ok(notes.some((n) => n.startsWith('unresolved:')));
});

test('a lazy value resolves only when asked, again each time', () => {
  let n = 0;
  registerName('pbLazyForm', () => ++n);
  const lv = lazyValue('{{pbLazyForm}}');
  assert.equal(n, 0);
  assert.equal(lv.get().value, 1);
  assert.equal(lv.get().value, 2);
});

test('raw, mask and key as value types', () => {
  assert.equal(convertDataType('{{x}}', 'raw'), '[~raw: {{x}}~]');
  const m = String(convertDataType('pw-1234', 'mask'));
  assert.match(m, /^\[~mask: pbm-/);
  assert.equal(forUse(m), 'pw-1234');
  const k = convertDataType('order', 'key');
  assert.ok(isKey(k));
  assert.equal(String(k), 'order');
  assert.equal(resolve('{{k}} done', { values: { k } }), 'order done');
  assert.throws(() => asKey('a.b'), /not a key/);
  assert.ok(new KeyName('order') instanceof KeyName);
});

test('a kept element gives its value, as the reader of an element kept it', () => {
  const el = new NamedElement({
    type: 'Price Cell',
    description: 'the Price Cell',
    key: { where: {} },
    value: 1200,
    parts: { text: () => 'Price $1,200' },
  });
  assert.equal(el.value, 1200);
  assert.equal(resolve('{{p}}', { values: { p: el } }), 1200);
  assert.equal(resolve('{{p.text}}', { values: { p: el } }), 'Price $1,200');
  assert.equal(resolve('{{p.live}}', { values: { p: el } }), 1200, 'the same element, so the same value');
  // A value type converts outside the braces, reading its value.
  assert.equal(convertDataType(el, 'raw'), '[~raw: 1200~]');
});
