// Screen blocks: steps written against a picture of the page. screen(name, fn, { look }) is a
// container whose name points at screens/<name>/: the page when the block started (a frame, in a
// store of its own, and a picture of the window, screen.png) and, for each element a step inside acts
// on, what says which element it was (its identity, elements.json). The steps stay the truth: they
// run as always. The saved page adds checks:
// - "elements" (the default): each step's element must still be the element the step was written
//   against, by the one "same element" (src/snapshot/same.ts), so a description that now finds
//   something else fails at once;
// - "layout": those elements also keep their places (each centre within a tolerance, 48 px);
// - "looks": the page also looks the same, by the one comparison (`howAlike`: at least 0.9).
// The first run (or PLAYBLOCKS_SCREENS=update) records instead of checking.
import { AsyncLocalStorage } from 'node:async_hooks';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Locator, Page } from '@playwright/test';
import { shot } from '../driver-browser/index.ts';
import { PbError, type Reach } from '../registry/index.ts';
import { reachOf } from '../settings/index.ts';
import {
  howAlike,
  type Identity,
  identityOf,
  likenessChanges,
  likenessLine,
  replay,
  type SNode,
  saveFrame,
  savedFrame,
  Snapshot,
} from '../snapshot/index.ts';
import { log, type LogOptions } from './outcome.ts';

type ScreenLook = 'elements' | 'layout' | 'looks' | 'none';

export interface ScreenOptions extends Omit<LogOptions, 'type'> {
  /** What the saved page checks (default elements). */
  look?: ScreenLook;
  /** How far an element's centre may move for "layout" (px, default 48). */
  tolerance?: number;
  /** How alike the page must be for "looks" (0 to 1, default 0.9). */
  likeness?: number;
}

interface ScreenState {
  name: string;
  look: ScreenLook;
  tolerance: number;
  recording: boolean;
  /** Each step's element by how the step describes it: what says which element it was. */
  elements: Record<string, Identity>;
  problems: string[];
}

const active = new AsyncLocalStorage<ScreenState>();

const slug = (n: string) => n.replace(/[^\w.-]+/g, '-').replace(/^-|-$/g, '');

/** Where a screen's files live. */
export function screenDir(name: string, cwd = process.cwd()): string {
  return join(cwd, 'screens', slug(name));
}

/** The node a step's element is in the page's capture now, with the capture. */
async function nodeNow(loc: Locator): Promise<{ snap: Snapshot; node: SNode } | undefined> {
  const { pageCapture } = await import('./capture.ts');
  const cap = await pageCapture(loc.page());
  const handle = await loc
    .first()
    .elementHandle({ timeout: 500 })
    .catch(() => null);
  const ref = handle ? await cap.driver.refOf(handle) : undefined;
  const snap = new Snapshot(cap.file);
  return ref && snap.byRef.has(ref) ? { snap, node: snap.node(ref) } : undefined;
}

/** How a message names an element: its tag, its id, and what it reads as. */
const said = (tag: string, id: string | null | undefined, name: string) =>
  `<${tag}${id ? ` #${id}` : ''}> "${name}"`;

/**
 * Called by the step runner for each element a step inside a screen acts on (keyed by how the step
 * describes it): records it, or checks it against the screen's record.
 */
export async function screenElement(key: string, loc: Locator): Promise<void> {
  const st = active.getStore();
  if (!st || st.look === 'none') return;
  const now = await nodeNow(loc).catch(() => undefined);
  if (!now) return;
  const { trusted } = await import('./ondriver.ts');
  const opts = trusted();
  const was = st.elements[key];
  if (st.recording || !was) {
    // No live element: a saved screen is read in another run, where DevTools' ids mean nothing.
    st.elements[key] = identityOf(now.snap, now.node.ref, opts);
    return;
  }
  const f = was.fingerprint;
  const wasSaid = said(f.tag, f.ids.id, f.name || f.text);
  let found: string | undefined;
  try {
    found = replay(now.snap, was, { rows: opts.rows, spots: opts.spots }).ref;
  } catch (e) {
    st.problems.push(
      `${key}: the ${wasSaid} the screen was written against ${(e as Error).message.replace(/^element \S+ /, '')}`,
    );
  }
  const n = now.node;
  if (found !== undefined && found !== n.ref)
    st.problems.push(
      `${key} now finds ${said(n.tag, n.el.getAttribute('id'), n.name)}, not the ${wasSaid} the screen was written against`,
    );
  else if (found !== undefined && (st.look === 'layout' || st.look === 'looks') && f.box && n.box) {
    const c = (b: { x: number; y: number; w: number; h: number }) => [b.x + b.w / 2, b.y + b.h / 2];
    const [x0, y0] = c(f.box);
    const [x1, y1] = c(n.box);
    const moved = Math.hypot(x1 - x0, y1 - y0);
    if (moved > st.tolerance)
      st.problems.push(`${key} moved ${Math.round(moved)} px (allowed ${st.tolerance})`);
  }
  if (st.problems.length)
    throw new PbError('E_ASSERT', `screen "${st.name}": ${st.problems.join('; ')}`, {
      possibleCause:
        'this may be because the screen changed since it was saved, intended or not (PLAYBLOCKS_SCREENS=update saves it again)',
    });
}

/**
 * Save a screen's page now: its frame (a store of its own in screens/<name>/) and a picture of the
 * window (screen.png). Gives the picture's file.
 */
export async function captureScreen(
  page: Page,
  name: string,
  cwd = process.cwd(),
  reach?: Reach,
): Promise<string> {
  const dir = screenDir(name, cwd);
  mkdirSync(dir, { recursive: true });
  const { takeFrame } = await import('./frames.ts');
  const now = await takeFrame(page);
  saveFrame(dir, now.frame, (n) => now.assets.get(n));
  const file = join(dir, 'screen.png');
  await shot(page, { path: file, type: 'png', scale: 'css', reach });
  return file;
}

/**
 * A screen block: the steps inside run as always, with the screen's saved page checking that they
 * still act on the elements they were written against (and, by the look setting, where those are
 * and how the page looks). Gives back what the log container gives back.
 */
export async function screen(
  name: string,
  fn: () => Promise<unknown>,
  opts: ScreenOptions = {},
): Promise<boolean> {
  const { look = 'elements', tolerance = 48, likeness = 0.9, ...logOpts } = opts;
  const dir = screenDir(name);
  const file = join(dir, 'elements.json');
  const update = process.env.PLAYBLOCKS_SCREENS === 'update';
  const recording = update || !existsSync(file);
  const st: ScreenState = {
    name,
    look,
    tolerance,
    recording,
    elements: recording ? {} : JSON.parse(readFileSync(file, 'utf8')),
    problems: [],
  };
  return log(
    `screen: ${name}`,
    async () => {
      const { pageInFocus } = await import('./run.ts');
      const page = pageInFocus();
      if (page && look !== 'none') {
        const pic = join(dir, 'screen.png');
        const reach = reachOf('steps');
        const saved = savedFrame(dir);
        if (recording || !existsSync(pic) || !saved) await captureScreen(page, name, undefined, reach);
        else if (look === 'looks') {
          const { takeFrame } = await import('./frames.ts');
          const l = howAlike(
            { frame: saved, picture: readFileSync(pic) },
            {
              frame: (await takeFrame(page)).frame,
              picture: await shot(page, { type: 'png', scale: 'css', reach }),
            },
          );
          if (l.score < likeness)
            throw new PbError(
              'E_ASSERT',
              `screen "${name}" looks different: ${likenessLine(l, 'the saved screen')}, needs ${Math.round(likeness * 100)}%${likenessChanges(l)}`,
              {
                possibleCause:
                  'this may be because the screen changed since it was saved, intended or not (PLAYBLOCKS_SCREENS=update saves it again)',
              },
            );
        }
      }
      await active.run(st, fn);
      if (recording) {
        mkdirSync(dir, { recursive: true });
        writeFileSync(file, `${JSON.stringify(st.elements, null, 1)}\n`);
      }
    },
    { ...logOpts, type: 'container' },
  );
}

/** True while steps run inside a screen block. */
export function inScreen(): boolean {
  return !!active.getStore();
}
