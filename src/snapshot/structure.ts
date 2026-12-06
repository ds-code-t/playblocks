// What a profile learns about an app's structure (Dan, voice, 2026-12-06 00:05 to 00:12, locked).
//
// Pointed at an app (snapshots of its screens, from one or more environments), the analysis finds:
// - which attributes are truly unique and stable, and in which environments each key was seen, so a
//   test ID seen only in dev is flagged as unsafe for QA (attribute reliability);
// - where the app's items, groups and Sections are (repeating containers, and labels that head
//   real content), where it breaks the usual rules.
// The results are saved to the app's folder (its profile) with their evidence. Group, Section and
// item stay automatic; the profile only adds hints. Pure: snapshots in, findings out.
import type { SNode } from './model.ts';
import type { Snapshot } from './snapshot.ts';

/** The default ranking of identifying attributes, strongest first (adjustable per app). */
export const ATTR_RANK = ['data-testid', 'data-test', 'data-qa', 'automationid', 'id', 'name', 'aria-label'];

export type Reliability = 'strong' | 'weak' | 'unsafe';

export interface AttributeFinding {
  key: string;
  /** Elements carrying it, over every snapshot. */
  elements: number;
  /** Share of its values that point at one element in their snapshot (1: always unique). */
  unique: number;
  /** Share of elements seen in two snapshots of one environment whose value stayed the same. */
  stable: number;
  /** Environments the key was seen in. */
  seenIn: string[];
  verdict: Reliability;
  why: string;
}

export interface GroupFinding {
  /** Where the repeating container sits (a structural path). */
  container: string;
  /** What each item looks like (tag and role). */
  item: string;
  /** How many items it held, at most. */
  items: number;
}

export interface SectionFinding {
  label: string;
  tag: string;
}

export interface StructureFindings {
  environments: string[];
  attributes: AttributeFinding[];
  groups: GroupFinding[];
  sections: SectionFinding[];
}

const GENERATED =
  /(?:^|[-_:])(?:[a-f0-9]{8,}|\d{4,})(?:$|[-_:])|^(?:css|sc|jsx|ember|react|mui|ng)-[\w-]{4,}$|^:r[0-9a-z]+:$/i;

function pathOf(el: Element): string {
  const parts: string[] = [];
  for (let e: Element | null = el; e && e.tagName.toLowerCase() !== 'html'; e = e.parentElement) {
    const tag = e.tagName.toLowerCase();
    const id = e.getAttribute('id');
    if (id && !GENERATED.test(id)) {
      parts.unshift(`${tag}#${id}`);
      break;
    }
    parts.unshift(tag);
  }
  return parts.join(' > ');
}

/** Learn from snapshots of an app, each with the environment it came from (dev, qa, prod...). */
export function learnStructure(
  shots: { snap: Snapshot; env: string }[],
  rank = ATTR_RANK,
): StructureFindings {
  const environments = [...new Set(shots.map((s) => s.env))];
  const keys = new Set<string>(rank);
  for (const { snap } of shots)
    for (const n of snap.nodes)
      for (const a of Array.from(n.el.attributes)) if (/^data-(?!pb-)/.test(a.name)) keys.add(a.name);
  const attributes: AttributeFinding[] = [];
  for (const key of keys) {
    let elements = 0;
    let uniqueHits = 0;
    let generated = 0;
    const seenIn = new Set<string>();
    // element (role + name) -> value, per environment, to judge stability
    const byEnv = new Map<string, Map<string, Set<string>>>();
    for (const { snap, env } of shots) {
      const counts = new Map<string, number>();
      const carriers: SNode[] = [];
      for (const n of snap.nodes) {
        const v = n.el.getAttribute(key);
        if (!v) continue;
        carriers.push(n);
        counts.set(v, (counts.get(v) ?? 0) + 1);
      }
      if (carriers.length) seenIn.add(env);
      for (const n of carriers) {
        const v = n.el.getAttribute(key)!;
        elements++;
        if (counts.get(v) === 1) uniqueHits++;
        if (GENERATED.test(v)) generated++;
        if (n.name) {
          const m = byEnv.get(env) ?? new Map<string, Set<string>>();
          byEnv.set(env, m);
          const k = `${n.role}|${n.name}`;
          m.set(k, (m.get(k) ?? new Set()).add(v));
        }
      }
    }
    if (!elements) continue;
    let same = 0;
    let seen = 0;
    for (const m of byEnv.values())
      for (const vals of m.values()) {
        seen++;
        if (vals.size === 1) same++;
      }
    const unique = uniqueHits / elements;
    const stable = seen ? same / seen : 1;
    const missing = environments.filter((e) => !seenIn.has(e));
    let verdict: Reliability = 'strong';
    let why = `unique ${Math.round(unique * 100)}%, stable ${Math.round(stable * 100)}%`;
    if (missing.length && seenIn.size) {
      verdict = 'unsafe';
      why = `seen only in ${[...seenIn].join(', ')}, not in ${missing.join(', ')}`;
    } else if (generated / elements > 0.3) {
      verdict = 'weak';
      why = `its values look generated (${generated} of ${elements})`;
    } else if (unique < 0.9) {
      verdict = 'weak';
      why = `repeats: unique for ${Math.round(unique * 100)}% of elements`;
    } else if (stable < 0.9) {
      verdict = 'weak';
      why = `changes between captures: stable for ${Math.round(stable * 100)}%`;
    }
    attributes.push({ key, elements, unique, stable, seenIn: [...seenIn], verdict, why });
  }
  attributes.sort((a, b) => {
    const r = (k: string) => (rank.includes(k) ? rank.indexOf(k) : rank.length);
    const v = { strong: 0, weak: 1, unsafe: 2 };
    return v[a.verdict] - v[b.verdict] || r(a.key) - r(b.key);
  });
  // Repeating containers: three or more children that look alike (tag and role).
  const groups = new Map<string, GroupFinding>();
  const sections = new Map<string, SectionFinding>();
  for (const { snap } of shots) {
    for (const n of snap.nodes) {
      const kids = Array.from(n.el.children);
      if (kids.length >= 3) {
        const sig = (e: Element) =>
          `${e.tagName.toLowerCase()}${e.getAttribute('role') ? `[role=${e.getAttribute('role')}]` : ''}`;
        const counts = new Map<string, number>();
        for (const k of kids) counts.set(sig(k), (counts.get(sig(k)) ?? 0) + 1);
        const [item, count] = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
        if (count >= 3 && count / kids.length >= 0.6 && !/^(?:br|option)$/.test(item)) {
          const container = pathOf(n.el);
          const had = groups.get(container);
          if (!had || had.items < count) groups.set(container, { container, item, items: count });
        }
      }
      // A label that heads real content: a heading, a legend or a label-like element whose parent
      // holds more than it.
      if ((n.role === 'heading' || n.tag === 'legend') && n.name) {
        const p = n.el.parentElement;
        if (p && (p.textContent ?? '').trim().length > n.name.length + 10)
          sections.set(n.name, { label: n.name, tag: n.tag });
      }
    }
  }
  return {
    environments,
    attributes,
    groups: [...groups.values()].sort((a, b) => b.items - a.items).slice(0, 50),
    sections: [...sections.values()].slice(0, 100),
  };
}

/**
 * Merge new findings into a profile's saved ones: environments add up, so a key seen in dev
 * yesterday and in QA today is judged over both.
 */
export function mergeFindings(old: StructureFindings | undefined, now: StructureFindings): StructureFindings {
  if (!old) return now;
  const environments = [...new Set([...old.environments, ...now.environments])];
  const attrs = new Map(old.attributes.map((a) => [a.key, a]));
  for (const a of now.attributes) {
    const was = attrs.get(a.key);
    const seenIn = [...new Set([...(was?.seenIn ?? []), ...a.seenIn])];
    attrs.set(a.key, was ? { ...a, seenIn, elements: was.elements + a.elements } : { ...a, seenIn });
  }
  // Re-judge "seen only in" across every environment now known.
  for (const [k, a] of attrs) {
    const missing = environments.filter((e) => !a.seenIn.includes(e));
    if (missing.length)
      attrs.set(k, {
        ...a,
        verdict: 'unsafe',
        why: `seen only in ${a.seenIn.join(', ')}, not in ${missing.join(', ')}`,
      });
    else if (a.verdict === 'unsafe')
      attrs.set(k, {
        ...a,
        verdict: 'strong',
        why: `unique ${Math.round(a.unique * 100)}%, stable ${Math.round(a.stable * 100)}%`,
      });
  }
  const groups = new Map(old.groups.map((g) => [g.container, g]));
  for (const g of now.groups) groups.set(g.container, g);
  const sections = new Map(old.sections.map((x) => [x.label, x]));
  for (const x of now.sections) sections.set(x.label, x);
  return {
    environments,
    attributes: [...attrs.values()],
    groups: [...groups.values()],
    sections: [...sections.values()],
  };
}

/** The attributes an identity may rest on for this app: the strong ones, in rank order. */
export function trustedAttributes(f: StructureFindings | undefined, rank = ATTR_RANK): string[] {
  if (!f) return rank;
  const bad = new Set(f.attributes.filter((a) => a.verdict !== 'strong').map((a) => a.key));
  const strong = f.attributes.filter((a) => a.verdict === 'strong').map((a) => a.key);
  return [...new Set([...rank, ...strong])].filter((k) => !bad.has(k));
}
