// Lighthouse audits (Dan, 2026-12-03, locked): the audit tool gives scores, metrics, what to fix
// first and the full report, for agents (MCP, CLI) and the Workbench ("Audit page").
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { freshProject } from '../../scripts/testkit.ts';
import { forward, readHost } from './client.ts';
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
    const e = await agent('audit', '--categories', 'performance,accessibility,seo');
    assert.ok(e.ok, JSON.stringify(e.err));
    const r = e.items![0] as {
      scores: Record<string, number>;
      fix: { category: string; title: string }[];
      report: string;
    };
    assert.deepEqual(Object.keys(r.scores).sort(), ['accessibility', 'performance', 'seo']);
    assert.equal(typeof r.scores.performance, 'number');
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

test('audit a file: page in snapshot mode, and a navigation of it is refused', {
  timeout: 180_000,
}, async (t) => {
  const dir = freshProject(t, {
    'package.json': '{ "type": "module" }\n',
    'page.html': '<!doctype html><title>File</title><img src="x.png"><form><input></form><p>Hello</p>',
  });
  const url = pathToFileURL(join(dir, 'page.html')).href;
  const agent = (...argv: string[]): Promise<Envelope> => main(argv, { out: () => {}, cwd: dir, env: {} });
  try {
    const started = await agent('session', 'start', '--debug-port', url);
    assert.ok(started.ok, JSON.stringify(started.err));
    assert.equal(typeof (started.items![0] as { debugPort?: number }).debugPort, 'number');
    const e = await agent('audit', '--live', '--categories', 'accessibility,best-practices');
    assert.ok(e.ok, JSON.stringify(e.err));
    const r = e.items![0] as {
      mode: string;
      scores: Record<string, number>;
      fix: { title: string; nodes?: { selector: string }[] }[];
    };
    assert.equal(r.mode, 'snapshot');
    assert.ok('accessibility' in r.scores && 'best-practices' in r.scores, JSON.stringify(r.scores));
    const node = r.fix.flatMap((f) => f.nodes ?? []).find((n) => n.selector);
    assert.ok(node, JSON.stringify(r.fix));
    const snap = await agent('snap');
    assert.ok(snap.ok, JSON.stringify(snap.err));
    const resolved = await agent('eval', `!!document.querySelector(${JSON.stringify(node.selector)})`);
    assert.equal((resolved.items![0] as { value: boolean }).value, true, node.selector);
    const nav = await agent('audit', '--mode', 'navigation');
    assert.equal(nav.ok, false);
    assert.equal(nav.err?.code, 'E_INPUT');
    assert.match(nav.err?.cause ?? '', /snapshot mode/);
    const agentic = await agent('audit', '--categories', 'agentic-browsing');
    assert.equal(agentic.ok, false);
    assert.match(agentic.err?.msg ?? '', /not supported by this Lighthouse/);
    const still = await agent('snap');
    assert.ok(still.ok, JSON.stringify(still.err));
  } finally {
    await agent('host', 'stop');
  }
});

test('cancelling an audit leaves the session open', { timeout: 60_000 }, async (t) => {
  const server = createServer((_q, r) =>
    r.writeHead(200, { 'content-type': 'text/html' }).end('<!doctype html><title>Cancel</title><p>Hi</p>'),
  );
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => server.close());
  const url = `http://127.0.0.1:${(server.address() as { port: number }).port}/`;
  const dir = freshProject(t, { 'package.json': '{ "type": "module" }\n' });
  const agent = (...argv: string[]): Promise<Envelope> => main(argv, { out: () => {}, cwd: dir, env: {} });
  try {
    assert.ok((await agent('open', url)).ok);
    const host = readHost(dir);
    assert.ok(host);
    const ac = new AbortController();
    const pending = forward(
      host,
      { op: 'audit', input: { categories: ['performance'] }, opts: {} },
      { signal: ac.signal },
    );
    setTimeout(() => ac.abort(), 500);
    await assert.rejects(pending, /cancelled/);
    const snap = await agent('snap');
    assert.ok(snap.ok, JSON.stringify(snap.err));
    assert.match(JSON.stringify(snap.items), /Cancel/);
  } finally {
    await agent('host', 'stop');
  }
});
