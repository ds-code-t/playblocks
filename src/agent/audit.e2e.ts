// Lighthouse audits (Dan, 2026-12-03, locked): the audit tool gives scores, metrics, what to fix
// first and the full report, for agents (MCP, CLI) and the Workbench ("Audit page").
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { test } from 'node:test';
import { freshProject } from '../../scripts/testkit.ts';
import { main } from '../cli/index.ts';
import type { Envelope } from '../registry/index.ts';

test('audit a page: scores, metrics, what to fix, and the report', { timeout: 120_000 }, async (t) => {
  const server = createServer((_q, r) =>
    r
      .writeHead(200, { 'content-type': 'text/html' })
      .end('<!doctype html><title>A</title><img src="x.png"><p>Hello</p>'),
  );
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => server.close());
  const url = `http://127.0.0.1:${(server.address() as { port: number }).port}/`;
  const dir = freshProject(t, { 'package.json': '{ "type": "module" }\n' });
  const agent = (...argv: string[]): Promise<Envelope> => main(argv, { out: () => {}, cwd: dir, env: {} });
  try {
    assert.ok((await agent('open', url)).ok);
    const e = await agent('audit', '--categories', 'accessibility,seo');
    assert.ok(e.ok, JSON.stringify(e.err));
    const r = e.items![0] as {
      scores: Record<string, number>;
      fix: { category: string; title: string }[];
      report: string;
    };
    assert.deepEqual(Object.keys(r.scores).sort(), ['accessibility', 'seo']);
    assert.ok(
      r.fix.some((f) => /alt/i.test(f.title)),
      JSON.stringify(r.fix),
    );
    assert.ok(existsSync(join(dir, r.report)));
    const rep = await agent('audit', 'report', r.report);
    assert.ok(rep.ok && /Lighthouse/.test((rep.items![0] as { html: string }).html));
  } finally {
    // Before the testkit removes the folder (R8-8).
    await agent('host', 'stop');
  }
});
