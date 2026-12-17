// Every Playwright option of the installed version, findable; PlayBlocks sets none of
// Playwright's features; one line in, one line out.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import { main } from '../cli/index.ts';
import { defaultConfig } from './defaults.ts';
import { pwOptionsCatalog } from './pwconfig.ts';

test('the catalog comes from the installed Playwright, with its descriptions', () => {
  const c = pwOptionsCatalog(process.cwd());
  assert.match(c.version ?? '', /^1\.\d+/);
  assert.ok(c.options.length > 60);
  const video = c.options.find((o) => o.path === 'use.video')!;
  assert.equal(video.group, 'Recording');
  assert.match(video.help, /video/i);
  assert.ok(c.options.some((o) => o.path === 'workers' && o.group === 'Run'));
  // Plain names: General's own, else the key spelt out; `use` is the block, not an option.
  assert.equal(c.options.find((o) => o.path === 'use.headless')!.label, 'Headless (no browser window)');
  assert.equal(c.options.find((o) => o.path === 'use.acceptDownloads')!.label, 'Accept downloads');
  assert.equal(c.options.find((o) => o.path === 'use.baseURL')!.general, true);
  assert.equal(
    c.options.some((o) => o.path === 'use'),
    false,
  );
});

test("PlayBlocks sets none of Playwright's features by default", () => {
  const use = defaultConfig().use as Record<string, unknown>;
  for (const k of ['trace', 'screenshot', 'video']) assert.equal(use[k], undefined, k);
});

test('setting writes one line, reset takes it out; sources and overlap notes', async (t) => {
  const dir = tempDir(t, 'pb-pwopts-');
  const file = join(dir, 'playwright.config.ts');
  const before =
    "import { defineConfig } from 'playblocks';\nexport default defineConfig({\n  workers: 2,\n  use: {\n    headless: true,\n  },\n});\n";
  writeFileSync(file, before);
  const cli = (...argv: string[]) => main(argv, { out: () => {}, cwd: dir, env: {} });
  assert.ok((await cli('pwconfig', 'set', 'use.video', '"on"')).ok);
  assert.match(readFileSync(file, 'utf8'), /\n {4}video: "on",\n/);
  const all = await cli('pwconfig', 'options', '--group', 'Recording');
  const rows = (
    all.items![0] as { options: { path: string; from: string; note?: string; unset?: boolean }[] }
  ).options;
  const video = rows.find((r) => r.path === 'use.video')!;
  assert.equal(video.from, 'your file');
  assert.match(video.note ?? '', /not masked/);
  assert.equal(rows.find((r) => r.path === 'use.trace')!.unset, true);
  // PlayBlocks' own values are its defaults (changeable); its plumbing is needed to run.
  const run = (await cli('pwconfig', 'options', '--group', 'Run')).items![0] as {
    options: { path: string; from: string }[];
  };
  assert.equal(run.options.find((r) => r.path === 'retries')!.from, 'default');
  assert.equal(run.options.find((r) => r.path === 'reporter')!.from, 'needed to run');
  assert.ok((await cli('pwconfig', 'reset', 'use.video')).ok);
  assert.equal(readFileSync(file, 'utf8'), before);
});
