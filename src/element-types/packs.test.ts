// The built-in profiles: their markers, counted in each frame of a page apart, any two of which switch
// one on; the setting builtInProfiles pins one on or off; and what one adds to a type leaves the type as
// it is.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseHTML } from 'linkedom';
import { categoryQuery, getCategory, setProfileTypes, typeNames, typeTags } from './categories.ts';
import { countMarkers, markup, PACKS, packsOn } from './packs.ts';

const pageOf = (body: string) =>
  parseHTML(`<html><body>${body}</body></html>`).document as unknown as Document;

test('markers are counted frame by frame, and two of one frame switch a profile on', () => {
  const [page, inner, ...none] = countMarkers(
    pageOf(`<div data-node-id="a" class="pzLayout"><span class="dataLabelForRead">Due</span><span id="pyCaseHeader">x</span></div>
      <mat-table class="mat-table"><mat-row></mat-row></mat-table><button class="btn">Go</button>
      <iframe id="f"><html><pb-body><nav class="navbar"></nav><p class="ag-">x</p></pb-body></html></iframe><iframe id="empty"></iframe>`),
  );
  assert.deepEqual(none, []);
  assert.equal(page.frame, undefined);
  assert.deepEqual(page.counts.pega, {
    'data-node-id': 1,
    'pz prefix': 1,
    'py prefix': 1,
    dataLabelForRead: 1,
  });
  assert.deepEqual(page.counts['angular-material'], { 'mat- tags': 2, 'mat- classes': 1 });
  assert.equal(inner.frame?.id, 'f');
  assert.deepEqual(inner.counts, { bootstrap: { navbar: 1 } }, 'a prefix alone is no class of the platform');
  const on = packsOn(page.counts);
  assert.deepEqual(on, ['pega', 'angular-material'], 'one Bootstrap marker in each frame is not enough');
  assert.deepEqual(packsOn(page.counts, { pega: 'off', bootstrap: 'on' }), ['angular-material', 'bootstrap']);
});

test('a marker other sites use too needs a second clue', () => {
  const on = (body: string) => packsOn(countMarkers(pageOf(body))[0].counts);
  assert.deepEqual(on('<div data-id="r1"></div><div class="ms-Grid"></div>'), []);
  assert.deepEqual(on('<div data-id="r1"></div><div data-lp-id="x"></div>'), ['dynamics']);
  assert.deepEqual(on('<b data-automation-id="x"></b>'), []);
  assert.deepEqual(on('<b data-uxi-widget-type="x"></b>'), ['workday']);
});

test('what a built-in profile gives a profile that includes it is the shipped type with every part, found by its markup too', () => {
  for (const [name, p] of Object.entries(PACKS))
    for (const type of new Set([...Object.keys(p.marks ?? {}), ...Object.keys(p.boxes ?? {})])) {
      const css = markup([p.marks?.[type], p.boxes?.[type]].filter(Boolean).join(', '));
      const shipped = getCategory(type);
      assert.ok(
        shipped && categoryQuery(shipped),
        `${name} marks "${type}", which is a type with a find rule`,
      );
      assert.ok(p.types![type].query!.endsWith(`OR (css=${css})`), `${name}: ${type}`);
    }
  const words = JSON.stringify(typeNames('in force'));
  const tags = typeTags('dropdown');
  assert.ok(tags.includes('choosable'));
  const { types } = PACKS.ant;
  setProfileTypes(Object.entries(types!).map(([name, def]) => ({ name, def, from: 'builtin:ant' })));
  try {
    assert.match(getCategory('Select')!.query!, /ant-select/, 'its other name too');
    assert.deepEqual(typeTags('dropdown'), tags, 'an option can still be chosen from it');
    assert.equal(JSON.stringify(typeNames('in force')), words, 'the words of the grammar are the same');
  } finally {
    setProfileTypes([]);
  }
});
