import assert from 'node:assert/strict';
import { test } from 'node:test';
import { nodeFp } from './fp.ts';
import { Snapshot } from './snapshot.ts';

function page(html: string): Snapshot {
  return new Snapshot({ v: 1, kind: 'browser', viewport: { width: 800, height: 600 }, html });
}

const html =
  '<main><button data-testid="save" data-pb-box="10,10,40,20">Save</button><button data-pb-box="60,10,40,20">Save</button></main>';

test('a fingerprint is stable across a re-snap and changes when the name does', () => {
  const a = page(html);
  const b = page(html);
  const save = (s: Snapshot) => s.nodes.find((n) => n.el.getAttribute('data-testid') === 'save')!;
  assert.equal(nodeFp(a, save(a)), nodeFp(b, save(b)));
  const renamed = page(html.replace('>Save</button>', '>Store</button>'));
  assert.notEqual(nodeFp(a, save(a)), nodeFp(renamed, save(renamed)));
});

test('the same role and name in a different place, or with a test id, is a different fingerprint', () => {
  const s = page(html);
  const [one, two] = s.nodes.filter((n) => n.role === 'button');
  assert.notEqual(nodeFp(s, one!), nodeFp(s, two!));
});

test('text nodes with different words under the same tags have different fingerprints (G-8)', async () => {
  const { Snapshot } = await import('./index.ts');
  const { nodeFp } = await import('./fp.ts');
  const snap = new Snapshot({
    v: 1,
    kind: 'browser',
    viewport: { width: 800, height: 600 },
    html: '<label data-pb-box="0,0,50,20">Name</label><label data-pb-box="0,30,50,20">Color</label><label data-pb-box="0,60,50,20">Gift wrap</label>',
  });
  const texts = snap.nodes.filter((n) => !n.name && n.text.trim());
  const fps = new Set(texts.map((n) => nodeFp(snap, n)));
  assert.ok(texts.length >= 2, JSON.stringify(snap.nodes.map((n) => [n.role, n.name, n.text])));
  assert.equal(fps.size, texts.length);
});
