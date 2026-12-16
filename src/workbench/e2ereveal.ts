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

// The profile on the right: a breadcrumb, one menu, and two tabs (Blocks, Definitions) of trees.

/**
 * Show a kind's entries in the profile's tree: its tab (Blocks or Definitions), its group, and its
 * branch unfolded, as a person unfolds them.
 */
export async function openKind(page: Page, kind: string): Promise<void> {
  await page.evaluate(
    (k) => (window as unknown as { pbProfiles: { openKind(k: string): unknown } }).pbProfiles.openKind(k),
    kind,
  );
  const branch = page.locator(`[data-branch="kind:${kind}"]`);
  // A kind alone in its group lists its entries straight under the group: no branch of its own.
  if (!(await branch.count())) return;
  if ((await branch.first().getAttribute('aria-expanded')) !== 'true')
    await branch.first().locator(':scope > .pf-twisty').click();
  // Settings go one level further, by area: each area unfolded.
  const folded = branch.first().locator('[data-branch^="area:"][aria-expanded="false"] > .pf-twisty');
  while (await folded.count()) await folded.first().click();
}

/** Go to a profile inside the one shown (the chevron after its crumb), by its pointer: project/Pega. */
export async function openChild(page: Page, pointer: string): Promise<void> {
  await page.click('.pf-crumbs .pf-crumb.on + .pf-kids');
  const label = pointer === 'project' ? 'Project' : pointer.split('/').at(-1);
  await page.click(`.dv-menu button:text-is("${label}")`);
  await page.locator(`.pf-crumb.on[data-profile="${pointer}"]`).waitFor();
}

/** One of the profile's named actions, from its one menu (Profile ▾). */
export async function profileAction(page: Page, label: string): Promise<void> {
  await page.click('.pf-crumbs .pf-menu-btn');
  await page.click(`.dv-menu button:has-text("${label}")`);
}
