import assert from 'node:assert/strict';
import { test } from 'node:test';
import { convert } from '../lexicon/index.ts';
import { addSecret, forUse, MASK, maskText, maskValue, onSecret, resolve } from '../template/index.ts';
import './convert.ts';

const r = (t: string, values: Record<string, unknown> = {}) => resolve(t, { values });

test('XML and YAML to data and back, and a deep merge', () => {
  const xml = '<order id="7"><item>Pen</item><item>Ink</item><note>a &amp; b</note></order>';
  const d = r('{{$xmlToData(x)}}', { x: xml }) as Record<string, Record<string, unknown>>;
  assert.deepEqual(d, { order: { '@id': '7', item: ['Pen', 'Ink'], note: 'a & b' } });
  assert.equal(
    r('{{$dataToXml(d)}}', { d }),
    '<order id="7"><item>Pen</item><item>Ink</item><note>a &amp; b</note></order>',
  );
  assert.equal(r('{{$dataToXml(v, "price")}}', { v: 12 }), '<price>12</price>');
  assert.deepEqual(r('{{$yamlToData("a: 1\\nb: [x, y]")}}'), { a: 1, b: ['x', 'y'] });
  assert.equal(r('{{$dataToYaml(v)}}', { v: { a: 1 } }), 'a: 1\n');
  assert.deepEqual(r('{{$deepMerge(a, b)}}', { a: { x: { y: 1, l: [1] } }, b: { x: { z: 2, l: [2] } } }), {
    x: { y: 1, l: [1, 2], z: 2 },
  });
});

test('what a secret is read as is a secret: a number, a time, the texts and numbers of a structure', () => {
  // Masked in the text a step holds, and filled in before it is read.
  addSecret('8,416,029.5');
  assert.equal(convert('8,416,029.5', 'number'), 8416029.5);
  assert.equal(maskText('it is 8416029.5'), `it is ${MASK}`);
  assert.deepEqual(maskValue({ n: 8416029.5, other: 12 }), { n: MASK, other: 12 });
  const wait = convert(resolve('{{$mask("4 hours 17 minutes")}}'), 'duration');
  assert.equal(maskText(`${wait}`), MASK);
  assert.equal((wait as { plain?: number }).plain, 15_420_000);
  assert.equal(maskText('15420000'), MASK);
  // The number is read on as what it is: a secret.
  assert.equal(String(convert(15_420_000, 'money')), '$15420000.00');
  assert.equal(maskText('$15420000.00 due'), `${MASK} due`);
  // One among other words: what does not show it as it is written is one as a whole.
  addSecret('6,111,222.5');
  assert.equal(String(convert('6,111,222.5 USD', 'code-amount')), 'USD 6111222.50');
  assert.equal(maskText('owes USD 6111222.50'), `owes ${MASK}`);
  // A part of it, read by its name.
  addSecret('ada@numbat-post.test');
  const mail = convert('ada@numbat-post.test', 'email');
  assert.equal(r('{{m.domain}}', { m: mail }), 'numbat-post.test');
  assert.equal(maskText('at numbat-post.test'), `at ${MASK}`);
  // A masked one is a name too.
  const key = convert(convert('grand quokka total', 'mask'), 'key');
  assert.equal(String(key), 'grand quokka total');
  assert.equal(maskText(`set ${key}`), `set ${MASK}`);
  // A structure's texts and numbers, not its keys and what is true or false.
  const reply = '{"token": "tkn-Quokka", "live": true, "of": [{"pin": 6273014}]}';
  assert.deepEqual(convert(resolve(`{{$mask(x)}}`, { values: { x: reply } }), 'json'), JSON.parse(reply));
  assert.equal(maskText('token tkn-Quokka, live true, 6273014'), `token ${MASK}, live true, ${MASK}`);
  // Only a part of the text is a secret: the rest of the structure stays.
  addSecret('pw-Quokka');
  convert('{"who": "Ada-Lee", "pw": "pw-Quokka"}', 'json');
  assert.equal(maskText('Ada-Lee has pw-Quokka'), `Ada-Lee has ${MASK}`);
  // The functions of an expression read as the types do.
  addSecret('5 hours 23 minutes');
  assert.equal(r('{{$duration(x).plain}}', { x: '5 hours 23 minutes' }), 19_380_000);
  addSecret('9527031.50');
  assert.equal(r('{{$number(x)}}', { x: '9527031.50' }), 9527031.5);
  addSecret('pin: ykn-Quokka');
  assert.deepEqual(r('{{$yamlToData(x)}}', { x: 'pin: ykn-Quokka' }), { pin: 'ykn-Quokka' });
  assert.equal(maskText('19380000, 9527031.5, ykn-Quokka'), `${MASK}, ${MASK}, ${MASK}`);
  // A tagged text gives a tagged text, and a number that is masked all the same.
  const sealed = convert('Wombat-7', 'mask');
  assert.match(String(convert(sealed, 'lowercase')), /^\[~mask: pbm-/);
  assert.equal(forUse(convert(sealed, 'lowercase')), 'wombat-7');
  assert.equal(convert(convert('7305918.5', 'mask'), 'number'), 7305918.5);
  assert.deepEqual(maskValue([7305918.5]), [MASK]);
});

test('a masked reply of a thousand rows is told of at once, and its numbers are read once', () => {
  const told: number[] = [];
  onSecret((values) => {
    told.push(values.length);
  });
  const reply = JSON.stringify(
    Array.from({ length: 1000 }, (_, i) => ({ id: 710_000 + i, name: `Numbat ${i}`, sum: 2000.25 + i })),
  );
  const rows = convert(resolve('{{$mask(x)}}', { values: { x: reply } }), 'json') as unknown[];
  assert.equal(rows.length, 1000);
  // The reply itself, then every value of its rows together: not one by one.
  assert.ok(told.length <= 3, `told ${told.length} times`);
  assert.ok(told.reduce((a, b) => a + b, 0) >= 3000, String(told));
  assert.equal(maskText('Numbat 999 owes 2999.25'), `${MASK} owes ${MASK}`);
  const start = performance.now();
  for (let i = 0; i < 2000; i++) assert.deepEqual(maskValue([710_500, i]), [MASK, i]);
  assert.ok(performance.now() - start < 1000, `${Math.round(performance.now() - start)} ms`);
});
