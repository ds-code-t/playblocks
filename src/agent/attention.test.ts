import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Envelope } from '../registry/index.ts';
import type { WatchRow } from '../watch/index.ts';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { codeOf } from '../watch/index.ts';
import {
  ATTENTION_FILE,
  ATTENTION_RULES,
  attachAttention,
  checkRules,
  collectFlags,
  rulesFromFile,
  withProjectRules,
} from './attention.ts';

function row(partial: WatchRow): WatchRow {
  return partial;
}

test('a page error and a failed request raise one flag each, and neither is repeated', () => {
  const rows = [
    row({ seq: 1, at: 't', kind: 'error', sub: 'exception', text: 'boom' }),
    row({ seq: 2, at: 't', kind: 'net', sub: 'failed', level: 'error', url: 'http://127.0.0.1/x' }),
    row({ seq: 3, at: 't', kind: 'log', sub: 'violation', text: 'long task' }),
  ];
  const seen = new Set<string>();
  const flags = collectFlags(rows, ATTENTION_RULES, seen, 0);
  assert.deepEqual(
    flags.map((f) => f.code),
    ['page-error', 'failed-request'],
  );
  assert.equal(collectFlags(rows, ATTENTION_RULES, seen, 0).length, 0);
  assert.equal(collectFlags(rows, ATTENTION_RULES, seen, 2).length, 0);
});

test('a project can turn a rule off, and dense rules stay off', () => {
  const { rules, problems } = withProjectRules(ATTENTION_RULES, { rules: [{ id: 'dialog', on: false }] });
  assert.deepEqual(problems, []);
  const rows = [row({ seq: 1, at: 't', kind: 'dialog', sub: 'alert', text: 'hi' })];
  assert.equal(collectFlags(rows, rules, new Set(), 0).length, 0);
  assert.equal(rules.find((r) => r.id === 'violation')?.on, false);
  const cookie = collectFlags(
    [row({ seq: 4, at: 't', kind: 'log', sub: 'issue', code: 'Cookie', text: 'Cookie (blocked)' })],
    ATTENTION_RULES,
    new Set(),
    0,
  );
  assert.equal(cookie[0]?.code, 'cookie');
  assert.equal(cookie[0]?.ptr, 'watch:4');
});

test('the shipped rules pass the check: every row meets at most one narrowest rule', () => {
  assert.deepEqual(checkRules(ATTENTION_RULES), []);
});

test('a certificate failure is the cert rule, not the wider failed-request rule', () => {
  const text = 'net::ERR_CERT_AUTHORITY_INVALID';
  assert.equal(codeOf(text), 'ERR_CERT_AUTHORITY_INVALID');
  const rows = [
    row({
      seq: 1,
      at: 't',
      kind: 'net',
      sub: 'failed',
      level: 'error',
      url: 'https://a/',
      text,
      code: codeOf(text),
    }),
    row({
      seq: 2,
      at: 't',
      kind: 'net',
      sub: 'failed',
      level: 'error',
      url: 'https://b/',
      code: 'ERR_ABORTED',
    }),
  ];
  assert.deepEqual(
    collectFlags(rows, ATTENTION_RULES, new Set(), 0).map((f) => f.code),
    ['cert', 'failed-request'],
  );
  // With cert off, the wider rule still names the row.
  const off = withProjectRules(ATTENTION_RULES, { rules: [{ id: 'cert', on: false }] }).rules;
  assert.equal(collectFlags(rows.slice(0, 1), off, new Set(), 0)[0]?.code, 'failed-request');
});

test('a project overrides a shipped reason and adds a rule of its own', () => {
  const { rules, problems } = withProjectRules(ATTENTION_RULES, {
    rules: [
      { id: 'page-error', reason: 'the app threw' },
      {
        id: 'dns',
        when: { kind: 'net', sub: 'failed', codePrefix: 'ERR_NAME_' },
        reason: 'a host name did not resolve',
      },
    ],
  });
  assert.deepEqual(problems, []);
  const rows = [
    row({ seq: 1, at: 't', kind: 'error', text: 'boom' }),
    row({ seq: 2, at: 't', kind: 'net', sub: 'failed', url: 'http://x/', code: 'ERR_NAME_NOT_RESOLVED' }),
  ];
  assert.deepEqual(
    collectFlags(rows, rules, new Set(), 0).map((f) => [f.code, f.reason]),
    [
      ['page-error', 'the app threw'],
      ['dns', 'a host name did not resolve'],
    ],
  );
  // The shipped table is untouched.
  assert.equal(ATTENTION_RULES[0].reason, 'the page threw');
});

test('a project set that conflicts is refused, and the shipped rules stay', () => {
  const same = withProjectRules(ATTENTION_RULES, {
    rules: [{ id: 'mine', when: { kind: 'dialog' }, reason: 'x' }],
  });
  assert.match(same.problems.join(';'), /dialog and mine test the same rows/);
  assert.equal(
    same.rules.some((r) => r.id === 'mine'),
    false,
  );
  const crossing = withProjectRules(ATTENTION_RULES, {
    rules: [
      { id: 'slow', when: { kind: 'net', sub: 'response', code: 'X' }, reason: 'x' },
      { id: 'bad', when: { kind: 'net', level: 'error' }, reason: 'y' },
    ],
  });
  assert.match(crossing.problems.join(';'), /neither is narrower/);
  assert.match(withProjectRules(ATTENTION_RULES, { remove: ['nope'] }).problems[0] ?? '', /no shipped rule/);
  assert.match(
    withProjectRules(ATTENTION_RULES, { rules: [{ id: 'new' } as never] }).problems.join(';'),
    /needs when.kind/,
  );
});

test('attention.json at the project root is read; a broken file keeps the shipped rules', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'pb-attn-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(join(dir, ATTENTION_FILE), JSON.stringify({ remove: ['navigation'] }));
  const read = rulesFromFile(dir);
  assert.deepEqual(read.problems, []);
  assert.equal(
    read.rules.some((r) => r.id === 'navigation'),
    false,
  );
  writeFileSync(join(dir, ATTENTION_FILE), '{ not json');
  const broken = rulesFromFile(dir);
  assert.equal(broken.problems.length, 1);
  assert.equal(broken.rules.length, ATTENTION_RULES.length);
});

test('--fields and a tight budget drop attention', () => {
  const s = {
    watch: { rows: [row({ seq: 1, at: 't', kind: 'error', text: 'boom' })] },
    shownFlags: new Set<string>(),
    attentionAt: 0,
  };
  const sessions = new Map([['s1', s]]);
  const services = { sessions: { sessions, current: 's1', cwd: '.' } };
  const env: Envelope = { ok: true, op: 'snap', ms: 1, items: [{ url: 'http://x' }] };
  attachAttention(env, services, { fields: ['url'] }, {});
  assert.equal(env.attention, undefined);
  const again: Envelope = { ok: true, op: 'snap', ms: 1, items: [{ url: 'http://x' }] };
  s.shownFlags.clear();
  s.attentionAt = 0;
  attachAttention(again, services, { budget: 40 }, {});
  assert.equal(again.attention, undefined);
  assert.equal(s.attentionAt, 0);
  const full: Envelope = { ok: true, op: 'snap', ms: 1, items: [{ url: 'http://x' }] };
  s.shownFlags.clear();
  s.attentionAt = 0;
  attachAttention(full, services, {}, {});
  assert.equal(full.attention?.length, 1);
  assert.match(full.attention?.[0]?.reason ?? '', /threw/);
});
