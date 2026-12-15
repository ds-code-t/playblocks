import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { main } from '../cli/index.ts';

// Dan, 2026-12-14 5:36 PM, locked: a project never edits PlayBlocks' own definitions; it copies one
// into its own profile to override it. The Workbench's file ops refuse an installed package's files.
test("the Workbench's file ops refuse a path inside an installed package", async () => {
  const dir = mkdtempSync(join(tmpdir(), 'pb-shipped-'));
  try {
    mkdirSync(join(dir, 'node_modules', 'playblocks'), { recursive: true });
    writeFileSync(
      join(dir, 'node_modules', 'playblocks', 'x.spec.ts'),
      "import { test } from 'playblocks';\n",
    );
    const e = await main(['spec.open', 'node_modules/playblocks/x.spec.ts'], {
      out: () => {},
      cwd: dir,
      env: {},
    });
    assert.equal(e.ok, false);
    assert.match(JSON.stringify(e), /installed package/);
    assert.match(JSON.stringify(e), /copy one into a project profile/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
