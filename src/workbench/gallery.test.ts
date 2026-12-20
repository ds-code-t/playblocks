// The examples gallery is made from the grammar's own sentence forms (part of `npm run check`).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { phraseForms } from '../steps/index.ts';
import { gallery } from './gallery.ts';
import { blockCatalog } from './tables.ts';

test("every block that draws a part of a step's reading has a handful of the grammar's sentence forms as examples", () => {
  const cwd = process.cwd();
  const forms = new Map(phraseForms(cwd).map((f) => [f.template, f]));
  const all = gallery(cwd);
  const drawers = blockCatalog().blocks.filter((b) => b.draws);
  assert.ok(drawers.length >= 8);
  for (const b of drawers) {
    const mine = all.filter((e) => e.blocks.includes(b.type));
    assert.ok(mine.length >= 1 && mine.length <= 6, `${b.type}: ${mine.length}`);
  }
  for (const e of all) {
    // An example is a form's own: its line, what it is, under its template's name.
    const f = forms.get(e.id)!;
    assert.deepEqual([e.lines, e.title, e.about], [[f.example], f.example, f.about]);
    for (const t of e.blocks)
      assert.ok(
        drawers.some((b) => b.type === t),
        t,
      );
  }
  // The grammar cuts the line so that the block draws a part of it.
  for (const e of all.filter((x) => x.blocks.includes('sb_else'))) assert.match(e.lines[0], /\belse\b/);
  for (const e of all.filter((x) => x.blocks.includes('sb_if'))) assert.match(e.lines[0], /^if\b|, if\b/);
  for (const e of all.filter((x) => x.blocks.includes('sb_within'))) assert.match(e.lines[0], /\bin the\b/);
});
