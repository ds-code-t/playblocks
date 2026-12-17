// After a PlayBlocks upgrade: which of its own values changed since this project last saw them.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import { main } from '../cli/index.ts';

test('defaults.changes: the first look only takes them as seen; a changed one is listed until seen', async (t) => {
  const dir = tempDir(t, 'pb-defaults-');
  writeFileSync(join(dir, 'package.json'), '{ "type": "module" }\n');
  const cli = async (...argv: string[]) => {
    const e = await main(argv, { out: () => {}, cwd: dir, env: {} });
    assert.ok(e.ok, JSON.stringify(e.err));
    return e.items![0] as {
      changed: { where: string; key: string; was: unknown; now: unknown }[];
      first?: boolean;
    };
  };
  assert.deepEqual(await cli('defaults.changes'), { changed: [], first: true });
  assert.deepEqual((await cli('defaults.changes')).changed, []);
  // As if the version before had another value for one setting and one Playwright option.
  const file = join(dir, '.playblocks', 'defaults-seen.json');
  const seen = JSON.parse(readFileSync(file, 'utf8'));
  const now = seen['setting:dialogWait'];
  seen['setting:dialogWait'] = 1234;
  seen['playwright:retries'] = 2;
  writeFileSync(file, JSON.stringify(seen));
  const r = await cli('defaults.changes');
  assert.deepEqual(
    r.changed.map((c) => [c.where, c.key, c.was]),
    [
      ['setting', 'dialogWait', 1234],
      ['playwright', 'retries', 2],
    ],
  );
  assert.equal(r.changed[0].now, now);
  // Answered: seen, and listed no more.
  await cli('defaults.changes', '--seen');
  assert.deepEqual((await cli('defaults.changes')).changed, []);
});
