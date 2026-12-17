// The Certificates page (the open gaps, 2026-12-17): check what a site serves and trust it as the
// person, with one click; the trust is recorded for the project.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createServer } from 'node:tls';
import { after, before, test } from 'node:test';
import { type Browser, chromium } from '@playwright/test';
import { freshProject } from '../../scripts/testkit.ts';
import { loadRegistry } from '../cli/index.ts';
import { detectBrowsers } from '../config/index.ts';
import { startWorkbench } from './index.ts';
import { clickMoved } from './e2ereveal.ts';

// The test certificate of src/agent/certs.test.ts (CN pb-test.local, 127.0.0.1).
const KEY = `-----BEGIN PRIVATE KEY-----
MIGHAgEAMBMGByqGSM49AgEGCCqGSM49AwEHBG0wawIBAQQgUHG5/ZNpg12Xizuj
FmNMB7NIgA+1OaisvHa0L5TT7D6hRANCAAR1JyZI5t0iIuN9ms1Q9kt0m9vHWiV3
4bOy7o7FSPI5FD8mlGu0j+LDWsnKICl1t6WE8teHgBtR/gluYd2DZ+cC
-----END PRIVATE KEY-----`;
const CERT = `-----BEGIN CERTIFICATE-----
MIIBpjCCAU2gAwIBAgIUWMxS8xMSk/fZBCyRZt+4/XZYd94wCgYIKoZIzj0EAwIw
GDEWMBQGA1UEAwwNcGItdGVzdC5sb2NhbDAgFw0yNjEyMTYyMjU1MTJaGA8yMTI2
MTEyMjIyNTUxMlowGDEWMBQGA1UEAwwNcGItdGVzdC5sb2NhbDBZMBMGByqGSM49
AgEGCCqGSM49AwEHA0IABHUnJkjm3SIi432azVD2S3Sb28daJXfhs7LujsVI8jkU
PyaUa7SP4sNaycogKXW3pYTy14eAG1H+CW5h3YNn5wKjczBxMB0GA1UdDgQWBBSv
lk8ES+oqC+HrNgbtCYHQTOTZczAfBgNVHSMEGDAWgBSvlk8ES+oqC+HrNgbtCYHQ
TOTZczAPBgNVHRMBAf8EBTADAQH/MB4GA1UdEQQXMBWCDXBiLXRlc3QubG9jYWyH
BH8AAAEwCgYIKoZIzj0EAwIDRwAwRAIgHL8yVapKNnT7Ojz0X+mZOoX8R/mESk0C
tGVN5pJqCoACIFSR5OfvgswJewkG9y+qyLfehri4wGhru9g3i10eBo+a
-----END CERTIFICATE-----`;

let browser: Browser;
before(async () => {
  const ch = detectBrowsers()[0];
  browser = await chromium.launch({ channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined });
});
after(async () => {
  await browser?.close();
});

test('the Certificates page: a self-signed site checked, then trusted by the person', async (t) => {
  for (const k of ['HTTPS_PROXY', 'https_proxy', 'ALL_PROXY', 'all_proxy']) {
    const was = process.env[k];
    delete process.env[k];
    t.after(() => {
      if (was !== undefined) process.env[k] = was;
    });
  }
  const srv = createServer({ key: KEY, cert: CERT }, (s) => s.end());
  await new Promise<void>((r) => srv.listen(0, '127.0.0.1', r));
  t.after(() => srv.close());
  const port = (srv.address() as import('node:net').AddressInfo).port;
  const dir = freshProject(t, { 'package.json': '{ "type": "module" }\n' });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), host: false });
  t.after(() => wb.stop());
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  t.after(() => page.close());
  await page.goto(wb.url);
  await page.waitForSelector('body[data-ready]');
  await clickMoved(page, '#certs');
  const f = page.frameLocator('iframe[title="Certificates"]');
  await f.locator('#trusted td:text("None yet.")').waitFor();
  await f.locator('input[name=address]').fill(`127.0.0.1:${port}`);
  await f.locator('#check-btn').click();
  await f.locator('#chain-verdict .bad').waitFor();
  await f.locator('button[data-trust]').click();
  await f.locator('#chain-rows .ok:text("trusted here")').waitFor();
  const kept = JSON.parse(readFileSync(join(dir, '.playblocks', 'certs', 'trusted.json'), 'utf8'));
  assert.equal(kept.length, 1);
  assert.equal(kept[0].by, 'the person');
  assert.match(await f.locator('#trusted').innerText(), /pb-test\.local/);
});
