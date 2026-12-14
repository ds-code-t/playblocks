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
