// The Workbench moved many buttons into menus and Inspector tabs (GUI plan W1), keeping their ids.
// A test that clicks one first asks the page to show what holds it, as a person opens the menu.
import type { Page } from '@playwright/test';

export async function clickMoved(page: Page, selector: string): Promise<void> {
  await page.evaluate(
    (s) => (window as unknown as { pbShell?: { reveal(s: string): boolean } }).pbShell?.reveal(s),
    selector,
  );
  await page.click(selector);
}
