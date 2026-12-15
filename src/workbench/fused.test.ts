// In the blocks a given line is not a block of its own. site/fused.js stacks given lines onto the
// next step (a thick top), from the grammar's plan (its `define`), and writes them back as their own
// lines just above it, byte for byte.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { parseSentence } from '../steps/index.ts';
import { emitSpec, parseSpec } from './spec.ts';

type M = { kind: string; sentence?: string; phrase?: unknown; body?: M[]; fusedTop?: M[] };
type Api = {
  isGiven(m: M): boolean;
  fold(l: M[]): M[];
  unfold(m: M, t?: M[]): M[];
  rows(t?: M[]): { where: string; name: string; sentence: string }[];
};
const ctx = { window: {} as { pbFused?: Api } };
runInNewContext(readFileSync(join(import.meta.dirname, 'site', 'fused.js'), 'utf8'), {
  ...ctx,
  globalThis: ctx.window,
});
const F = ctx.window.pbFused!;

const SRC = `import { pb, test } from 'playblocks';

test('given', async () => {
  await pb('given "x" is the Row with a "red" Cell');
  await pb(  'given "y" is "5"');
  await pb('click {{x}}', async () => {
    await pb('given "z" is {{y}}');
  });
  await pb('given "total" is {{price}}');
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
    return F.unfold(back, m.fusedTop);
  });
}

test('given lines stack above their step and fuse to it as a thick top', () => {
  const model = parseSpec(SRC);
  const body = (model.blocks.find((b) => b.kind === 'test') as unknown as M).body!;
  annotate(body);
  const folded = F.fold(body);
  assert.deepEqual(
    [...folded.map((m) => m.sentence)],
    ['click {{x}}', 'ensure the "Save" Button is visible'],
  );
  assert.deepEqual([...F.rows(folded[0].fusedTop).map((r) => `${r.where} ${r.name}`)], ['top x', 'top y']);
  assert.deepEqual([...F.rows(folded[1].fusedTop).map((r) => `${r.where} ${r.name}`)], ['top total']);
  // A nested given line with no step after it in its list stays a block.
  assert.deepEqual([...F.fold(folded[0].body!).map((m) => m.sentence)], ['given "z" is {{y}}']);
});

test('the spec saves byte for byte through open and save', () => {
  const model = parseSpec(SRC);
  for (const b of model.blocks as unknown as M[]) if (b.body) annotate(b.body);
  const blocks = (model.blocks as unknown as M[]).map((b) =>
    b.body ? { ...b, body: roundTrip(b.body) } : b,
  );
  assert.equal(emitSpec({ ...model, blocks: blocks as unknown as typeof model.blocks }), SRC);
});

test('a step line is a given line only by its plan, never by its text', () => {
  assert.equal(F.isGiven({ kind: 'step', sentence: 'given "x" is "1"' }), false);
  assert.equal(
    F.isGiven({ kind: 'step', phrase: { actions: parseSentence('given "x" is "1"').actions } }),
    true,
  );
});
