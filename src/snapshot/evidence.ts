// The evidence view: for one node,
// every source's claim per field, the facts its level was worked out from, the level with its
// reason, and what could not be checked ("can't tell yet"). Read by failure explanations, agents
// and the Workbench; computed on request, never stored.
import { ATTR, type Box, type Claim, type Level, type RevealAction } from './model.ts';
import type { Snapshot } from './snapshot.ts';
import { baseSource, pickSources } from './sources.ts';
import { spaceOfRef, spacesOf } from './spaces.ts';

export interface Evidence {
  ref: string;
  role: string;
  name: string;
  level: Level;
  /** Why it is hidden, in plain words. */
  why?: string;
  reveal?: RevealAction[];
  /** Every source's claim per field; the tree's own claim first. */
  claims: Record<string, Claim[]>;
  /** The facts behind the level, each from the source that gave it. */
  facts: { fact: string; value: unknown; s: string }[];
  /** What was not checked here, and why (honest unknowns: never shown as true or false). */
  unknown: string[];
}

export function evidence(snap: Snapshot, ref: string): Evidence {
  const n = snap.node(ref);
  const el = n.el;
  const base = baseSource(snap.file.kind, snap.file.sources);
  const claims: Record<string, Claim[]> = { ...(n.claims ?? {}) };
  for (const [f, v] of [
    ['role', n.role],
    ['name', n.name],
    ['value', n.value],
  ] as const) {
    if (v === undefined || v === '') continue;
    if (!claims[f]) claims[f] = [{ s: n.from?.[f] ?? n.src ?? base, v }];
  }
  const facts: Evidence['facts'] = [];
  const s = n.src ?? base;
  const fact = (name: string, value: unknown) => facts.push({ fact: name, value, s });
  if (n.box) fact('box', n.box);
  const space = spaceOfRef(spacesOf(snap.file), ref);
  if (space.id !== 'root') fact('space', `${space.kind} ${space.id} in ${space.host ?? space.parent}`);
  const a = (k: string) => el.getAttribute(k);
  if (a(ATTR.display) === 'none') fact('display', 'none');
  if (el.closest(`[${ATTR.hidden}]`))
    fact(
      'visibility',
      el.closest(`[${ATTR.hidden}]`)?.getAttribute(ATTR.hidden) === '0' ? 'visible' : 'hidden',
    );
  let opacity = 1;
  for (let e: Element | null = el; e; e = e.parentElement) {
    const v = e.getAttribute(ATTR.opacity);
    if (v !== null) opacity *= Number(v);
  }
  if (opacity < 1) fact('opacity', Math.round(opacity * 1000) / 1000);
  if ((el.closest(`[${ATTR.clipped}]`)?.getAttribute(ATTR.clipped) ?? '0') !== '0') fact('clipped', true);
  if (el.hasAttribute(ATTR.away)) fact('turned away', true);
  if (el.closest('[inert]')) fact('inert', true);
  if (a(ATTR.hit) !== null) fact('hit points', Number(a(ATTR.hit)));
  if (n.cover) fact('covered by', n.cover);
  if (n.taker) fact('a click lands on', n.taker);
  if (n.contrast !== undefined) fact('text contrast', Math.round(n.contrast * 100) / 100);
  if (a(ATTR.hoverBy)) fact('shown by hovering', a(ATTR.hoverBy));
  const unknown: string[] = [];
  if (!snap.hasGeometry) unknown.push('where it is and whether it is on screen: this source gives no boxes');
  else if (n.level !== 'hidden' && n.box && inView(n.box, snap)) {
    if (n.cut?.includes('hit'))
      unknown.push('whether something covers it: the hit test was cut by the budget');
    else if (a(ATTR.hit) === null) unknown.push('whether something covers it: no hit test here');
    if (!snap.file.screenshot && !snap.file.sources?.some((r) => r.name === 'pixels')) {
      // Which source would settle it here, from the source contract.
      const by = pickSources(['pixels'], { surface: snap.file.kind }).use[0]?.name;
      unknown.push(
        `whether it is drawn: no screenshot in this capture${by ? ` (the ${by} source can tell)` : ''}`,
      );
    }
    if (n.text && n.contrast === undefined && !el.children.length)
      unknown.push(
        `whether its text has ink: ${n.fg ? 'it stands on a picture or a gradient' : 'no colours from this source'}`,
      );
  }
  return {
    ref,
    role: n.role,
    name: n.name,
    level: n.level,
    why: n.why,
    reveal: n.reveal,
    claims,
    facts,
    unknown,
  };
}

function inView(b: Box, snap: Snapshot): boolean {
  const v = snap.viewport;
  return b.x < v.x + v.w && b.y < v.y + v.h && b.x + b.w > v.x && b.y + b.h > v.y;
}

/** One line for a failure message: the reason, the disagreements, and what was not checked. */
export function evidenceLine(e: Evidence): string {
  const parts: string[] = [];
  if (e.why) parts.push(e.why);
  for (const [f, list] of Object.entries(e.claims))
    if (list.length > 1 && new Set(list.map((c) => JSON.stringify(c.v))).size > 1)
      parts.push(`${f}: ${list.map((c) => `${c.s} says ${JSON.stringify(c.v)}`).join(', ')}`);
  if (e.unknown.length) parts.push(`can't tell yet: ${e.unknown.join('; ')}`);
  return parts.join('; ');
}
