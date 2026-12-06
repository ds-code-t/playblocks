// One capture per page per moment (composite rebuild C4 and C7; docs/design.md, "The rebuild").
// Picture queries, the closed-root and canvas stand-ins and {{page: ...}} read the same composite
// snapshot instead of each capturing the page again. A capture is reused while the page has not
// changed: the same URL, scroll and viewport, and the same change count (a counter in the page
// that DOM mutations, input, focus and canvas drawing bump), and for at most a short time, since
// CSS animations and hover change what is on screen without any of these.
import type { Page } from '@playwright/test';
import type { BrowserDriver } from '../driver-browser/index.ts';
import { LIGHTER, RECIPES, type Recipe, recipeOf, type SnapshotFile, THRESHOLDS } from '../snapshot/index.ts';
import { currentSettings } from './settings.ts';
import { recordEvent } from '../records/index.ts';

/** How long an unchanged capture is reused (ms). */
export const CAPTURE_REUSE_MS = 750;

interface Kept {
  key: string;
  at: number;
  file: SnapshotFile;
  driver: BrowserDriver;
}

const kept = new WeakMap<Page, Kept>();
let moment = 0;

/** A new phrase starts: captures from before it are never reused (it may act on the page). */
export function newMoment(): void {
  moment++;
}

/** The page's change key: URL, scroll, viewport and change count (installs the counter once). */
export async function changeKey(page: Page): Promise<string> {
  return page
    .evaluate(() => {
      const w = window as any;
      const k = Symbol.for('playblocks.changes');
      if (!w[k]) {
        // n: every change a person or the page makes; m: changes to the page's content only.
        const c = { n: 0, m: 0 };
        w[k] = c;
        const bump = () => {
          c.n++;
        };
        new MutationObserver(() => {
          c.n++;
          c.m++;
        }).observe(document, {
          subtree: true,
          childList: true,
          attributes: true,
          characterData: true,
        });
        for (const t of ['input', 'change', 'focusin', 'focusout', 'toggle', 'transitionend', 'animationend'])
          document.addEventListener(t, bump, true);
        // A fresh counter knows nothing about what happened before it: start unmatched.
        c.n = 1;
      }
      return `${location.href}|${w[k].n}|${scrollX},${scrollY}|${innerWidth}x${innerHeight}|${w[k].m ?? ''}`;
    })
    .then((k) => `${moment}|${k}`)
    .catch(() => `gone:${Date.now()}`);
}

const steppedDown = new WeakMap<Page, string>();
const ORDER = ['agent', 'step', 'big-page', 'light'];

/** The composite snapshot of the page now, reusing the last one while nothing changed. */
export async function pageCapture(
  page: Page,
): Promise<{ file: SnapshotFile; driver: BrowserDriver; reused: boolean }> {
  const key = await changeKey(page);
  const k = kept.get(page);
  if (k && k.key === key && Date.now() - k.at <= CAPTURE_REUSE_MS && !key.startsWith('gone:')) {
    return { file: k.file, driver: k.driver, reused: true };
  }
  const { BrowserDriver } = await import('../driver-browser/index.ts');
  const driver = new BrowserDriver(page);
  const { applyOverrides, LIGHTER, RECIPES, recipeOf, sourcesFor } = await import('../snapshot/index.ts');
  // The recipe in force, or the lighter one this page stepped down to when it went over budget.
  let recipe = recipeOf(currentSettings().composite);
  const down = steppedDown.get(page);
  if (down && RECIPES[down] && ORDER.indexOf(down) > ORDER.indexOf(recipe.name)) recipe = RECIPES[down];
  // Steps choose their sources together with the recipe (Dan, 2026-12-06 00:22, locked).
  const engine = page.context().browser()?.browserType().name();
  // The capture reads the page (tier "page"); nothing that changes it is picked.
  const plan = sourcesFor(recipe, { surface: 'browser', engine, tier: 'page' });
  const t0 = performance.now();
  const file = withThresholds(applyOverrides(await driver.snapshot({ ...recipe, ...plan.parts })));
  const ms = Math.round(performance.now() - t0);
  file.sources = [
    ...(file.sources ?? []),
    {
      name: 'recipe',
      ms,
      nodes: 0,
      note: `${recipe.name}: ${plan.use.join(', ')}${plan.missing.length ? `; nobody here tells ${plan.missing.join(', ')}` : ''}`,
    },
  ];
  // Rich within a budget per step: a page that goes over it is captured lighter from the next step.
  const next = LIGHTER[recipe.name];
  if (recipe.budgetMs && ms > recipe.budgetMs && next) {
    steppedDown.set(page, next);
    recordEvent({
      type: 'log',
      level: 'info',
      msg: `the page's capture took ${ms} ms, over the ${recipe.name} budget of ${recipe.budgetMs} ms: the next steps use the ${next} recipe`,
    });
  }
  // The capture itself may bump the counter (closed roots are handed over): key it after.
  kept.set(page, { key: await changeKey(page), at: Date.now(), file, driver });
  return { file, driver, reused: false };
}

/**
 * A step's own finding counts toward the step budget too (Grok's Casita retest, 2026-12-06): most
 * steps find their element without a capture, so a big page showed no sign of being over budget.
 * The first time finding one element on a page takes longer than the step recipe's budget, the
 * page steps down (as an over-budget capture does) and the run log says so, once per page.
 */
export function noteFindTime(page: Page, ms: number): void {
  const recipe = recipeNow(page);
  if (!recipe.budgetMs || ms <= recipe.budgetMs || foundSlow.has(page)) return;
  foundSlow.add(page);
  const next = LIGHTER[recipe.name];
  if (next) steppedDown.set(page, next);
  recordEvent({
    type: 'log',
    level: 'info',
    msg: `finding the element took ${ms} ms on this page, over the ${recipe.name} budget of ${recipe.budgetMs} ms: each element found is held for the rest of its step${next ? `, and the next captures use the ${next} recipe` : ''}`,
  });
}

/** Whether finding elements on this page went over the step budget (steps hold what they find). */
export function isBigPage(page: Page): boolean {
  return foundSlow.has(page);
}

const foundSlow = new WeakSet<Page>();
const heldSaid = new WeakSet<object>();

/**
 * Say once per page that its finds are held (Grok's Casita retest, round 3: a find under the step
 * budget but over the hold threshold held its element with no line in the log). Separate from the
 * over-budget line, which only says the page went over the budget.
 */
export function noteFindsHeld(page: object, ms: number, log: (msg: string) => void = logInfo): boolean {
  if (heldSaid.has(page)) return false;
  heldSaid.add(page);
  log(`finding an element on this page took ${ms} ms: each element found is held for the rest of its step`);
  return true;
}

function logInfo(msg: string): void {
  recordEvent({ type: 'log', level: 'info', msg });
}
function recipeNow(page: Page): Recipe {
  let r = recipeOf(currentSettings().composite);
  const down = steppedDown.get(page);
  if (down && RECIPES[down] && ORDER.indexOf(down) > ORDER.indexOf(r.name)) r = RECIPES[down];
  return r;
}

/** The visibility cut-offs in force (setting "visibility"), written into the file when not the defaults. */
export function withThresholds(file: SnapshotFile): SnapshotFile {
  const v = currentSettings().visibility;
  if (Object.entries(v).some(([k, n]) => THRESHOLDS[k as keyof typeof THRESHOLDS] !== n)) file.thresholds = v;
  return file;
}
