// Screen blocks: steps written against a picture of the
// page. screen(name, fn, { look }) is a container whose name points at screens/<name>/: the page's
// picture (screen.png) and, for each element a step inside acts on, what it was (elements.json).
// The steps stay the truth: they run as always. The picture adds checks:
// - "elements" (the default): each step's element must still be the element the step was written
//   against (same tag, and the same id or text), so a description that now finds something else
//   fails at once;
// - "layout": those elements also keep their places (each centre within a tolerance, 48 px);
// - "looks": the whole page also looks the same (structural similarity at least 0.9).
// The first run (or PLAYBLOCKS_SCREENS=update) records instead of checking.
import { AsyncLocalStorage } from 'node:async_hooks';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Locator, Page } from '@playwright/test';
import { shot } from '../driver-browser/index.ts';
import { PbError, type Reach } from '../registry/index.ts';
import { reachOf } from '../settings/index.ts';
import { decodePng, ssim } from '../select/index.ts';
import { log, type LogOptions } from './outcome.ts';

type ScreenLook = 'elements' | 'layout' | 'looks' | 'none';

export interface ScreenOptions extends Omit<LogOptions, 'type'> {
  /** What the picture checks (default elements). */
  look?: ScreenLook;
  /** How far an element's centre may move for "layout" (px, default 48). */
  tolerance?: number;
  /** How alike the page must look for "looks" (0 to 1, default 0.9). */
  likeness?: number;
}

interface ScreenElement {
  tag: string;
  id?: string;
  text?: string;
  box: { x: number; y: number; w: number; h: number };
}

interface ScreenState {
  name: string;
  dir: string;
  look: ScreenLook;
  tolerance: number;
  recording: boolean;
  elements: Record<string, ScreenElement>;
  problems: string[];
}

const active = new AsyncLocalStorage<ScreenState>();

const slug = (n: string) => n.replace(/[^\w.-]+/g, '-').replace(/^-|-$/g, '');

/** Where a screen's files live. */
export function screenDir(name: string, cwd = process.cwd()): string {
  return join(cwd, 'screens', slug(name));
}

async function describeEl(loc: Locator): Promise<ScreenElement | undefined> {
  const first = loc.first();
  if (!(await first.count().catch(() => 0))) return undefined;
  return first
    .evaluate((el) => {
      const r = el.getBoundingClientRect();
      const t = (
        (el as HTMLElement).innerText ||
        (el as HTMLInputElement).value ||
        el.getAttribute('aria-label') ||
        ''
      )
        .trim()
        .slice(0, 80);
      return {
        tag: el.tagName.toLowerCase(),
        ...(el.id ? { id: el.id } : {}),
        ...(t ? { text: t } : {}),
        box: { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) },
      };
    })
    .catch(() => undefined);
}

/**
 * Called by the step runner for each element a step inside a screen acts on (keyed by how the step
 * describes it): records it, or checks it against the picture's record.
 */
export async function screenElement(key: string, loc: Locator): Promise<void> {
  const st = active.getStore();
  if (!st || st.look === 'none') return;
  const now = await describeEl(loc);
  if (!now) return;
  const was = st.elements[key];
  if (st.recording || !was) {
    st.elements[key] = now;
    return;
  }
  const same = was.tag === now.tag && (was.id ? was.id === now.id : was.text === now.text);
  if (!same)
    st.problems.push(
      `${key} now finds <${now.tag}${now.id ? ` #${now.id}` : ''}> "${now.text ?? ''}", not the <${was.tag}${was.id ? ` #${was.id}` : ''}> "${was.text ?? ''}" the screen was written against`,
    );
  else if (st.look === 'layout' || st.look === 'looks') {
    const c = (b: ScreenElement['box']) => [b.x + b.w / 2, b.y + b.h / 2];
    const [x0, y0] = c(was.box);
    const [x1, y1] = c(now.box);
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

/** Save a screen's picture of the page now (screen.png in screens/<name>/). */
export async function captureScreen(
  page: Page,
  name: string,
  cwd = process.cwd(),
  reach?: Reach,
): Promise<string> {
  const dir = screenDir(name, cwd);
  mkdirSync(dir, { recursive: true });
  const file = join(dir, 'screen.png');
  await shot(page, { path: file, fullPage: true, scale: 'css', reach });
  return file;
}

/**
 * A screen block: the steps inside run as always, with the screen's picture checking that they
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
    dir,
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
        if (recording || !existsSync(pic)) await captureScreen(page, name, undefined, reach);
        else if (look === 'looks') {
          const now = decodePng(await shot(page, { fullPage: true, scale: 'css', reach }));
          const score = ssim(decodePng(readFileSync(pic)), now);
          if (score < likeness)
            throw new PbError(
              'E_ASSERT',
              `screen "${name}" looks different (likeness ${score.toFixed(2)} < ${likeness})`,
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
