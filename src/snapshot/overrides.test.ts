import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { applyOverrides, outline, queryOne, Snapshot, type SnapshotFile } from './index.ts';
// A description in words is read by the project's grammar, which the steps module hands in.
import '../steps/index.ts';

test('overrides correct a bad tree and add what it lacks, marked as overrides (C12)', () => {
  const file: SnapshotFile = {
    v: 1,
    kind: 'desktop',
    viewport: { width: 400, height: 300 },
    meta: { title: 'Legacy App' },
    html: `<pb-window aria-label="Legacy App" data-pb-id="n0" data-pb-box="0,0,400,300">
      <pb-pane data-pb-id="n1" automationid="105" data-pb-box="10,10,80,30" data-pb-hit="5"></pb-pane>
      <pb-pane data-pb-id="n2" data-pb-box="0,100,400,200"></pb-pane>
    </pb-window>`,
  };
  const out = applyOverrides(file, [
    { where: 'Legacy', find: 'css=[automationid="105"]', role: 'button', name: 'Save' },
    { where: 'Legacy', at: [20, 120, 80, 30], role: 'button', name: 'Cancel' },
    { where: 'Other app', find: 'css=pb-pane', name: 'never' },
  ]);
  const snap = new Snapshot(out);
  const save = snap.node(queryOne(snap, 'the "Save" Button').ref);
  assert.deepEqual(save.from, { role: 'override', name: 'override' });
  const cancel = snap.node(queryOne(snap, 'the "Cancel" Button').ref);
  assert.equal(cancel.src, 'override');
  // A layer on top: the stored facts stay exactly as the sources gave them.
  assert.equal(out.html, file.html);
  assert.equal(out.layer?.overrides?.length, 2);
  assert.doesNotMatch(snap.doc.documentElement.outerHTML, /never/);
  assert.match(outline(snap, { mode: 'full' }), /"Cancel" @override/);
  assert.match(outline(snap, { mode: 'full' }), /"Save" @role=override,name=override/);
  assert.equal(applyOverrides(file, []), file, 'nothing to apply: the same file');
});

test('an override names the real Character Map combo box by its label (C12 on a real dump)', async () => {
  const { uiaToMarkup } = await import('../driver-windows/index.ts');
  const raw = JSON.parse(
    readFileSync(join(import.meta.dirname, 'corpus', 'desktop-charmap.uia.json'), 'utf8'),
  );
  const c = uiaToMarkup(raw.states[0]);
  const file: SnapshotFile = {
    v: 1,
    kind: 'desktop',
    viewport: c.viewport,
    html: c.html,
    meta: { title: 'Character Map' },
  };
  const out = applyOverrides(file, [{ find: 'css=[automationid="108"]', role: 'grid', name: 'Characters' }]);
  const snap = new Snapshot(out);
  assert.equal(
    snap.node(queryOne(snap, 'the "Characters" Grid', { mode: 'full' }).ref).from?.role,
    'override',
  );
});
