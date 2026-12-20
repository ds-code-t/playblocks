// Composite metrics, step C1 (docs/plan.md, "Composite rebuild"): runs the corpus in
// src/snapshot/corpus/ offline and reports, per case:
//   - convert ms (raw dump to canonical tree) and query ms;
//   - queries: found right, found wrong, not found (descriptions a person would write);
//   - finding again (re-identification): each expected element is found again in changed copies
//     of the snapshot (renamed, shifted by a new sibling, ids gone, renamed and shifted), as the
//     Similo study measures: right, wrong, missed.
// The baseline lives in docs/regression/composite-baseline.json; scripts/composite-metrics.test.ts
// fails when a later change finds fewer right or more wrong. Run: node scripts/composite-metrics.ts
// [--write] [--json].
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import * as linkedom from 'linkedom';
import { atspiToUia } from '../src/driver-linux/index.ts';
import { axToUia } from '../src/driver-mac/index.ts';
import { uiaToMarkup } from '../src/driver-windows/index.ts';
import { identityOf, query, replay, Snapshot, type SnapshotFile } from '../src/snapshot/index.ts';
// A description in words is read by the project's grammar, which the steps module hands in.
import '../src/steps/index.ts';

const root = resolve(import.meta.dirname, '..');
const CORPUS = join(root, 'src/snapshot/corpus');
export const BASELINE = join(root, 'docs/regression/composite-baseline.json');

interface Query {
  q: string;
  expect: { role: string; name: string } | null;
}
interface Case {
  name: string;
  file: string;
  format: 'snapshot' | 'uia' | 'ax' | 'atspi';
  queries: Query[];
}
export interface Counts {
  right: number;
  wrong: number;
  missed: number;
}
interface CaseMetrics {
  name: string;
  real: boolean;
  nodes: number;
  convertMs: number;
  queryMs: number;
  queries: Counts;
  refind: Record<string, Counts>;
  failures: string[];
}

const MUTATIONS = ['renamed', 'shifted', 'ids-gone', 'renamed+shifted', 'removed'] as const;

/** The canonical snapshot for a corpus file, with how long converting it took. */
function loadCase(c: Case): { file: SnapshotFile; ms: number; real: boolean } {
  const raw = JSON.parse(readFileSync(join(CORPUS, c.file), 'utf8'));
  const t = performance.now();
  let file: SnapshotFile;
  if (c.format === 'snapshot') file = raw as SnapshotFile;
  else {
    const first = raw.states ? raw.states[0] : raw;
    const tree = c.format === 'ax' ? axToUia(first) : c.format === 'atspi' ? atspiToUia(first) : first;
    const conv = uiaToMarkup(tree);
    file = { v: 1, kind: 'desktop', viewport: conv.viewport, html: conv.html };
  }
  // Real: a capture of a real page or app (browser dumps are real; desktop ones say so).
  const real = c.format === 'snapshot' ? c.file.startsWith('site-') : raw.meta?.real === true;
  return { file, ms: performance.now() - t, real };
}

function sameAs(snap: Snapshot, ref: string, e: { role: string; name: string }): boolean {
  const n = snap.node(ref);
  return n.role === e.role && n.name === e.name;
}

/** A changed copy of the snapshot's markup, with the element at `index` marked. */
function mutate(html: string, index: number, kind: (typeof MUTATIONS)[number]): string {
  const wrapped = /<html[\s>]/i.test(html) ? html : `<html><body>${html}</body></html>`;
  const doc = linkedom.parseHTML(wrapped).document as unknown as Document;
  const all = [...doc.querySelectorAll('*')];
  const el = all[index];
  el.setAttribute('data-corpus-mark', '1');
  if (kind.includes('renamed')) {
    if (el.hasAttribute('aria-label')) el.setAttribute('aria-label', `${el.getAttribute('aria-label')} now`);
    else {
      const walker = [...el.childNodes].find((c) => c.nodeType === 3 && c.textContent?.trim());
      if (walker) walker.textContent = `${walker.textContent?.trim()} now`;
      else el.setAttribute('aria-label', 'Renamed');
    }
  }
  if (kind.includes('shifted')) {
    const p = el.parentElement ?? doc.body;
    const add = doc.createElement('div');
    add.textContent = 'New banner';
    p.insertBefore(add, p.firstChild);
  }
  if (kind === 'removed') {
    // Gone: the right answer is "not found", never a lookalike nearby.
    el.removeAttribute('data-corpus-mark');
    el.remove();
  }
  if (kind === 'ids-gone')
    for (const e of all)
      for (const a of ['id', 'automationid', 'data-testid', 'data-test', 'data-qa'])
        if (e.hasAttribute(a)) e.removeAttribute(a);
  return doc.documentElement.outerHTML;
}

function runCase(c: Case): CaseMetrics {
  const { file, ms, real } = loadCase(c);
  const snap = new Snapshot(file);
  const m: CaseMetrics = {
    name: c.name,
    real,
    nodes: snap.nodes.length,
    convertMs: round(ms),
    queryMs: 0,
    queries: { right: 0, wrong: 0, missed: 0 },
    refind: Object.fromEntries(MUTATIONS.map((k) => [k, { right: 0, wrong: 0, missed: 0 }])),
    failures: [],
  };
  const all = [...snap.doc.querySelectorAll('*')];
  let qms = 0;
  for (const q of c.queries) {
    const t = performance.now();
    const hits = query(snap, q.q);
    qms += performance.now() - t;
    if (!q.expect) {
      if (hits.length) {
        m.queries.wrong++;
        m.failures.push(`${q.q}: expected nothing, found ${hits.length}`);
      } else m.queries.right++;
      continue;
    }
    if (!hits.length) {
      m.queries.missed++;
      m.failures.push(`${q.q}: not found`);
      continue;
    }
    if (hits.length > 1 || !sameAs(snap, hits[0].ref, q.expect)) {
      m.queries.wrong++;
      m.failures.push(`${q.q}: found ${hits.map((h) => `${h.role} "${h.name}"`).join(', ')}`);
      continue;
    }
    m.queries.right++;
    // Finding it again in changed copies.
    const id = identityOf(snap, hits[0].ref);
    const index = all.indexOf(snap.node(hits[0].ref).el);
    for (const kind of MUTATIONS) {
      const after = new Snapshot({ ...file, html: mutate(file.html, index, kind) });
      const r = m.refind[kind];
      try {
        const got = replay(after, id);
        if (kind === 'removed') {
          r.wrong++;
          m.failures.push(
            `${q.q} removed: found ${after.node(got.ref).role} "${after.node(got.ref).name}" instead of nothing`,
          );
        } else if (after.node(got.ref).el.hasAttribute('data-corpus-mark')) r.right++;
        else {
          r.wrong++;
          m.failures.push(`${q.q} ${kind}: found again by ${got.by} as the wrong element`);
        }
      } catch (e) {
        if (kind === 'removed') {
          r.right++;
          continue;
        }
        r.missed++;
        m.failures.push(`${q.q} ${kind}: not found again (${(e as Error).message})`);
      }
    }
  }
  m.queryMs = round(qms);
  return m;
}

const round = (n: number) => Math.round(n * 10) / 10;

export function runCorpus(): CaseMetrics[] {
  const { cases } = JSON.parse(readFileSync(join(CORPUS, 'cases.json'), 'utf8')) as { cases: Case[] };
  return cases.map(runCase);
}

function totals(ms: CaseMetrics[]): { queries: Counts; refind: Counts } {
  const add = (a: Counts, b: Counts) => ({
    right: a.right + b.right,
    wrong: a.wrong + b.wrong,
    missed: a.missed + b.missed,
  });
  const zero = { right: 0, wrong: 0, missed: 0 };
  return {
    queries: ms.map((m) => m.queries).reduce(add, zero),
    refind: ms.flatMap((m) => Object.values(m.refind)).reduce(add, zero),
  };
}

if (import.meta.main) {
  const ms = runCorpus();
  const args = process.argv.slice(2);
  if (args.includes('--json')) console.log(JSON.stringify(ms, null, 1));
  else {
    console.log('case                real nodes convert query  queries r/w/m  refind r/w/m');
    for (const m of ms) {
      const rf = Object.values(m.refind).reduce(
        (a, b) => [a[0] + b.right, a[1] + b.wrong, a[2] + b.missed],
        [0, 0, 0],
      );
      console.log(
        `${m.name.padEnd(19)} ${m.real ? 'yes ' : 'no  '} ${String(m.nodes).padStart(5)} ${`${m.convertMs}ms`.padStart(7)} ${`${m.queryMs}ms`.padStart(6)}  ${`${m.queries.right}/${m.queries.wrong}/${m.queries.missed}`.padStart(13)}  ${rf.join('/').padStart(12)}`,
      );
      for (const f of m.failures) console.log(`    ${f}`);
    }
    const t = totals(ms);
    console.log('total queries', t.queries, 'refind', t.refind);
  }
  if (args.includes('--write')) {
    // Timings vary by machine, so the baseline keeps counts only.
    const base = Object.fromEntries(ms.map((m) => [m.name, { queries: m.queries, refind: m.refind }]));
    writeFileSync(
      BASELINE,
      `${JSON.stringify({ note: 'written by node scripts/composite-metrics.ts --write', cases: base }, null, 1)}\n`,
    );
    console.log('wrote docs/regression/composite-baseline.json');
  }
}
