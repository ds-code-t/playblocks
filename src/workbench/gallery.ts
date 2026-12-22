// The examples gallery, made from the grammar's own examples: for each block that draws a part of a
// step's reading, the sentence forms of the grammar in force whose example the grammar cuts so that
// the block draws a part of it, in the grammar's order, a handful each. Nothing here is written by
// hand: a form, its example and what it is are its template's own (`phrases`), how a line is cut is
// the grammar's (`readPieces`), and which block draws which part is the block catalog's (`draws`).
import { phraseForms, readPieces, stepEngine } from '../steps/index.ts';
import type { Draws } from './structures.ts';
import { blockCatalog } from './tables.ts';

/** How many examples a block shows. */
const HANDFUL = 6;

/** One example: a sentence form, the blocks it is an example of, its line and what it is. */
interface Example {
  /** Its template. */
  id: string;
  blocks: string[];
  title: string;
  about: string;
  lines: string[];
}

type Cut = Extract<ReturnType<typeof readPieces>, { ok: true }>['pieces'];
type Piece = Cut['phrases'][number]['pieces'][number];

/** Whether a piece holds a piece of this kind, the parts clipped onto a thing included. */
function holds(p: Piece, t: 'query' | 'value'): boolean {
  if (p.t === t) return true;
  return p.t === 'query' && p.q.filters.some((f) => holds(f.obj as Piece, t));
}

/** Whether the block draws a part of the cut line. */
function draws(d: Draws, cut: Cut): boolean {
  if ('line' in d) return true;
  if ('phrase' in d) return cut.phrases.some((p) => p.kind === d.phrase);
  return cut.phrases.some((p) => p.pieces.some((x) => holds(x, d.piece)));
}

/** The gallery of the grammar in force at `cwd`: each block's handful, in the grammar's order of forms. */
export function gallery(cwd: string): Example[] {
  const engine = stepEngine(cwd);
  const drawers = blockCatalog(cwd).blocks.filter((b) => b.draws && !b.off);
  const forms = phraseForms(cwd).flatMap((f) => {
    const r = readPieces(engine, f.example);
    if (!r.ok) return [];
    return [{ form: f, by: drawers.filter((b) => draws(b.draws!, r.pieces)).map((b) => b.type) }];
  });
  const of = new Map<string, string[]>();
  for (const b of drawers)
    for (const f of forms.filter((x) => x.by.includes(b.type)).slice(0, HANDFUL))
      of.set(f.form.template, [...(of.get(f.form.template) ?? []), b.type]);
  return forms
    .filter((f) => of.has(f.form.template))
    .map((f) => ({
      id: f.form.template,
      blocks: of.get(f.form.template)!,
      title: f.form.example,
      about: f.form.about,
      lines: [f.form.example],
    }));
}
