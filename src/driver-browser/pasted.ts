// A paste as the page hears of it. DevTools can put a text into what has the focus, and tells the page
// of an input alone: a page that takes a pasted code apart over its boxes, or that wants no paste in a
// field, listens for the paste itself. A real one takes the text from the computer's clipboard, which is
// the person's and is shared by every test that runs there. So the page is told of the paste by an event
// with the text in it, from an isolated world, and the text goes in only where the page leaves that to
// the browser, as with a person's paste.
import type { Page } from '@playwright/test';
import { askDocuments } from './held.ts';

/**
 * Tell what has the focus in this document of a paste: whether the page took it itself. Undefined where
 * the focus is in another document. It runs in an isolated world (serialized: nothing outside it is used).
 */
function tell(text: string): boolean | undefined {
  if (!document.hasFocus() || /^i?frame$/i.test(document.activeElement?.tagName ?? '')) return undefined;
  let at = document.activeElement ?? document.body;
  while (at.shadowRoot?.activeElement) at = at.shadowRoot.activeElement;
  const clipboardData = new DataTransfer();
  clipboardData.setData('text/plain', text);
  return !at.dispatchEvent(
    new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true, composed: true }),
  );
}

/** Tell a page of a paste: whether it took the text itself, and none is to be put in. */
export const tookPaste = async (page: Page, text: string): Promise<boolean> =>
  (await askDocuments(page, tell, text)) ?? false;
