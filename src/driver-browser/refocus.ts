// What had the focus on a page, given it back after something else took it: as a person clicks back into the field
// they were in. It runs in Playwright's isolated world, and the page hears what it hears of any change of the focus.
import type { Page } from '@playwright/test';
import { focused } from './held.ts';

/** What has the focus, and what is chosen in it where it is edited in place: a field of the browser's keeps that itself. */
interface Stands {
  at: HTMLElement;
  chosen?: Range;
}

/** Asked of the element that has the focus. Serialized. */
function stands(this: Element): Stands {
  const at = this as HTMLElement;
  const chosen = at.isContentEditable ? getSelection() : undefined;
  return chosen?.rangeCount ? { at, chosen: chosen.getRangeAt(0).cloneRange() } : { at };
}

/** Whether what had the focus has it again; where nothing had it, nothing has. Serialized. */
function hasAgain(this: Stands): boolean {
  const { at, chosen } = this;
  if (at === document.body || at === document.documentElement) {
    if (window !== window.top) window.focus();
    let now = document.activeElement;
    while (now?.shadowRoot?.activeElement) now = now.shadowRoot.activeElement;
    (now as HTMLElement | null)?.blur?.();
    return true;
  }
  if (!at.isConnected) return false;
  at.focus({ preventScroll: true });
  if (chosen) {
    const all = getSelection();
    all?.removeAllRanges();
    all?.addRange(chosen);
  }
  return (at.getRootNode() as Document | ShadowRoot).activeElement === at;
}

/** What has the focus on a page now, to be given it back. */
interface KeptFocus {
  /** Give it back; false where it is gone, or takes it no more. */
  back(): Promise<boolean>;
  free(): void;
}

/** Keep what has the focus on a page; undefined where that cannot be told. */
export async function keepFocus(page: Page): Promise<KeptFocus | undefined> {
  const kept = await (await focused(page))?.hold(stands);
  return kept && { back: async () => (await kept.ask(hasAgain)) === true, free: () => kept.free() };
}
