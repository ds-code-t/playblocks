// Phase 15: one hub. The CLI, an MCP client, the Workbench, and the dashboard all work
// against one process, and the dashboard updates from the event stream without polling.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { after, before, test } from 'node:test';
import { type Browser, chromium } from '@playwright/test';
import { freshProject } from '../../scripts/testkit.ts';
import { loadRegistry, main } from '../cli/index.ts';
import { detectBrowsers } from '../config/index.ts';
import { writeLaunch } from './fakerecords.ts';
import { resultsDir } from '../record-tools/index.ts';
import type { Envelope } from '../registry/index.ts';
import { startWorkbench } from '../workbench/index.ts';
import { readHost } from '../agent/index.ts';

const BIN = join(import.meta.dirname, '..', 'cli', 'bin.ts');

let browser: Browser;
before(async () => {
  const ch = detectBrowsers()[0];
  browser = await chromium.launch({ channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined });
});
after(async () => {
  await browser?.close();
});

/** A line-based MCP client over a child process's stdio. */
function mcp(cwd: string) {
  const proc = spawn(process.execPath, [BIN, 'mcp'], { cwd, stdio: ['pipe', 'pipe', 'inherit'] });
  const waiting = new Map<number, (v: any) => void>();
  let id = 0;
  createInterface({ input: proc.stdout }).on('line', (l) => {
    const m = JSON.parse(l);
    if (m.id !== undefined) waiting.get(m.id)?.(m);
  });
  const request = (method: string, params: unknown = {}): Promise<any> =>
    new Promise((res) => {
      waiting.set(++id, res);
      proc.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id, method, params })}\n`);
    });
  return {
    proc,
    request,
    async tool(name: string, args: Record<string, unknown> = {}): Promise<Envelope> {
      const r = await request('tools/call', { name, arguments: args });
      return JSON.parse(r.result.content[0].text);
    },
    close(): Promise<void> {
      if (proc.exitCode !== null || proc.signalCode !== null) return Promise.resolve();
      const closed = new Promise<void>((r) => proc.once('close', () => r()));
      proc.stdin.end();
      return closed;
    },
  };
}

test('the CLI, MCP, the Workbench, and the dashboard share one process', async (t) => {
  const server = createServer((_q, r) =>
    r.writeHead(200, { 'content-type': 'text/html' }).end('<title>Shared</title><h1>One hub</h1>'),
  );
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => {
    server.close();
  });
  const url = `http://127.0.0.1:${(server.address() as { port: number }).port}/`;
  const dir = freshProject(t, { 'package.json': '{ "type": "module" }\n' });
  const t0 = Date.UTC(2026, 11, 1, 10);
  writeLaunch(resultsDir(dir), '20261201-100000-aaaa', t0, [{ title: 'first', status: 'passed' }]);
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry() });
  t.after(() => wb.stop());
  const cli = async (...argv: string[]) => {
    const e = await main(argv, { out: () => {}, cwd: dir, env: {} });
    assert.ok(e.ok, JSON.stringify(e.err));
    return e.items ?? [];
  };

  // The CLI starts a session in the Workbench.
  await cli('session', 'start', url);
  assert.equal(wb.sessions.sessions.size, 1);

  // An MCP client joins the same hub and sees the same page.
  const m = mcp(dir);
  try {
    await m.request('initialize', { protocolVersion: '2025-06-18', capabilities: {} });
    const snap = await m.tool('snap');
    assert.ok(snap.ok, JSON.stringify(snap.err));
    assert.ok(JSON.stringify(snap.items).includes('One hub'));
    assert.equal(wb.sessions.sessions.size, 1, 'no second session process');
  } finally {
    await m.close();
  }
  assert.equal(readHost(dir)?.port, Number(new URL(wb.url).port), 'the Workbench is still the hub');

  // The dashboard is a page of the same process, and updates from the event stream.
  const [{ url: dash }] = (await cli('dashboard')) as { url: string }[];
  assert.equal(new URL(dash).port, new URL(wb.url).port);
  const page = await browser.newPage();
  t.after(() => page.close());
  const polls: string[] = [];
  page.on('request', (r) => {
    if (r.method() === 'HEAD') polls.push(r.url());
  });
  await page.goto(dash);
  await page.waitForSelector('body[data-ready]');
  await page.waitForFunction(() => document.body.dataset.live === 'stream');
  assert.equal(await page.locator('#runs tbody tr').count(), 1);
  writeLaunch(resultsDir(dir), '20261201-110000-bbbb', t0 + 3_600_000, [
    { title: 'second', status: 'passed' },
  ]);
  await page.waitForFunction(() => document.querySelectorAll('#runs tbody tr').length === 2, null, {
    timeout: 10_000,
  });
  assert.deepEqual(polls, [], 'no polling');

  // Without the token the dashboard and the stream are refused.
  const port = new URL(wb.url).port;
  assert.equal((await fetch(`http://127.0.0.1:${port}/dashboard/`)).status, 403);
  assert.equal((await fetch(`http://127.0.0.1:${port}/events`)).status, 403);
});

test('an MCP server with no hub running becomes the hub, and CLI calls use it', async (t) => {
  const server = createServer((_q, r) =>
    r.writeHead(200, { 'content-type': 'text/html' }).end('<title>Solo</title><h1>MCP hub</h1>'),
  );
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => {
    server.close();
  });
  const url = `http://127.0.0.1:${(server.address() as { port: number }).port}/`;
  const dir = freshProject(t, { 'package.json': '{ "type": "module" }\n' });
  const m = mcp(dir);
  try {
    await m.request('initialize', { protocolVersion: '2025-06-18', capabilities: {} });
    assert.ok((await m.tool('open', { url })).ok);
    const h = readHost(dir) as { pid: number; mcp?: boolean } | undefined;
    assert.equal(h?.pid, m.proc.pid);
    const e = await main(['snap'], { out: () => {}, cwd: dir, env: {} });
    assert.ok(e.ok, JSON.stringify(e.err));
    assert.ok(JSON.stringify(e.items).includes('MCP hub'), 'the CLI sees the MCP client page');
  } finally {
    await m.close();
  }
  assert.equal(readHost(dir), undefined, 'host.json is removed when the MCP client leaves');
});
