// Nothing old or undefined survives: no file points to a file that does not exist, and the
// hand-written docs hold no history words. Part of `npm run check` (AGENTS.md, "No legacy, no
// leftovers").
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

const ROOT = join(import.meta.dirname, '..', '..');
const tracked = (...paths: string[]) =>
  execFileSync('git', ['ls-files', '--', ...paths], { cwd: ROOT, encoding: 'utf8' })
    .split('\n')
    .filter(Boolean)
    .filter((f) => existsSync(join(ROOT, f)));

/** Paths a file names: docs, guide, scripts and source files, written out in full. */
const REF =
  /(?<![\w./-])((?:docs|guide|scripts|src|examples)\/[\w./-]*\w\.(?:md|ts|mjs|json|js|yaml|html))(?![\w-])/g;

test('no file points to a file that does not exist', () => {
  const files = tracked('*.md', '*.ts', '*.mjs', '*.js').filter(
    (f) =>
      !f.startsWith('docs/board/') &&
      !f.includes('/vendor/') &&
      !f.startsWith('dist/') &&
      // Tests name made-up paths as inputs.
      !/\.(test|e2e)\.ts$/.test(f),
  );
  const missing: string[] = [];
  for (const f of files) {
    const text = readFileSync(join(ROOT, f), 'utf8');
    for (const m of text.matchAll(REF)) {
      const p = m[1];
      // A path written as a pattern or a placeholder (src/<module>/README.md) is not a file.
      if (/[<>*{}]/.test(p)) continue;
      if (!existsSync(join(ROOT, p)) && !existsSync(join(ROOT, 'examples', 'consumer', p)))
        missing.push(`${f}: ${p}`);
    }
  }
  assert.deepEqual([...new Set(missing)], []);
});

/** Words that keep a dead idea alive in a doc. */
const HISTORY =
  /\b(legacy|older (?:reader|wording|form|forms)|retired|deprecated|formerly|no longer|used to be|migrated|migrates)\b/i;

test('the hand-written docs describe the present: no history words', () => {
  const docs = tracked('AGENTS.md', 'README.md', 'docs/*.md', 'guide/*.md', 'src/*/README.md').filter(
    (f) => !f.startsWith('docs/board/') && f !== 'docs/reference/grammar-backbone.md',
  );
  const found: string[] = [];
  for (const f of docs) {
    const lines = readFileSync(join(ROOT, f), 'utf8').split('\n');
    lines.forEach((l, i) => {
      // The rule itself names the words it forbids.
      if (/no legacy|history words|never write|There is no legacy|is deleted outright/i.test(l)) return;
      const m = HISTORY.exec(l);
      if (m) found.push(`${f}:${i + 1}: "${m[0]}"`);
    });
  }
  assert.deepEqual(found, []);
});
