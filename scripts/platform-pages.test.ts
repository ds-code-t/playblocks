// The platform and everyday test pages (batch 11, G149 and G150): every page written from scratch,
// with no logos, branding, external resources or copied markup, and every step list well formed.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { EVERYDAY_DIR, PLATFORMS_DIR, pagesIn, stepsFor } from './platform-coverage.ts';

// Generic names (Dan's rule: nothing company-specific in names or coverage reports); each page
// imitates one platform's structure and markers, listed in docs/review/build-2026-12-09-pages.md.
const PLATFORMS = [
  'automation-ids',
  'blog-admin',
  'canvas-app',
  'case-work',
  'classic-desktop',
  'cms-admin',
  'component-zoo',
  'enterprise-suite',
  'erp-record',
  'grid-zoo',
  'issue-tracker',
  'main-frame-form',
  'model-driven-form',
  'object-page',
  'record-page',
  'web-components',
];
const EVERYDAY = [
  'aichat',
  'banking',
  'blockeditor',
  'checkout',
  'classifieds',
  'email',
  'forms',
  'government',
  'office',
  'photogrid',
  'popups',
  'search',
  'shopping',
  'signin',
  'social',
  'teamchat',
  'video',
  'wiki',
];

test('G149: the sixteen platform pages, one shared element and state list', () => {
  assert.deepEqual(pagesIn(PLATFORMS_DIR), PLATFORMS);
  const steps = stepsFor(PLATFORMS_DIR, 'case-work');
  assert.equal(steps.length, 14);
  for (const p of PLATFORMS.filter((x) => x !== 'canvas-app')) {
    const html = readFileSync(join(PLATFORMS_DIR, p, 'index.html'), 'utf8');
    // Every element of the list is marked on every page (inside frames' srcdoc too, escaped).
    for (const s of steps)
      assert.ok(
        html.includes(`data-expect="${s.key}"`) ||
          html.includes(`data-expect=&quot;${s.key}&quot;`) ||
          html.includes(`key="${s.key}"`) ||
          html.includes(`= '${s.key}'`),
        `${p}: ${s.key}`,
      );
  }
});

test('G150: the eighteen everyday kinds of page, each with its own steps', () => {
  assert.deepEqual(pagesIn(EVERYDAY_DIR), EVERYDAY);
  for (const p of EVERYDAY) assert.ok(stepsFor(EVERYDAY_DIR, p).length >= 2, p);
});

test('G149, G150: written from scratch: no logos, no external resources, no product names on the pages', () => {
  const brands =
    /\b(pega|salesforce|servicenow|wordpress|microsoft|dynamics|sap|workday|oracle|shopify|polaris|atlassian|jira|odoo|drupal|sencha|google|gmail|outlook|facebook|reddit|twitter|youtube|notion|slack|chatgpt|wikipedia|craigslist|amazon|paypal|stripe)\b/i;
  for (const [dir, list] of [
    [PLATFORMS_DIR, PLATFORMS],
    [EVERYDAY_DIR, EVERYDAY],
  ] as const)
    for (const p of list) {
      const html = readFileSync(join(dir, p, 'index.html'), 'utf8');
      assert.match(html, /written from scratch/, p);
      assert.doesNotMatch(html, /(src|href)=["']https?:/i, `${p}: an external resource`);
      assert.doesNotMatch(html, /<img[^>]+logo|class="[^"]*logo/i, `${p}: a logo`);
      // Words a person reads on the page (the visible text and titles), not class prefixes.
      const text = html
        .replace(/<script[\s\S]*?<\/script>/g, '')
        .replace(/<style[\s\S]*?<\/style>/g, '')
        .replace(/<!--[\s\S]*?-->/g, '')
        .replace(/<[^>]+>/g, ' ');
      assert.doesNotMatch(text, brands, `${p}: a product name in the page's words`);
      // Nor in its title, its comments or its font names (class and attribute markers may imitate a
      // platform's, which is what the pages test; names and wording stay generic).
      const notes = [...html.matchAll(/<title>([\s\S]*?)<\/title>|<!--([\s\S]*?)-->|font-family:([^;}"]+)/g)]
        .map((m) => m[1] ?? m[2] ?? m[3])
        .join(' ');
      assert.doesNotMatch(notes, brands, `${p}: a product name in a title, comment or font name`);
      assert.doesNotMatch(
        notes,
        /\b(redwood|lightning|fiori|material|bootstrap|fluent|atlaskit|dashicons)\b/i,
        p,
      );
    }
});
