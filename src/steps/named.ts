// Named elements on a page: what the step grammar calls when a loop names its member
// (`for every Row as "order":`) or a step saves an element, and when a step's target is
// `{{order.live}}` or `{{order.query}}`. The data module keeps the named element (description,
// trusted key, snapshot) and its default value; this file reads them off a page, or off an app's
// frame, and finds them again.
import type { Locator } from '@playwright/test';
import {
  currentScope,
  type ElementSnapshot,
  findNamed,
  isNamedRef,
  type NamedElement,
  type NamedFound,
  namedElement,
  nameElement,
  onNamedFallback,
  useNamedFallback,
  useTypeDefaultValue,
} from '../data/index.ts';
import { categoryWord, type Description, getCategory, thingReader } from '../element-types/index.ts';
import { PbError } from '../registry/index.ts';
import { flagStep, recordEvent } from '../records/index.ts';
import { currentSettings } from '../settings/index.ts';
import { onlyReference } from '../template/index.ts';
import { type DriverHost, HeldNode } from './finder.ts';
import type { Target } from './grammar.ts';
import type { PageNode } from './lexrun.ts';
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

/** The attributes trusted as unique keys when nothing else says. */
const TRUSTED = ['id', 'data-testid', 'data-test-id', 'data-test', 'data-qa', 'data-key', 'data-id', 'name'];

/** A trusted key: the element's own trusted attribute, and its nearest container's. */
interface TrustedKey {
  /** `attr=value` of the element itself, if it has one. */
  own?: string;
  /** `attr=value` of the nearest ancestor with a trusted key (plain wrappers skipped). */
  anchor?: string;
  /** Tag and role, so a key is never taken for an element of another kind. */
  tag: string;
  role?: string;
}

/** Read a snapshot of one element's values (only that element) and its trusted key. */
async function readElement(loc: Locator): Promise<{ snapshot: ElementSnapshot; key: TrustedKey }> {
  return loc.evaluate((el: Element, trusted: string[]) => {
    const h = el as HTMLInputElement;
    const sel = el as HTMLSelectElement;
    const keyOf = (e: Element): string | undefined => {
      for (const a of trusted) {
        const v = e.getAttribute(a);
        if (v) return `${a}=${v}`;
      }
      return undefined;
    };
    let anchor: string | undefined;
    for (let p = el.parentElement; p; p = p.parentElement) {
      const k = keyOf(p);
      if (k) {
        anchor = k;
        break;
      }
    }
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
    const snapshot: Record<string, unknown> = {
      text: ((el as HTMLElement).textContent ?? el.textContent ?? '').trim(),
      tag,
      ...(role ? { role } : {}),
      ...(value !== undefined ? { value } : {}),
      ...(checked !== undefined ? { checked } : {}),
      ...(el.getAttribute('aria-label') ? { name: el.getAttribute('aria-label') } : {}),
      disabled:
        (h as { disabled?: boolean }).disabled === true || el.getAttribute('aria-disabled') === 'true',
    };
    return {
      snapshot,
      key: {
        ...(keyOf(el) ? { own: keyOf(el) } : {}),
        ...(anchor ? { anchor } : {}),
        tag,
        ...(role ? { role } : {}),
      },
    };
  }, TRUSTED);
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
export function readTarget(desc: string): Target {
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
export function nameNode(name: string, h: DriverHost, n: PageNode, description: string): NamedElement {
  const { attributes: _attributes, ...shown } = copyOf(n.snap, n.node);
  const value = n.snap.heldValue(n.node);
  const snapshot = { ...shown, ...(value !== undefined ? { value } : {}), role: n.node.role };
  return nameElement(
    name,
    { type: typeNamed(description), description, key: new HeldNode(h, n.snap, n.node), snapshot },
    currentScope(),
  );
}

/** What holds a named element in the app it is in; undefined for one named on a page. */
const heldKey = (el: NamedElement | undefined): HeldNode | undefined =>
  el?.key instanceof HeldNode ? el.key : undefined;

/** Which app a named element is in; undefined for one named on a test's page. */
export const namedInApp = (ref: NamedTarget): HeldNode | undefined => heldKey(namedElement(ref.$named));

/** Find an element named in an app again, by its identity or by its description there. */
export async function findNamedNode(
  ref: NamedTarget,
  h: DriverHost,
  byDescription: (t: Target) => Promise<PageNode | undefined>,
): Promise<PageNode> {
  const el = namedElement(ref.$named)!;
  if (!namedInApp(ref)?.isIn(h))
    throw new PbError('E_STATE', `{{${ref.$named}}} names an element of another page or app`, {
      possibleCause:
        'this may be because it was named before the step moved here; the step runs where the element is ("switch to the 1st Browser" moves to a browser)',
    });
  const got = await findNamed<PageNode>(el, ref.via, {
    byKey: async (e) => heldKey(e)?.now(h),
    byDescription: (e) => byDescription(readTarget(e.description)),
  });
  if (got.warning) recordEvent({ type: 'log', level: 'warn', msg: got.warning });
  return got.found;
}

/**
 * Name an element found on a page (`as "order"`, or a save of an element): its description, trusted
 * key and snapshot are kept under the name in the current step, so `{{order}}` reads its default
 * value at any depth inside.
 */
export async function nameLocator(
  name: string,
  loc: Locator,
  o: { type: string; description: string },
): Promise<NamedElement> {
  const { snapshot, key } = await readElement(loc);
  return nameElement(name, { type: o.type, description: o.description, key, snapshot }, currentScope());
}

const cssAttr = (kv: string) => {
  const at = kv.indexOf('=');
  return `[${kv.slice(0, at)}=${JSON.stringify(kv.slice(at + 1))}]`;
};

/** The CSS for an element by its trusted key alone, or undefined when it has none. */
function keyCss(key: TrustedKey): string | undefined {
  if (!key.own) return undefined;
  const own = `${key.tag}${cssAttr(key.own)}`;
  return key.anchor ? `${cssAttr(key.anchor)} ${own}` : own;
}

/**
 * Find a named element again for a step: `via` live (identity) or query (its description, run by
 * the grammar's own finder). Falls back to the other as the `namedFallback` setting says. `byKey`
 * finds the one element a CSS selector names, or nothing when it names none or several.
 */
export async function findNamedLocator(
  nameOrRef: string | { $named: string; via: 'live' | 'query' },
  byKey: (css: string) => Promise<Locator | undefined>,
  byDescription: (description: string, el: NamedElement) => Promise<Locator | undefined>,
): Promise<NamedFound<Locator>> {
  const ref = typeof nameOrRef === 'string' ? { $named: nameOrRef, via: 'live' as const } : nameOrRef;
  if (!isNamedRef(ref)) throw new PbError('E_INPUT', 'not a named element reference');
  const el = namedElement(ref.$named);
  if (!el)
    throw new PbError('E_STATE', `nothing is named "${ref.$named}" here`, {
      possibleCause: `this may be because the name belongs to a loop or step that has finished (names live in the step that made them and the steps inside it)`,
    });
  return findNamed(el, ref.via, {
    byKey: async (e) => {
      const css = keyCss(e.key as TrustedKey);
      return css ? byKey(css) : undefined;
    },
    byDescription: (e) => byDescription(e.description, e),
  });
}
