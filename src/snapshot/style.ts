// The page side of the style fingerprint (Dan, 2026-12-06 18:07, batch 3, G84): the colours of the
// common controls, read from a composite snapshot (taken from outside the page, so nothing runs in
// it), hashed into a few bytes. It says "the same app or theme" when two pages look nothing alike,
// and shows a theme that quietly changed. Knows nothing of the app: only roles and colours.
import { createHash } from 'node:crypto';
import type { SNode } from './model.ts';

/** The roles whose look marks an app's theme. */
const ROLES = [
  'button',
  'link',
  'textbox',
  'combobox',
  'checkbox',
  'tab',
  'heading',
  'navigation',
  'banner',
  'dialog',
];

const q = (c?: [number, number, number]) => (c ? c.map((v) => v >> 5).join('') : '-');

export interface StyleFingerprint {
  /** 12 hex characters. */
  fp: string;
  /** Per role, its commonest foreground/background pair (8 levels a channel). */
  parts: Record<string, string>;
}

export function styleFingerprint(nodes: SNode[]): StyleFingerprint {
  const parts: Record<string, string> = {};
  for (const role of ROLES) {
    const counts = new Map<string, number>();
    for (const n of nodes)
      if (n.role === role && n.level !== 'hidden') {
        const k = `${q(n.fg)}/${q(n.bg)}`;
        counts.set(k, (counts.get(k) ?? 0) + 1);
      }
    const top = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
    if (top) parts[role] = top[0];
  }
  const body = nodes.find((n) => n.depth <= 1 && n.bg);
  if (body) parts.page = q(body.bg);
  const fp = createHash('sha256')
    .update(JSON.stringify(Object.entries(parts).sort()))
    .digest('hex')
    .slice(0, 12);
  return { fp, parts };
}

/** How close two pages' styles are, 0 to 1: the share of roles both show that look the same. */
export function styleCloseness(a: Record<string, string>, b: Record<string, string>): number {
  const both = Object.keys(a).filter((k) => k in b);
  if (!both.length) return 0;
  return Math.round((both.filter((k) => a[k] === b[k]).length / both.length) * 100) / 100;
}
