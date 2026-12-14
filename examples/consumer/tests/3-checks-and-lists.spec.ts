// Checks: the quote style picks how text compares; explicit lists apply to every item (or any).
import { data, pb, test } from 'playblocks';

test('compare modes from the quote style', async ({ page }) => {
  void page;
  await pb('navigate to the "Home" Page');
  data.set('hw', 'Hello   World');
  // "..." normal: spaces cleaned up, case kept.
  await pb('ensure "{{hw}}" is "Hello World"');
  // '...' ignores case.
  await pb('ensure "{{hw}}" loosely equals "hello world"');
  // `...` is exact: nothing cleaned up, so this check would fail.
  await pb('verify "{{hw}}" does not literally equal "Hello World"');
  // ~...~ compares letters only.
  await pb("ensure ~Hello, World!~ is ~HelloWorld~");
  // Numbers compare as numbers first; equality can take a margin.
  await pb('ensure "12.50" equals "12.5"');
  await pb('ensure "12.504" equals "12.5" within \'0.01\'');
  // The same styles work on a page element's text.
  await pb('ensure the "Hello World" Text is visible');
});

test('explicit lists: all of (...) and any of (...)', async () => {
  await pb('navigate to the "Home" Page');
  await pb('ensure all of (the "Save" Button and the "Cancel" Button) are visible');
  await pb('ensure any of (the "Delete" Button and the "Save" Button) are visible');
});
