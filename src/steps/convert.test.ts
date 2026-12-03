import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resolve } from '../template/index.ts';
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
