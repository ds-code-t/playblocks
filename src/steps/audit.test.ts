import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PbError } from '../registry/index.ts';
import { auditModeFor, flaggedNodes } from './audit.ts';

test('audit mode follows the URL scheme', () => {
  const table: [string, string | undefined, string][] = [
    ['http://localhost/a', undefined, 'navigation'],
    ['https://example.com/', undefined, 'navigation'],
    ['chrome://settings', undefined, 'navigation'],
    ['chrome-extension://abc/page.html', undefined, 'navigation'],
    ['file:///C:/page.html', undefined, 'snapshot'],
    ['about:blank', undefined, 'snapshot'],
    ['http://localhost/a', 'snapshot', 'snapshot'],
    ['file:///C:/page.html', 'timespan', 'timespan'],
    ['https://example.com/', 'navigation', 'navigation'],
  ];
  for (const [url, mode, expect] of table) assert.equal(auditModeFor(url, mode), expect, url);
  assert.throws(
    () => auditModeFor('file:///C:/page.html', 'navigation'),
    (e: unknown) => {
      assert.ok(e instanceof PbError);
      assert.equal(e.code, 'E_INPUT');
      assert.match(e.possibleCause ?? '', /snapshot mode/);
      assert.match(e.possibleCause ?? '', /may|might|could/);
      return true;
    },
  );
  assert.throws(
    () => auditModeFor('about:blank', 'navigation'),
    (e: unknown) => e instanceof PbError && /snapshot mode/.test(e.possibleCause ?? ''),
  );
  assert.throws(
    () => auditModeFor('http://localhost/', 'sideways'),
    (e: unknown) => e instanceof PbError && e.code === 'E_INPUT',
  );
});

test('flagged nodes keep selectors and drop duplicates', () => {
  const nodes = flaggedNodes(
    {
      items: [
        { node: { selector: 'img', snippet: '<img>' } },
        { node: { selector: 'img', snippet: '<img>' } },
        { node: { selector: 'input', snippet: '<input>' } },
      ],
    },
    5,
  );
  assert.deepEqual(nodes, [
    { selector: 'img', snippet: '<img>' },
    { selector: 'input', snippet: '<input>' },
  ]);
  assert.equal(
    flaggedNodes({ items: [{ node: { selector: 'a' } }, { node: { selector: 'b' } }] }, 1).length,
    1,
  );
});
