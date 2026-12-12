// Batch 17 (G166): the four template forms; batch 16 and 21 value types (raw, mask, key); the save
// check never resolving.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { defaultValueFor, NamedElement, registerDefaultValue } from '../data/index.ts';
import {
  asKey,
  checkTemplate,
  convertDataType,
  fillTemplateForms,
  fillWildcards,
  forUse,
  isKey,
  KeyName,
  lazyValue,
  onTemplateNote,
  registerName,
  registerSlotCategory,
  resolve,
  templateForms,
} from './index.ts';

const refs = (s: string) =>
  templateForms(s)
    .filter((p) => p.kind === 'ref')
    .map((p) => (p.kind === 'ref' ? [p.form, p.raw, p.category ?? ''] : []));

test('the four forms are told apart by where the reference sits', () => {
  assert.deepEqual(refs(`click {{x}} then "{{y}}" and '{{z}}' or 'Element Type: {{t}}'`), [
    ['bare', 'x', ''],
    ['string', 'y', ''],
    ['slot', 'z', ''],
    ['declared', 't', 'Element Type'],
  ]);
  // Inside a longer double-quoted string, a reference is of the string form; apostrophes are text.
  assert.deepEqual(refs(`don't type "Hi {{name}}!" now`), [['string', 'name', '']]);
  const parts = templateForms(`a '{{z}}' number`);
  assert.deepEqual(parts.at(-1), { kind: 'text', text: ' number' });
});

test('templateForms only parses: nothing resolves (save checks and previews)', () => {
  let n = 0;
  registerName('pbFormsProbe', () => ++n);
  templateForms(`{{pbFormsProbe}} "{{pbFormsProbe}}" '{{pbFormsProbe}}'`);
  lazyValue(`'{{pbFormsProbe}}'`);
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
    fillWildcards(`enter "{{verb}}" into '{{t}}'`, { values: v }).text,
    `enter "{{verb}}" into '{{t}}'`,
  );
});

test('a string form filled with nothing is the empty string; a missing one is noted apart', () => {
  const notes: string[] = [];
  onTemplateNote((n) => notes.push(`${n.kind}: ${n.message}`));
  assert.equal(fillTemplateForms('equals "{{x}}"', { values: { x: '' } }), 'equals ""');
  assert.ok(notes.some((n) => n.startsWith('empty:')));
  assert.equal(fillTemplateForms('equals "{{pbNoSuchThing}}"'), 'equals ""');
  assert.ok(notes.some((n) => n.startsWith('unresolved:')));
});

test('slots filled with nothing stay visible placeholders; declared slots are checked', () => {
  assert.equal(fillTemplateForms(`click '{{t}}'`), `click '{{t}}'`);
  assert.equal(fillTemplateForms(`click '{{t}}'`, { values: { t: 'Save' } }), `click 'Save'`);
  assert.equal(fillTemplateForms(`'number: {{n}}'`), `'number: {{n}}'`);
  registerSlotCategory('number', (v) => typeof v === 'number' || 'not a number');
  assert.equal(fillTemplateForms(`'number: {{n}}'`, { values: { n: 5 } }), `'5'`);
  assert.throws(() => fillTemplateForms(`'number: {{n}}'`, { values: { n: 'x' } }), /not a number/);
  // A lazy value resolves only when asked, again each time.
  let n = 0;
  registerName('pbLazyForm', () => ++n);
  const lv = lazyValue(`'{{pbLazyForm}}'`);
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

test('each type has a default value; projects override it', () => {
  const snap = { text: 'Total', value: '12', checked: true };
  assert.equal(defaultValueFor('Textbox', snap), '12');
  assert.equal(defaultValueFor('Checkbox', snap), 'on');
  assert.equal(defaultValueFor('Checkbox', { ...snap, checked: false }), 'off');
  assert.equal(defaultValueFor('Label', snap), 'Total');
  assert.equal(defaultValueFor('Cell', { text: 'x' }), 'x');
  registerDefaultValue('Price Cell', (s) => Number(String(s.text).replace(/[^\d.]/g, '')));
  const el = new NamedElement({
    name: 'p',
    type: 'Price Cell',
    description: 'the Price Cell',
    key: {},
    snapshot: { text: '$1,200' },
  });
  assert.equal(el.value, 1200);
  assert.equal(resolve('{{p}}', { values: { p: el } }), 1200);
  assert.deepEqual(resolve('{{p.live}}', { values: { p: el } }), { $named: 'p', via: 'live' });
  // A value type converts outside the braces, reading the default value.
  assert.equal(convertDataType(el, 'raw'), '[~raw: 1200~]');
});
