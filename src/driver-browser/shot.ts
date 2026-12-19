// Every picture Playwright takes goes through here, so each is taken the same way: with the text
// caret left as it is. Playwright's default hides the caret by writing a style onto every field of
// the page for the instant of the shot, a change the page can see (AGENTS.md principle 19);
// `caret: 'initial'` writes nothing.

/** What Playwright pictures: a page, a locator or an element handle. */
interface Pictured<O> {
  screenshot(options?: O): Promise<Buffer>;
}

/**
 * A picture of a page, a locator or an element, with Playwright's own options (all but the caret:
 * it is always left as the page shows it, so nothing is written into the page for the picture).
 */
export function shot<O extends { caret?: 'hide' | 'initial' }>(
  target: Pictured<O>,
  options?: Omit<O, 'caret'>,
): Promise<Buffer> {
  return target.screenshot({ ...options, caret: 'initial' } as O);
}
