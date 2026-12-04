import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { test } from 'node:test';
import type { Envelope } from '../registry/index.ts';
import { matchOp, parseArgs, toInput } from './args.ts';
import { main } from './main.ts';
import { playwrightInRange } from './ops.ts';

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
  const forMcpHuman = await run(['ops', '--for', 'mcp-human', '--fields', 'op']);
  assert.ok(!(forMcpHuman.items as { op: string }[]).some((o) => o.op === 'eval'));
  const human = await run(['ops', '--surface', 'agent-human']);
  assert.ok(!(human.items as { op: string }[]).some((o) => o.op === 'doctor'));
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
  assert.deepEqual(toInput(p, ['try-fix'], new Map([['files', 'a.spec.ts']])), {
    name: 'try-fix',
    files: 'a.spec.ts',
  });
  // Without a rest list, the last text positional still takes the remaining words (sentences).
  assert.equal(toInput({ q: { type: 'string', pos: 0 } }, ['click', 'it'], none).q, 'click it');
});
