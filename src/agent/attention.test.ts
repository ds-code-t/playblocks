import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Envelope } from '../registry/index.ts';
import type { WatchRow } from '../watch/index.ts';
import { defineIn, tempDir } from '../../scripts/testkit.ts';
import { codeOf } from '../watch/index.ts';
import {
  ATTENTION_RULES,
  attachAttention,
  checkRules,
  collectFlags,
  rulesHere,
  withProjectRules,
} from './attention.ts';

function row(partial: WatchRow): WatchRow {
  return partial;
}

/** A shipped rule with other parts, as a definition over it gives. */
const over = (key: string, parts: Record<string, unknown>) => {
  const { id: _id, ...shipped } = ATTENTION_RULES.find((r) => r.id === key)!;
  return { key, parts: { ...shipped, ...parts } };
};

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
  const { rules, problems } = withProjectRules(ATTENTION_RULES, [over('dialog', { on: false })]);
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
  const off = withProjectRules(ATTENTION_RULES, [over('cert', { on: false })]).rules;
  assert.equal(collectFlags(rows.slice(0, 1), off, new Set(), 0)[0]?.code, 'failed-request');
});

test('a project overrides a shipped reason and adds a rule of its own', () => {
  const { rules, problems } = withProjectRules(ATTENTION_RULES, [
    over('page-error', { reason: 'the app threw' }),
    {
      key: 'dns',
      parts: {
        when: { kind: 'net', sub: 'failed', codePrefix: 'ERR_NAME_' },
        reason: 'a host name did not resolve',
      },
    },
  ]);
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
  const same = withProjectRules(ATTENTION_RULES, [
    { key: 'mine', parts: { when: { kind: 'dialog' }, reason: 'x' } },
  ]);
  assert.match(same.problems.join(';'), /dialog and mine test the same rows/);
  assert.equal(
    same.rules.some((r) => r.id === 'mine'),
    false,
  );
  const crossing = withProjectRules(ATTENTION_RULES, [
    { key: 'slow', parts: { when: { kind: 'net', sub: 'response', code: 'X' }, reason: 'x' } },
    { key: 'bad', parts: { when: { kind: 'net', level: 'error' }, reason: 'y' } },
  ]);
  assert.match(crossing.problems.join(';'), /neither is narrower/);
  assert.match(
    withProjectRules(ATTENTION_RULES, [{ key: 'new', parts: { reason: 'x' } }]).problems.join(';'),
    /needs when.kind/,
  );
});

test("a project's rules are definitions of its profiles; one that cannot be is left out alone, and said", async (t) => {
  const dir = tempDir(t, 'pb-attn-');
  defineIn(dir, 'attention rule', 'navigation', 'off');
  defineIn(dir, 'attention rule', 'cookie', { above: true, reason: 'no cookies here' });
  defineIn(dir, 'attention rule', 'sold-out', { page: { words: ['sold out'] }, reason: 'it ran out' });
  const mine = rulesHere(dir);
  assert.deepEqual(mine.problems, []);
  const ids = mine.rules.map((r) => r.id);
  assert.equal(ids.includes('navigation'), false);
  assert.equal(ids.at(-1), 'sold-out');
  const cookie = mine.rules.find((r) => r.id === 'cookie');
  assert.deepEqual([cookie?.reason, cookie?.when?.code], ['no cookies here', 'Cookie']);
  // Listed with the others, each by its file; the shipped ones under PlayBlocks.
  const { definitionsAnywhere } = await import('../steps/index.ts');
  const listed = definitionsAnywhere(dir).filter((e) => e.kind === 'attention rule');
  assert.deepEqual(listed.find((e) => e.key === 'sold-out')?.where, [
    { from: 'project', file: 'profiles/default/attention-rules/sold-out.ts' },
  ]);
  assert.deepEqual(listed.find((e) => e.key === 'navigation')?.removedIn, ['project']);
  defineIn(dir, 'attention rule', 'sold-out', { reason: 'it ran out' });
  await undefined;
  const broken = rulesHere(dir);
  assert.match(broken.problems.join(), /sold-out\.ts: sold-out: a rule needs when\.kind/);
  assert.deepEqual(
    [broken.rules.length, broken.rules.find((r) => r.id === 'cookie')?.reason],
    [ATTENTION_RULES.length - 1, 'no cookies here'],
  );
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
