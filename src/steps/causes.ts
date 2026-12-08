// Possible causes as a registry of blocks (batch 10, G135; Dan, voice, 2026-12-07 09:39 to 09:40,
// locked). Each entry says "when this error or condition shows up, add this possible cause".
// PlayBlocks ships its own entries as references (BUILTIN_CAUSES); a project adds its own on a
// profile's block (`causes: [{ when, cause }]`, the default profile or any profile in force, G142)
// and may override a built-in one by its id (`replaces: '<id>'`, or `cause: off` to drop it).
// The project's lines show first, marked as the project's (the dashboard and Workbench colour them
// differently); the built-in ones are still listed below them.
//
// `when` is one of:
//   /regex/flags        the failure's text matches
//   condition:<name>    the test ran into that condition earlier (a flagged step, G158; a pinned
//                       built-in profile of another version, G160; hover-only content, G148)
//   code:<E_CODE>       the PlayBlocks error code
//   any other text      the failure's text contains it (any case)
// A cause may say {detail}: the condition's own words ("the value typed at step ... still held
// {{customer.id}}").
//
// Every cause reads as a cause, never an order, and tentatively (batch 10, G134): the line comes
// from automated checks, not an investigation.
import type { Flag } from '../records/index.ts';

export interface CauseEntry {
  /** A built-in entry's name, by which a project entry may replace it. */
  id?: string;
  when: string;
  /** The cause; `off` in a project entry that replaces a built-in one drops it. */
  cause: string;
  /** A project entry: the built-in entry it replaces. */
  replaces?: string;
  /** Where it was defined: "PlayBlocks", "profile default", "profile Pega". */
  from?: string;
}

/** One possible cause for a failure, in the order it is shown. */
export interface CauseLine {
  cause: string;
  /** Defined by the project (shown first, marked and coloured as the project's). */
  project: boolean;
  from: string;
  id?: string;
}

/**
 * PlayBlocks' own entries: references, shown in a profile's effective view under PlayBlocks and
 * overridable there. The condition entries are added to every failure that follows the condition
 * in the same test; the pattern entries only when the failure has no possible cause of its own.
 */
export const BUILTIN_CAUSES: CauseEntry[] = [
  // Conditions earlier in the test (a cascade shows where it began).
  { id: 'unfilled-template', when: 'condition:unfilled', cause: '{detail}' },
  { id: 'profile-version', when: 'condition:profile-version', cause: '{detail}' },
  { id: 'appears-on-hover', when: 'condition:hover', cause: '{detail}' },
  // Patterns in the failure's text (also the investigation marker's known causes).
  {
    id: 'certificate',
    when: '/likely root cause \\(certificate\\)|unable to get local issuer certificate|self[- ]signed certificate|certificate has expired|ERR_CERT_|ERR_TLS_CERT/i',
    cause:
      'this may be a certificate problem (an untrusted issuer, a self-signed or expired certificate, a wrong host name)',
  },
  {
    id: 'proxy',
    when: '/likely root cause \\(proxy\\)|ERR_PROXY_|ERR_TUNNEL_CONNECTION_FAILED|Proxy Authentication Required/i',
    cause: 'this may be a proxy problem (unreachable, or it asked for a login)',
  },
  {
    id: 'name-mismatch',
    when: '/did you mean/i',
    cause: 'the name in the step may not match the one on the page (did you mean ...)',
  },
  {
    id: 'closed-section',
    when: '/a person would first|closed section/i',
    cause: 'the element may be in a closed section, or need a reveal the test did not allow',
  },
  { id: 'inert', when: '/not interactive \\(inert\\)/i', cause: 'the element may be inert' },
  {
    id: 'covered',
    when: '/covered|covers it|intercepts pointer events/i',
    cause: 'something may be covering the element',
  },
  {
    id: 'hidden',
    when: '/display none|transparent|clipped to nothing|off the page|visibility hidden|outside the clipping box/i',
    cause: 'the element may be hidden (display none, transparent, clipped, off the page)',
  },
  {
    id: 'not-reachable',
    when: '/exist but are not visible or reachable/i',
    cause: 'the element may exist but not be visible or reachable',
  },
  {
    id: 'hover-only',
    when: '/appears on hover/i',
    cause: 'it may appear only on hover, over its row or area',
  },
  {
    id: 'different-value',
    when: '/expected .* (but|got|received)|to (equal|have|be)\\b/i',
    cause: 'the page may show a different value than the check expects',
  },
  {
    id: 'template',
    when: '/unfilled|unresolved template/i',
    cause: 'a template may have been left unfilled',
  },
];

function regexOf(when: string): RegExp | undefined {
  const m = /^\/(.+)\/([a-z]*)$/s.exec(when.trim());
  if (!m) return undefined;
  try {
    return new RegExp(m[1], m[2]);
  } catch {
    return undefined;
  }
}

/** Whether an entry applies: to the failure's text, its code, or a condition met earlier. */
export function entryMatches(
  e: CauseEntry,
  failure: { message: string; code?: string },
  flags: Flag[],
): Flag[] | boolean {
  const w = e.when.trim();
  const cond = /^condition:\s*(.+)$/i.exec(w);
  if (cond) {
    const hits = flags.filter((f) => f.condition.toLowerCase() === cond[1].trim().toLowerCase());
    return hits.length ? hits : false;
  }
  const code = /^code:\s*(\S+)$/i.exec(w);
  if (code) return failure.code?.toUpperCase() === code[1].toUpperCase();
  const re = regexOf(w);
  if (re) return re.test(failure.message);
  return !!w && failure.message.toLowerCase().includes(w.toLowerCase());
}

/**
 * The possible causes for one failure: the project's entries first (marked), then PlayBlocks'.
 * `own` is the error's own possible cause, when it has one: the built-in pattern entries are then
 * left out (the error already says why), the condition entries never are.
 */
export function possibleCauses(
  failure: { message: string; code?: string; own?: string },
  flags: Flag[],
  project: CauseEntry[] = [],
): CauseLine[] {
  const out: CauseLine[] = [];
  const seen = new Set<string>();
  const add = (l: CauseLine) => {
    const k = l.cause.toLowerCase();
    if (seen.has(k) || (failure.own && failure.own.toLowerCase() === k)) return;
    if (failure.message.toLowerCase().includes(k)) return;
    seen.add(k);
    out.push(l);
  };
  const replaced = new Set(project.map((p) => p.replaces?.toLowerCase()).filter(Boolean) as string[]);
  const fill = (cause: string, hits: Flag[] | boolean) =>
    Array.isArray(hits) && cause.includes('{detail}')
      ? hits.map((h) => cause.replace('{detail}', h.detail))
      : [cause];
  for (const p of project) {
    if (/^off$/i.test(p.cause.trim())) continue;
    const hits = entryMatches(p, failure, flags);
    if (hits)
      for (const c of fill(p.cause, hits)) add({ cause: c, project: true, from: p.from ?? 'the project' });
  }
  for (const b of BUILTIN_CAUSES) {
    if (b.id && replaced.has(b.id.toLowerCase())) continue;
    const isCondition = /^condition:/i.test(b.when);
    if (!isCondition && failure.own) continue;
    const hits = entryMatches(b, failure, flags);
    if (hits)
      for (const c of fill(b.cause, hits)) add({ cause: c, project: false, from: 'PlayBlocks', id: b.id });
  }
  return out;
}

/** A cause line as written into a failure's message. */
export function causeLine(l: CauseLine): string {
  return l.project
    ? `Possible cause (${l.from === 'the project' ? 'project' : `project, ${l.from}`}): ${l.cause}`
    : `Possible cause: ${l.cause}`;
}
