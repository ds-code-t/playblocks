import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Envelope } from '../registry/index.ts';
import type { WatchRow } from '../watch/index.ts';
import { ATTENTION_RULES, attachAttention, collectFlags, mergeRules } from './attention.ts';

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
  const rules = mergeRules(ATTENTION_RULES, [{ id: 'dialog', on: false }]);
  const rows = [row({ seq: 1, at: 't', kind: 'dialog', sub: 'alert', text: 'hi' })];
  assert.equal(collectFlags(rows, rules, new Set(), 0).length, 0);
  assert.equal(rules.find((r) => r.id === 'violation')?.on, false);
  const cookie = collectFlags(
    [row({ seq: 4, at: 't', kind: 'log', sub: 'issue', text: 'CookieIssue (blocked)' })],
    ATTENTION_RULES,
    new Set(),
    0,
  );
  assert.equal(cookie[0]?.code, 'cookie');
  assert.equal(cookie[0]?.ptr, 'watch:4');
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
