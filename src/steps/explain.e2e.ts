// The composite's failures as a regression: failures say what the composite knows,
// a closed tab fails at once with what a person would do first, a transparent button is not
// clicked, and passwords typed into fields are masked in every file about the failure.
// The passwords are put together there, since the runner quotes the test's own source.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { test } from 'node:test';
import { freshProject } from '../../scripts/testkit.ts';
import { runTests } from '../config/index.ts';

const SPEC =
  "// Five failing tests for the composite check, plus one with timeline.failureDiagnosis off.\n// The page stays open when the step fails so the page at the failure can be kept.\nimport { createServer } from 'node:http';\nimport type { AddressInfo } from 'node:net';\nimport { pb, profile, test } from 'playblocks';\n\nconst frameHtml = `<!doctype html><title>Frame</title>\n<label>Note <input id=\"note\" name=\"note\"></label>\n<label>Secret <input id=\"pw\" name=\"pw\" type=\"password\" autocomplete=\"current-password\"></label>`;\n\nconst server = createServer((req, res) => {\n  const port = (server.address() as AddressInfo).port;\n  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });\n  if ((req.url ?? '').startsWith('/frame')) {\n    res.end(frameHtml);\n    return;\n  }\n  res.end(`<!doctype html><title>Parent</title>\n<label>Name <input id=\"name\" name=\"name\"></label>\n<label>Password <input id=\"secret\" name=\"secret\" type=\"password\" autocomplete=\"current-password\"></label>\n<iframe src=\"http://127.0.0.1:${port}/frame\"></iframe>\n<button>Go</button>`);\n});\n\nlet framePort = 0;\nconst frameReady = new Promise<void>((ok) =>\n  server.listen(0, '127.0.0.1', () => {\n    framePort = (server.address() as AddressInfo).port;\n    ok();\n  }),\n);\n\ntest('element under a cover', async ({ page }) => {\n  profile({ timeline: { diagnosis: 'off' } });\n  await page.setContent(\n    '<!doctype html><button>Covered</button><div style=\"position:fixed;inset:0;background:#fff;z-index:5\">We use cookies here</div>',\n  );\n  await pb('click the \"Covered\" Button', { timeout: 2000 });\n});\n\ntest('element in a closed tab', async ({ page }) => {\n  profile({ timeline: { diagnosis: 'off' } });\n  await page.setContent(`<!doctype html>\n<div role=\"tablist\">\n  <button role=\"tab\" aria-selected=\"true\" aria-controls=\"p1\">One</button>\n  <button role=\"tab\" aria-selected=\"false\" aria-controls=\"p2\">Two</button>\n</div>\n<div id=\"p1\" role=\"tabpanel\"><button>Shown</button></div>\n<div id=\"p2\" role=\"tabpanel\" hidden><button>Inside tab</button></div>\n<script>\nfunction tab(b){const l=b.parentElement;for (const x of l.children){const on=x===b;x.setAttribute('aria-selected',String(on));document.getElementById(x.getAttribute('aria-controls')).hidden=!on;}}\nfor (const b of document.querySelectorAll('[role=tab]')) b.addEventListener('click', () => tab(b));\n</script>`);\n  await pb('click the \"Inside tab\" Button, then ensure the \"Inside tab\" Button is \"nope\"', {\n    timeout: 2500,\n  });\n});\n\ntest('element with opacity 0.01', async ({ page }) => {\n  profile({ timeline: { diagnosis: 'off' } });\n  await page.setContent('<!doctype html><button style=\"opacity:0.01\">Faint</button>');\n  // The click itself is what this case is about. The text check forces a failure when the click\n  // is allowed, so the page at the failure is kept for that button.\n  await pb('click the \"Faint\" Button, then ensure the \"Faint\" Button is \"nope\"', {\n    timeout: 2000,\n  });\n});\n\ntest('typo in a name', async ({ page }) => {\n  profile({ timeline: { diagnosis: 'off' } });\n  await page.setContent('<!doctype html><button>Save</button>');\n  await pb('click the \"Savee\" Button', { timeout: 1500 });\n});\n\ntest('a short name like no other', async ({ page }) => {\n  profile({ timeline: { diagnosis: 'off' } });\n  await page.setContent('<!doctype html><button>J</button><button>OK</button>');\n  await pb('click the \"東京\" Button', { timeout: 800 });\n});\n\ntest('another type of that name', async ({ page }) => {\n  profile({ timeline: { diagnosis: 'off' } });\n  await page.setContent('<!doctype html><button>Pay</button><button>Pay now</button>');\n  await pb('click the \"Pay\" Link', { timeout: 800 });\n});\n\ntest('cross-origin iframe with a typed value and a password', async ({ page }) => {\n  profile({ timeline: { diagnosis: 'off' }, hideSecrets: true });\n  await frameReady;\n  const port = framePort;\n  await page.goto(`http://localhost:${port}/`);\n  await page.fill('#name', 'Ada on the page');\n  await page.fill('#secret', 'parent' + '-secret-99');\n  const frame = page.frameLocator('iframe');\n  await frame.locator('#note').fill('Ada typed in the frame');\n  await frame.locator('#pw').fill('hunter' + '22-secret');\n  await pb('click the \"Not there\" Button', { timeout: 1500 });\n});\n\ntest('a password field at a failure', async ({ page }) => {\n  profile({ timeline: { diagnosis: 'off' } });\n  await page.setContent('<!doctype html><input type=\"password\" id=\"pw\"><button>Save</button>');\n  await page.fill('#pw', 'visible-pw-77');\n  await pb('click the \"Missing\" Button', { timeout: 800 });\n});\n\ntest('failureDiagnosis off keeps nothing', async ({ page }) => {\n  profile({ timeline: { failureDiagnosis: 'off', diagnosis: 'off' } });\n  await page.setContent('<!doctype html><button>Save</button>');\n  await pb('click the \"Missing\" Button', { timeout: 800 });\n});\n";

function walk(dir: string, out: string[] = []): string[] {
  for (const n of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, n.name);
    if (n.isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

test('failures explain themselves with the composite', async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    'explain.spec.ts': SPEC,
  });
  await assert.rejects(runTests(dir, {}));
  const res = join(dir, 'playblocks-results');
  const recs = new Map<
    string,
    { dir: string; record: { error?: { message?: string }; errors?: { message?: string }[] } }
  >();
  for (const f of walk(res).filter((f) => f.endsWith('record.json'))) {
    const r = JSON.parse(readFileSync(f, 'utf8'));
    recs.set(r.test.title, { dir: join(f, '..'), record: r });
  }
  const msg = (title: string) => JSON.stringify(recs.get(title)?.record ?? {});
  assert.match(
    msg('element under a cover'),
    /The composite: n\d+ \(button \\"Covered\\"\) is covered by n\d+ \(div \\"We use cookies here\\"\): a person would wait for it to go/,
  );
  assert.match(msg('element in a closed tab'), /a person would first click the \\"Two\\" Tab/);
  // The possible cause reaches the run record and the test runner's own output.
  assert.match(
    msg('element in a closed tab'),
    /Possible cause: the test may not click the \\"Two\\" Tab first.*reveal: \{ select: true \} would let steps do it on their own/,
  );
  const ctxFile = walk(join(dir, 'test-results')).find(
    (f) => /closed-tab/.test(f) && f.endsWith('error-context.md'),
  );
  if (ctxFile) assert.match(readFileSync(ctxFile, 'utf8'), /reveal: \{ select: true \}/);
  assert.match(msg('element with opacity 0.01'), /is transparent \(opacity 0.01\)/);
  assert.match(msg('typo in a name'), /Did you mean/);
  assert.match(msg('a short name like no other'), /no Button is called \\"東京\\"/);
  assert.doesNotMatch(msg('a short name like no other'), /Did you mean/i);
  assert.match(
    msg('another type of that name'),
    /the type may be another one: a button is called \\"Pay\\" there.*Did you mean the \\"Pay\\" Button\? The page has it under that name\./,
  );
  // The diagnosis quotes the evidence of the step's own element.
  const mdFile = walk(join(dir, 'test-results')).find(
    (f) => /under-a-cover/.test(f) && f.endsWith('diagnosis.md'),
  )!;
  const md = readFileSync(mdFile, 'utf8');
  assert.match(md, /n\d+ \(button "Covered"\): reachable/);
  // No clear-text password anywhere: records, attachments, the test's own output.
  for (const f of [...walk(res), ...walk(join(dir, 'test-results'))]) {
    if (!/\.(md|json|html|txt|yaml|ndjson)$/.test(f)) continue;
    const text = readFileSync(f, 'utf8');
    assert.ok(!text.includes('hunter22') && !text.includes('parent-secret'), `clear-text password in ${f}`);
  }
  // The page at the failure is a frame of the run record, named in the diagnosis.
  assert.match(md, /The page at the failure, kept as frame [0-9a-f]{12} of the run record/);
  const id = /kept as frame ([0-9a-f]{12})/.exec(md)![1];
  const frame = gunzipSync(
    readFileSync(join(recs.get('element under a cover')!.dir, '..', 'frames', `${id}.json.gz`)),
  );
  assert.match(frame.toString('utf8'), /Covered/);
  // A kept page never holds what was typed into a password field, the setting hideSecrets or not.
  for (const f of walk(res).filter((f) => f.endsWith('.json.gz')))
    assert.ok(!gunzipSync(readFileSync(f)).toString('utf8').includes('visible-pw-77'), `a password in ${f}`);
});
