// Phase 60: no locked item is left unbuilt silently. Every row of docs/review/gaps.md has a status
// from the agreed list.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

const STATUSES = [
  'built',
  'to build',
  'attended',
  'needs Dan',
  'not locked',
  'superseded',
  'tech debt',
  'not possible',
];

test('every gap has a status', () => {
  const text = readFileSync(join(import.meta.dirname, '..', '..', 'docs', 'review', 'gaps.md'), 'utf8');
  const rows = text.split('\n').filter((l) => /^\| G\d+ \|/.test(l));
  assert.ok(rows.length >= 20);
  for (const r of rows) {
    const status = r.split('|')[4].trim();
    assert.ok(
      STATUSES.some((s) => status.startsWith(s)),
      `no status for: ${r.slice(0, 80)}`,
    );
  }
});
