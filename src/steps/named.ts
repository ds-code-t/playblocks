// Named elements on a page (batch 21, G170): what the step grammar calls when a loop names its member
// (`for every Row as "order":`) or a step saves an element, and when a step's target is
// `{{order.live}}` or `{{order.query}}`. The data module keeps the named element (description,
// trusted key, snapshot) and its default value; this file reads them off a page and finds them again.
import type { Locator, Page } from '@playwright/test';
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
import { getCategory } from '../describe/index.ts';
import { PbError } from '../registry/index.ts';
import { flagStep, recordEvent } from '../records/index.ts';
import { currentSettings } from './settings.ts';

// Each type's definition sets its default value (`defaultValue` in its definition, G170).
useTypeDefaultValue((type) => getCategory(type)?.defaultValue);
useNamedFallback(() => {
  const v = (currentSettings() as { namedFallback?: string }).namedFallback;
  return v === 'error' || v === 'silent' ? v : 'warn';
});
onNamedFallback((why) => {
  recordEvent({ type: 'note', kind: 'named-fallback', message: why });
  flagStep('named-fallback', why);
});

/** The attributes trusted as unique keys when nothing else says (batch 14's defaults). */
const TRUSTED = ['id', 'data-testid', 'data-test-id', 'data-test', 'data-qa', 'data-key', 'data-id', 'name'];

/** A trusted key: the element's own trusted attribute, and its nearest container's (batch 14). */
export interface TrustedKey {
  /** `attr=value` of the element itself, if it has one. */
  own?: string;
  /** `attr=value` of the nearest ancestor with a trusted key (plain wrappers skipped). */
  anchor?: string;
  /** Tag and role, so a key is never taken for an element of another kind. */
  tag: string;
  role?: string;
}

/** Read a snapshot of one element's values (only that element) and its trusted key. */
export async function readElement(loc: Locator): Promise<{ snapshot: ElementSnapshot; key: TrustedKey }> {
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
            ? (el as HTMLElement).innerText
            : undefined;
    const snapshot: Record<string, unknown> = {
      text: ((el as HTMLElement).innerText ?? el.textContent ?? '').trim(),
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

/** A locator for an element by its trusted key alone, or undefined when it has none. */
export function keyLocator(root: Page | Locator, key: TrustedKey): Locator | undefined {
  if (!key.own) return undefined;
  const own = `${key.tag}${cssAttr(key.own)}`;
  return root.locator(key.anchor ? `${cssAttr(key.anchor)} ${own}` : own);
}

/**
 * Find a named element again for a step: `via` live (identity) or query (its description, run by
 * the grammar's own finder). Falls back to the other as the `namedFallback` setting says.
 */
export async function findNamedLocator(
  nameOrRef: string | { $named: string; via: 'live' | 'query' },
  root: Page | Locator,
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
      const loc = keyLocator(root, e.key as TrustedKey);
      if (!loc) return undefined;
      return (await loc.count()) === 1 ? loc : undefined;
    },
    byDescription: async (e) => {
      const loc = await byDescription(e.description, e);
      if (!loc) return undefined;
      return (await loc.count()) > 0 ? loc.first() : undefined;
    },
  });
}
