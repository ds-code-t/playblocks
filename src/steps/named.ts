// Named elements on a page: what the step grammar calls when a loop names its member
// (`for every Row as "order":`) or a step saves an element, and when a step's target is
// `{{order.live}}` or `{{order.query}}`. The data module keeps the named element (description,
// identity, snapshot) and its default value; this file reads them off a page, or off an app's
// frame, and finds them again: one way, on a page and in an app.
import type { Locator, Page } from '@playwright/test';
import {
  currentScope,
  type ElementSnapshot,
  findNamed,
  type NamedElement,
  namedElement,
  nameElement,
  onNamedFallback,
  useNamedFallback,
  useTypeDefaultValue,
} from '../data/index.ts';
import { categoryWord, type Description, getCategory, thingReader } from '../element-types/index.ts';
import type { Operand } from '../lexicon/index.ts';
import { PbError } from '../registry/index.ts';
import { flagStep, recordEvent } from '../records/index.ts';
import { currentSettings } from '../settings/index.ts';
import { onlyReference } from '../template/index.ts';
import { type DriverHost, type DriverState, HeldNode } from './finder.ts';
import { type StepAction, type Target, word } from './grammar.ts';
import { lexMembers, type PageNode } from './lexrun.ts';
import { KeptOnPage, nodeNow } from './pagefind.ts';
import { copyOf } from './seen.ts';

// Each type's definition sets its default value (`defaultValue` in its definition).
useTypeDefaultValue((type) => getCategory(type)?.defaultValue);
useNamedFallback(() => {
  const v = (currentSettings() as { namedFallback?: string }).namedFallback;
  return v === 'error' || v === 'silent' ? v : 'warn';
});
onNamedFallback((why) => {
  recordEvent({ type: 'note', kind: 'named-fallback', message: why });
  flagStep('named-fallback', why);
});

/** Read a snapshot of one element's values (only that element). */
async function readElement(loc: Locator): Promise<ElementSnapshot> {
  return loc.evaluate((el: Element) => {
    const h = el as HTMLInputElement;
    const sel = el as HTMLSelectElement;
    const tag = el.tagName.toLowerCase();
    const role = el.getAttribute('role') ?? undefined;
    const aria = el.getAttribute('aria-checked') ?? el.getAttribute('aria-pressed');
    const checked =
      tag === 'input' && (h.type === 'checkbox' || h.type === 'radio')
        ? h.checked
        : aria === 'true'
          ? true
          : aria === 'false'
            ? false
            : undefined;
    const value =
      tag === 'select'
        ? [...sel.selectedOptions].map((o) => o.text.trim()).join(', ')
        : tag === 'input' || tag === 'textarea'
          ? h.value
          : (el as HTMLElement).isContentEditable
            ? (el as HTMLElement).textContent
            : undefined;
    return {
      text: ((el as HTMLElement).textContent ?? el.textContent ?? '').trim(),
      tag,
      ...(role ? { role } : {}),
      ...(value !== undefined ? { value } : {}),
      ...(checked !== undefined ? { checked } : {}),
      ...(el.getAttribute('aria-label') ? { name: el.getAttribute('aria-label') } : {}),
      disabled:
        (h as { disabled?: boolean }).disabled === true || el.getAttribute('aria-disabled') === 'true',
    };
  });
}

/** A loop's member: the set the loop went through, and its place in it, from 0. */
export interface Member {
  of: Operand;
  k: number;
}

/** Where a named element was looked for, for its description to be looked for there again. */
export interface LookedIn<H> {
  state: DriverState;
  /** The element it was looked for in, held: a ref of its own would end with a redraw. */
  area?: H;
  member?: Member;
}

/** The place a phrase looks in, kept with the name it gives; `hold` keeps the element a ref names there. */
export async function keepPlace<H>(
  { scope, with: placed, apart }: DriverState,
  hold: (ref: string) => Promise<H | undefined>,
  member?: Member,
): Promise<LookedIn<H>> {
  const ref = typeof scope === 'string' ? /^ref=(\S+)$/.exec(scope)?.[1] : undefined;
  const area = ref === undefined ? undefined : await hold(ref);
  return { state: { scope, with: placed, apart }, ...(area ? { area } : {}), ...(member ? { member } : {}) };
}

/** Where the thing a phrase names was looked for: a context's own thing, before the place it made. */
export const lookedFrom = (a: StepAction, now: DriverState): DriverState =>
  (a.word === word('in') && now.from) || now;

/**
 * How a named element is found again: itself, held by its identity, and its description where it was
 * looked for. It shows nothing of itself to what walks a saved value (the log, the masks).
 */
class NamedBy<H> {
  readonly #held: H;
  readonly #from: LookedIn<H>;

  constructor(held: H, from: LookedIn<H>) {
    this.#held = held;
    this.#from = from;
  }
  get held(): H {
    return this.#held;
  }
  get from(): LookedIn<H> {
    return this.#from;
  }
}

/** A reference that is a phrase's whole target and names an element: {{order}}, {{order.live}}, {{order.query}}. */
export interface NamedTarget {
  $named: string;
  via: 'live' | 'query';
}

export function namedTarget(t?: Target): NamedTarget | undefined {
  if (!t || 'it' in t) return undefined;
  const d = t as Description;
  if (d.category || d.text === undefined || d.context.length) return undefined;
  const m = /^([A-Za-z_$][\w$-]*)(?:\.(live|query))?$/.exec(onlyReference(d.text) ?? '');
  if (!m || !namedElement(m[1])) return undefined;
  return { $named: m[1], via: (m[2] as 'live' | 'query' | undefined) ?? 'live' };
}

/** A description read back from its text (a named element's stored description), as a step reads it. */
function readTarget(desc: string): Target {
  return thingReader()(desc);
}

/** The type a description names, by its word (`Row`), as a named element keeps it. */
export function typeNamed(what: string): string {
  let type: string | undefined;
  try {
    type = thingReader()(what).category;
  } catch {
    type = undefined;
  }
  const one = type ? (categoryWord(type)?.singular ?? type) : 'Element';
  return one[0].toUpperCase() + one.slice(1);
}

/** Name an element found in an app: held by its identity in the app's frame. */
export function nameNode(
  name: string,
  h: DriverHost,
  n: PageNode,
  description: string,
  from: LookedIn<HeldNode>,
): NamedElement {
  const { attributes: _attributes, ...shown } = copyOf(n.snap, n.node);
  const value = n.snap.heldValue(n.node);
  const snapshot = { ...shown, ...(value !== undefined ? { value } : {}), role: n.node.role };
  const key = new NamedBy(new HeldNode(h, n.snap, n.node), from);
  return nameElement(name, { type: typeNamed(description), description, key, snapshot }, currentScope());
}

/** Name an element found on a page (`as "order"`, or a save of an element), as `nameNode` does one of an app. */
export async function nameLocator(
  name: string,
  loc: Locator,
  o: { type: string; description: string; from: LookedIn<KeptOnPage> },
): Promise<NamedElement> {
  const snapshot = await readElement(loc);
  const key = new NamedBy(new KeptOnPage(loc), o.from);
  // Its text as a check reads it (a style's capitals, no part that is not shown), where the frame holds it.
  const text = (await nodeNow(loc))?.node.text.trim();
  if (text) snapshot.text = text;
  return nameElement(name, { type: o.type, description: o.description, key, snapshot }, currentScope());
}

/** The place an app's phrases look in, kept with a name. */
export const keepAppPlace = (h: DriverHost, st: DriverState, member?: Member): Promise<LookedIn<HeldNode>> =>
  keepPlace(
    st,
    async (ref) => {
      const at = h.last?.byRef.get(ref);
      return at && new HeldNode(h, h.last!, at);
    },
    member,
  );

/** Which app a named element is in; undefined for one named on a test's page. */
export function namedInApp(ref: NamedTarget): HeldNode | undefined {
  const by = namedElement(ref.$named)?.key;
  return by instanceof NamedBy && by.held instanceof HeldNode ? by.held : undefined;
}

/** What finding a named element again takes of where it is: an app's frame, or a page. */
interface NamedPlace<H, T> {
  /** The element held, there now. */
  now(held: H): Promise<T | undefined>;
  /** Its ref in the frame now. */
  ref(found: T): Promise<string | undefined>;
  /** What its description names, looked for in a place: a thing, or a loop's member by its place in the set. */
  look(what: Target | Member, state: DriverState): Promise<T | undefined>;
}

/**
 * Find a named element again for a step: `via` live (itself, by its identity) or query (its
 * description, looked for where it was found the first time). Falls back to the other as the
 * `namedFallback` setting says.
 */
async function findKept<H, T>(ref: NamedTarget, p: NamedPlace<H, T>): Promise<T> {
  const el = namedElement(ref.$named);
  if (!el)
    throw new PbError('E_STATE', `nothing is named "${ref.$named}" here`, {
      possibleCause: `this may be because the name belongs to a loop or step that has finished (names live in the step that made them and the steps inside it)`,
    });
  const { held, from } = el.key as NamedBy<H>;
  const got = await findNamed<T>(el, ref.via, {
    byKey: () => p.now(held),
    async byDescription() {
      const state = { ...from.state };
      if (from.area) {
        // The place itself gone, the description alone could name another one.
        const area = await p.now(from.area);
        const at = area && (await p.ref(area));
        if (!at) return undefined;
        state.scope = `ref=${at}`;
      }
      try {
        return await p.look(from.member ?? readTarget(el.description), state);
      } catch (e) {
        if (e instanceof PbError) return undefined;
        throw e;
      }
    },
  });
  if (got.warning) recordEvent({ type: 'log', level: 'warn', msg: got.warning });
  return got.found;
}

/** Find an element named in an app again. */
export function findNamedNode(
  ref: NamedTarget,
  h: DriverHost,
  look: NamedPlace<HeldNode, PageNode>['look'],
): Promise<PageNode> {
  if (!namedInApp(ref)?.isIn(h))
    throw new PbError('E_STATE', `{{${ref.$named}}} names an element of another page or app`, {
      possibleCause:
        'this may be because it was named before the step moved here; the step runs where the element is ("switch to the 1st Browser" moves to a browser)',
    });
  return findKept<HeldNode, PageNode>(ref, {
    now: (held) => held.now(h),
    ref: async (n) => n.node.ref,
    look,
  });
}

/** Find an element named on a page again, on the page in focus. */
export function findNamedLocator(
  ref: NamedTarget,
  page: Page,
  look: NamedPlace<KeptOnPage, Locator>['look'],
): Promise<Locator> {
  return findKept<KeptOnPage, Locator>(ref, {
    now: (held) => held.now(page),
    ref: async (l) => (await nodeNow(l))?.node.ref,
    look,
  });
}

/** A loop's member in the set as it is now, waited for as a step waits for its thing. */
export async function memberNow(
  m: Member,
  ev: Parameters<typeof lexMembers>[1],
  timeout: number,
): Promise<PageNode | undefined> {
  const end = Date.now() + timeout;
  for (;;) {
    const got = await lexMembers(m.of, ev);
    const n = got && 'nodes' in got ? got.nodes[m.k] : undefined;
    if (n || Date.now() >= end) return n;
    await new Promise((r) => setTimeout(r, 200));
  }
}
