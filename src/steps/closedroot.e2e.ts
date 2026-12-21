// What stands inside a closed shadow root is found, acted on, checked and named as anything else on
// the page: the frame holds it, and the pin holds its element from outside the page's own world.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chromium } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { runSentence } from './run.ts';

test('steps act on and check what is inside a closed shadow root, a frame in it too, and leave nothing on the page', async (t) => {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setContent(`<h1>Card</h1><div id="host"></div><script>
    const root = document.getElementById('host').attachShadow({ mode: 'closed' });
    root.innerHTML = '<label>Name <input required></label><label><input type="checkbox"> Terms</label>' +
      '<label>Size <select><option>Small</option><option>Large</option></select></label>' +
      '<button disabled>Pay</button><p></p><iframe srcdoc="&lt;button>Framed&lt;/button>"></iframe>';
    const [name, terms] = root.querySelectorAll('input');
    terms.onchange = () => { root.querySelector('button').disabled = !terms.checked; };
    root.querySelector('button').onclick = () => { root.querySelector('p').textContent = 'Paid by ' + name.value; };
    window.__names = 0;
    window.__names = Object.getOwnPropertyNames(window).length;
  </script>`);
  const run = (line: string) => runSentence(page, line, { timeout: 3000 });
  await run('ensure the "Pay" Button is disabled');
  await run('ensure the "Name" Textbox is required');
  await run('enter "Ada" into the "Name" Textbox');
  await run('ensure the "Name" Textbox value is "Ada"');
  await run('select "Large" from the "Size" Dropdown');
  await run('ensure the "Size" Dropdown options equal "Small" and "Large"');
  await run('click the "Terms" Checkbox, then ensure it is checked');
  await run('click the "Pay" Button, then ensure the "Paid by Ada" Text is visible');
  await run('click the "Framed" Button');
  await assert.rejects(run('ensure the "Terms" Checkbox is unchecked'), /checked/);
  assert.deepEqual(
    await page.evaluate(
      '[Object.getOwnPropertySymbols(window).length, Object.getOwnPropertyNames(window).length - __names]',
    ),
    [0, 0],
  );
});
