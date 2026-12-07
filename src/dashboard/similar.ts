// "Have we seen a screen like this before?" (Dan, 2026-12-06 17:50 to 18:08, batch 3, G83 and G84):
// the dashboard's index keeps every step picture's perceptual hash and colour fingerprint and each
// page's style fingerprint, across the history. Agents ask in one call and get plain words back; the
// hashes themselves are never printed. Coarse on purpose: it finds similar screens and the same app
// or theme, and never replaces the step-by-step change score.
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { reply, resultsDir } from '../record-tools/index.ts';
import { hamming, paletteCloseness } from '../records/index.ts';
import { defineOp, PbError } from '../registry/index.ts';
import { updateIndex } from './indexer.ts';

/** How far apart two perceptual hashes may be (of 64 bits) and still look alike. */
export const LOOKS_ALIKE = 10;
/** How close two colour fingerprints must be to count as the same colours (app or theme). */
export const SAME_COLOURS = 0.8;

interface PicRow {
  run: string;
  st: number | null;
  at: number | null;
  img: string | null;
  ph: string;
  pal: string | null;
  test_id: string;
  title: string;
  started_at: string;
  status: string;
}

const ptr = (r: { test_id: string }) => `r${r.test_id.slice(0, 4)}`;

/** The pictures like a given one: alike by hash, and by colours only. */
export function likePictures(all: PicRow[], target: PicRow): { alike: PicRow[]; colours: PicRow[] } {
  const alike: PicRow[] = [];
  const colours: PicRow[] = [];
  for (const p of all) {
    if (p.run === target.run && p.st === target.st) continue;
    if (hamming(p.ph, target.ph) <= LOOKS_ALIKE) alike.push(p);
    else if (p.pal && target.pal && paletteCloseness(p.pal, target.pal) >= SAME_COLOURS) colours.push(p);
  }
  return { alike, colours };
}

function where(p: PicRow): string {
  return `${ptr(p)} step ${p.st ?? '?'} (${p.title}, ${p.started_at.slice(0, 10)}, ${p.status})`;
}

export const similarOp = defineOp({
  name: 'shots.similar',
  summary:
    'Has a screen like this been seen before? A step picture (img:<id>, or a run with --step) against every picture in the history: where it looked alike, where only its colours (app or theme) match, and the page style',
  tags: { input: ['control'], view: ['full'], on: ['cli', 'mcp', 'gui'], effect: 'read' },
  params: {
    ref: { type: 'string', required: true, pos: 0, desc: 'img:<id>, or a run (r1a2b) with --step' },
    step: { type: 'number' },
    index: {
      type: 'string',
      desc: "another dashboard's index.db (a shared one, downloaded); default the local one",
    },
    max: { type: 'number', default: 8 },
    tok: { type: 'number', default: 600 },
  },
  async run(i: { ref: string; step?: number; index?: string; max: number; tok: number }, ctx) {
    const file = i.index ? resolve(ctx.cwd, i.index) : join(ctx.cwd, '.playblocks', 'dashboard', 'index.db');
    if (!i.index) await updateIndex(resultsDir(ctx.cwd), file);
    if (!existsSync(file)) throw new PbError('E_NOT_FOUND', `no dashboard index at ${file}`);
    const { DatabaseSync } = await import('node:sqlite');
    const db = new DatabaseSync(file, { readOnly: true });
    try {
      const all = db
        .prepare(
          'SELECT p.run, p.st, p.at, p.img, p.ph, p.pal, r.test_id, r.title, r.started_at, r.status FROM pictures p JOIN runs r ON r.id = p.run ORDER BY r.started_at DESC',
        )
        .all() as unknown as PicRow[];
      const img = i.ref.replace(/^img:/, '');
      const target = i.ref.startsWith('img:')
        ? all.find((p) => p.img === img)
        : all.find((p) => ptr(p) === i.ref.split('.')[0] && (i.step === undefined || p.st === i.step));
      if (!target)
        return reply(
          [`no step picture ${i.ref}${i.step ? ` step ${i.step}` : ''} in the index`],
          i.tok,
          'shots.timeline <run>',
        );
      const { alike, colours } = likePictures(all, target);
      const runs = new Set(alike.map((p) => p.run)).size;
      const lines = [
        `${where(target)}: a screen like it in ${alike.length} other picture${alike.length === 1 ? '' : 's'} of ${runs} run${runs === 1 ? '' : 's'}`,
        ...alike.slice(0, i.max).map((p) => `  looks alike: ${where(p)}${p.img ? ` img:${p.img}` : ''}`),
        colours.length
          ? `only the colours match (the same app or theme, another screen) in ${colours.length}: ${colours
              .slice(0, 4)
              .map(where)
              .join('; ')}`
          : 'no other screen with the same colours',
      ];
      const style = db
        .prepare(
          'SELECT s.fp, r.test_id, r.title, r.started_at, r.status FROM styles s JOIN runs r ON r.id = s.run',
        )
        .all() as { fp: string; test_id: string; title: string; started_at: string; status: string }[];
      const mine = (
        db.prepare('SELECT fp FROM styles WHERE run = ?').get(target.run) as { fp: string } | undefined
      )?.fp;
      if (mine) {
        const same = style.filter((s) => s.fp === mine).length - 1;
        lines.push(
          `page style: the same in ${same} other run${same === 1 ? '' : 's'}, different in ${style.length - same - 1}`,
        );
      }
      return reply(lines, i.tok, alike[0]?.img ? `shots.get img:${alike[0].img}` : undefined);
    } finally {
      db.close();
    }
  },
});
