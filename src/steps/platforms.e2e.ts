// The platform test pages and the everyday kinds of page (batch 11, G149, G150): the shared steps
// run on a few pages here (the whole table: node scripts/platform-coverage.ts --everyday --write,
// docs/regression/platform-coverage.md). A page that loses steps it passed shows here first.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';
import {
  coverageTable,
  EVERYDAY_DIR,
  launchChrome,
  pagesIn,
  type PageResult,
  PLATFORMS_DIR,
  runPage,
  stepsFor,
} from '../../scripts/platform-coverage.ts';

test('G149: the shared element list on the grid zoo, the design-system page and the canvas app', async (t) => {
  const browser = await launchChrome();
  t.after(() => browser.close());
  const steps = stepsFor(PLATFORMS_DIR, 'grid-zoo');
  const results: PageResult[] = [];
  for (const p of ['grid-zoo', 'record-page', 'canvas-app'])
    results.push({
      page: p,
      steps: await runPage(browser, join(PLATFORMS_DIR, p, 'index.html'), steps, 1200),
    });
  const right = (p: string) =>
    results.find((r) => r.page === p)!.steps.filter((s) => s.outcome === 'right').length;
  assert.equal(
    right('grid-zoo'),
    steps.length,
    JSON.stringify(results[0].steps.filter((s) => s.outcome !== 'right')),
  );
  assert.equal(
    right('record-page'),
    steps.length,
    JSON.stringify(results[1].steps.filter((s) => s.outcome !== 'right')),
  );
  // A canvas-drawn app has no page structure: only pictures and reading the drawn text reach it.
  assert.equal(right('canvas-app'), 0);
  const table = coverageTable(results, steps);
  assert.match(table, /\| Step \| grid-zoo \| record-page \| canvas-app \|/);
  assert.match(table, /\| \*\*right\*\* \| 14\/14 \| 14\/14 \| 0\/14 \|/);
});

// The steps no page structure answers yet (each a finding in docs/review/build-2026-12-09-pages.md):
// an icon glyph in front of a button's words, a post built from scrambled classes, an icon-only send.
const EVERYDAY_MISSES: Record<string, string[]> = {
  popups: ['click the "Chat with us" Button'],
  social: ['click the Like Button in the Card containing "New recipe tonight"'],
  teamchat: ['click the "2 replies" Button', 'click the "Send" Button'],
};

test('G150: every everyday kind of page, with its known misses only', async (t) => {
  const browser = await launchChrome();
  t.after(() => browser.close());
  for (const p of pagesIn(EVERYDAY_DIR)) {
    const r = await runPage(browser, join(EVERYDAY_DIR, p, 'index.html'), stepsFor(EVERYDAY_DIR, p), 1200);
    assert.deepEqual(
      r.filter((s) => s.outcome !== 'right').map((s) => s.step),
      EVERYDAY_MISSES[p] ?? [],
      p,
    );
  }
});
