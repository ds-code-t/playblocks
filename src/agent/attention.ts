// Breadcrumbs (A2). A reply may carry a few pointers to what happened since the last call.
// The rules are data: a project turns one off, and the shipped defaults stay.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Envelope } from '../registry/index.ts';
import type { Session, SessionManager } from './sessions.ts';
import type { WatchRow } from '../watch/index.ts';

export interface FlagRule {
  id: string;
  /** Shipped on. A project file can turn it off. Dense rules ship off. */
  on: boolean;
  kind: string;
  sub?: string;
  /** When set, the row's text must contain this code. The code is the rule, not a search. */
  code?: string;
  /** When set, the row's level must be this or worse. */
  level?: 'warn' | 'error';
  reason: string;
}

export interface AttentionFlag {
  ptr: string;
  reason: string;
  code: string;
}

/** What raises a flag. Violation and preload ship off (dense diagnostics). */
export const ATTENTION_RULES: FlagRule[] = [
  { id: 'page-error', on: true, kind: 'error', reason: 'the page threw' },
  { id: 'failed-request', on: true, kind: 'net', sub: 'failed', reason: 'a request failed' },
  {
    id: 'http-error',
    on: true,
    kind: 'net',
    sub: 'response',
    level: 'warn',
    reason: 'a request returned an error',
  },
  { id: 'dialog', on: true, kind: 'dialog', reason: 'a dialog opened' },
  { id: 'navigation', on: true, kind: 'nav', sub: 'committed', reason: 'the page navigated' },
  { id: 'popup', on: true, kind: 'popup', reason: 'a new window opened' },
  { id: 'crash', on: true, kind: 'log', sub: 'crash', reason: 'the page crashed' },
  { id: 'cookie', on: true, kind: 'log', sub: 'issue', code: 'Cookie', reason: 'a cookie was blocked' },
  { id: 'cors', on: true, kind: 'log', sub: 'issue', code: 'Cors', reason: 'a request was blocked (CORS)' },
  {
    id: 'mixed',
    on: true,
    kind: 'log',
    sub: 'issue',
    code: 'MixedContent',
    reason: 'the page loaded mixed content',
  },
  { id: 'cert', on: true, kind: 'log', sub: 'issue', code: 'cert', reason: 'a certificate error' },
  { id: 'bfcache', on: true, kind: 'log', sub: 'bfcache', reason: 'the back-forward cache was not used' },
  { id: 'violation', on: false, kind: 'log', sub: 'violation', reason: 'a long task or a violation' },
  { id: 'preload', on: false, kind: 'log', sub: 'issue', code: 'Preload', reason: 'a preload failed' },
];

const RANK: Record<string, number> = { debug: 0, info: 1, warn: 2, error: 3 };

/** Apply `{ rules: [{ id, on }] }` over the shipped rules. An unknown id is ignored. */
export function mergeRules(base: FlagRule[], patch?: { id: string; on: boolean }[]): FlagRule[] {
  if (!patch?.length) return base.map((r) => ({ ...r }));
  const on = new Map(patch.map((p) => [p.id, p.on]));
  return base.map((r) => (on.has(r.id) ? { ...r, on: on.get(r.id)! } : { ...r }));
}

export function rulesFromFile(cwd: string): FlagRule[] {
  const file = join(cwd, '.playblocks', 'attention.json');
  if (!existsSync(file)) return mergeRules(ATTENTION_RULES);
  try {
    const body = JSON.parse(readFileSync(file, 'utf8')) as { rules?: { id: string; on: boolean }[] };
    return mergeRules(ATTENTION_RULES, body.rules);
  } catch {
    return mergeRules(ATTENTION_RULES);
  }
}

function ruleHits(rule: FlagRule, row: WatchRow): boolean {
  if (!rule.on || row.kind !== rule.kind) return false;
  if (rule.sub && row.sub !== rule.sub) return false;
  if (rule.level) {
    const have = RANK[String(row.level ?? 'info')] ?? 1;
    if (have < RANK[rule.level]) return false;
  }
  if (rule.code && !String(row.text ?? '').includes(rule.code)) return false;
  return true;
}

function flagKey(rule: FlagRule, row: WatchRow): string {
  const where = String(row.url ?? row.where ?? row.text ?? '');
  return `${rule.id}:${where}`;
}

/**
 * Flags for rows after `since`, skipping any key already shown. At most `max` (default 4).
 * Newly shown keys are added to `seen`.
 */
export function collectFlags(
  rows: WatchRow[],
  rules: FlagRule[],
  seen: Set<string>,
  since = 0,
  max = 4,
): AttentionFlag[] {
  const out: AttentionFlag[] = [];
  for (const row of rows) {
    if (row.seq <= since) continue;
    for (const rule of rules) {
      if (!ruleHits(rule, row)) continue;
      const key = flagKey(rule, row);
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ ptr: `watch:${row.seq}`, reason: rule.reason, code: rule.id });
      break;
    }
    if (out.length >= max) break;
  }
  return out;
}

/**
 * Put breadcrumbs on a session reply. `--fields` that does not name attention drops them.
 * A budget that the flags would break drops the flags and keeps the reply.
 */
export function attachAttention(
  env: Envelope,
  services: Record<string, unknown> | undefined,
  opts: { fields?: string[]; budget?: number; cwd?: string },
  input: Record<string, unknown> | undefined,
): void {
  if (opts.fields?.length && !opts.fields.includes('attention')) return;
  const m = services?.sessions as SessionManager | undefined;
  if (!m?.sessions.size) return;
  const asked = typeof input?.session === 'string' ? input.session : undefined;
  const s: Session | undefined = asked ? m.sessions.get(asked) : m.sessions.get(m.current ?? '');
  if (!s?.watch) return;
  const rules = rulesFromFile(opts.cwd ?? m.cwd);
  // A copy, so a budget that drops the flags leaves them unshown for the next call.
  const seen = new Set(s.shownFlags ?? []);
  const flags = collectFlags(s.watch.rows, rules, seen, s.attentionAt ?? 0);
  const last = s.watch.rows.at(-1)?.seq;
  if (flags.length && opts.budget && JSON.stringify({ ...env, attention: flags }).length > opts.budget)
    return;
  s.shownFlags = seen;
  if (last !== undefined) s.attentionAt = last;
  if (!flags.length) return;
  env.attention = flags.map(({ ptr, reason }) => ({ ptr, reason }));
}
