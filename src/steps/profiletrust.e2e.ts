// Trust in attributes on the profile's block (batch 6, CS 46, G119): a profile that distrusts ids
// makes re-finding rest on other clues, each identity fallback is a line in the run log (a warning
// "identity review:" with profileEvaluation on), and a step leaning on a distrusted attribute warns.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { freshProject } from '../../scripts/testkit.ts';
import { runTests } from '../config/index.ts';

const SPEC = `import { pb, settings, test } from 'playblocks';
import { expect } from '@playwright/test';

test('rows redrawn with new ids', async ({ page }) => {
  settings({ profile: 'Shop', profileEvaluation: true });
  await page.setContent(\`<label for="n">Name</label><input id="n" value="Ada"><table id="t"></table><script>
    let gen = 0;
    function draw() {
      gen++;
      document.getElementById('t').innerHTML = ['Ann', 'Bob', 'Cy'].map((r) =>
        '<tr><td>' + r + '</td><td><button id="b' + gen + r + '" onclick="this.closest(\\\\'tr\\\\').dataset.done = 1; draw(); document.title += \\\\'' + r + '\\\\'">Go</button></td></tr>').join('');
    }
    draw();
  </script>\`);
  await pb('click every "Go" Button');
  await expect(page).toHaveTitle('AnnBobCy');
  await pb('ensure the "Name" Textbox "id" attribute is "n"');
});
`;

function walk(dir: string, out: string[] = []): string[] {
  for (const n of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, n.name);
    if (n.isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

test('a profile that distrusts ids: fallbacks logged for review, a distrusted attribute warned (G119)', async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    'trust.spec.ts': SPEC,
    'profiles/Shop/profile.ts': "export default profile({ attributes: { distrust: ['id'] } });\n",
  });
  const r = await runTests(dir, {});
  const text = walk(dir)
    .filter((f) => /\.(json|jsonl)$/.test(f) && !f.includes('node_modules'))
    .map((f) => readFileSync(f, 'utf8'))
    .join('\n');
  assert.equal(r.passed, 1, text.slice(-3000));
  assert.match(
    text,
    /identity review: identity fallback: every: element 2 of 3 found again by text, labels and position/,
  );
  assert.match(text, /leans on \\"id\\", which the profile marks untrustworthy/);
});
