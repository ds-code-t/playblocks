// Screen blocks: steps written against a picture of the page. screen(name, fn, { look }) is a
// container whose name points at screens/<name>/: the page when the block started (a frame, in a
// store of its own, and a picture of the window, screen.png) and, for each element a step inside acts
// on, what says which element it was (elements.json: its keys, its place, what a person calls it). The
// steps stay the truth: they run as always. The saved page adds checks:
// - "elements" (the default): each step's element must still be the element the step was written
//   against, by the one "same element" (src/snapshot/same.ts), so a description that now finds
//   something else fails at once;
// - "layout": those elements also keep their places (each centre within a tolerance, 48 px);
// - "looks": the page also looks the same, by the one comparison (`howAlike`: at least 0.9).
// The first run (or PLAYBLOCKS_SCREENS=update) records instead of checking.
//
// The files go into the project's Git, so nothing in them shows a secret of the test: what a page writes
// is masked in them, those found to be secrets by the test's end too, and a key made of one is left out,
// its hash as well, since another run may have another value there.
import { AsyncLocalStorage } from 'node:async_hooks';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import { currentTestInfo } from '../data/index.ts';
import { shot } from '../driver-browser/index.ts';
import { recordEvent } from '../records/index.ts';
import { later, PbError, type Reach, toldShort } from '../registry/index.ts';
import { reachOf } from '../settings/index.ts';
import {
  couldBe,
  howAlike,
  type Identity,
  IDENTITY_KEYS,
  identityOf,
  likenessChanges,
  likenessLine,
  MEMBER_SEL,
  replay,
  type SNode,
  savedFrame,
  type Snapshot,
} from '../snapshot/index.ts';
import { MASK, maskStamp, maskText, readsAs } from '../template/index.ts';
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

type Fingerprint = Identity['fingerprint'];
type Box = NonNullable<SNode['box']>;
/** What is saved of an element a step acted on: what says which one it is, and what a person calls it. */
export interface SavedElement
  extends Pick<
    Fingerprint,
    'tag' | 'role' | 'name' | 'at' | 'kind' | 'keys' | 'own' | 'called' | 'stands' | 'group'
  > {
  id?: string;
  box?: Box;
  hidden?: true;
  /** What its row, list item or card says, where a secret there was all that told it from the others. */
  among?: string;
}

interface ScreenState {
  name: string;
  look: ScreenLook;
  tolerance: number;
  recording: boolean;
  /** What the project holds: each step's element by how the step describes it. */
  elements: Record<string, SavedElement>;
  /** What this run records: the element a step acted on, in the page it was found in. */
  acted: Map<string, { page: () => Snapshot; ref: string }>;
  problems: string[];
}

const active = new AsyncLocalStorage<ScreenState>();

const slug = (n: string) => n.replace(/[^\w.-]+/g, '-').replace(/^-|-$/g, '');

/** Where a screen's files live. */
export function screenDir(name: string, cwd = process.cwd()): string {
  return join(cwd, 'screens', slug(name));
}

/** How a message names an element: its tag, its id, and what it reads as. */
const said = (tag: string, id: string | null | undefined, name: string) =>
  `<${tag}${id ? ` #${id}` : ''}> "${name}"`;

type Limits = { trusted?: string[]; rows?: number; spots?: number };

/** What the row, list item or card an element stands in says. */
const amongOf = (page: Snapshot, n: SNode): string | undefined => {
  const member = n.el.closest(MEMBER_SEL);
  return member ? page.byEl.get(member)?.text : undefined;
};

/**
 * What is saved of an element: of what tells it from the others, what the page says with its secrets
 * masked as well as without. No text of the page is saved but what the element itself is called, and what
 * its row says, masked, where a secret in it was all that told which one it is.
 */
function savedOf(page: Snapshot, told: Snapshot, ref: string, opts: Limits): SavedElement {
  // No live element: a saved screen is read in another run, where DevTools' ids mean nothing.
  const is = identityOf(page, ref, opts).fingerprint;
  const as = told === page ? is : identityOf(told, ref, opts).fingerprint;
  const both = (a: string[], b: string[]) => a.filter((k) => b.includes(k));
  const alike = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
  const box = is.group && as.group && { ...is.group, keys: both(is.group.keys, as.group.keys) };
  const group = box?.keys.length ? box : undefined;
  // A key within a group is looked for in that group alone.
  const keys = both(is.keys, as.keys).filter((k) => k.startsWith('p|') || group);
  const id = told.node(ref).el.getAttribute('id');
  const among = is.keys.length && !keys.length ? amongOf(told, told.node(ref)) : undefined;
  return {
    tag: is.tag,
    role: is.role,
    name: maskText(as.name || as.text),
    ...(id ? { id } : {}),
    ...(is.box ? { box: is.box } : {}),
    ...(is.visible ? {} : { hidden: true }),
    kind: is.kind,
    at: is.at,
    keys,
    own: both(is.own, keys),
    ...(is.called && alike(is.called, as.called) ? { called: is.called } : {}),
    stands: is.stands.filter((s, i) => alike(s, as.stands[i])),
    ...(group ? { group } : {}),
    ...(among ? { among: maskText(among) } : {}),
  };
}

/** What is wrong with the element a step found, going by what was saved of the one it was written against. */
function wrongWith(
  was: SavedElement,
  { snap, node: n }: { snap: Snapshot; node: SNode },
  st: ScreenState,
  opts: Limits,
): string | undefined {
  /** Which of several like it, where only the words round it say so. */
  const at = (words: string | undefined) =>
    was.among && words !== undefined ? ` in "${toldShort(words, 80)}"` : '';
  const wasSaid = `${said(was.tag, was.id, was.name)}${at(was.among)} the screen was written against`;
  const { id: _id, hidden, among, ...rest } = was;
  const order = opts.trusted ?? IDENTITY_KEYS;
  const fingerprint = { ...rest, text: '', ids: {}, structure: '', visible: !hidden, order };
  const identity = { ref: 'saved', strategies: [], fingerprint };
  const { rows, spots } = opts;
  let same: boolean;
  if (was.keys.length)
    try {
      same = replay(snap, identity, { rows, spots }).ref === n.ref;
    } catch (e) {
      return `: the ${wasSaid} ${(e as Error).message.replace(/^element \S+ /, '')}`;
    }
  // One that nothing tells from others like it is known by its kind, its place and what it is called alone,
  // and one that a secret told, by what stands round that too.
  else
    same =
      couldBe(snap, identity, { rows, spots }).includes(n) &&
      readsAs(was.name, n.name || n.text) &&
      (among === undefined || readsAs(among, amongOf(snap, n) ?? ''));
  if (!same)
    return ` now finds ${said(n.tag, n.el.getAttribute('id'), n.name)}${at(amongOf(snap, n))}, not the ${wasSaid}`;
  if ((st.look !== 'layout' && st.look !== 'looks') || !was.box || !n.box) return undefined;
  const c = (b: Box) => [b.x + b.w / 2, b.y + b.h / 2];
  const [x0, y0] = c(was.box);
  const [x1, y1] = c(n.box);
  const moved = Math.hypot(x1 - x0, y1 - y0);
  return moved > st.tolerance ? ` moved ${Math.round(moved)} px (allowed ${st.tolerance})` : undefined;
}

/**
 * Called by the step runner for each element a step inside a screen acts on (by how the step describes
 * it), as the node the step found in the frame it found it in: records it, or checks it against the
 * screen's record. Nothing is asked of the page.
 */
export async function screenElement(label: string, now: { snap: Snapshot; node: SNode }): Promise<void> {
  const st = active.getStore();
  if (!st || st.look === 'none') return;
  if (st.recording) {
    const { holdFrame } = await later(() => import('./heldframe.ts'));
    st.acted.set(label, { page: holdFrame(now.snap), ref: now.node.ref });
    return;
  }
  const { trusted } = await later(() => import('./held.ts'));
  // Steps that differ in a secret alone are saved under one description, numbered: this may be any of them.
  const saved = Object.entries(st.elements).map(
    ([k, w]) => [k.includes(MASK) ? k.replace(/ \(\d+\)$/, '') : k, w] as const,
  );
  const as = maskText(label);
  const wrongIn = (was: typeof saved): string | undefined => {
    const wrong = was.map(([, w]) => wrongWith(w, now, st, trusted()));
    return wrong.every((w) => w) ? wrong[0] : undefined;
  };
  const mine = saved.filter(([k]) => k === as);
  const wrong = wrongIn(mine);
  if (wrong) st.problems.push(`${label}${wrong}`);
  // Its words may be a secret this test finds out later, or be new since the screen was saved.
  const like = mine.length ? [] : saved.filter(([k]) => k.includes(MASK) && readsAs(k, label));
  if (wrongIn(like))
    recordEvent({
      type: 'log',
      level: 'warn',
      msg: `screen "${st.name}": ${label} is not in the saved screen, or it is the ${like[0][0]} there, and is not the element that was`,
    });
  if (st.problems.length)
    throw new PbError('E_ASSERT', `screen "${st.name}": ${st.problems.join('; ')}`, {
      possibleCause:
        'this may be because the screen changed since it was saved, intended or not (PLAYBLOCKS_SCREENS=update saves it again)',
    });
}

/** Write what a screen's steps acted on, without the secrets the test knows by now. */
async function saveElements(st: ScreenState, file: string): Promise<void> {
  const { saveAgain, toldPage } = await later(() => import('./frames.ts'));
  const { trusted } = await later(() => import('./held.ts'));
  const opts = trusted();
  const write = () => {
    const pages = [...st.acted].map(([label, { page, ref }]) => {
      const snap = page();
      return { label, saved: savedOf(snap, toldPage(snap), ref, opts) };
    });
    const elements: Record<string, SavedElement> = {};
    for (const { label, saved } of pages) {
      const as = maskText(label);
      let key = as;
      for (let i = 2; key in elements; i++) key = `${as} (${i})`;
      elements[key] = saved;
    }
    writeFileSync(file, `${JSON.stringify(elements, null, 1)}\n`);
  };
  const known = maskStamp();
  write();
  const ti = currentTestInfo();
  if (ti) saveAgain(ti, () => maskStamp() !== known && write());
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
  const { savePage } = await later(() => import('./frames.ts'));
  const { besidePage, holdPicture, inFile } = await later(() => import('./pictured.ts'));
  const ti = currentTestInfo();
  await savePage(ti, page, dir);
  const file = join(dir, 'screen.png');
  const beside = ti && (await besidePage(ti, page));
  await shot(page, { path: file, type: 'png', scale: 'css', reach });
  await beside?.taken(false);
  if (beside) holdPicture(ti, { ...beside, ...inFile(file) });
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
    acted: new Map(),
    problems: [],
  };
  return log(
    `screen: ${name}`,
    async () => {
      const { pageInFocus } = await later(() => import('./run.ts'));
      const page = pageInFocus();
      if (page && look !== 'none') {
        const pic = join(dir, 'screen.png');
        const reach = reachOf('steps');
        const saved = savedFrame(dir);
        if (recording || !existsSync(pic) || !saved) await captureScreen(page, name, undefined, reach);
        else if (look === 'looks') {
          const { takeFrame } = await later(() => import('./frames.ts'));
          const l = howAlike(
            { frame: saved, picture: readFileSync(pic) },
            {
              frame: await takeFrame(page),
              picture: await shot(page, { type: 'png', scale: 'css', reach }),
            },
            readsAs,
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
        await saveElements(st, file);
      }
    },
    { ...logOpts, type: 'container' },
  );
}

/** True while steps run inside a screen block. */
export function inScreen(): boolean {
  return !!active.getStore();
}
