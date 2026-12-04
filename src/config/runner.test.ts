// A failure in one line an agent can act on (field trial 2026-12-04, findings 1 to 3).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { failureText } from './runner.ts';

test('a failure names what was expected, what was there, a close name, and the sentence', () => {
  const message = [
    'Error: \u001b[2mexpect(\u001b[22mlocator).toHaveValue(expected) failed',
    '',
    "Locator:  getByRole('textbox')",
    'Expected: \u001b[32m"A-78"\u001b[39m',
    'Received: \u001b[31m"A-77"\u001b[39m',
    'Timeout:  800ms',
  ].join('\n');
  assert.equal(
    failureText({ message }, 'failed', 'ensure the "Code" Textbox has value "A-78"'),
    'Error: expect(locator).toHaveValue(expected) failed; Expected: "A-78"; Received: "A-77"; in "ensure the "Code" Textbox has value "A-78""',
  );
  const missing = [
    'Error: expect(locator).toBeDisabled() failed',
    'Expected: disabled',
    'Error: element(s) not found',
    'Did you mean "Archive"? Nothing on the page is named "Archived".',
  ].join('\n');
  const t = failureText({ message: missing, stack: 'Error\n    at /p/tests/a.spec.ts:7:3' }, 'failed');
  assert.match(t, /Did you mean "Archive"\?/);
  assert.match(t, /the element was not found/);
  assert.match(t, /at tests\/a\.spec\.ts:7/);
});

test('Playwright exiting without a report says why, with a fix for a missing package (R8-16)', async () => {
  const { noReport } = await import('./runner.ts');
  const out = [
    'node:internal/modules/package_json_reader:255',
    "Error: Cannot find module '@playwright/test'",
    'Require stack:',
    '- /p/playwright.config.ts',
    '    at Module._resolveFilename (node:internal/modules/cjs/loader:1225:15)',
    '    at Module._load (node:internal/modules/cjs/loader:1051:27)',
    '    at Object.<anonymous> (/p/playwright.config.ts:1:1)',
  ].join('\n');
  const e = noReport(1, out);
  assert.match(e.message, /Cannot find module '@playwright\/test'/);
  assert.equal(e.fix, 'install it in this project: npm i -D @playwright/test');
  assert.match(noReport(2, 'Error: boom\nmore').fix ?? '', /npx playwright test/);
});
