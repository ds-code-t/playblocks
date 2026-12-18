import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import { parseSentence } from '../steps/index.ts';
import { agentsGuide, GUIDE_DIR, guideChapters, guidePage, initOp, localeFor } from './agentguide.ts';
import { loadRegistry } from './catalog.ts';

test('init puts a pointer (never a copy) in AGENTS.md and CLAUDE.md, and the MCP server in .mcp.json; again updates in place', async (t) => {
  const dir = tempDir(t, 'pb-guide-');
  writeFileSync(join(dir, 'AGENTS.md'), '# Our rules\n\nBe kind.\n');
  writeFileSync(join(dir, '.mcp.json'), '{ "mcpServers": { "other": { "command": "x" } } }\n');
  const run = () => initOp.run({}, { cwd: dir } as never);
  const first = run() as Record<string, unknown>;
  assert.match(String(first['profiles/default/profile.ts']), /^added/, 'a default profile');
  delete first['profiles/default/profile.ts'];
  assert.deepEqual(first, { 'AGENTS.md': 'added', 'CLAUDE.md': 'added', '.mcp.json': 'added' });
  const once = readFileSync(join(dir, 'AGENTS.md'), 'utf8');
  assert.deepEqual(run(), { 'AGENTS.md': 'updated', 'CLAUDE.md': 'updated', '.mcp.json': 'updated' });
  assert.equal(readFileSync(join(dir, 'AGENTS.md'), 'utf8'), once);
  assert.match(once, /^# Our rules\n\nBe kind\.\n\n<!-- playblocks:start/);
  assert.match(once, /node_modules\/playblocks\/guide\/README\.md/);
  assert.ok(once.length < 1200, 'a pointer, not the guide');
  const mcp = JSON.parse(readFileSync(join(dir, '.mcp.json'), 'utf8'));
  assert.deepEqual(Object.keys(mcp.mcpServers), ['other', 'playblocks']);
  assert.ok(existsSync(join(dir, 'CLAUDE.md')));
  // agents guide --write writes the same pointer.
  assert.deepEqual(await agentsGuide.run({ write: true }, { cwd: dir } as never), {
    file: 'AGENTS.md',
    updated: true,
  });
});

test("init's locale profile comes from the machine's locale", () => {
  assert.equal(localeFor('en-US'), 'us');
  assert.equal(localeFor('en-GB'), 'uk');
  assert.equal(localeFor('en-AU'), 'au');
  assert.equal(localeFor('fr-CA'), 'ca');
  assert.equal(localeFor('de-DE'), 'eu');
  assert.equal(localeFor('ja-JP'), undefined);
  assert.equal(localeFor('en'), undefined);
});

test('the guide: a first page with a task table, chapters on demand, operations generated', async () => {
  const first = await guidePage();
  assert.match(first, /\| Task \| First tool \| Then read \|/);
  for (const c of guideChapters()) assert.ok((await guidePage(c)).startsWith('# '), c);
  await assert.rejects(guidePage('nope'), /no guide chapter "nope"/);
  assert.match(await guidePage('operations'), /`triage`/);
});

test("every tool the guide names exists, and every family of operations is mentioned in the guide's own chapters", async () => {
  const reg = await loadRegistry();
  const names = new Set(reg.list().map((o) => o.name));
  const mcpName = (n: string) => n.replaceAll('.', '_');
  const known = new Set([...names, ...[...names].map(mcpName)]);
  const text = readdirSync(GUIDE_DIR)
    .map((f) => readFileSync(join(GUIDE_DIR, f), 'utf8'))
    .join('\n');
  // Backticked tool names that look like operations (snake_case MCP names) must exist.
  for (const m of text.matchAll(/`([a-z]+_[a-z_]+)`/g))
    if (!m[1].startsWith('playblocks_'))
      assert.ok(known.has(m[1]), `the guide names ${m[1]}, that is no operation`);
  // A new family of operations without a word in the guide fails here: write about it first.
  const families = new Set([...names].map((n) => n.split('.')[0]));
  const lower = text.toLowerCase();
  const missing = [...families].filter((f) => !lower.includes(f.toLowerCase()));
  assert.deepEqual(missing, [], `families not in the guide: ${missing.join(', ')}`);
});

test("the guide's example sentences are real sentences", () => {
  const text = readFileSync(join(GUIDE_DIR, 'writing.md'), 'utf8');
  const sentences = [...text.matchAll(/pb\('((?:[^'\\]|\\.)*)'/g)].map((m) => m[1]);
  assert.ok(sentences.length >= 4);
  for (const s of sentences) assert.doesNotThrow(() => parseSentence(s), s);
  for (const s of [
    'click the "Save" Button or the "OK" Button',
    'ensure 5 is greater than 6 or 5 or 4',
    'soft-fail the test with "x"',
    'save "{{x}}" kept secret as "k"',
    'save "{{x}}" keeping the last 3 as "k"',
  ])
    assert.doesNotThrow(() => parseSentence(s), s);
});
