// "Have we seen a screen like this before?":
// the dashboard's index keeps every step picture's perceptual hash and colour fingerprint and each
// page's style fingerprint, across the history. Agents ask in one call and get plain words back; the
// hashes themselves are never printed. Coarse on purpose: it finds similar screens and the same app
// or theme, and never replaces the step-by-step change score.
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { reply } from '../record-tools/index.ts';
import {
  cropPic,
  decodePicture,
  hamming,
  paletteCloseness,
  shotFile,
  listLaunches,
  resultsDir,
  pointersOf,
} from '../records/index.ts';
import { defineOp, PbError } from '../registry/index.ts';
import { matchesInImage } from '../search-core/index.ts';
import { updateIndex } from './indexer.ts';

/** How far apart two perceptual hashes may be (of 64 bits) and still look alike. */
const LOOKS_ALIKE = 10;
/** How close two colour fingerprints must be to count as the same colours (app or theme). */
const SAME_COLOURS = 0.8;

interface PicRow {
  run: string;
  st: number | null;
  at: number | null;
  img: string | null;
  ph: string;
  pal: string | null;
  title: string;
  started_at: string;
  status: string;
}

/** The pictures like a given one: alike by hash, and by colours only. */
function likePictures(all: PicRow[], target: PicRow): { alike: PicRow[]; colours: PicRow[] } {
  const alike: PicRow[] = [];
  const colours: PicRow[] = [];
  for (const p of all) {
    if (p.run === target.run && p.st === target.st) continue;
    if (hamming(p.ph, target.ph) <= LOOKS_ALIKE) alike.push(p);
    else if (p.pal && target.pal && paletteCloseness(p.pal, target.pal) >= SAME_COLOURS) colours.push(p);
  }
  return { alike, colours };
}

function where(p: PicRow, names: Map<string, string>): string {
  return `${names.get(p.run) ?? p.run} step ${p.st ?? '?'} (${p.title}, ${p.started_at.slice(0, 10)}, ${p.status})`;
}

function pictureFile(cwd: string, ref: string): string {
  if (existsSync(resolve(cwd, ref))) return resolve(cwd, ref);
  const id = ref.replace(/^img:/, '').split('@')[0] ?? ref;
  const results = resultsDir(cwd);
  for (const l of listLaunches(results)) {
    const f = shotFile(join(results, l.id), id);
    if (f) return f;
  }
  throw new PbError('E_NOT_FOUND', `no picture ${ref}`, {
    possibleCause: 'the picture may be an img: id from a kept run, or a png path',
  });
}

export const similarOp = defineOp({
  name: 'shots.similar',
  group: 'look',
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
    against: { type: 'string', desc: 'another picture: boxes and scores only, inside --box' },
    box: { type: 'string', desc: 'x,y,w,h inside both pictures' },
    min: { type: 'number', desc: 'lowest score to keep (0 to 1)' },
    tok: { type: 'number', default: 600 },
  },
  async run(
    i: {
      ref: string;
      step?: number;
      index?: string;
      max: number;
      against?: string;
      box?: string;
      min?: number;
      tok: number;
    },
    ctx,
  ) {
    if (i.against) {
      const box = i.box ? (i.box.split(',').map(Number) as [number, number, number, number]) : undefined;
      if (box && (box.length !== 4 || box.some((n) => Number.isNaN(n))))
        throw new PbError('E_INPUT', `"${i.box}" is not x,y,w,h`, {
          possibleCause: 'the box may be four numbers separated by commas',
        });
      const a = decodePicture(readFileSync(pictureFile(ctx.cwd, i.ref)));
      const b = decodePicture(readFileSync(pictureFile(ctx.cwd, i.against)));
      const img = box ? cropPic(a, box[0], box[1], box[2], box[3]) : a;
      const tmpl = box ? cropPic(b, box[0], box[1], box[2], box[3]) : b;
      const hits = matchesInImage(img, tmpl, undefined, i.min ?? 0.5);
      const ox = box?.[0] ?? 0;
      const oy = box?.[1] ?? 0;
      const lines = hits.length
        ? hits.map(
            (h) =>
              `score ${Math.round(h.score * 1000) / 1000} at ${[h.box[0] + ox, h.box[1] + oy, h.box[2], h.box[3]].join(',')}`,
          )
        : [`no match at or above ${i.min ?? 0.5}`];
      return reply(lines, i.tok);
    }
    const file = i.index ? resolve(ctx.cwd, i.index) : join(ctx.cwd, '.playblocks', 'dashboard', 'index.db');
    if (!i.index) await updateIndex(resultsDir(ctx.cwd), file);
    if (!existsSync(file)) throw new PbError('E_NOT_FOUND', `no dashboard index at ${file}`);
    const { DatabaseSync } = await import('node:sqlite');
    const db = new DatabaseSync(file, { readOnly: true });
    try {
      const all = db
        .prepare(
          'SELECT p.run, p.st, p.at, p.img, p.ph, p.pal, r.title, r.started_at, r.status FROM pictures p JOIN runs r ON r.id = p.run ORDER BY r.started_at DESC',
        )
        .all() as unknown as PicRow[];
      const names = pointersOf(
        db
          .prepare('SELECT id, test_id AS test, retry FROM runs ORDER BY started_at DESC')
          .all() as unknown as { id: string; test: string; retry: number }[],
      );
      const img = i.ref.replace(/^img:/, '');
      const target = i.ref.startsWith('img:')
        ? all.find((p) => p.img === img)
        : all.find(
            (p) =>
              (p.run === i.ref || names.get(p.run) === i.ref) && (i.step === undefined || p.st === i.step),
          );
      if (!target)
        return reply(
          [`no step picture ${i.ref}${i.step ? ` step ${i.step}` : ''} in the index`],
          i.tok,
          'shots.timeline <run>',
        );
      const { alike, colours } = likePictures(all, target);
      const runs = new Set(alike.map((p) => p.run)).size;
      const lines = [
        `${where(target, names)}: a screen like it in ${alike.length} other picture${alike.length === 1 ? '' : 's'} of ${runs} run${runs === 1 ? '' : 's'}`,
        ...alike.slice(0, i.max).map((p) => {
          const close = Math.round((1 - hamming(p.ph, target.ph) / 64) * 1000) / 1000;
          return `  looks alike: ${where(p, names)} closeness ${close}${p.img ? ` img:${p.img}` : ''}`;
        }),
        colours.length
          ? `only the colours match (the same app or theme, another screen) in ${colours.length}: ${colours
              .slice(0, 4)
              .map((p) => where(p, names))
              .join('; ')}`
          : 'no other screen with the same colours',
      ];
      const style = db.prepare('SELECT fp FROM styles').all() as { fp: string }[];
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
