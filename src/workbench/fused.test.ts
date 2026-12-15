// G219: in the blocks a fused definition is not a block of its own. site/fused.js stacks `:>` lines
// onto the next step (a thick top) and `<:` lines onto the step before (a thick bottom), from the
// grammar's plan (its `define`), and writes them back as their own lines in place, byte for byte.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { parseSentence } from '../steps/index.ts';
import { emitSpec, parseSpec } from './spec.ts';

type M = { kind: string; sentence?: string; phrase?: unknown; body?: M[]; fusedTop?: M[]; fusedBottom?: M[] };
type Api = {
  dirOf(m: M): string | undefined;
  fold(l: M[]): M[];
  unfold(m: M, t?: M[], b?: M[]): M[];
  rows(t?: M[], b?: M[]): { where: string; name: string; sentence: string }[];
};
const ctx = { window: {} as { pbFused?: Api } };
runInNewContext(readFileSync(join(import.meta.dirname, 'site', 'fused.js'), 'utf8'), {
  ...ctx,
  globalThis: ctx.window,
});
const F = ctx.window.pbFused!;

const SRC = `import { pb, test } from 'playblocks';

test('fused', async () => {
  await pb('"x" is the Row with a "red" Cell :>');
  await pb(  '"y" is "5" :>');
  await pb('click {{x}}', async () => {
    await pb('<: "z" is {{y}}');
  });
  await pb('<: "total" is {{price}}');
  await pb('ensure the "Save" Button is visible');
});
`;

/** The steps annotated as the Workbench does (the plan from the grammar). */
function annotate(list: M[]): void {
  for (const b of list) {
    if (b.kind === 'step' && b.sentence) b.phrase = { actions: parseSentence(b.sentence).actions };
    if (b.body) annotate(b.body);
  }
}
/** Open (fold) and save (unfold) every list, as blocks.js load and save do. */
function roundTrip(list: M[]): M[] {
  return F.fold(list).flatMap((m) => {
    const back = { ...m, ...(m.body ? { body: roundTrip(m.body) } : {}) };
    delete back.fusedTop;
    delete back.fusedBottom;
    return F.unfold(back, m.fusedTop, m.fusedBottom);
  });
}

test('fused lines join their step: :> as a thick top, <: as a thick bottom', () => {
  const model = parseSpec(SRC);
  const body = (model.blocks.find((b) => b.kind === 'test') as unknown as M).body!;
  annotate(body);
  const folded = F.fold(body);
  assert.deepEqual(
    [...folded.map((m) => m.sentence)],
    ['click {{x}}', 'ensure the "Save" Button is visible'],
  );
  assert.deepEqual(
    [...F.rows(folded[0].fusedTop, folded[0].fusedBottom).map((r) => `${r.where} ${r.name}`)],
    ['top x', 'top y', 'bottom total'],
  );
  // A nested `<:` alone in its list has no step before it: it stays a block.
  assert.deepEqual([...F.fold(folded[0].body!).map((m) => m.sentence)], ['<: "z" is {{y}}']);
});

test('the spec saves byte for byte through open and save', () => {
  const model = parseSpec(SRC);
  for (const b of model.blocks as unknown as M[]) if (b.body) annotate(b.body);
  const blocks = (model.blocks as unknown as M[]).map((b) =>
    b.body ? { ...b, body: roundTrip(b.body) } : b,
  );
  assert.equal(emitSpec({ ...model, blocks: blocks as unknown as typeof model.blocks }), SRC);
});

test('a step line is fused only by its plan, never by its text', () => {
  assert.equal(F.dirOf({ kind: 'step', sentence: '"x" is "1" :>' }), undefined);
  assert.equal(
    F.dirOf({ kind: 'step', phrase: { actions: parseSentence('<: "x" is "1"').actions } }),
    'prev',
  );
});
