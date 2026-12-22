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
  await run(`ensure the "Size" Dropdown's options equal "Small" and "Large"`);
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

test('steps run on a page of a browser reached over DevTools, which Playwright gives no engine to', async (t) => {
  const port = 9300 + Math.floor(Math.random() * 500);
  const ch = detectBrowsers()[0];
  const app = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
    args: [`--remote-debugging-port=${port}`, '--remote-debugging-address=127.0.0.1'],
  });
  t.after(() => app.close());
  const own = await app.newPage();
  await own.setContent(
    '<label>Name <input></label><button onclick="o.textContent = `Hello ${document.querySelector(\'input\').value}`">Greet</button><p id="o"></p>',
  );
  const over = await chromium.connectOverCDP(`http://127.0.0.1:${port}`);
  t.after(() => over.close());
  const page = over.contexts()[0].pages()[0];
  await runSentence(page, 'enter "Ada" into the "Name" Textbox', { timeout: 3000 });
  await runSentence(page, 'click the "Greet" Button, then ensure the "Hello Ada" Text is visible', {
    timeout: 3000,
  });
  // A browser Playwright starts keeps the engines it was given.
  const other = await app.newPage();
  await other.setContent('<button onclick="this.remove()">Go</button>');
  await runSentence(other, 'click the "Go" Button, then ensure the "Go" Button is hidden', { timeout: 3000 });
});
