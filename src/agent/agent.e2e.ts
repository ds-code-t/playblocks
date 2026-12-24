import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { after, before, test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import { main } from '../cli/index.ts';
import type { Envelope } from '../registry/index.ts';

const PAGE = `<!doctype html><html><head><title>Agent page</title></head><body style="margin:0">
<h1>Agent test</h1>
<p id="out">nothing yet</p>
<canvas id="cv" width="300" height="40"></canvas>
<script>document.getElementById('cv').getContext('2d').fillText('Painted hello', 10, 20)</script>
<div style="height:1800px"></div>
<button onclick="document.getElementById('out').textContent='deep clicked'">Deep</button>
<details><summary>More</summary><button onclick="document.getElementById('out').textContent='inside clicked'">Inside</button></details>
<label>Name <input id="name"></label>
<input type="hidden" value="x"><div style="display:none">secret note</div>
<script>console.log('page ready')</script>
</body></html>`;

let url = '';
let close: () => void;
before(async () => {
  const server = createServer((_q, r) => r.writeHead(200, { 'content-type': 'text/html' }).end(PAGE));
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  url = `http://127.0.0.1:${(server.address() as { port: number }).port}/`;
  close = () => server.close();
});
after(() => close?.());

const BIN = join(import.meta.dirname, '..', 'cli', 'bin.ts');

test('CLI: open, snap, find off screen, reveal, act; human mode filtering', async (t) => {
  const cwd = tempDir(t, 'pb-agent-');
  // Canvas text is switched on for the run, on the master block, with the level its lines need for it.
  mkdirSync(join(cwd, 'profiles', 'default'), { recursive: true });
  writeFileSync(
    join(cwd, 'profiles', 'default', 'profile.ts'),
    "import { profile } from 'playblocks';\nexport default profile({ canvasText: true, level: 'page' });\n",
  );
  const cli = (...argv: string[]): Promise<Envelope> => main(argv, { out: () => {}, cwd, env: {} });
  try {
    assert.ok((await cli('session', 'start', url)).ok);
    const snap = await cli('snap');
    const lines = snap.items as (string | Record<string, unknown>)[];
    assert.equal((lines[0] as { title: string }).title, 'Agent page');
    assert.ok(lines.some((l) => typeof l === 'string' && /button "Deep" ~scroll page dy=\d+/.test(l)));
    assert.ok(!lines.some((l) => typeof l === 'string' && l.includes('secret note')));
    // Text drawn on a canvas is found in a session too.
    assert.equal((await cli('find', 'text="Painted hello"')).items?.length, 1);
    const found = await cli('find', 'the "Deep" Button');
    assert.match(String(found.items![0]), /~scroll page/);
    const ref = String(found.items![0]).split(' ')[0];
    // The evidence view on the live page: the level, and why a hidden element is hidden.
    const ev = await cli('evidence', ref, '--mode', 'full');
    assert.ok(ev.ok, JSON.stringify(ev.err));
    assert.equal((ev.items![0] as { level: string }).level, 'reachable');
    const rev = await cli('reveal', ref);
    assert.equal((rev.items![0] as { level: string }).level, 'visible');
    const clicked = await cli('act', 'click', 'the "Deep" Button');
    assert.ok(clicked.ok, JSON.stringify(clicked.err));
    assert.equal((await cli('find', 'text="deep clicked"')).items?.length, 1);
    // Sentences run on the session through the driver, with the newer phrase forms.
    const steps = await cli(
      'step',
      `ensure the title starts with "Agent", then ensure the "Deep" Button exists, then ensure the Buttons' count is at least 1, then ensure "3" is greater than 2, then ensure the "Nope" Button does not exist`,
    );
    assert.ok(steps.ok, JSON.stringify(steps.err));
    // A name one step gives is known to the next, and a log line answers with what it says.
    assert.ok((await cli('step', 'click the "Deep" Button as "d"')).ok);
    const again = await cli('step', 'click {{d}}, then log the title');
    assert.ok(again.ok, JSON.stringify(again.err));
    assert.match(JSON.stringify(again.items![0]), /"done":\["click","log: /);
    // What one step saves the next reads, and a failure a line lets pass is told in its reply.
    assert.ok((await cli('step', 'save the "Agent test" Heading as "h"')).ok);
    const reply = async (line: string) => JSON.stringify((await cli('step', line, '--timeout', '300')).items);
    const typed = 'enter "{{h}}" into the "Name" Textbox, then log the "Name" Textbox value, then clear it';
    const kept = await reply(typed);
    assert.match(kept, /"done":\["enter","log: Agent test","clear"\]/);
    assert.doesNotMatch(kept, /noted/);
    assert.match(await reply('verify click the "Missing" Button'), /"noted":\["soft failure: [^\]]*Missing/);
    const bad = await cli('step', 'ensure the title is "Other"', '--timeout', '300');
    assert.equal(bad.err?.code, 'E_ASSERT');
    const ex = await cli('find.explain', 'role=button AND NOT text=Nope');
    assert.ok(ex.ok, JSON.stringify(ex.err));
    assert.match((ex.items![0] as { text: string }).text, /read as: \(role=button AND \(NOT text=Nope\)\)/);
    // A dialog step with no dialog open and none opening fails clearly, and nothing is left blocked.
    const none = await cli('step', 'accept the Dialog', '--timeout', '500');
    assert.equal(none.ok, false);
    assert.equal(none.err?.code, 'E_NOT_FOUND');
    assert.equal(((await cli('session', 'list')).items as { blocked?: string }[])[0].blocked, undefined);
    // A collapsed section is expanded the way a person would.
    const inside = await cli('act', 'click', 'the "Inside" Button');
    assert.ok(inside.ok, JSON.stringify(inside.err));
    assert.equal((await cli('find', 'text="inside clicked"')).items?.length, 1);
    // Human mode: control ops and control actions are refused; hidden content stays out.
    const humanEval = await cli('eval', 'document.title', '--surface', 'agent-human');
    assert.equal(humanEval.err?.code, 'E_TIER');
    const humanFill = await cli(
      'act',
      'fill',
      'the "Deep" Button',
      '--text',
      'x',
      '--surface',
      'agent-human',
    );
    assert.equal(humanFill.err?.code, 'E_TIER');
    assert.deepEqual((await cli('find', 'text=secret note', '--surface', 'agent-human')).items, []);
    assert.equal((await cli('find', 'text=secret note', '--mode', 'full')).items?.length, 1);
    // Full access keeps everything.
    assert.deepEqual((await cli('eval', 'document.title')).items, [{ value: 'Agent page' }]);
    // A function is called; an IIFE is an expression and is not called again.
    assert.deepEqual((await cli('eval', '() => 2 + 3')).items, [{ value: 5 }]);
    assert.deepEqual((await cli('eval', '(() => 5)()')).items, [{ value: 5 }]);
    assert.equal((await cli('cdp', 'Runtime.evaluate', '--params', '"1"')).err?.code, 'E_INPUT');
    assert.equal((await cli('act', 'press', 'page', '--key', 'Frobnicate')).err?.code, 'E_INPUT');
    // Any letter case of a key name, and F13 to F24 (not in Playwright's keyboard) work.
    // The page records every keydown it sees, so a key that was accepted but never sent fails.
    await cli(
      'eval',
      '() => { window.__keys = []; addEventListener("keydown", (e) => window.__keys.push(e.key + "/" + e.keyCode + (e.ctrlKey ? "+ctrl" : ""))); }',
    );
    for (const key of ['capslock', 'CapsLock', 'F13', 'f24', 'Control+F15']) {
      const r = await cli('act', 'press', 'page', '--key', key);
      assert.ok(r.ok, `${key}: ${JSON.stringify(r.err)}`);
    }
    const seen = ((await cli('eval', 'window.__keys')).items![0] as { value: string[] }).value;
    for (const want of ['CapsLock/20', 'F13/124', 'F24/135', 'F15/126+ctrl'])
      assert.ok(seen.includes(want), `keydown ${want} arrived (saw ${seen.join(', ')})`);
    // The page itself scrolls (`act scroll page --dy 400` said "unknown ref page").
    await cli('eval', '() => window.scrollTo(0, 0)');
    const scrolled = await cli('act', 'scroll', 'page', '--dy', '400');
    assert.ok(scrolled.ok, JSON.stringify(scrolled.err));
    await new Promise((r) => setTimeout(r, 300));
    const y = ((await cli('eval', 'window.scrollY')).items![0] as { value: number }).value;
    assert.ok(y > 0, `the page scrolled (scrollY ${y})`);
    // Paste puts the text in at once, as a person's Ctrl+V does.
    const pasted = await cli('act', 'paste', 'the "Name" Textbox', '--text', 'pasted 😀 text');
    assert.ok(pasted.ok, JSON.stringify(pasted.err));
    assert.deepEqual((await cli('eval', 'document.getElementById("name").value')).items, [
      { value: 'pasted 😀 text' },
    ]);
    const logs = await cli('logs');
    assert.ok((logs.items as { text: string }[]).some((l) => l.text === 'page ready'));
    assert.ok((await cli('screenshot')).ok);
  } finally {
    // The host stops its sessions and exits (also on Windows, where a signal would kill it at once).
    const stopped = await cli('host', 'stop');
    assert.ok(stopped.ok, JSON.stringify(stopped.err));
    assert.equal((stopped.items![0] as { graceful: boolean }).graceful, true);
    assert.ok(!existsSync(join(cwd, '.playblocks', 'host.json')), 'the host removed its file on the way out');
  }
});

class McpClient {
  #id = 0;
  #waiting = new Map<number, (v: any) => void>();
  readonly proc;
  constructor(args: string[], cwd: string) {
    this.proc = spawn(process.execPath, [BIN, 'mcp', ...args], { cwd, stdio: ['pipe', 'pipe', 'inherit'] });
    createInterface({ input: this.proc.stdout }).on('line', (l) => {
      const m = JSON.parse(l);
      if (m.id !== undefined) this.#waiting.get(m.id)?.(m);
    });
  }
  request(method: string, params: unknown = {}): Promise<any> {
    const id = ++this.#id;
    return new Promise((res) => {
      this.#waiting.set(id, res);
      this.proc.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
    });
  }
  async tool(name: string, args: Record<string, unknown> = {}): Promise<Envelope> {
    const r = await this.request('tools/call', { name, arguments: args });
    return JSON.parse(r.result.content[0].text);
  }
  close(): Promise<void> {
    // A server that already exited never emits 'close' again; waiting for it would hang the test file.
    if (this.proc.exitCode !== null || this.proc.signalCode !== null) return Promise.resolve();
    const closed = new Promise<void>((r) => this.proc.once('close', () => r()));
    this.proc.stdin.end();
    return closed;
  }
}

test('MCP: same flow; human-mode server lists and runs only human tools', async (t) => {
  const cwd = tempDir(t, 'pb-mcp-');
  // The default lists the core tools plus op; --tools all lists every operation, as here.
  const core = new McpClient([], cwd);
  try {
    await core.request('initialize', { protocolVersion: '2025-06-18', capabilities: {} });
    const listed = ((await core.request('tools/list')).result.tools as { name: string }[]).map((t) => t.name);
    for (const n of ['session_start', 'snap', 'find', 'act', 'step', 'dialog', 'batch', 'op'])
      assert.ok(listed.includes(n), n);
    assert.ok(!listed.includes('eval'), 'eval is reached through op');
  } finally {
    await core.close();
  }
  const c = new McpClient(['--tools', 'all'], cwd);
  try {
    const init = await c.request('initialize', {
      protocolVersion: '2025-06-18',
      capabilities: {},
      clientInfo: { name: 't', version: '1' },
    });
    assert.equal(init.result.serverInfo.name, 'playblocks');
    const tools = (await c.request('tools/list')).result.tools as {
      name: string;
      inputSchema: { required?: string[] };
    }[];
    const names = tools.map((t) => t.name);
    for (const n of ['session_start', 'open', 'snap', 'find', 'act', 'reveal', 'eval', 'cdp'])
      assert.ok(names.includes(n), n);
    assert.deepEqual(tools.find((t) => t.name === 'act')!.inputSchema.required, ['action', 'target']);
    assert.ok((await c.tool('open', { url })).ok);
    const found = await c.tool('find', { q: 'the "Deep" Button' });
    assert.match(String(found.items![0]), /~scroll page/);
    const rev = await c.tool('reveal', { target: String(found.items![0]).split(' ')[0] });
    assert.equal((rev.items![0] as { level: string }).level, 'visible');
    assert.ok((await c.tool('act', { action: 'click', target: 'the "Deep" Button' })).ok);
    assert.equal((await c.tool('find', { q: 'text="deep clicked"' })).items?.length, 1);
    const cdp = await c.tool('cdp', {
      method: 'Runtime.evaluate',
      params: { expression: '6*7', returnByValue: true },
    });
    assert.equal((cdp.items![0] as any).result.value, 42);
    const limited = await c.tool('snap', { limit: 2 });
    assert.equal(limited.items?.length, 2);
  } finally {
    await c.close();
  }
  const h = new McpClient(['--human', '--tools', 'all'], cwd);
  try {
    await h.request('initialize', { protocolVersion: '2025-06-18', capabilities: {} });
    const names = ((await h.request('tools/list')).result.tools as { name: string }[]).map((t) => t.name);
    for (const n of ['eval', 'cdp', 'network', 'logs', 'records_rerun', 'call'])
      assert.ok(!names.includes(n), n);
    for (const n of ['open', 'snap', 'find', 'act', 'reveal']) assert.ok(names.includes(n), n);
    // A known tool outside the human tier says so, never "unknown tool".
    assert.equal((await h.tool('eval', { js: '1' })).err?.code, 'E_TIER');
    assert.equal((await h.tool('no_such_tool', {})).err?.code, 'E_UNKNOWN_OP');
    assert.ok((await h.tool('open', { url })).ok);
    assert.equal(
      (await h.tool('act', { action: 'fill', target: 'the "Deep" Button', text: 'x' })).err?.code,
      'E_TIER',
    );
    assert.deepEqual((await h.tool('find', { q: 'text=secret note' })).items, []);
  } finally {
    await h.close();
  }
});

test('agents: resize, device modes and the page variants read from its style sheets', async (t) => {
  const cwd = tempDir(t, 'pb-agent-');
  const cli = (...argv: string[]): Promise<Envelope> => main(argv, { out: () => {}, cwd, env: {} });
  const page = `<!doctype html><style>
      @media (max-width: 700px) { .wide { display: none } }
      @media (prefers-color-scheme: dark) { .light-only { display: none } }
      @media print { .screen-only { display: none } }
    </style><button class="wide">Reports</button><button class="light-only">Sun</button><button class="screen-only">Share</button>`;
  const server = createServer((_q, r) => r.writeHead(200, { 'content-type': 'text/html' }).end(page));
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => server.close());
  const at = `http://127.0.0.1:${(server.address() as { port: number }).port}/`;
  try {
    assert.ok((await cli('session', 'start', at)).ok);
    const v = await cli('variants');
    assert.ok(v.ok, JSON.stringify(v.err));
    const got = v.items![0] as { conditions: string[]; variants: { name: string }[] };
    assert.ok(got.conditions.some((c) => c.includes('max-width: 700px')));
    const names = got.variants.map((x) => x.name);
    for (const n of ['width 700', 'width 701', 'prefers-color-scheme: dark', 'print'])
      assert.ok(names.includes(n), n);
    const tried = (
      (await cli('variants', '--try')).items![0] as {
        tried: { name: string; disappears: string[] }[];
      }
    ).tried;
    assert.ok(tried.find((x) => x.name === 'width 700')?.disappears.includes('button "Reports"'));
    assert.ok(
      tried.find((x) => x.name === 'prefers-color-scheme: dark')?.disappears.includes('button "Sun"'),
    );
    assert.ok(tried.find((x) => x.name === 'print')?.disappears.includes('button "Share"'));
    // After trying, the page is as it was.
    assert.equal((await cli('find', 'the "Reports" Button')).items?.length, 1);
    // Free resizing, then a device mode.
    assert.deepEqual((await cli('resize', '600', '900')).items![0], {
      session: 's1',
      viewport: { width: 600, height: 900 },
    });
    assert.equal((await cli('find', 'the "Reports" Button')).items?.length ?? 0, 0);
    const phone = await cli('device', 'phone');
    assert.ok(phone.ok, JSON.stringify(phone.err));
    assert.ok((phone.items![0] as { viewport: { width: number } }).viewport.width < 500);
    assert.equal((await cli('step', 'ensure the "Share" Button is visible')).ok, true);
    assert.equal((await cli('device', 'desktop')).ok, true);
    assert.equal((await cli('find', 'the "Reports" Button')).items?.length, 1);
  } finally {
    await cli('session', 'stop');
    await cli('host', 'stop');
  }
});
