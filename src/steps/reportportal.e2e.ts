// The ReportPortal block against a fake ReportPortal server on loopback: the launch streams with
// its steps, the key comes from a secret by name, the failure's picture goes once, and a picture
// seen before is a line of text.
import assert from 'node:assert/strict';
import { createServer, type IncomingMessage } from 'node:http';
import { test } from 'node:test';
import { freshProject } from '../../scripts/testkit.ts';
import { runTests } from '../config/index.ts';

interface Got {
  method: string;
  url: string;
  auth?: string;
  multipart: boolean;
  files: number;
  body: string;
}

const MASTER = (port: number) => `import { profile } from 'playblocks';
export default profile({
  launchName: 'Nightly shop',
  reportPortal: { endpoint: 'http://127.0.0.1:${port}/api/v1', project: 'shop', attributes: [{ key: 'team', value: 'web' }] },
});
`;

const SPEC = `import { pb, profile, test } from 'playblocks';
const page1 = '<h1>Shop</h1><button onclick="document.body.style.background=\\'#222\\'">Dark</button>';
test('passes with pictures', async ({ page }) => {
  await page.setContent(page1);
  await pb('take a screenshot as "Shop"');
  await pb('click the "Dark" Button');
});
test('the same page again, then fails', async ({ page }) => {
  await page.setContent(page1);
  await pb('take a screenshot as "Shop again"');
  await pb('click the "Dark" Button');
  await pb('click the "Nothing here" Button', { timeout: 500 });
});
test('a test that wants every picture', async ({ page }) => {
  profile({ reportPortal: { pictures: 'every' } });
  await page.setContent('<h2>Every</h2><button onclick="this.textContent=\\'Pressed\\'">Press</button>');
  await pb('click the "Press" Button');
});
`;

test('ReportPortal: live launch with steps, the key from a secret, pictures once', async (t) => {
  const got: Got[] = [];
  let n = 0;
  const server = createServer((q: IncomingMessage, r) => {
    const chunks: Buffer[] = [];
    q.on('data', (c) => chunks.push(c));
    q.on('end', () => {
      const body = Buffer.concat(chunks).toString('latin1');
      const ct = q.headers['content-type'] ?? '';
      got.push({
        method: q.method ?? '',
        url: q.url ?? '',
        auth: q.headers.authorization,
        multipart: ct.startsWith('multipart/'),
        files: (body.match(/filename="/g) ?? []).length,
        body: body.slice(0, 20_000),
      });
      r.setHeader('content-type', 'application/json');
      r.end(JSON.stringify({ id: `id-${++n}`, link: 'http://fake/ui/launch' }));
    });
  });
  await new Promise<void>((res) => server.listen(0, '127.0.0.1', res));
  t.after(() => server.close());
  const port = (server.address() as { port: number }).port;
  const dir = freshProject(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    'profiles/default/profile.ts': MASTER(port),
    'shop.spec.ts': SPEC,
  });
  await assert.rejects(
    runTests(dir, {}, { ...process.env, PLAYBLOCKS_SECRET_REPORT_PORTAL_API_KEY: 'rp-key-4711' }),
  );
  const start = got.find((g) => g.method === 'POST' && /\/api\/v1\/shop\/launch$/.test(g.url));
  assert.ok(start, `no launch started: ${got.map((g) => `${g.method} ${g.url}`).join(', ')}`);
  assert.match(start.body, /"name":"Nightly shop"/);
  assert.match(start.body, /"key":"team","value":"web"/);
  assert.ok(
    got.every((g) => g.auth === 'Bearer rp-key-4711'),
    'every request carries the key',
  );
  assert.ok(
    got.some((g) => g.method === 'PUT' && /launch\/id-1\/finish$/.test(g.url)),
    'the launch finished',
  );
  // Steps are items of their own (includeTestSteps on by default).
  const items = got.filter((g) => g.method === 'POST' && /\/item/.test(g.url));
  assert.ok(items.some((g) => /"type":"STEP"/.test(g.body) && /click the \\?"Dark\\?" Button/.test(g.body)));
  // Pictures: none for passing steps; the failure's picture once, with the step before it only
  // when it differs. Nothing for the passing test's steps.
  const files = got.filter((g) => g.multipart && g.files > 0);
  const pictureLogs = files.filter(
    (g) => /image\/png/.test(g.body) && /the-same-page-again-then-fails_/.test(g.body),
  );
  assert.ok(pictureLogs.length >= 1 && pictureLogs.length <= 2, `${pictureLogs.length} pictures sent`);
  assert.ok(
    !files.some(
      (g) => /after: click the \\?"Dark\\?" Button"/.test(g.body) && !/before the failure/.test(g.body),
    ),
  );
  // The asked-for picture of the first test went once; the same picture in the second is a line.
  assert.equal(
    files.filter((g) => /screenshot: Shop"/.test(g.body) || /screenshot: Shop with/.test(g.body)).length,
    1,
  );
  assert.ok(
    got.some(
      (g) =>
        !g.multipart &&
        /screenshot: Shop again: same picture as \\"screenshot: Shop\\" of \\"passes with pictures\\"/.test(
          g.body,
        ),
    ),
    'the repeat is a line of text',
  );
  // A test's own choice wins over the run's: its step pictures go too.
  assert.ok(
    files.some((g) => /a-test-that-wants-every-picture_after: click the \\"Press\\" Button/.test(g.body)),
    'the test that wants every picture sent its step picture',
  );
  // No request carries the key in its body.
  assert.ok(!got.some((g) => g.body.includes('rp-key-4711')));
});
