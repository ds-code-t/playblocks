// Clips (Dan, 2026-12-06 18:49, batch 3, G93): a stretch of a run kept as plain data in clips/, then
// checked in a later test by structure and picture; a changed page is told apart, in parts. With
// completeCopy: 'steps', each step keeps the complete copy too (batch 4). The step written in the
// consumer test below: pb('ensure the "Checkout" Clip likeness is at least 85').
import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { freshProject } from '../../scripts/testkit.ts';
import { main } from '../cli/index.ts';
import { runTests } from '../config/index.ts';

const PAGE = (extra: string) =>
  `<!doctype html><body style="margin:0;font:16px sans-serif"><h1>Checkout</h1><label>Card <input id="c"></label><button>Pay</button>${extra}</body>`;

const SPEC = (extra: string, check: boolean) => `import { pb, settings, test } from 'playblocks';
test('checkout', async ({ page }) => {
  settings({ completeCopy: 'steps' });
  await page.setContent(${JSON.stringify(PAGE(extra))});
  await pb('enter "4111" into the "Card" Textbox');
  await pb('click the "Pay" Button');
  ${check ? 'await pb(\'ensure the "Checkout" Clip likeness is at least 85\');' : ''}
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
  assert.ok(clip.items?.length, 'the page it ended on (the frozen page) is kept');
  assert.ok(clip.marks.some((m: { k: string }) => m.k === 'input'));
  assert.match(clip.version, /\d/);
  // completeCopy: 'steps' kept a copy with each step picture.
  const rec = JSON.parse(readFileSync(join(dir, 'playblocks-results', id, 'record.json'), 'utf8'));
  assert.ok((rec.attachments as { name: string }[]).some((a) => a.name.startsWith('copy: ')));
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
