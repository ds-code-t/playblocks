// The reference pages are what the registry of definitions says (part of `npm run check`).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { loadRegistry } from '../cli/index.ts';
import { REFERENCE_PAGES, referencePages } from './reference.ts';

const ROOT = join(import.meta.dirname, '..', '..');

test('every reference page is generated from the registry and current (npm run backbone writes them)', async () => {
  const pages = referencePages(ROOT, (await loadRegistry()).list());
  assert.deepEqual(
    Object.keys(pages),
    REFERENCE_PAGES.map((p) => p.file),
  );
  for (const [file, text] of Object.entries(pages))
    assert.equal(
      readFileSync(join(ROOT, 'docs', 'reference', file), 'utf8'),
      text,
      `${file}: run npm run backbone`,
    );
  assert.match(pages['operations.md'], /\| `grammar\.words` \|/);
  assert.match(pages['element-types.md'], /\| `Checkbox` \| A box that is ticked or not\./);
});
