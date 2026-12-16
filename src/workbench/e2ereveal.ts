// The Workbench keeps buttons in menus and tabs (GUI plan W1), keeping their ids. A test that
// clicks one first asks the page to show what holds it, as a person opens the menu.
import type { Page } from '@playwright/test';

export async function clickMoved(page: Page, selector: string): Promise<void> {
  await page.evaluate(
    (s) => (window as unknown as { pbShell?: { reveal(s: string): boolean } }).pbShell?.reveal(s),
    selector,
  );
  await page.click(selector);
}

// The profile on the right (Dan, 2026-12-16): a breadcrumb, one menu, and one tree by kind.

/** Open a kind's branch in the profile's tree (and the group it sits in), as a person unfolds it. */
export async function openKind(page: Page, kind: string): Promise<void> {
  const branch = page.locator(`[data-branch="kind:${kind}"]`);
  // Its group may be folded: the group that holds it opens first, as a person unfolds it.
  if (!(await branch.count()))
    await page.evaluate(
      (k) => (window as unknown as { pbProfiles: { openKind(k: string): unknown } }).pbProfiles.openKind(k),
      kind,
    );
  await branch.first().waitFor();
  if ((await branch.first().getAttribute('aria-expanded')) !== 'true')
    await branch.first().locator(':scope > .pf-twisty').click();
}

/** Go to a profile inside the one shown (the breadcrumb's ›▾), by its pointer: project/Pega. */
export async function openChild(page: Page, pointer: string): Promise<void> {
  await page.click('.pf-crumbs .pf-kids');
  const label = pointer === 'project' ? 'Project' : pointer.split('/').at(-1);
  await page.click(`.dv-menu button:text-is("${label}")`);
  await page.locator(`.pf-crumb.on[data-profile="${pointer}"]`).waitFor();
}

/** One of the profile's named actions, from its one menu (Profile ▾). */
export async function profileAction(page: Page, label: string): Promise<void> {
  await page.click('.pf-crumbs .pf-menu-btn');
  await page.click(`.dv-menu button:has-text("${label}")`);
}
