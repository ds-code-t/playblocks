// Research probe (not product code), 2026-12-05. A harder test of finding an element again (C9),
// on the composite corpus: changes the CI metrics do not make. For each query's element:
//   reordered   its siblings in reverse order
//   lookalike   a copy of it (same tag, role, name) added as a sibling
//   moved       it is moved to the end of the page
//   banner      a block inserted at the top of the page (everything shifts down)
//   renamed+reordered, lookalike+renamed
// Compared: the built replay (exact stable hit, then scored with a margin) against the old way
// (the ordered strategies, first unique hit), which is what an identity without a fingerprint gets.
// Run: node scripts/identity-stress.ts
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as linkedom from 'linkedom';
import { type Identity, identityOf, query, replay, Snapshot } from '../src/snapshot/index.ts';
import { loadCase } from './composite-metrics.ts';

const CORPUS = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'snapshot', 'corpus');
const cases = JSON.parse(readFileSync(join(CORPUS, 'cases.json'), 'utf8')).cases;
const KINDS = [
  'reordered',
  'lookalike',
  'moved',
  'banner',
  'renamed+reordered',
  'lookalike+renamed',
] as const;

function mutate(html: string, index: number, kind: string): string {
  const wrapped = /<html[\s>]/i.test(html) ? html : `<html><body>${html}</body></html>`;
  const doc = linkedom.parseHTML(wrapped).document as unknown as Document;
  const el = [...doc.querySelectorAll('*')][index];
  el.setAttribute('data-corpus-mark', '1');
  const p = el.parentElement ?? doc.body;
  if (kind.includes('reordered')) for (const c of [...p.children].reverse()) p.appendChild(c);
  if (kind.includes('lookalike')) {
    const twin = el.cloneNode(true) as Element;
    twin.removeAttribute('data-corpus-mark');
    for (const a of ['id', 'automationid', 'data-testid']) twin.removeAttribute(a);
    p.insertBefore(twin, el);
  }
  if (kind === 'moved') doc.body.appendChild(el);
  if (kind === 'banner') {
    const b = doc.createElement('div');
    b.textContent = 'New banner';
    doc.body.insertBefore(b, doc.body.firstChild);
  }
  if (kind.includes('renamed')) {
    if (el.hasAttribute('aria-label')) el.setAttribute('aria-label', `${el.getAttribute('aria-label')} now`);
    else {
      const t = [...el.childNodes].find((c) => c.nodeType === 3 && c.textContent?.trim());
      if (t) t.textContent = `${t.textContent?.trim()} now`;
    }
  }
  return doc.documentElement.outerHTML;
}

type Tally = { right: number; wrong: number; missed: number };
const tally = (): Record<string, Tally> =>
  Object.fromEntries(KINDS.map((k) => [k, { right: 0, wrong: 0, missed: 0 }]));
const built = tally();
const old = tally();
const wrongSamples: string[] = [];

for (const c of cases) {
  const { file } = loadCase(c);
  const snap = new Snapshot(file);
  const all = [...snap.doc.querySelectorAll('*')];
  for (const q of c.queries) {
    if (!q.expect) continue;
    const hits = query(snap, q.q);
    if (hits.length !== 1) continue;
    const id = identityOf(snap, hits[0].ref);
    const legacy: Identity = { ...id, fingerprint: undefined };
    const index = all.indexOf(snap.node(hits[0].ref).el);
    for (const kind of KINDS) {
      const after = new Snapshot({ ...file, html: mutate(file.html, index, kind) });
      for (const [label, ident, t] of [
        ['built', id, built],
        ['old', legacy, old],
      ] as const) {
        try {
          const got = replay(after, ident);
          if (after.node(got.ref).el.hasAttribute('data-corpus-mark')) t[kind].right++;
          else {
            t[kind].wrong++;
            if (label === 'built' && wrongSamples.length < 12)
              wrongSamples.push(`${c.name}: ${q.q} ${kind} (by ${got.strategy})`);
          }
        } catch {
          t[kind].missed++;
        }
      }
    }
  }
}
const sum = (t: Record<string, Tally>) =>
  Object.values(t).reduce(
    (a, b) => ({ right: a.right + b.right, wrong: a.wrong + b.wrong, missed: a.missed + b.missed }),
    { right: 0, wrong: 0, missed: 0 },
  );
console.log(
  JSON.stringify(
    { built, old, totals: { built: sum(built), old: sum(old) }, builtWrongSamples: wrongSamples },
    null,
    1,
  ),
);
