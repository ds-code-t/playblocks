// Clips: a stretch of a run kept as plain data in clips/, then
// checked in a later test by structure and picture; a changed page is told apart, in parts. The clip
// keeps the run's last page within the stretch as a frame of its own. The step written in the
// consumer test below: pb(`ensure the "Checkout" Clip's likeness is at least 85`). A clip is of the run
// it was asked of: the attempt a retry followed, and not the retry.
import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { freshProject } from '../../scripts/testkit.ts';
import { main } from '../cli/index.ts';
import { runTests } from '../config/index.ts';

const PAGE = (extra: string) =>
  `<!doctype html><body style="margin:0;font:16px sans-serif"><h1>Checkout</h1><label>Card <input id="c"></label><button>Pay</button>${extra}</body>`;

const SPEC = (extra: string, check: boolean) => `import { pb, test } from 'playblocks';
test('checkout', async ({ page }) => {
  await page.setContent(${JSON.stringify(PAGE(extra))});
  await pb('enter "4111" into the "Card" Textbox');
  await pb('click the "Pay" Button');
  ${check ? 'await pb(`ensure the "Checkout" Clip\'s likeness is at least 85`);' : ''}
});
`;

test('a clip made from a run is checked later, by structure and picture', async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    'c.spec.ts': SPEC('', false),
  });
  await runTests(dir, {});
  const cli = (...argv: string[]) => main(argv, { out: () => {}, cwd: dir, env: {} });
  const list = await cli('records', 'list');
  const id = (list.items as { id: string }[])[0]!.id;
  const made = await cli('clip', 'make', id, '--name', 'Checkout');
  assert.ok(made.ok, JSON.stringify(made.err));
  const listed = await cli('clip', 'list');
  assert.deepEqual((listed.items![0] as { clips: string[] }).clips, ['Checkout']);
  const clip = JSON.parse(readFileSync(join(dir, 'clips', 'Checkout', 'clip.json'), 'utf8'));
  assert.ok(clip.frames.length >= 1);
  assert.ok(existsSync(join(dir, 'clips', 'Checkout', clip.frames[0].file)));
  assert.ok(
    existsSync(join(dir, 'clips', 'Checkout', 'page', 'frames')),
    'the page it ended on is kept as a frame',
  );
  assert.ok(clip.marks.some((m: { k: string }) => m.k === 'input'));
  assert.match(clip.version, /\d/);
  // The run wrote nothing into the project: its pages are in its record.
  assert.equal(existsSync(join(dir, 'frozen')), false);
  // The same page passes the clip check.
  writeFileSync(join(dir, 'c.spec.ts'), SPEC('', true));
  const ok = await runTests(dir, {});
  assert.equal(ok.failed, 0);
  // A page with a new control and a banner is told apart, with what is new.
  writeFileSync(
    join(dir, 'c.spec.ts'),
    SPEC(
      '<button>Cancel</button><button>Help</button><div style="height:300px;background:#c00">Error banner</div>',
      true,
    ),
  );
  await assert.rejects(runTests(dir, {}), /1 failed/);
});

const RETRIED = `import { pb, test } from 'playblocks';
test('checkout', async ({ page }, info) => {
  const first = info.retry === 0 && !process.env.MENDED;
  await page.setContent('<!doctype html><button>Pay</button><h1>' + (first ? 'Broken' : 'Fine') + '</h1>');
  await pb('click the "Pay" Button');
  await pb('ensure the "Fine" Heading is visible', { timeout: 500 });
});
`;

test('a clip and a listing name the very run: an attempt that a retry followed, a launch that a newer one followed', async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1, retries: 1 });\n",
    'c.spec.ts': RETRIED,
  });
  await runTests(dir, {});
  const cli = async (...argv: string[]) => {
    const r = await main(argv, { out: () => {}, cwd: dir, env: {} });
    assert.ok(r.ok, JSON.stringify(r.err));
    return r.items as string[];
  };
  const attempts = (await cli('records', 'list')) as unknown as { id: string; retry: number }[];
  const idOf = (retry: number) => attempts.find((r) => r.retry === retry)!.id;
  const launch = idOf(0).split('/')[0]!;
  const name = /FAIL (\S+) /.exec((await cli('runs', 'summary', '--launch', launch)).join('\n'))![1]!;
  assert.match(name, /^r[0-9a-f]{4}$/);
  // Each attempt's clip is of that attempt.
  await cli('clip', 'make', name, '--name', 'First');
  await cli('clip', 'make', `${name}.1`, '--name', 'Second');
  const clip = (n: string) => JSON.parse(readFileSync(join(dir, 'clips', n, 'clip.json'), 'utf8'));
  assert.deepEqual([clip('First').from.run, clip('Second').from.run], [idOf(0), idOf(1)]);
  assert.notDeepEqual(clip('First').frames, clip('Second').frames);

  // The test runs again and passes: its pointer is the new run's, and the older launch names its own.
  process.env.MENDED = '1';
  t.after(() => {
    delete process.env.MENDED;
  });
  await runTests(dir, {});
  assert.match((await cli('runs', 'summary', '--run', name))[0]!, /^PASSED /);
  const older = /FAIL (\S+) /.exec((await cli('runs', 'summary', '--launch', launch)).join('\n'))![1]!;
  assert.equal(older, idOf(0));
  assert.match((await cli('runs', 'summary', '--run', older))[0]!, /^FAILED /);
});
