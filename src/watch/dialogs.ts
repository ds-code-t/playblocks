// Who hears the Dialogs of a browser (alert, confirm, prompt, "leave this page?"). A page with a listener waits
// for an answer, and one with none has its Dialog dismissed by Playwright. PlayBlocks listens on the browser's
// context, not on each page: a tab that asks as it loads does so before anybody is told of the tab.
import type { BrowserContext, Dialog } from '@playwright/test';

/** How many of PlayBlocks' own listen to each browser. */
const ours = new WeakMap<BrowserContext, number>();

export function hearDialogs(context: BrowserContext, hear: (d: Dialog) => unknown): void {
  ours.set(context, (ours.get(context) ?? 0) + 1);
  context.on('dialog', hear);
}

/** Whether the test's own code listens to the Dialogs of the page that opened one. */
export function heardByTest(d: Dialog, context: BrowserContext): boolean {
  const heard = (from: unknown) => (from as { listenerCount(event: string): number }).listenerCount('dialog');
  const page = d.page();
  return (page ? heard(page) : 0) + heard(context) > (ours.get(context) ?? 0);
}
