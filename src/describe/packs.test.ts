// Platform packs (batch 5, G112): markers counted once per page, any two switch a pack on, the
// setting platformPacks pins one on or off, and a pack's types sit above the project's default
// profile and the built-ins (batch 10).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseHTML } from 'linkedom';
import {
  getCategory,
  packsInForce,
  registerCategory,
  setPackTypes,
  slotOf,
  unregisterCategory,
} from './categories.ts';
import { countMarkers, PACKS, packsOn } from './packs.ts';

test('platform packs: markers, pins, and where their types sit', () => {
  const { document } = parseHTML(
    `<html><body><div data-node-id="a" class="pzLayout"><span class="dataLabelForRead">Due</span><span id="pyCaseHeader">x</span></div><mat-table class="mat-table"><mat-row></mat-row></mat-table><button class="btn">Go</button></body></html>`,
  );
  const counts = countMarkers(document as unknown as Document, PACKS);
  assert.equal(counts.pega['data-node-id'], 1);
  assert.ok(counts.pega['pz prefix'] && counts.pega['py prefix']);
  assert.ok(counts['angular-material']['mat- tags']);
  const on = packsOn(counts);
  assert.ok(on.includes('pega') && on.includes('angular-material'));
  assert.ok(!on.includes('bootstrap'), 'one Bootstrap marker is not enough');
  assert.deepEqual(
    packsOn(counts, { pega: 'off', bootstrap: 'on' }).filter((k) => k === 'pega' || k === 'bootstrap'),
    ['bootstrap'],
  );
  setPackTypes(on.map((k) => ({ pack: k, types: PACKS[k].types ?? {} })));
  try {
    assert.ok(packsInForce().includes('angular-material'));
    assert.match(getCategory('Cell')!.query!, /mat-cell/, 'the pack builds on the built-in Cell');
    assert.equal(getCategory('Cell')!.pack, 'angular-material');
    registerCategory('Cell', { roles: ['cell'], states: { selected: '.is-picked' } });
    // Batch 10 (G140): a loaded profile's type beats the project's default profile's; an empty slot
    // falls through to the project's.
    assert.match(getCategory('Cell')!.query!, /mat-cell/, "the loaded profile's definition wins");
    assert.equal(slotOf('Cell', 'states', 'selected')?.value, '.is-picked');
  } finally {
    unregisterCategory('Cell');
    setPackTypes([]);
  }
  assert.deepEqual(getCategory('Cell')!.roles, ['cell', 'gridcell']);
});
