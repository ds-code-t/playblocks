// `immediately` says when a phrase looks: once, now. What it would wait for is there, or it fails at
// once, and the phrase after it waits as any other.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { type Browser, chromium, type Page } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { pb, runSentence } from './run.ts';

let browser: Browser;
before(async () => {
  const ch = detectBrowsers()[0];
  browser = await chromium.launch({ channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined });
});
after(() => browser?.close());

const PAGE = `<button onclick="log('Go')">Go</button>
<button disabled id="slow" onclick="log('Slow')">Slow</button>
<table><tr><td>One</td></tr><tr><td>Two</td></tr></table>
<p id="log"></p>
<script>
  function log(x) { document.getElementById('log').textContent += x + ';'; }
  setTimeout(() => {
    document.body.insertAdjacentHTML('beforeend', '<button onclick="log(\\'Late\\')">Late</button>');
    document.getElementById('slow').disabled = false;
    log('Later');
  }, 1500);
</script>`;

async function open(t: { after(fn: () => unknown): void }): Promise<Page> {
  const page = await browser.newPage();
  t.after(() => page.close());
  await page.setContent(PAGE);
  return page;
}

/** How long a line takes to fail. */
async function failsIn(page: Page, line: string): Promise<number> {
  const t0 = Date.now();
  await assert.rejects(runSentence(page, line, { timeout: 8000 }), Error, line);
  return Date.now() - t0;
}

test('a phrase that says immediately looks once; the one after it waits', async (t) => {
  const page = await open(t);
  for (const line of [
    'immediately click the "Late" Button',
    // It is there, and not ready.
    'immediately click the "Slow" Button',
    'ensure the "Go" Button immediately contains "Late"',
    // Read by the evaluator.
    'ensure every Cell immediately contains "Late"',
    'ensure the "Go" Button is immediately below the "Late" Button',
    'verify immediately click the "Late" Button',
  ]) {
    const page = await open(t);
    const ms = await failsIn(page, line);
    assert.ok(ms < 1400, `${line}: ${ms} ms`);
  }
  assert.equal(await pb.test('the "Go" Button immediately contains "Late"', { page }), false);
  await page.reload();
  await page.setContent(PAGE);
  // What is there is acted on, with the time its input needs; then the line goes on as before.
  await runSentence(page, 'immediately click the "Go" Button, then click the "Late" Button', {
    timeout: 8000,
  });
  assert.equal(await page.locator('#log').textContent(), 'Go;Later;Late;');
});

test('a condition that says immediately asks once', async (t) => {
  const page = await open(t);
  await runSentence(
    page,
    'if the "Go" Button immediately contains "Go" then click the "Go" Button, else click the "Late" Button',
    { timeout: 8000 },
  );
  assert.match((await page.locator('#log').textContent()) ?? '', /^Go;/);
});
