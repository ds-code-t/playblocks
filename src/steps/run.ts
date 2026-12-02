// Running reusable steps on a Playwright page. pb() is an ordinary function call that
// wraps the plan in test.step, so reports show the sentence.
import { expect, type Locator, type Page, type TestInfo, test as base } from '@playwright/test';
import { data, type Scope, step } from '../data/index.ts';
import { type Description, getCategory } from '../describe/index.ts';
import { recordEvent } from '../records/index.ts';
import { PbError } from '../registry/index.ts';
import { resolve } from '../template/index.ts';
import { compileQuery, registerEngine } from './pagequery.ts';
import { parseSentence, registerSentence, type StepAction, type Target } from './grammar.ts';

export type StepMode = 'human' | 'full';

export interface PbOptions {
  page?: Page;
  mode?: StepMode;
  /** Per-action timeout in ms. */
  timeout?: number;
  /** Report failures at the pb() call (default true). */
  box?: boolean;
}

const pages = new WeakMap<TestInfo, Page>();

function info(): TestInfo | undefined {
  try {
    return base.info();
  } catch {
    return undefined;
  }
}

/** Tell pb() which page the current test uses (PlayBlocks' test does this automatically). */
export function usePage(page: Page, testInfo: TestInfo | undefined = info()): void {
  if (testInfo) pages.set(testInfo, page);
  else defaultPage = page;
}

let defaultPage: Page | undefined;

export function currentPage(): Page | undefined {
  const ti = info();
  return (ti && pages.get(ti)) ?? defaultPage;
}

// ---------- locating ----------

const escRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function nameMatcher(text: string, exact: boolean): RegExp {
  const t = escRe(String(resolve(text))).replace(/\s+/g, '\\s+');
  return exact ? new RegExp(`^\\s*${t}\\s*$`, 'i') : new RegExp(t, 'i');
}

type Root = Page | Locator;
const pageOf = (r: Root): Page =>
  'page' in r && typeof r.page === 'function' ? (r as Locator).page() : (r as Page);

/** PlayBlocks' own layer (the Workbench overlay) is never a step's target. */
export const OUTSIDE_OVERLAY = ':not([data-pb-overlay], [data-pb-overlay] *)';

function candidates(root: Root, d: Description, mode: StepMode): Locator {
  const cat = d.category ? getCategory(d.category) : undefined;
  if (d.category && !cat) throw new PbError('E_INPUT', `unknown element category "${d.category}"`);
  const name = d.text !== undefined ? nameMatcher(d.text, d.exact) : undefined;
  const st: Record<string, boolean> = {};
  for (const s of d.states) {
    if (s === 'checked') st.checked = true;
    else if (s === 'unchecked') st.checked = false;
    else if (s === 'disabled') st.disabled = true;
    else if (s === 'enabled') st.disabled = false;
    else if (s === 'expanded') st.expanded = true;
    else if (s === 'collapsed') st.expanded = false;
    else if (s === 'selected') st.selected = true;
  }
  let loc: Locator;
  if (cat?.query) {
    loc = compileQuery(root, cat.query, (r, dd) => candidates(r, dd, mode));
    if (name) loc = loc.filter({ hasText: name });
  } else if (cat?.css) {
    loc = root.locator(cat.css);
    if (name) loc = loc.filter({ hasText: name });
  } else if (cat?.roles.length) {
    const opts = { ...(name ? { name } : {}), ...st, includeHidden: mode === 'full' };
    const all = cat.roles.map((r) => root.getByRole(r as Parameters<Page['getByRole']>[0], opts));
    if (name && cat.roles.some((r) => ['textbox', 'searchbox', 'spinbutton'].includes(r))) {
      all.push(root.getByLabel(name), root.getByPlaceholder(name));
    }
    loc = all.reduce((a, b) => a.or(b));
  } else {
    if (!name) throw new PbError('E_INPUT', 'an element without a category needs quoted text');
    loc = root.getByText(name);
  }
  const page = pageOf(root);
  for (const s of d.states) {
    const css = {
      required: '[required], [aria-required="true"]',
      readonly: '[readonly], [aria-readonly="true"]',
      focused: ':focus',
      editable: ':enabled:not([readonly])',
    }[s];
    if (css) loc = loc.and(page.locator(css));
    if (s === 'empty')
      throw new PbError('E_UNSUPPORTED', '"empty" is not supported in steps; use: ensure ... has value ""');
    if (
      cat &&
      !cat.roles.length &&
      ['checked', 'unchecked', 'disabled', 'enabled', 'expanded', 'collapsed', 'selected'].includes(s)
    ) {
      throw new PbError('E_UNSUPPORTED', `"${s}" needs a category such as Checkbox or Button`);
    }
  }
  return loc.and(page.locator(OUTSIDE_OVERLAY));
}

async function pick(loc: Locator, d: Description, page: Page, mode: StepMode): Promise<Locator> {
  const rels = d.context.filter((c) => c.rel !== 'in');
  if (!rels.length) {
    if (d.ordinal === undefined) return loc;
    return d.ordinal === -1 ? loc.last() : loc.nth(d.ordinal - 1);
  }
  await loc.first().waitFor({ state: 'attached' });
  const n = await loc.count();
  let idx = [...Array(n).keys()];
  let sorted: number[] | undefined;
  for (const c of rels) {
    const tgt = (await locate(page, c.target, mode)).first();
    const tEl = await tgt.elementHandle();
    const tBox = await tgt.boundingBox();
    const keep: { i: number; d: number }[] = [];
    for (const i of idx) {
      const el = loc.nth(i);
      if (c.rel === 'after' || c.rel === 'before') {
        const pos = await el.evaluate((e, t) => (t as Node).compareDocumentPosition(e), tEl);
        const following = (pos & 4) !== 0 && (pos & 16) === 0;
        const preceding = (pos & 2) !== 0 && (pos & 8) === 0;
        if (c.rel === 'after' ? following : preceding) keep.push({ i, d: 0 });
        continue;
      }
      const b = await el.boundingBox();
      if (!b || !tBox) continue;
      const [cx, cy, tx, ty] = [
        b.x + b.width / 2,
        b.y + b.height / 2,
        tBox.x + tBox.width / 2,
        tBox.y + tBox.height / 2,
      ];
      const dist = Math.hypot(cx - tx, cy - ty);
      const sameRow = Math.abs(cy - ty) < Math.max(b.height, tBox.height);
      const sameCol = Math.abs(cx - tx) < Math.max(b.width, tBox.width);
      const ok =
        c.rel === 'near'
          ? dist <= 300 &&
            (await el.evaluate((e, t) => !e.contains(t as Node) && !(t as Node).contains(e), tEl))
          : c.rel === 'left of'
            ? cx < tBox.x && sameRow
            : c.rel === 'right of'
              ? cx > tBox.x + tBox.width && sameRow
              : c.rel === 'above'
                ? cy < tBox.y && sameCol
                : cy > tBox.y + tBox.height && sameCol;
      if (ok) keep.push({ i, d: dist });
    }
    if (c.rel === 'near' || c.rel.endsWith(' of') || c.rel === 'above' || c.rel === 'below')
      sorted = keep.sort((a, b) => a.d - b.d).map((k) => k.i);
    idx = keep.map((k) => k.i);
    if (sorted) idx = sorted;
  }
  if (!idx.length) throw new PbError('E_NOT_FOUND', 'no element matches the description and its context');
  const at = d.ordinal === undefined ? 0 : d.ordinal === -1 ? idx.length - 1 : d.ordinal - 1;
  if (idx[at] === undefined) throw new PbError('E_NOT_FOUND', `there is no element number ${d.ordinal}`);
  if (d.ordinal === undefined && !sorted && idx.length > 1) {
    throw new PbError('E_AMBIGUOUS', `${idx.length} elements match`, { fix: 'add an ordinal (the 2nd ...)' });
  }
  return loc.nth(idx[at]);
}

/** Resolve an element description to a Playwright locator. */
export async function locate(page: Page, d: Description, mode: StepMode = 'human'): Promise<Locator> {
  let root: Root = page;
  for (const c of d.context.filter((x) => x.rel === 'in')) {
    root = (await locate(page, c.target, mode)).first();
  }
  return pick(candidates(root, d, mode), d, page, mode);
}

/** Expand collapsed ancestors the way a person would, so the element can be seen. */
export async function revealLocator(loc: Locator): Promise<void> {
  const first = loc.first();
  if (!(await first.count()) || (await first.isVisible())) return;
  const list = await first.evaluateHandle((el) => {
    const out: Element[] = [];
    for (let a = el.parentElement; a; a = a.parentElement) {
      if (a.tagName === 'DETAILS' && !(a as HTMLDetailsElement).open) {
        const s = Array.from(a.children).find((c) => c.tagName === 'SUMMARY');
        if (s) out.unshift(s);
      }
      if (a.id) {
        const c = document.querySelector(`[aria-controls~="${CSS.escape(a.id)}"][aria-expanded="false"]`);
        if (c) out.unshift(c);
      }
    }
    return out;
  });
  for (const h of (await list.getProperties()).values()) {
    const el = h.asElement();
    if (el) await el.click();
  }
}

// ---------- running ----------

interface RunCtx {
  page: Page;
  mode: StepMode;
  timeout?: number;
  caller: Scope;
  prev?: Locator;
}

const text = (v?: string) => String(resolve(v ?? ''));

async function targetOf(a: StepAction, ctx: RunCtx): Promise<Locator> {
  const t = a.target as Target;
  if ('it' in t) {
    if (!ctx.prev) throw new PbError('E_INPUT', '"it" has nothing to refer to');
    return ctx.prev;
  }
  const loc = await locate(ctx.page, t, ctx.mode);
  if (ctx.mode === 'human') {
    // Collapsed content is hidden from the accessibility tree until a person opens it:
    // find it with hidden elements included, expand what a person would, then act.
    if ((await loc.count()) === 0) await revealLocator(await locate(ctx.page, t, 'full'));
    else await revealLocator(loc);
  }
  return loc;
}

const handlers = new Map<string, (ctx: StepContext, ...args: string[]) => unknown>();

export interface StepContext {
  page: Page;
  mode: StepMode;
  /** Locate an element from a description. */
  locate(description: string): Promise<Locator>;
}

/**
 * Add a project sentence. The pattern must match a whole phrase; capture groups are
 * passed to the handler. Example:
 *   defineStep(/log in as "(.+)"/, async ({ page }, user) => { ... });
 */
export function defineStep(pattern: RegExp, fn: (ctx: StepContext, ...args: string[]) => unknown): void {
  const name = `custom:${pattern.source}`;
  registerSentence(name, pattern);
  handlers.set(name, fn);
}

async function runAction(a: StepAction, ctx: RunCtx): Promise<unknown> {
  const { page, mode } = ctx;
  const timeout = ctx.timeout;
  const human = mode === 'human';
  if (a.verb === 'custom') {
    const fn = handlers.get(a.custom!)!;
    const { parseDescription } = await import('../describe/index.ts');
    return fn(
      { page, mode, locate: (d) => locate(page, parseDescription(d), mode) },
      ...(a.args ?? []).map((x) => text(x)),
    );
  }
  if (a.verb === 'navigate') {
    await page.goto(text(a.value));
    return;
  }
  if (a.verb === 'wait' && a.ms !== undefined) {
    await page.waitForTimeout(a.ms);
    return;
  }
  if (a.verb === 'scroll' && !a.target) {
    await page.mouse.wheel(0, (a.direction === 'up' ? -1 : 1) * (a.amount ?? 600));
    return;
  }
  if (a.verb === 'press' && !a.target) {
    await page.keyboard.press(text(a.value));
    return;
  }
  if (a.verb === 'assert' && (a.expect === 'title' || a.expect === 'url')) {
    const e = a.check === 'verify' ? expect.soft : expect;
    const v = text(a.value);
    const m = a.op === 'is' ? v : new RegExp(escRe(v));
    if (a.expect === 'title') await e(page).toHaveTitle(m, { timeout });
    else await e(page).toHaveURL(a.op === 'is' ? v : new RegExp(escRe(v)), { timeout });
    return;
  }
  if (a.verb === 'save' && !a.target) {
    const v = resolve(a.value ?? '');
    ctx.caller.set(a.saveAs!, v);
    return v;
  }
  if (a.verb === 'wait') {
    const t = a.target as Target;
    const loc = 'it' in t ? ctx.prev! : await locate(page, t, mode);
    await loc.first().waitFor({ state: a.gone ? 'hidden' : 'visible', timeout });
    ctx.prev = loc;
    return;
  }
  const loc = await targetOf(a, ctx);
  ctx.prev = loc;
  switch (a.verb) {
    case 'click':
      if (!human && !(await loc.isVisible())) return loc.dispatchEvent('click');
      return loc.click({ timeout });
    case 'dblclick':
      return loc.dblclick({ timeout });
    case 'rightclick':
      return loc.click({ button: 'right', timeout });
    case 'hover':
      return loc.hover({ timeout });
    case 'enter':
      if (human) {
        await loc.click({ timeout });
        await loc.press('End');
        return loc.pressSequentially(text(a.value), { timeout });
      }
      return loc.fill((await loc.inputValue({ timeout })) + text(a.value), { timeout });
    case 'overwrite':
      if (human) {
        await loc.click({ timeout });
        await loc.press('ControlOrMeta+a');
        return loc.pressSequentially(text(a.value), { timeout });
      }
      return loc.fill(text(a.value), { timeout });
    case 'clear':
      if (human) {
        await loc.click({ timeout });
        await loc.press('ControlOrMeta+a');
        return loc.press('Backspace');
      }
      return loc.fill('', { timeout });
    case 'select':
      await loc.selectOption({ label: text(a.value) }, { timeout });
      return;
    case 'check':
      return loc.check({ timeout, force: !human });
    case 'uncheck':
      return loc.uncheck({ timeout, force: !human });
    case 'press':
      return loc.press(text(a.value), { timeout });
    case 'scroll':
      if (human) {
        for (
          let k = 0;
          k < 30 &&
          !(await loc.first().evaluate((e) => {
            const r = e.getBoundingClientRect();
            return r.top >= 0 && r.bottom <= innerHeight;
          }));
          k++
        ) {
          const up = await loc.first().evaluate((e) => e.getBoundingClientRect().top < 0);
          await page.mouse.wheel(0, up ? -300 : 300);
          await page.waitForTimeout(30);
        }
        return;
      }
      return loc.scrollIntoViewIfNeeded({ timeout });
    case 'attach':
      return loc.setInputFiles(text(a.value), { timeout });
    case 'save': {
      const v = await loc.evaluate((e) => {
        const el = e as HTMLInputElement;
        return ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName)
          ? el.value
          : // biome-ignore lint/performance/useDomNodeTextContent: `save` keeps the rendered text a person sees (no hidden text, CSS-applied whitespace and case)
            (el as HTMLElement).innerText.trim();
      });
      ctx.caller.set(a.saveAs!, v);
      return v;
    }
    case 'assert': {
      const e = a.check === 'verify' ? expect.soft : expect;
      const v = a.value !== undefined ? text(a.value) : undefined;
      switch (a.expect) {
        case 'visible':
          return e(loc).toBeVisible({ timeout });
        case 'hidden':
          return e(loc).toBeHidden({ timeout });
        case 'enabled':
          return e(loc).toBeEnabled({ timeout });
        case 'disabled':
          return e(loc).toBeDisabled({ timeout });
        case 'checked':
          return e(loc).toBeChecked({ timeout });
        case 'unchecked':
          return e(loc).not.toBeChecked({ timeout });
        case 'focused':
          return e(loc).toBeFocused({ timeout });
        case 'contains':
          return e(loc).toContainText(v!, { timeout });
        case 'text':
          return e(loc).toHaveText(v!, { timeout });
        case 'value':
          return e(loc).toHaveValue(v!, { timeout });
      }
      throw new PbError('E_INPUT', `unknown check "${a.expect}"`);
    }
  }
  throw new PbError('E_INPUT', `unknown action "${a.verb}"`);
}

/**
 * A locator for a query (AND, OR, NOT, >>, colours, named selectors, element descriptions),
 * for example locateQuery('the "Save" Button AND NOT css=.ghost'). Works with expect().
 */
export function locateQuery(query: string, opts: { page?: Page; mode?: StepMode } = {}): Locator {
  const page = opts.page ?? currentPage();
  if (!page) throw new PbError('E_STATE', 'locateQuery() has no page', { fix: 'pass { page }' });
  const mode = opts.mode ?? 'human';
  return compileQuery(page, query, (r, d) => candidates(r, d, mode)).and(page.locator(OUTSIDE_OVERLAY));
}

void registerEngine();

/** Run a sentence on a page without a test step (used by tools such as the Workbench). */
export async function runSentence(
  page: Page,
  sentence: string,
  opts: { mode?: StepMode; timeout?: number } = {},
): Promise<unknown> {
  const plan = parseSentence(sentence);
  const ctx: RunCtx = { page, mode: opts.mode ?? 'human', timeout: opts.timeout, caller: data.scope };
  let result: unknown;
  for (const a of plan.actions) result = await runAction(a, ctx);
  return result;
}

/**
 * Run a reusable step sentence, e.g. await pb('click the "Save" Button').
 * Runs as one test.step titled with the sentence; returns the last action's result.
 */
export async function pb(sentence: string, opts: PbOptions = {}): Promise<unknown> {
  const plan = parseSentence(sentence);
  const ti = info();
  const page = opts.page ?? currentPage();
  if (!page) {
    throw new PbError('E_STATE', 'pb() has no page', {
      fix: "import test from 'playblocks', or pass { page }, or call usePage(page)",
    });
  }
  const projectMode = (ti?.project.use as { playblocksMode?: StepMode } | undefined)?.playblocksMode;
  const mode = opts.mode ?? projectMode ?? 'human';
  const caller = data.scope;
  return step(
    sentence,
    async () => {
      recordEvent({ type: 'plan', sentence, plan: plan.actions });
      const ctx: RunCtx = { page, mode, timeout: opts.timeout, caller };
      let result: unknown;
      for (const a of plan.actions) result = await runAction(a, ctx);
      return result;
    },
    { box: opts.box ?? true },
  );
}
