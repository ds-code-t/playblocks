// The interactive state: something a person acts on, or what sits inside one, that can be acted on
// now; per element, not per type.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { query, Snapshot } from './index.ts';
import { stateOk } from './query.ts';
// A description in words is read by the project's grammar, which the steps module hands in.
import '../steps/index.ts';

const page = new Snapshot({
  v: 1,
  kind: 'browser',
  viewport: { width: 800, height: 600 },
  html: `<main>
    <button>Pay</button>
    <button disabled>Refund</button>
    <a href="/home"><img alt="Logo" src="l.png"></a>
    <img alt="Banner" src="b.png">
    <label>Note</label>
    <div inert><button>Behind</button></div>
  </main>`,
});
const names = (q: string) => query(page, q).map((h) => page.node(h.ref).name);

test('interactive: a control or what sits inside one, acted on now; a label or a plain image is not', () => {
  assert.deepEqual(names('the interactive Buttons'), ['Pay']);
  assert.deepEqual(names('the interactive Images'), ['Logo']);
  // Both ways: the ones that are not.
  const not = (q: string) =>
    query(page, q)
      .map((h) => page.node(h.ref))
      .filter((n) => !stateOk(n, 'interactive', undefined, page))
      .map((n) => n.name || n.text)
      .sort();
  assert.deepEqual(not('the Buttons'), ['Behind', 'Refund']);
  assert.deepEqual(not('the Images'), ['Banner']);
  assert.ok(!stateOk(page.node(query(page, 'the "Note" Label')[0].ref), 'interactive', undefined, page));
});
