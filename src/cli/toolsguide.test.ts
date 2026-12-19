// The agents' map of tools is written from the operations (part of `npm run check`).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { GUIDE_LAYERS } from '../registry/index.ts';
import { GUIDE_DIR } from './agentguide.ts';
import { loadRegistry } from './catalog.ts';
import { TOOLS_PAGE, toolsPage } from './toolsguide.ts';

test('guide/tools.md is what the operations say (npm run backbone writes it)', async () => {
  const ops = (await loadRegistry()).list();
  const page = toolsPage(ops);
  assert.equal(
    readFileSync(join(GUIDE_DIR, TOOLS_PAGE), 'utf8'),
    page,
    `guide/${TOOLS_PAGE}: run npm run backbone`,
  );
  // Each operation on the map is one line under its layer's heading, named as MCP lists it.
  const sections = page.split(/^## /m).slice(1);
  assert.deepEqual(
    sections.map((s) => s.split('\n')[0]),
    Object.values(GUIDE_LAYERS),
  );
  for (const op of ops.filter((o) => o.guide)) {
    const name = op.name.replaceAll('.', '_');
    assert.ok(op.tags.on.includes('mcp'), `${op.name} is on the map, so MCP lists it`);
    const at = sections.find((s) => s.startsWith(`${GUIDE_LAYERS[op.guide!.layer]}\n`))!;
    assert.match(at, new RegExp(`^- \`${name}\`: `, 'm'), op.name);
  }
  // No layer is an empty heading.
  for (const s of sections) assert.match(s, /^- /m, s.split('\n')[0]);
});
