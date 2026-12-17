// An if's condition is a phrase of its own in the run's record (the open gaps, 2026-12-17): the live
// sweep and the log view light it like any phrase, with whether it held as its value.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { freshProject } from '../../scripts/testkit.ts';
import { runTests } from '../config/index.ts';

const SPEC = `import { test, pb } from 'playblocks';

test('cond', async () => {
  await pb('if "1" is "1" then log "yes", else log "no"');
});
`;

test("an if's condition is reported as a phrase, with whether it held", async (t) => {
  const dir = freshProject(t, {
    'package.json': '{ "type": "module" }\n',
    'playwright.config.ts': "import { defineConfig } from 'playblocks';\nexport default defineConfig({});\n",
    'cond.spec.ts': SPEC,
  });
  const s = await runTests(dir, {});
  assert.equal(s.failed, 0);
  const files: string[] = [];
  const walk = (d: string) => {
    for (const e of readdirSync(d, { withFileTypes: true }))
      if (e.isDirectory()) walk(join(d, e.name));
      else if (e.name.endsWith('.jsonl') && d.includes('.playblocks-events')) files.push(join(d, e.name));
  };
  walk(dir);
  const events = files.flatMap((f) =>
    readFileSync(f, 'utf8')
      .split('\n')
      .filter(Boolean)
      .map((l) => JSON.parse(l)),
  );
  const phrases = events.filter((e) => e.type === 'phrase').map((e) => [e.phrase, e.value]);
  assert.ok(
    phrases.some(([p, v]) => /^if "1" is "1"/.test(p) && v === true),
    JSON.stringify(phrases),
  );
});
