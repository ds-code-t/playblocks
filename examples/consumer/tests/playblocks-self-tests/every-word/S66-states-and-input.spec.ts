// The states a thing can be in, each with a thing that is not in it, and the ways of the mouse: with a
// key held, by the path it takes, and scrolling sideways.
import { expect } from '@playwright/test';
import { pb, test } from 'playblocks';

test.beforeEach(async ({ page }) => {
  void page;
  await pb('navigate to the "Board" Page');
});

test('fields: optional, read-only', async () => {
  await pb('ensure the "Phone" Textbox is optional');
  await expect(pb('ensure the "Code" Textbox is optional', { timeout: 500 })).rejects.toThrow(/is not optional/);
  await pb('ensure the "Number" Textbox is read-only');
  await expect(pb('ensure the "Phone" Textbox is read-only', { timeout: 500 })).rejects.toThrow(/is not read-only/);
});

test('fields: invalid and valid', async () => {
  await pb('ensure the "Email" Textbox is invalid, then ensure the "Phone" Textbox is valid');
  await expect(pb('ensure the "Phone" Textbox is invalid', { timeout: 500 })).rejects.toThrow(/is not invalid/);
  await expect(pb('ensure the "Email" Textbox is valid', { timeout: 500 })).rejects.toThrow(/is not valid/);
});

test('choices: unselected, the Selection, the Dropdown Selection', async () => {
  await pb('ensure the "Express" Option is unselected');
  await expect(pb('ensure the "Standard" Option is unselected', { timeout: 500 })).rejects.toThrow(/is not unselected/);
  await pb('ensure the Selection in the "Speed" Dropdown is "Standard"');
  await pb('select "Express" from the "Speed" Dropdown, then ensure the Dropdown Selection is "Express"');
});

test('parts of the page: busy, inert, interactive', async () => {
  await pb('ensure the "News" Region is busy, then ensure the "Behind" Region is inert');
  await expect(pb('ensure the "Behind" Region is busy', { timeout: 500 })).rejects.toThrow(/is not busy/);
  await expect(pb('ensure the "News" Region is inert', { timeout: 500 })).rejects.toThrow(/is not inert/);
  await pb('ensure the "Pay" Button is interactive');
  await expect(pb('ensure the "Ada" Text is interactive', { timeout: 500 })).rejects.toThrow(/is not interactive/);
});

test('seen or not: what is hidden is invisible to a person, and present under the hood', async () => {
  await pb('ensure the "Working" Text is invisible');
  await expect(pb('ensure the "Pay" Button is invisible', { timeout: 500 })).rejects.toThrow(/is not invisible/);
  await pb('ensure the "Pay" Button is present');
  await pb('under the hood, ensure the "Working" Text is present');
  await expect(pb('ensure the "Working" Text is present', { timeout: 500 })).rejects.toThrow(/nothing matches it/);
  await expect(
    pb('under the hood, ensure the "Refund" Button is present', { timeout: 500 }),
  ).rejects.toThrow(/nothing matches it/);
});

test('was: a check of how a thing stood, and still stands', async () => {
  await pb('ensure the "Pay" Button was enabled');
});

test('a click with a key held', async () => {
  await pb('alt-click the "Docs" Link, then ensure the "docs with Alt" Text is visible');
  await pb('meta-click the "Docs" Link, then ensure the "docs with Meta" Text is visible');
});

test('the path of the mouse', async ({ page }) => {
  // The page notes every place the mouse passes over.
  await page.evaluate(() => {
    const seen: number[][] = [];
    (window as unknown as { seen: number[][] }).seen = seen;
    document.addEventListener('mousemove', (e) => seen.push([Math.round(e.clientX), Math.round(e.clientY)]));
  });
  const passed = async () => {
    const all = await page.evaluate(() => (window as unknown as { seen: number[][] }).seen.splice(0));
    return { first: all[0]!, last: all.at(-1)!, all };
  };
  await pb('hover over the "Pay" Button');
  const start = (await passed()).last;
  await pb('horizontally hover over the 3rd "View" Button');
  const along = await passed();
  // Along first: while it moves sideways it stays at the height it started from.
  expect(along.all.some(([x, y]) => x !== start[0] && Math.abs(y! - start[1]!) <= 1)).toBe(true);
  expect(along.all.some(([x, y]) => Math.abs(x! - start[0]!) <= 1 && Math.abs(y! - start[1]!) > 1)).toBe(false);
  await pb('hover over the "Pay" Button');
  await passed();
  await pb('vertically hover over the 3rd "View" Button');
  const down = await passed();
  // Up or down first: while it moves that way it stays at the side it started from.
  expect(down.all.some(([x, y]) => Math.abs(x! - start[0]!) <= 1 && Math.abs(y! - start[1]!) > 1)).toBe(true);
  expect(down.all.some(([x, y]) => x !== start[0] && Math.abs(y! - start[1]!) <= 1)).toBe(false);
  await pb('straight hover over the "Pay" Button');
  expect((await passed()).last).toEqual(start);
});

test('scrolling sideways, and back', async ({ page }) => {
  const x = () => page.evaluate(() => Math.round(window.scrollX));
  await pb('scroll right by 900');
  expect(await x()).toBe(900);
  await pb('scroll left by 300');
  expect(await x()).toBe(600);
});

// Fails today: the words in front are taken for what is chosen, not for the dropdown (docs/open-items.md, "Bugs").
test.fail('a Dropdown Selection is named by its dropdown', async () => {
  await pb('ensure the "Speed" Dropdown Selection is "Standard"', { timeout: 1000 });
});

// Fails today: the word is read and then not heeded, so the step waits (docs/open-items.md, "Bugs").
test.fail('immediately looks once and does not wait', async ({ page }) => {
  await page.evaluate(() => {
    setTimeout(() => document.body.insertAdjacentHTML('beforeend', '<button>Late</button>'), 1500);
  });
  await expect(pb('immediately click the "Late" Button')).rejects.toThrow(/no Button is called "Late"/);
});
