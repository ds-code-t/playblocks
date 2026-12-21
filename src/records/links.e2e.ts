// The run timeline's density and its links: every record states the density it was kept at; a
// request started by the page's markup is linked to the element whose address it is, in the frame of
// that moment, at every density; at the density dense a request a script sent says who started it
// (the step's input, or the background) with its async stack.
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { freshProject } from '../../scripts/testkit.ts';
import { runTests } from '../config/index.ts';

const PAGE = `<!doctype html><body>
<button id="show">Show</button> <button id="save">Save</button>
<p id="msg"></p>
<script>
document.getElementById('show').onclick = () => {
  const i = document.createElement('img');
  i.src = '/pic.png';
  i.alt = 'Picture';
  document.body.append(i);
  setInterval(function pollTimer() { fetch('/poll'); }, 250);
};
document.getElementById('save').onclick = function onSaveClick() {
  setTimeout(() => fetch('/save').then(() => (document.getElementById('msg').textContent = 'Saved')), 200);
};
</script></body>`;

const SPEC = `import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { pb, profile, test } from 'playblocks';

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const server = createServer((req, res) => {
  if (req.url === '/') return res.writeHead(200, { 'content-type': 'text/html' }).end(${JSON.stringify(PAGE)});
  if (req.url === '/pic.png') return res.writeHead(200, { 'content-type': 'image/png' }).end(PNG);
  res.writeHead(200, { 'content-type': 'text/plain' }).end('ok');
});
const ready = new Promise<void>((ok) => server.listen(0, '127.0.0.1', () => ok()));
test.afterAll(() => server.close());

const walk = async (page: import('@playwright/test').Page) => {
  await ready;
  await page.goto('http://127.0.0.1:' + (server.address() as AddressInfo).port + '/');
  await pb('click the "Show" Button');
  await pb('click the "Save" Button');
  await page.waitForTimeout(700);
  await pb('ensure the "Saved" Text is visible');
};

test('plain', async ({ page }) => {
  await walk(page);
});

test('dense', async ({ page }) => {
  profile({ timeline: 'dense' });
  await walk(page);
});
`;

/** A run's records by test title, with their log entries. */
function records(
  dir: string,
): Map<string, { record: Record<string, unknown>; log: Record<string, unknown>[] }> {
  const res = join(dir, 'playblocks-results');
  const launch = readdirSync(res).find((x) => existsSync(join(res, x, 'launch.json')))!;
  const out = new Map<string, { record: Record<string, unknown>; log: Record<string, unknown>[] }>();
  for (const d of readdirSync(join(res, launch))) {
    const f = join(res, launch, d, 'record.json');
    if (!existsSync(f)) continue;
    const record = JSON.parse(readFileSync(f, 'utf8'));
    const log = readFileSync(join(res, launch, d, 'log.jsonl'), 'utf8')
      .trim()
      .split('\n')
      .map((l) => JSON.parse(l));
    out.set((record.test as { title: string }).title, { record, log });
  }
  return out;
}

test('a record states its density; requests link to their element at every density, and to who started them at dense', {
  timeout: 300_000,
}, async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    't.spec.ts': SPEC,
  });
  const run = await runTests(dir, {});
  const recs = records(dir);
  assert.equal(recs.size, 2, JSON.stringify(run).slice(0, 400));
  // A plain run is onFailure.
  const plain = recs.get('plain')!;
  const dense = recs.get('dense')!;
  assert.equal(plain.record.timeline, 'onFailure');
  assert.equal(dense.record.timeline, 'dense');
  for (const r of [plain, dense]) {
    assert.equal(r.record.status, 'passed', JSON.stringify(r.record.errors));
    const net = r.log.filter((e) => e.k === 'net');
    const pic = net.find((e) => /pic\.png/.test(String(e.msg)) && (e.d as { el?: string } | undefined)?.el);
    assert.ok(pic, JSON.stringify(net.slice(0, 8)));
    assert.equal((pic.d as { attr: string }).attr, 'src');
  }
  // Who started a request: only at dense, from its async stack.
  assert.ok(!plain.log.some((e) => (e.d as { cause?: string } | undefined)?.cause));
  const caused = dense.log.filter((e) => (e.d as { cause?: string } | undefined)?.cause) as {
    msg: string;
    d: { cause: string; stack: string[] };
  }[];
  const save = caused.find((e) => e.d.stack.some((l) => /onSaveClick/.test(l)));
  assert.ok(save, JSON.stringify(caused.slice(0, 6)));
  assert.equal(save.d.cause, 'step');
  assert.ok(
    save.d.stack.some((l) => /^setTimeout /.test(l)),
    save.d.stack.join(' | '),
  );
  const poll = caused.find((e) => e.d.stack.some((l) => /pollTimer/.test(l)));
  assert.ok(poll, JSON.stringify(caused.slice(0, 6)));
  assert.equal(poll.d.cause, 'background');
});
