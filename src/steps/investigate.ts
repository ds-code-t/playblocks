// The "needs investigation" marker (Dan, voice, 2026-12-05 22:07, locked; a rule for every failure
// in PlayBlocks). A failure is checked against a fixed list of known causes. When one explains it,
// the error already says so. When none does, or the sources disagree, or something could not be
// checked, the gap is written into the run record as a structured marker: what is known, what is
// not explained, and where the evidence is. No intelligence here: agents read the markers later.
import type { Evidence } from '../snapshot/index.ts';

export interface Investigation {
  needed: true;
  /** What the failure said, first line. */
  failure: string;
  /** What is known: the cause that matched, the element's level and reason. */
  known: string[];
  /** Why it is flagged. */
  why: string[];
  /** Where the evidence is, relative to the test's record. */
  evidence: string[];
}

/** Known causes, each a pattern in the failure message and what it means. */
export const KNOWN_CAUSES: { cause: string; re: RegExp }[] = [
  // Certificate and proxy errors come first: they are the root cause of the timeouts that follow.
  {
    cause:
      'a certificate problem (an untrusted issuer, a self-signed or expired certificate, a wrong host name)',
    re: /likely root cause \(certificate\)|unable to get local issuer certificate|self[- ]signed certificate|certificate has expired|ERR_CERT_|ERR_TLS_CERT/i,
  },
  {
    cause: 'a proxy problem (unreachable, or it asked for a login)',
    re: /likely root cause \(proxy\)|ERR_PROXY_|ERR_TUNNEL_CONNECTION_FAILED|Proxy Authentication Required/i,
  },
  { cause: 'a name that does not match (did you mean ...)', re: /did you mean/i },
  {
    cause: 'the element is in a closed section or needs a reveal the test did not allow',
    re: /a person would first|closed section/i,
  },
  { cause: 'the element is inert', re: /not interactive \(inert\)/i },
  { cause: 'something covers the element', re: /covered|covers it|intercepts pointer events/i },
  {
    cause: 'the element is hidden (display none, transparent, clipped, off the page)',
    re: /display none|transparent|clipped to nothing|off the page|visibility hidden|outside the clipping box/i,
  },
  {
    cause: 'the element exists but is not visible or reachable',
    re: /exist but are not visible or reachable/i,
  },
  { cause: 'a check found a different value', re: /expected .* (but|got|received)|to (equal|have|be)\b/i },
  { cause: 'a template was left unfilled', re: /unfilled|unresolved template/i },
];

/**
 * Whether a failure needs a closer look, and what to write. `evidence` is what the failure copy
 * found for the elements the error names; `files` is where it was kept.
 */
export function investigationOf(
  messages: string[],
  evidence: Evidence[] = [],
  files: string[] = [],
): Investigation | undefined {
  const text = messages.join('\n');
  const first = (messages[0] ?? '').split('\n')[0].slice(0, 300);
  const known: string[] = [];
  const why: string[] = [];
  for (const k of KNOWN_CAUSES) if (k.re.test(text)) known.push(k.cause);
  for (const e of evidence) {
    known.push(`${e.ref} (${e.role} "${e.name}"): ${e.level}${e.why ? `, ${e.why}` : ''}`);
    for (const [f, list] of Object.entries(e.claims))
      if (list.length > 1 && new Set(list.map((c) => JSON.stringify(c.v))).size > 1)
        why.push(
          `sources disagree on ${e.ref}'s ${f}: ${list.map((c) => `${c.s} ${JSON.stringify(c.v)}`).join(', ')}`,
        );
    for (const u of e.unknown) why.push(`could not check on ${e.ref}: ${u}`);
  }
  const explained = known.length > evidence.length || evidence.some((e) => e.why || e.reveal?.length);
  if (!explained) why.unshift('no known cause explains this failure');
  if (!why.length) return undefined;
  return { needed: true, failure: first, known, why, evidence: files };
}
