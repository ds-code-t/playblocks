import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import type { Envelope } from '../registry/index.ts';
import { matchOp, parseArgs, toInput } from './args.ts';
import { main } from './main.ts';
import { groupOf, playwrightInRange } from './ops.ts';

const run = async (argv: string[]) => {
  const lines: string[] = [];
  const env = await main(argv, { out: (l) => lines.push(l), cwd: process.cwd(), env: {} });
  assert.equal(lines.length, 1);
  assert.deepEqual(JSON.parse(lines[0]), env);
  return env;
};

function assertEnvelope(env: Envelope) {
  const allowed = new Set(['ok', 'op', 'ms', 'items', 'next', 'trunc', 'err']);
  for (const k of Object.keys(env)) assert.ok(allowed.has(k), `unexpected key ${k}`);
  assert.equal(typeof env.ok, 'boolean');
  assert.equal(typeof env.op, 'string');
  assert.equal(typeof env.ms, 'number');
  if (env.ok) assert.ok(Array.isArray(env.items));
  else assert.ok(env.err?.code && env.err.msg && typeof env.err.retry === 'boolean');
}

test('args: op matching, positionals, flags', () => {
  const m = matchOp(['config', 'show', 'x'], (n) => n === 'config.show');
  assert.deepEqual(m, { name: 'config.show', rest: ['x'] });
  const a = parseArgs(['find', 'the', '"Save"', '--exact', '--limit', '2'], { exact: { type: 'boolean' } });
  assert.deepEqual(a.words, ['find', 'the', '"Save"']);
  assert.equal(a.flags.get('exact'), true);
  assert.equal(a.flags.get('limit'), '2');
  const input = toInput({ q: { type: 'string', pos: 0 } }, ['the', '"Save"'], a.flags);
  assert.deepEqual(input, { q: 'the "Save"', exact: true });
});

test('every CLI reply matches the envelope', async () => {
  for (const argv of [
    [],
    ['ops', '--fields', 'op'],
    ['ops', '--surface', 'agent-human'],
    ['ops', '--limit', '1'],
    ['doctor'],
    ['run', 'ops', '--input', '{"prefix":"doc"}'],
    ['nope'],
    ['ops', '--bogus', '1'],
    ['run', 'missing.op'],
    ['ops', '--surface', 'zzz'],
  ]) {
    assertEnvelope(await run(argv));
  }
});

test('ops lists tags compactly and run forwards', async () => {
  const env = await run(['ops', 'doctor']);
  assert.deepEqual(env.items, [
    {
      op: 'doctor',
      tags: 'in:c view:f on:cli,mcp,gui read',
      summary: 'Check Node, Playwright, browsers and the working directory',
    },
  ]);
  const r = await run(['run', 'ops', '--input', '{"prefix":"doctor"}']);
  assert.equal((r.items as { op: string }[])[0].op, 'doctor');
  const forMcpHuman = await run(['ops', '--all', '--for', 'mcp-human', '--fields', 'op']);
  assert.ok(!(forMcpHuman.items as { op: string }[]).some((o) => o.op === 'eval'));
  const human = await run(['ops', '--all', '--surface', 'agent-human']);
  assert.ok((human.items as { op: string }[]).length > 10);
  assert.ok(!(human.items as { op: string }[]).some((o) => o.op === 'doctor'));
});

test('ops is a short index of groups; a group lists its operations; every operation has a group', async () => {
  const index = await run(['ops']);
  const groups = index.items as { group: string; summary: string; count: number }[];
  assert.ok(groups.some((g) => g.group === 'page' && g.count > 5));
  assert.ok(JSON.stringify(index).length < 3000, `index is ${JSON.stringify(index).length} bytes`);
  const page = await run(['ops', 'page']);
  const names = (page.items as { op: string }[]).map((o) => o.op);
  assert.ok(names.includes('act') && names.includes('dialog'), names.join(' '));
  // The page group stays small enough to read in one call (Grok retest I-2): stored snapshots,
  // pictures and events are groups of their own.
  assert.ok(JSON.stringify(page).length < 5000, `ops page is ${JSON.stringify(page).length} bytes`);
  const snaps = (await run(['ops', 'snapshots'])).items as { op: string }[];
  assert.ok(
    snaps.some((o) => o.op === 'snapshot.query'),
    snaps.map((o) => o.op).join(' '),
  );
  // No group is larger than a few pages of the index (agent metrics F3, 2026-12-14 evening:
  // sessions was 12 KB and running 13.8 KB until they were split).
  for (const g of groups) {
    const size = JSON.stringify(await run(['ops', g.group])).length;
    assert.ok(size < 7000, `ops ${g.group} is ${size} bytes`);
  }
  for (const surface of ['library', 'agent', 'mcp', 'gui']) {
    const all = await run(['ops', '--all', '--for', surface]);
    const missing = (all.items as { op: string }[]).map((o) => o.op).filter((op) => !groupOf(op));
    assert.deepEqual(missing, [], `operations on ${surface} without a group in OP_GROUPS`);
  }
  // One operation by its full name shows its parameters.
  const one = await run(['ops', 'find']);
  assert.ok((one.items as { op: string; params?: object }[]).find((o) => o.op === 'find')?.params);
});

test('the dashboard tools print no SQLite notice (field trial 2026-12-04)', (t) => {
  const cwd = mkdtempSync(join(tmpdir(), 'pb-cli-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const r = spawnSync(
    process.execPath,
    [join(import.meta.dirname, 'bin.ts'), 'dashboard', 'query', 'status:failed'],
    {
      cwd,
      encoding: 'utf8',
    },
  );
  assert.equal(JSON.parse(r.stdout).ok, true, r.stdout);
  assert.doesNotMatch(r.stderr, /SQLite is an experimental/);
});

test('unknown op gives candidates; exit code from bin', () => {
  const r = spawnSync(process.execPath, [join(import.meta.dirname, 'bin.ts'), 'doctr'], { encoding: 'utf8' });
  assert.equal(r.status, 1);
  const env = JSON.parse(r.stdout);
  assert.equal(env.err.code, 'E_UNKNOWN_OP');
});

test('playwright supported range', () => {
  assert.ok(playwrightInRange('1.50.0'));
  assert.ok(playwrightInRange('1.65.2'));
  assert.ok(!playwrightInRange('1.49.1'));
  assert.ok(!playwrightInRange('2.0.0'));
});

test('on Windows a list flag that PowerShell joined with spaces is read as the list', () => {
  const p = { choices: { type: 'strings' as const } };
  const flags = (v: string) => new Map<string, string | true>([['choices', v]]);
  assert.deepEqual(toInput(p, [], flags('Yes No'), 'win32').choices, ['Yes', 'No']);
  assert.equal(toInput(p, [], flags('Yes No'), 'linux').choices, 'Yes No');
  assert.equal(toInput(p, [], flags('Not sure,'), 'win32').choices, 'Not sure,');
  assert.equal(toInput(p, [], flags('Yes,No'), 'win32').choices, 'Yes,No');
});

test('a switch followed by a number is an error, not part of the text', () => {
  const p = {
    text: { type: 'string' as const, pos: 0 },
    wait: { type: 'boolean' as const },
    timeout: { type: 'number' as const },
  };
  assert.throws(() => parseArgs(['x', '--wait', '3'], p), /takes no value[\s\S]*/);
  assert.equal(parseArgs(['x', '--wait', 'false'], p).flags.get('wait'), 'false');
  assert.equal(parseArgs(['x', '--wait'], p).flags.get('wait'), true);
});

test('--lines prints the envelope as key=value lines (Phase 51)', async () => {
  const { asLines } = await import('./main.ts');
  const out = asLines({
    ok: true,
    op: 'watch',
    ms: 3,
    items: [{ rows: [{ seq: 1, kind: 'console', text: 'hello world' }], next: 1 }],
  });
  assert.equal(out, 'ok=true op=watch ms=3\nseq=1 kind=console text="hello world"\nnext=1');
});

test('a list param takes the words after the positional ones (R8-17: sandbox run NAME FILE)', () => {
  const p = {
    name: { type: 'string', required: true, pos: 0 },
    files: { type: 'strings', rest: true },
    grep: { type: 'string' },
  } as const;
  const none = new Map<string, string | true>();
  assert.deepEqual(toInput(p, ['try-fix', 'tests/3.spec.ts'], none), {
    name: 'try-fix',
    files: ['tests/3.spec.ts'],
  });
  assert.deepEqual(toInput(p, ['try-fix', 'a.spec.ts', 'b.spec.ts'], none).files, ['a.spec.ts', 'b.spec.ts']);
  // The flag alone gives the same list as the word (round 9 reads the flag into the list).
  assert.deepEqual(toInput(p, ['try-fix'], new Map([['files', 'a.spec.ts']])), {
    name: 'try-fix',
    files: ['a.spec.ts'],
  });
  // No files at all: no list, the whole project runs.
  assert.deepEqual(toInput(p, ['try-fix'], none), { name: 'try-fix' });
  // Without a rest list, the last text positional still takes the remaining words (sentences).
  assert.equal(toInput({ q: { type: 'string', pos: 0 } }, ['click', 'it'], none).q, 'click it');
});

test('no word is dropped when positionals come as flags or the list comes both ways (R9-10)', () => {
  const p = {
    name: { type: 'string', required: true, pos: 0 },
    files: { type: 'strings', rest: true },
    grep: { type: 'string' },
  } as const;
  // `sandbox run --name fix a.spec.ts`: the name from the flag, every word a file.
  assert.deepEqual(toInput(p, ['a.spec.ts'], new Map([['name', 'fix']])), {
    name: 'fix',
    files: ['a.spec.ts'],
  });
  assert.deepEqual(toInput(p, ['a.spec.ts', 'b.spec.ts'], new Map([['name', 'fix']])).files, [
    'a.spec.ts',
    'b.spec.ts',
  ]);
  // `sandbox run fix a.spec.ts --files b.spec.ts,c.spec.ts`: all three.
  assert.deepEqual(toInput(p, ['fix', 'a.spec.ts'], new Map([['files', 'b.spec.ts,c.spec.ts']])), {
    name: 'fix',
    files: ['b.spec.ts', 'c.spec.ts', 'a.spec.ts'],
  });
  // Without a rest list: the words fill the positionals not given as flags, in order.
  const two = { a: { type: 'string', pos: 0 }, b: { type: 'string', pos: 1 } } as const;
  assert.deepEqual(toInput(two, ['y'], new Map([['a', 'x']])), { a: 'x', b: 'y' });
  // A word with no place left is kept as argN, which validation rejects by name (never dropped).
  const one = { q: { type: 'string', pos: 0 } } as const;
  assert.deepEqual(toInput(one, ['extra'], new Map([['q', 'given']])), { q: 'given', arg0: 'extra' });
});

test('the command without @playwright/test prints E_CONFIG with the install line, not a stack (R9-9)', () => {
  // A loader hook that makes @playwright/test (and Playwright itself) unresolvable, as in a project
  // that never installed it.
  const hook = `data:text/javascript,${encodeURIComponent(`
    import { register } from 'node:module';
    register('data:text/javascript,' + encodeURIComponent(\`
      export async function resolve(spec, ctx, next) {
        if (/^(@playwright\\\\/test|playwright|playwright-core)(\\\\/|$)/.test(spec)) {
          const e = new Error("Cannot find package '" + spec + "' imported from " + ctx.parentURL);
          e.code = 'ERR_MODULE_NOT_FOUND';
          throw e;
        }
        return next(spec, ctx);
      }\`));`)}`;
  const r = spawnSync(
    process.execPath,
    ['--import', hook, join(import.meta.dirname, 'bin.ts'), 'sandbox', 'run', 'x'],
    {
      encoding: 'utf8',
      cwd: process.cwd(),
    },
  );
  assert.equal(r.status, 1, r.stderr);
  assert.doesNotMatch(r.stderr, /at .*\(/, 'no stack trace');
  const env = JSON.parse(r.stdout.trim().split('\n').at(-1)!);
  assert.equal(env.ok, false);
  assert.equal(env.err.code, 'E_CONFIG');
  assert.equal(env.err.cause, 'it may not be installed in this project (npm i -D @playwright/test)');
});
