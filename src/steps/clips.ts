// Clips (the name is Claude's): a short stretch of an earlier
// run's timeline kept as plain data in the project (clips/<name>/clip.json and its pictures), so it
// is in Git, editable, and runs without PlayBlocks' stores. A clip becomes a step in later tests:
// `ensure the "Checkout" Clip's likeness is at least 80` compares the screen now with the clip's last
// page and picture by the one comparison (`howAlike`), and says how alike, in parts. The clip keeps the run's
// last page within the stretch as a frame (a store of its own, clips/<name>/page/), and what was
// entered and what changed on the way, to show how the screen was reached.
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { shot } from '../driver-browser/index.ts';
import { momentsOf, readLog, recordDir, resultsDir, runOf } from '../records/index.ts';
import { later, PbError } from '../registry/index.ts';
import { log, type LogOptions } from './outcome.ts';
import {
  assetIn,
  frameFile,
  howAlike,
  likenessChanges,
  likenessLine,
  readFrame,
  saveFrame,
  savedFrame,
} from '../snapshot/index.ts';
import { readsAs } from '../template/index.ts';
import { takeFrame } from './frames.ts';

const CLIPS_DIR = 'clips';

interface Clip {
  name: string;
  /** Where it was taken from: the run (its record's id), its test, the steps; PlayBlocks' version; when. */
  from: { run: string; test: string; steps: [number, number] };
  version: string;
  made: string;
  /** Default closeness for the check (0 to 1). */
  closeness: number;
  frames: { t: number; st?: number; file: string }[];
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

/** Make a clip from steps `from` to `to` of a run (both included). */
export function makeClip(
  cwd: string,
  ref: string,
  o: { name: string; from?: number; to?: number; closeness?: number; version?: string },
): { dir: string; frames: number; page: boolean; marks: number } {
  const results = resultsDir(cwd);
  const record = runOf(results, ref);
  const dir = recordDir(results, record);
  const { pictures, pages, marks: seen } = momentsOf(readLog(dir));
  if (!pictures.length)
    throw new PbError('E_NOT_FOUND', 'this run kept no step pictures', {
      possibleCause: 'this may be because step pictures were off for that run',
    });
  const from = o.from ?? 1;
  const to = o.to ?? record.steps.length;
  const frames = pictures.filter((f) => f.st === undefined || (f.st >= from && f.st <= to));
  if (!frames.length) throw new PbError('E_NOT_FOUND', `no pictures from step ${from} to ${to}`);
  const out = clipDir(o.name, cwd);
  mkdirSync(join(out, 'frames'), { recursive: true });
  const t0 = frames[0]!.t;
  const t1 = frames.at(-1)!.t;
  const clipFrames = frames.map((f) => {
    const src = join(dir, '..', f.file);
    if (existsSync(src)) copyFileSync(src, join(out, 'frames', basename(f.file)));
    return {
      t: f.t - t0,
      ...(f.st !== undefined ? { st: f.st } : {}),
      file: `frames/${basename(f.file)}`,
    };
  });
  // The page at the clip's end: the last frame the run kept within the stretch, saved with the clip.
  const lastFrame = [...pages].reverse().find((p) => p.st !== undefined && p.st >= from && p.st <= to);
  let page = false;
  if (lastFrame) {
    const store = join(dir, '..');
    try {
      saveFrame(join(out, 'page'), readFrame(frameFile(store, lastFrame.frame)), (n) => assetIn(store, n));
      page = true;
    } catch {}
  }
  const marks = seen
    .filter((m) => m.k !== 'appeared' && m.t >= t0 && m.t <= t1 + 2000)
    .map((m) => ({ t: m.t - t0, k: m.k, msg: m.msg }));
  const clip: Clip = {
    name: o.name,
    from: { run: record.id, test: record.test.title, steps: [from, to] },
    version: o.version ?? 'unknown',
    made: new Date().toISOString(),
    closeness: o.closeness ?? 0.8,
    frames: clipFrames,
    marks,
  };
  writeFileSync(join(out, 'clip.json'), `${JSON.stringify(clip, null, 2)}\n`);
  return { dir: out, frames: clipFrames.length, page, marks: marks.length };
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
      const { pageInFocus } = await later(() => import('./run.ts'));
      const page = pageInFocus();
      if (!page) throw new PbError('E_STATE', 'checking a clip needs a page');
      const dir = clipDir(name, cwd);
      const saved = savedFrame(join(dir, 'page'));
      const last = clip.frames.at(-1);
      const pic = last && existsSync(join(dir, last.file)) ? readFileSync(join(dir, last.file)) : undefined;
      const l = howAlike(
        { frame: saved, picture: pic },
        {
          frame: saved ? await takeFrame(page) : undefined,
          picture: pic ? await shot(page, { type: 'png', timeout: 3000 }) : undefined,
        },
        readsAs,
      );
      const line = `${likenessLine(l, `the clip "${name}"`)}, made from ${clip.from.test}, steps ${clip.from.steps.join(' to ')}`;
      if (l.score < closeness)
        throw new PbError('E_ASSERT', `${line}, needs ${Math.round(closeness * 100)}%${likenessChanges(l)}`, {
          possibleCause: 'this may be because the page changed since the clip was made (intended or not)',
        });
      const { recordEvent } = await later(() => import('../records/index.ts'));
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
