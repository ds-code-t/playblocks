// Clips (the name is Claude's): a short stretch of an earlier
// run's timeline kept as plain data in the project (clips/<name>/clip.json and its pictures), so it
// is in Git, editable, and runs without PlayBlocks' stores. A clip becomes a step in later tests:
// `check the clip "Checkout" at least 80% alike` compares the screen now with the clip's last frame,
// by structure (the page's controls and key text, as a Frozen Page check compares them) and by
// picture (its perceptual hash and colours), and says how alike, in parts. The clip keeps the run's
// last page within the stretch as a frame (a store of its own, clips/<name>/page/), and what was
// entered and what changed on the way, to show how the screen was reached.
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { join, resolve } from 'node:path';
import { shot } from '../driver-browser/index.ts';
import { decodePicture, dhash, gridOf, hamming, palette, paletteCloseness } from '../records/index.ts';
import { PbError } from '../registry/index.ts';
import { log, type LogOptions } from './outcome.ts';
import { assetIn, readFrame, saveFrame, savedFrame, frameFile } from '../snapshot/index.ts';
import { likeness, type PageItem, pageItems, takeFrame } from './frames.ts';

const CLIPS_DIR = 'clips';

export interface Clip {
  name: string;
  /** Where it was taken from: the run, its test, the steps; PlayBlocks' version; when. */
  from: { run: string; test: string; steps: [number, number]; launch: string };
  version: string;
  made: string;
  /** Default closeness for the check (0 to 1). */
  closeness: number;
  frames: { t: number; st?: number; file: string; ph?: string; pal?: string }[];
  /** What happened on the way: input and changes, with their times. */
  marks: { t: number; k: string; msg: string }[];
}

const slug = (n: string) =>
  n
    .replace(/[^\w.-]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60) || 'clip';

const clipDir = (name: string, cwd = process.cwd()) => join(cwd, CLIPS_DIR, slug(name));

function readClip(name: string, cwd = process.cwd()): Clip {
  const f = join(clipDir(name, cwd), 'clip.json');
  if (!existsSync(f))
    throw new PbError('E_NOT_FOUND', `no clip "${name}" (${f})`, {
      possibleCause:
        'this may be because no clip of that name was made (playblocks clip.make <run> --name "..." --from 2 --to 4 makes one)',
    });
  return JSON.parse(readFileSync(f, 'utf8')) as Clip;
}

function resultsDir(cwd: string): string {
  return process.env.PLAYBLOCKS_RESULTS_DIR ?? join(cwd, 'playblocks-results');
}

/** A run's folder by its pointer (r + 4 characters of the test id, newest first) or record id. */
function findRun(cwd: string, ref: string): { dir: string; launch: string; record: Record<string, any> } {
  const res = resultsDir(cwd);
  const found: { dir: string; launch: string; record: Record<string, any>; at: number }[] = [];
  for (const l of existsSync(res) ? readdirSync(res) : []) {
    const ld = join(res, l);
    if (!existsSync(join(ld, 'launch.json'))) continue;
    for (const d of readdirSync(ld)) {
      const f = join(ld, d, 'record.json');
      if (!existsSync(f)) continue;
      const r = JSON.parse(readFileSync(f, 'utf8'));
      const ptr = `r${String(r.test?.id ?? '').slice(0, 4)}`;
      if (r.id === ref || ptr === ref.split('.')[0])
        found.push({ dir: join(ld, d), launch: l, record: r, at: statSync(f).mtimeMs });
    }
  }
  found.sort((a, b) => b.at - a.at);
  if (!found[0]) throw new PbError('E_NOT_FOUND', `no run ${ref} in ${res}`);
  return found[0];
}

/** Make a clip from steps `from` to `to` of a run (both included). */
export function makeClip(
  cwd: string,
  ref: string,
  o: { name: string; from?: number; to?: number; closeness?: number; version?: string },
): { dir: string; frames: number; page: boolean; marks: number } {
  const { dir, launch, record } = findRun(cwd, ref);
  const flipFile = join(dir, 'flip.json');
  if (!existsSync(flipFile))
    throw new PbError('E_NOT_FOUND', 'this run kept no step pictures', {
      possibleCause: 'this may be because step pictures were off for that run',
    });
  const flip = JSON.parse(readFileSync(flipFile, 'utf8'));
  const steps = (record.steps ?? []) as { title: string }[];
  const from = o.from ?? 1;
  const to = o.to ?? steps.length;
  const log = readFileSync(join(dir, 'log.jsonl'), 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((l) => JSON.parse(l));
  const ph = new Map<string, { ph?: string; pal?: string }>();
  for (const e of log)
    if (e.k === 'shot' && e.ref?.[0])
      ph.set(String(e.ref[0]).replace(/^img:/, ''), { ph: e.d?.ph, pal: e.d?.pal });
  const frames = (flip.frames as { img: string; st?: number; t: number }[]).filter(
    (f) => f.st === undefined || (f.st >= from && f.st <= to),
  );
  if (!frames.length) throw new PbError('E_NOT_FOUND', `no pictures from step ${from} to ${to}`);
  const out = clipDir(o.name, cwd);
  mkdirSync(join(out, 'frames'), { recursive: true });
  const t0 = frames[0]!.t;
  const t1 = frames.at(-1)!.t;
  const clipFrames = frames.map((f) => {
    const src = join(dir, '..', 'shots', `${f.img}.png`);
    if (existsSync(src)) copyFileSync(src, join(out, 'frames', `${f.img}.png`));
    return {
      t: f.t - t0,
      ...(f.st !== undefined ? { st: f.st } : {}),
      file: `frames/${f.img}.png`,
      ...(ph.get(f.img) ?? {}),
    };
  });
  // The page at the clip's end: the last frame the run kept within the stretch, saved with the clip.
  const lastFrame = [...log]
    .reverse()
    .find((e) => e.k === 'frame' && e.st !== undefined && e.st >= from && e.st <= to && e.ref?.[0]);
  let page = false;
  if (lastFrame) {
    const store = join(dir, '..');
    const id = String(lastFrame.ref[0]).replace(/^frame:/, '');
    try {
      saveFrame(join(out, 'page'), readFrame(frameFile(store, id)), (n) => assetIn(store, n));
      page = true;
    } catch {}
  }
  const marks = log
    .filter((e) => (e.k === 'input' && e.d?.sub !== 'path') || e.k === 'delta')
    .filter((e) => e.t >= t0 && e.t <= t1 + 2000)
    .map((e) => ({ t: e.t - t0, k: e.k, msg: e.msg }));
  const clip: Clip = {
    name: o.name,
    from: { run: ref, test: String(record.test?.title ?? ''), steps: [from, to], launch },
    version: o.version ?? 'unknown',
    made: new Date().toISOString(),
    closeness: o.closeness ?? 0.8,
    frames: clipFrames,
    marks,
  };
  writeFileSync(join(out, 'clip.json'), `${JSON.stringify(clip, null, 2)}\n`);
  return { dir: out, frames: clipFrames.length, page, marks: marks.length };
}

/** How alike the screen now is to a clip's last picture and its saved page, in parts (0 to 1). */
export function clipScore(
  clip: Clip,
  saved: PageItem[] | undefined,
  now: { items?: PageItem[]; ph?: string; pal?: string },
): { score: number; structure?: number; picture?: number; missing: string[]; added: string[] } {
  const last = clip.frames.at(-1);
  let picture: number | undefined;
  if (last?.ph && now.ph) {
    const byHash = 1 - hamming(last.ph, now.ph) / 64;
    picture = last.pal && now.pal ? (byHash + paletteCloseness(last.pal, now.pal)) / 2 : byHash;
  }
  const l = saved && now.items ? likeness(saved, now.items) : undefined;
  const structure = l?.score;
  const score =
    structure !== undefined && picture !== undefined
      ? structure * 0.7 + picture * 0.3
      : (structure ?? picture ?? 0);
  return { score, structure, picture, missing: l?.missing ?? [], added: l?.added ?? [] };
}

interface CheckClipOptions extends Omit<LogOptions, 'type'> {
  closeness?: number;
}

/** The step a clip becomes: the screen now against the clip, at least `closeness` alike. */
export async function checkClip(
  name: string,
  opts: CheckClipOptions = {},
  cwd = process.cwd(),
): Promise<boolean> {
  const clip = readClip(name, cwd);
  const { closeness = clip.closeness ?? 0.8, ...logOpts } = opts;
  return log(
    `check the clip "${name}" (at least ${Math.round(closeness * 100)}% alike)`,
    async () => {
      const { pageInFocus } = await import('./run.ts');
      const page = pageInFocus();
      if (!page) throw new PbError('E_STATE', 'checking a clip needs a page');
      const saved = savedFrame(join(clipDir(name, cwd), 'page'));
      const items = saved ? pageItems((await takeFrame(page)).frame) : undefined;
      const pic = decodePicture(await shot(page, { type: 'png', timeout: 3000 }));
      const r = clipScore(clip, saved && pageItems(saved), {
        items,
        ph: dhash(gridOf(pic)),
        pal: palette(pic),
      });
      const parts = [
        r.structure !== undefined ? `structure ${Math.round(r.structure * 100)}%` : undefined,
        r.picture !== undefined ? `picture ${Math.round(r.picture * 100)}%` : undefined,
      ].filter(Boolean);
      const line = `the screen is ${Math.round(r.score * 100)}% like the clip "${name}" (${parts.join(', ')}; made from ${clip.from.test}, steps ${clip.from.steps.join(' to ')})`;
      if (r.score < closeness)
        throw new PbError(
          'E_ASSERT',
          `${line}, needs ${Math.round(closeness * 100)}%${r.missing.length ? `; missing: ${r.missing.slice(0, 8).join(', ')}` : ''}${
            r.added.length ? `; new: ${r.added.slice(0, 8).join(', ')}` : ''
          }`,
          { possibleCause: 'this may be because the page changed since the clip was made (intended or not)' },
        );
      const { recordEvent } = await import('../records/index.ts');
      recordEvent({ type: 'log', level: 'info', msg: line });
    },
    { ...logOpts, type: 'container' },
  );
}

/** Resolve a clip folder for the CLI's listing. */
export function listClips(cwd = process.cwd()): string[] {
  const d = resolve(cwd, CLIPS_DIR);
  return existsSync(d) ? readdirSync(d).filter((n) => existsSync(join(d, n, 'clip.json'))) : [];
}
