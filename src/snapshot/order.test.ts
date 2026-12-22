import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { parseHTML } from 'linkedom';
import { pageOrder } from './order.ts';

test('the page order of two elements goes by the tree, whatever their depth', () => {
  const { document } = parseHTML(
    '<html><body><div><p><b id="deep">1</b></p></div><i id="flat">2</i><div id="row"><b id="in">3</b></div></body></html>',
  );
  const all = [...document.querySelectorAll('body *')] as unknown as Element[];
  for (const [i, a] of all.entries())
    for (const [j, b] of all.entries())
      assert.equal(Math.sign(pageOrder(a, b)), Math.sign(i - j), `${a.outerHTML} and ${b.outerHTML}`);
  const other = parseHTML('<html><body><p>4</p></body></html>').document.querySelector('p');
  assert.equal(pageOrder(all[0], other as unknown as Element), 0);
});

test('nothing asks the stored page for the order of two elements but by the tree', () => {
  const src = resolve(import.meta.dirname, '..');
  const asks = (readdirSync(src, { recursive: true }) as string[]).filter(
    (f) =>
      f.endsWith('.ts') &&
      !/\.(test|e2e)\.ts$/.test(f) &&
      /\.compareDocumentPosition\(/.test(readFileSync(join(src, f), 'utf8')),
  );
  assert.deepEqual(asks, []);
});
