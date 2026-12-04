// Phase 58: the audit toggle. A block that switches `audit` on is audited by Lighthouse from its
// start to its end, nested blocks included; a nested block that switches it off pauses it, and the
// outer audit goes on in a new part. At the block's end the page is audited as it stands. Workbench
// runs only: a plain run of the same spec audits nothing and fails nothing.
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { test } from 'node:test';
import { freshProject } from '../../scripts/testkit.ts';
import { runTests } from '../config/index.ts';

const SPEC = `import { log, pb, test } from 'playblocks';
test('checkout', async ({ page }) => {
  await page.goto(process.env.SHOP_URL!);
  await log('Checkout', async () => {
    await pb('click the "Buy" Button');
    await log('Quiet part', async () => {
      await pb('enter "Ada" into the "Name" Textbox');
    }, { type: 'container', settings: { audit: 'off' } });
    await pb('click the "Buy" Button');
  }, { type: 'container', settings: { audit: { categories: ['performance', 'accessibility'] } } });
  await pb('click the "Buy" Button');
});
`;

function record(dir: string): { dir: string; r: Record<string, unknown> } {
  const res = join(dir, 'playblocks-results');
  for (const l of readdirSync(res).filter((x) => !x.startsWith('.')))
    for (const d of readdirSync(join(res, l))) {
      const f = join(res, l, d, 'record.json');
      if (existsSync(f)) return { dir: join(res, l, d), r: JSON.parse(readFileSync(f, 'utf8')) };
    }
  throw new Error('no record');
}

test('the audit toggle follows its block in a Workbench run, and does nothing in a plain run', {
  timeout: 240_000,
}, async (t) => {
  const server = createServer((_q, r) =>
    r
      .writeHead(200, { 'content-type': 'text/html' })
      .end(
        `<!doctype html><title>Shop</title><button onclick="const t=Date.now();while(Date.now()-t<120);">Buy</button><label>Name <input></label><img src="/x.png">`,
      ),
  );
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => server.close());
  const url = `http://127.0.0.1:${(server.address() as { port: number }).port}/`;
  const files = {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    'a.spec.ts': SPEC,
  };
  // A Workbench run: three parts (Checkout, Checkout part 2, and the page at its end) and the report.
  {
    const dir = freshProject(t, files);
    const s = await runTests(dir, {}, { ...process.env, SHOP_URL: url, PLAYBLOCKS_RUN_KIND: 'workbench' });
    assert.equal(s.failed, 0);
    const { dir: rd, r } = record(dir);
    const names = (r.attachments as { name: string }[])
      .map((a) => a.name)
      .filter((n) => n.startsWith('audit'));
    assert.deepEqual(names, [
      'audit: Checkout',
      'audit: Checkout (part 2)',
      'audit: Checkout (end)',
      'audit report',
    ]);
    const events = r.events as { type: string; part?: string; scores?: Record<string, number> }[];
    const end = events.find((e) => e.type === 'audit' && e.part === 'Checkout (end)')!;
    assert.deepEqual(Object.keys(end.scores ?? {}), ['accessibility']);
    const first = events.find((e) => e.type === 'audit' && e.part === 'Checkout')!;
    assert.ok('performance' in (first.scores ?? {}), JSON.stringify(first));
    const report = (r.attachments as { name: string; file: string }[]).find(
      (a) => a.name === 'audit report',
    )!;
    assert.match(readFileSync(join(rd, report.file), 'utf8'), /Lighthouse/);
  }
  // A plain run of the same spec: no audit, no failure, one note in the record.
  {
    const dir = freshProject(t, files);
    const s = await runTests(dir, {}, { ...process.env, SHOP_URL: url, PLAYBLOCKS_RUN_KIND: '' });
    assert.equal(s.failed, 0);
    const { r } = record(dir);
    assert.ok(!(r.attachments as { name: string }[]).some((a) => a.name.startsWith('audit')));
    const notes = (r.events as { type: string; status?: string }[]).filter((e) => e.type === 'audit');
    assert.deepEqual(
      notes.map((e) => e.status),
      ['skipped'],
    );
  }
});
