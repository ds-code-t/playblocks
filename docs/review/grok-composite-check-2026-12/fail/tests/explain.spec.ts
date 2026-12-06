// Five failing tests for the composite check, plus one with failureCopy off.
// The page stays open when the step fails so the diagnosis copy can be kept.
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { pb, settings, test } from 'playblocks';

const frameHtml = `<!doctype html><title>Frame</title>
<label>Note <input id="note" name="note"></label>
<label>Secret <input id="pw" name="pw" type="password" autocomplete="current-password"></label>`;

const server = createServer((req, res) => {
  const port = (server.address() as AddressInfo).port;
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
  if ((req.url ?? '').startsWith('/frame')) {
    res.end(frameHtml);
    return;
  }
  res.end(`<!doctype html><title>Parent</title>
<label>Name <input id="name" name="name"></label>
<label>Password <input id="secret" name="secret" type="password" autocomplete="current-password"></label>
<iframe src="http://127.0.0.1:${port}/frame"></iframe>
<button>Go</button>`);
});

let framePort = 0;
const frameReady = new Promise<void>((ok) =>
  server.listen(0, '127.0.0.1', () => {
    framePort = (server.address() as AddressInfo).port;
    ok();
  }),
);

test('element under a cover', async ({ page }) => {
  settings({ diagnosis: 'off' });
  await page.setContent(
    '<!doctype html><button>Covered</button><div style="position:fixed;inset:0;background:#fff;z-index:5"></div>',
  );
  await pb('click the "Covered" Button', { timeout: 2000 });
});

test('element in a closed tab', async ({ page }) => {
  settings({ diagnosis: 'off' });
  await page.setContent(`<!doctype html>
<div role="tablist">
  <button role="tab" aria-selected="true" aria-controls="p1">One</button>
  <button role="tab" aria-selected="false" aria-controls="p2">Two</button>
</div>
<div id="p1" role="tabpanel"><button>Shown</button></div>
<div id="p2" role="tabpanel" hidden><button>Inside tab</button></div>
<script>
function tab(b){const l=b.parentElement;for (const x of l.children){const on=x===b;x.setAttribute('aria-selected',String(on));document.getElementById(x.getAttribute('aria-controls')).hidden=!on;}}
for (const b of document.querySelectorAll('[role=tab]')) b.addEventListener('click', () => tab(b));
</script>`);
  await pb('click the "Inside tab" Button, then ensure the "Inside tab" Button has text "nope"', {
    timeout: 2500,
  });
});

test('element with opacity 0.01', async ({ page }) => {
  settings({ diagnosis: 'off' });
  await page.setContent('<!doctype html><button style="opacity:0.01">Faint</button>');
  // The click itself is what this case is about. The text check forces a failure when the click
  // is allowed, so the diagnosis copy still exists for that button.
  await pb('click the "Faint" Button, then ensure the "Faint" Button has text "nope"', {
    timeout: 2000,
  });
});

test('typo in a name', async ({ page }) => {
  settings({ diagnosis: 'off' });
  await page.setContent('<!doctype html><button>Save</button>');
  await pb('click the "Savee" Button', { timeout: 1500 });
});

test('cross-origin iframe with a typed value and a password', async ({ page }) => {
  settings({ diagnosis: 'off' });
  await frameReady;
  const port = framePort;
  await page.goto(`http://localhost:${port}/`);
  await page.fill('#name', 'Ada on the page');
  await page.fill('#secret', 'parent-secret-99');
  const frame = page.frameLocator('iframe');
  await frame.locator('#note').fill('Ada typed in the frame');
  await frame.locator('#pw').fill('hunter22-secret');
  await pb('click the "Not there" Button', { timeout: 1500 });
});

test('failureCopy off keeps nothing', async ({ page }) => {
  settings({ failureCopy: 'off', diagnosis: 'off' });
  await page.setContent('<!doctype html><button>Save</button>');
  await pb('click the "Missing" Button', { timeout: 800 });
});
