// What calls for attention: one kind of rule, which reads the event stream (a request that failed) or
// the page (a message, a word like "failed", something laid over the page). The glance tells what the
// rules find as what shouts; a reply without a glance may carry a few pointers to the rows instead.
// The rules are definitions (principle 22): shipped defaults that a project's attention.json
// overrides, removes or adds to, checked so that a row never meets two rules of the same reach.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { defineKind, defineOp, type Envelope } from '../registry/index.ts';
import type { Session, SessionManager } from './sessions.ts';
import type { WatchRow } from '../watch/index.ts';

/**
 * What a rule tests on a watch row. Every field is an equality on the row, except `level`
 * (this or worse) and `codePrefix` (the row's code starts with it). The watch gives issue rows
 * the DevTools issue code (`Cookie`, `Cors`, `MixedContent`) and failed requests the network
 * error (`ERR_CERT_AUTHORITY_INVALID`), so no rule searches free text.
 */
interface FlagCondition {
  kind: string;
  sub?: string;
  code?: string;
  codePrefix?: string;
  level?: 'warn' | 'error';
}

/**
 * How loud a thing is: what failed first, then what warns, then what worked or informs. An absence
 * ranks by what it means (`gone`).
 */
export const RANKS = ['error', 'warning', 'success', 'info'] as const;
export type Rank = (typeof RANKS)[number];

/**
 * What a rule looks for on the page; one of these. Each is told only where it came, went or changed.
 * `roles` is what the accessibility tree marks (an alert, a status); `over`, anything laid over the
 * page (a dialog, a menu, a cookie banner); `thing`, elements as a step names them; `words`, a text
 * that says one of them; `turned`, a text that took that colour.
 */
export interface PageCondition {
  roles?: string[];
  over?: true;
  thing?: string;
  words?: string[];
  turned?: 'red' | 'green';
}

/** One attention definition: a shipped default a project can override, remove or add to. */
export interface FlagRule {
  id: string;
  /** Shipped on, except the dense rules. */
  on: boolean;
  /** What it tests on a row of the event stream. A rule has this or `page`. */
  when?: FlagCondition;
  /** What it looks for on the page. */
  page?: PageCondition;
  reason: string;
  /** How it ranks; none: by the severity the message itself shows, in its look and its words. */
  rank?: Rank;
  /** What it says when the thing goes (`page ready`, once nothing loads any more). */
  gone?: string;
}
/** A rule that reads the event stream. */
type RowRule = FlagRule & { when: FlagCondition };
const readsRows = (r: FlagRule): r is RowRule => !!r.when;

/** A row of the event stream a rule points out. */
export interface AttentionFlag {
  ptr: string;
  reason: string;
  code: string;
  rank: Rank;
  row: WatchRow;
  /** It came before the call that tells it. */
  earlier?: true;
}

/** The project's own attention definitions, read from `attention.json` at the project's root. */
export const ATTENTION_FILE = 'attention.json';

interface AttentionDefinitions {
  /** A shipped id overrides the fields it names; a new id adds a rule (`when` and `reason`). */
  rules?: (Partial<FlagRule> & { id: string })[];
  /** Shipped ids the project takes out. */
  remove?: string[];
}

/** The shipped defaults. Violation and preload ship off (dense diagnostics). */
export const ATTENTION_RULES: FlagRule[] = [
  { id: 'page-error', on: true, rank: 'error', when: { kind: 'error' }, reason: 'the page threw' },
  {
    id: 'failed-request',
    on: true,
    rank: 'error',
    when: { kind: 'net', sub: 'failed' },
    reason: 'a request failed',
  },
  {
    id: 'cert',
    on: true,
    rank: 'error',
    when: { kind: 'net', sub: 'failed', codePrefix: 'ERR_CERT_' },
    reason: 'a certificate error',
  },
  {
    id: 'http-error',
    on: true,
    rank: 'warning',
    when: { kind: 'net', sub: 'response', level: 'warn' },
    reason: 'a request returned an error',
  },
  {
    id: 'server-error',
    on: true,
    rank: 'error',
    when: { kind: 'net', sub: 'response', level: 'error' },
    reason: 'the server failed a request',
  },
  { id: 'dialog', on: true, rank: 'warning', when: { kind: 'dialog' }, reason: 'a dialog opened' },
  {
    id: 'navigation',
    on: true,
    rank: 'info',
    when: { kind: 'nav', sub: 'committed' },
    reason: 'the page navigated',
  },
  { id: 'popup', on: true, rank: 'info', when: { kind: 'popup' }, reason: 'a new window opened' },
  { id: 'crash', on: true, rank: 'error', when: { kind: 'log', sub: 'crash' }, reason: 'the page crashed' },
  {
    id: 'cookie',
    on: true,
    rank: 'warning',
    when: { kind: 'log', sub: 'issue', code: 'Cookie' },
    reason: 'a cookie was blocked',
  },
  {
    id: 'cors',
    on: true,
    rank: 'error',
    when: { kind: 'log', sub: 'issue', code: 'Cors' },
    reason: 'a request was blocked (CORS)',
  },
  {
    id: 'mixed',
    on: true,
    rank: 'warning',
    when: { kind: 'log', sub: 'issue', code: 'MixedContent' },
    reason: 'the page loaded mixed content',
  },
  {
    id: 'bfcache',
    on: true,
    rank: 'info',
    when: { kind: 'log', sub: 'bfcache' },
    reason: 'the back-forward cache was not used',
  },
  {
    id: 'violation',
    on: false,
    rank: 'info',
    when: { kind: 'log', sub: 'violation' },
    reason: 'a long task or a violation',
  },
  {
    id: 'preload',
    on: false,
    rank: 'warning',
    when: { kind: 'log', sub: 'issue', code: 'Preload' },
    reason: 'a preload failed',
  },
  { id: 'message', on: true, page: { roles: ['alert', 'alertdialog', 'status'] }, reason: 'a message' },
  { id: 'overlay', on: true, rank: 'warning', page: { over: true }, reason: 'something lies over the page' },
  {
    id: 'menu',
    on: true,
    rank: 'info',
    page: { roles: ['menu', 'listbox', 'tooltip'] },
    reason: 'a menu, a list or a tip opened',
  },
  {
    id: 'loading',
    on: true,
    rank: 'info',
    page: { thing: 'every Loading' },
    reason: 'the page is busy',
    gone: 'page ready',
  },
  {
    id: 'wait-words',
    on: true,
    rank: 'info',
    page: { words: ['loading', 'please wait', 'processing', 'in progress'] },
    reason: 'a text that says to wait',
    gone: 'page ready',
  },
  {
    id: 'error-words',
    on: true,
    rank: 'error',
    page: {
      words:
        "error, errors, failed, failure, invalid, declined, denied, rejected, refused, incorrect, expired, forbidden, unauthorized, unavailable, unable to, not found, went wrong, could not, couldn't, cannot, can't, is required, try again".split(
          ', ',
        ),
    },
    reason: 'a text that says something failed',
  },
  {
    id: 'warning-words',
    on: true,
    rank: 'warning',
    page: { words: ['warning', 'caution', 'attention', 'are you sure', 'unsaved'] },
    reason: 'a text that warns',
  },
  {
    id: 'success-words',
    on: true,
    rank: 'success',
    page: {
      words:
        'success, successful, successfully, succeeded, saved, submitted, confirmed, completed, approved, placed, sent, created, updated, added, deleted, removed, subscribed, thank you, thanks, welcome, done'.split(
          ', ',
        ),
    },
    reason: 'a text that confirms',
  },
  // A colour alone never makes a text an error: red only warns until a word, a role or a field agrees.
  { id: 'turned-red', on: true, rank: 'warning', page: { turned: 'red' }, reason: 'a text turned red' },
  { id: 'turned-green', on: true, rank: 'info', page: { turned: 'green' }, reason: 'a text turned green' },
];

const LEVEL: Record<string, number> = { debug: 0, info: 1, warn: 2, error: 3 };

/** `a` tests everything `b` tests, at least as strictly (a is the same set of rows or a narrower one). */
function within(a: FlagCondition, b: FlagCondition): boolean {
  if (a.kind !== b.kind) return false;
  if (b.sub !== undefined && a.sub !== b.sub) return false;
  if (b.code !== undefined && a.code !== b.code) return false;
  if (b.codePrefix !== undefined) {
    const own = a.code ?? a.codePrefix;
    if (own === undefined || !own.startsWith(b.codePrefix)) return false;
  }
  if (b.level !== undefined && (a.level === undefined || LEVEL[a.level] < LEVEL[b.level])) return false;
  return true;
}

/** No row can meet both. */
function disjoint(a: FlagCondition, b: FlagCondition): boolean {
  if (a.kind !== b.kind) return true;
  if (a.sub !== undefined && b.sub !== undefined && a.sub !== b.sub) return true;
  if (a.code !== undefined && b.code !== undefined && a.code !== b.code) return true;
  const fixed = (x: FlagCondition, y: FlagCondition) =>
    x.code !== undefined && y.codePrefix !== undefined && !x.code.startsWith(y.codePrefix);
  if (fixed(a, b) || fixed(b, a)) return true;
  if (
    a.codePrefix !== undefined &&
    b.codePrefix !== undefined &&
    !a.codePrefix.startsWith(b.codePrefix) &&
    !b.codePrefix.startsWith(a.codePrefix)
  )
    return true;
  return false;
}

const PAGE_PARTS = ['roles', 'over', 'thing', 'words', 'turned'];

/**
 * The check every rule set passes before it is used: any two rules that read the event stream are
 * either disjoint or one is strictly narrower than the other. Then the rules a row meets form a
 * chain, and the narrowest one names it, so a row never has two readings. Two rules with the same
 * test are a conflict. A thing on the page may meet several rules: the loudest names it.
 */
export function checkRules(rules: FlagRule[]): string[] {
  const problems: string[] = [];
  for (const r of rules) {
    if (!!r.when?.kind === !!r.page)
      problems.push(`${r.id}: a rule needs when.kind (a row of the event stream) or page, one of them`);
    const asked = Object.keys(r.page ?? {});
    if (r.page && (asked.length !== 1 || !PAGE_PARTS.includes(asked[0]!)))
      problems.push(`${r.id}: page is one of ${PAGE_PARTS.join(', ')}`);
    if (r.rank !== undefined && !RANKS.includes(r.rank))
      problems.push(`${r.id}: rank is one of ${RANKS.join(', ')}`);
    if (!r.reason) problems.push(`${r.id}: a rule needs a reason`);
  }
  for (let i = 0; i < rules.length; i++)
    for (let j = i + 1; j < rules.length; j++) {
      const a = rules[i].when;
      const b = rules[j].when;
      if (!a?.kind || !b?.kind || disjoint(a, b)) continue;
      const ab = within(a, b);
      const ba = within(b, a);
      if (ab && ba) problems.push(`${rules[i].id} and ${rules[j].id} test the same rows`);
      else if (!ab && !ba)
        problems.push(
          `${rules[i].id} and ${rules[j].id} overlap and neither is narrower: a row could meet both`,
        );
    }
  return problems;
}

/** A rule of its own, so a project's changes never reach the shipped one. */
const copyOf = (r: FlagRule): FlagRule => ({
  ...r,
  ...(r.when ? { when: { ...r.when } } : {}),
  ...(r.page ? { page: { ...r.page } } : {}),
});

interface MergedRules {
  rules: FlagRule[];
  problems: string[];
}

/**
 * The shipped rules with a project's definitions on top. A set with problems is not used: the
 * shipped rules stay, and the problems are reported (`attention.rules`).
 */
export function withProjectRules(base: FlagRule[], project?: AttentionDefinitions): MergedRules {
  const problems: string[] = [];
  const shipped = new Set(base.map((r) => r.id));
  const removed = new Set(project?.remove ?? []);
  for (const id of removed) if (!shipped.has(id)) problems.push(`${id}: no shipped rule to remove`);
  const out = base.filter((r) => !removed.has(r.id)).map(copyOf);
  const byId = new Map(out.map((r) => [r.id, r]));
  const seen = new Set<string>();
  for (const entry of project?.rules ?? []) {
    if (!entry?.id) {
      problems.push('a rule needs an id');
      continue;
    }
    if (seen.has(entry.id)) problems.push(`${entry.id}: given twice`);
    seen.add(entry.id);
    const have = byId.get(entry.id);
    if (have) {
      Object.assign(have, copyOf(entry as FlagRule));
      continue;
    }
    if (removed.has(entry.id)) {
      problems.push(`${entry.id}: removed and given again; give the fields to change instead`);
      continue;
    }
    const rule = copyOf({ on: true, reason: '', ...entry });
    out.push(rule);
    byId.set(rule.id, rule);
  }
  problems.push(...checkRules(out));
  if (problems.length) return { rules: base.map(copyOf), problems };
  return { rules: out, problems };
}

export function rulesFromFile(cwd: string): MergedRules {
  const file = join(cwd, ATTENTION_FILE);
  if (!existsSync(file)) return withProjectRules(ATTENTION_RULES);
  try {
    return withProjectRules(ATTENTION_RULES, JSON.parse(readFileSync(file, 'utf8')) as AttentionDefinitions);
  } catch (e) {
    return { ...withProjectRules(ATTENTION_RULES), problems: [`${ATTENTION_FILE}: ${(e as Error).message}`] };
  }
}

function meets(when: FlagCondition, row: WatchRow): boolean {
  if (row.kind !== when.kind) return false;
  if (when.sub !== undefined && row.sub !== when.sub) return false;
  const code = typeof row.code === 'string' ? row.code : undefined;
  if (when.code !== undefined && code !== when.code) return false;
  if (when.codePrefix !== undefined && !code?.startsWith(when.codePrefix)) return false;
  if (when.level !== undefined && (LEVEL[String(row.level ?? 'info')] ?? 1) < LEVEL[when.level]) return false;
  return true;
}

/** The narrowest rule that is on and that the row meets (the checked set makes it unique). */
function ruleFor(rules: FlagRule[], row: WatchRow): RowRule | undefined {
  let best: RowRule | undefined;
  for (const r of rules) {
    if (!r.on || !readsRows(r) || !meets(r.when, row)) continue;
    if (!best || within(r.when, best.when)) best = r;
  }
  return best;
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
    const rule = ruleFor(rules, row);
    if (!rule) continue;
    const key = flagKey(rule, row);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ ptr: `watch:${row.seq}`, reason: rule.reason, code: rule.id, rank: rule.rank ?? 'info', row });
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
  if (!s) return;
  // The glance has told what the rules point out.
  const glanced = s.glanced;
  s.glanced = false;
  if (!s.watch || glanced) return;
  const { rules } = rulesFromFile(opts.cwd ?? m.cwd);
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

/** A rule as `attention.json` writes it. */
const ruleShown = ({ id, on, when, page, rank, reason, gone }: FlagRule) => ({
  id,
  on,
  ...(when ? { when } : { page }),
  ...(rank ? { rank } : {}),
  reason,
  ...(gone ? { gone } : {}),
});

/** A rule as an entry: why it points something out, and the rule as `attention.json` writes it. */
const ruleEntry = (r: FlagRule) => ({
  key: r.id,
  about: `${r.reason[0].toUpperCase()}${r.reason.slice(1)}.${r.on ? '' : ' Shipped off: a project switches it on.'}`,
  example: JSON.stringify(ruleShown(r)),
  group: r.on ? 'on' : 'off',
});

defineKind({
  id: 'attention rule',
  label: 'Attention rules',
  tab: 'definitions',
  about:
    'A rule for what calls for attention, in the glance and in a reply: a row of the event stream (`when`) or something on the page (`page`: its role, its words, its colour, what lies over the page), why, and how it ranks.',
  file: 'src/agent/attention.ts',
  parts: [],
  // PlayBlocks' own, then each rule the project's attention.json adds or changes.
  entries: (cwd) => {
    const shipped = new Map(ATTENTION_RULES.map((r) => [r.id, JSON.stringify(r)]));
    return [
      ...ATTENTION_RULES.map(ruleEntry),
      ...rulesFromFile(cwd)
        .rules.filter((r) => shipped.get(r.id) !== JSON.stringify(r))
        .map((r) => ({ ...ruleEntry(r), from: 'project', file: ATTENTION_FILE })),
    ];
  },
});

/** The rules in force for this folder, and any problem that kept the project's file out. */
export const attentionRules = defineOp({
  name: 'attention.rules',
  group: 'events',
  guide: { layer: 'control', rank: 6 },
  summary:
    "The attention rules in force, for what shouts in the glance and for a reply's pointers (shipped defaults plus attention.json, which overrides a shipped rule's fields, adds a rule or removes one), and any problem with that file (a set where two rules could name the same row is refused)",
  tags: { input: ['human'], view: ['human'], on: ['cli', 'mcp', 'gui'], effect: 'read' },
  params: { off: { type: 'boolean' } },
  run(i: { off?: boolean }, ctx) {
    const { rules, problems } = rulesFromFile(ctx.cwd ?? process.cwd());
    const shown = i.off ? rules : rules.filter((r) => r.on);
    return {
      file: ATTENTION_FILE,
      problems,
      rules: shown.map(ruleShown),
    };
  },
});
