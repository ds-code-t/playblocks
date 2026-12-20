// Explaining a failure with the complete copy: when a test fails, while its
// page is still open, PlayBlocks keeps the complete offline copy of the page and the
// composite snapshot at that moment, with every node's level and the reason, in the test's
// diagnosis. On by default with a time budget (setting `failureDiagnosis`). The copy is built from
// outside (principle 19), and so is the composite wherever DevTools can read the page; values in
// secret fields and masked values never leave.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Page, TestInfo } from '@playwright/test';
import { BrowserDriver, completeCopy, otherSizes, sizesLine } from '../driver-browser/index.ts';
import {
  isSecretFieldBy,
  SECRET_FIELD_DEFAULTS,
  type SecretFieldDef,
  secretFieldKey,
} from '../driver/index.ts';
import { profileSections } from './profiles.ts';
import {
  type Evidence,
  evidence,
  evidenceLine,
  focusOf,
  query,
  RECIPES,
  Snapshot,
  type SnapshotFile,
  styleFingerprint,
  viewerHtml,
} from '../snapshot/index.ts';
import { mayRun, type Reach } from '../registry/index.ts';
import { recordEvent } from '../records/index.ts';
import { maskText } from '../template/index.ts';
import { getTestScope } from '../data/index.ts';
import { currentSettings, reachOf } from '../settings/index.ts';
import { fullAxTree } from './axtree.ts';
import { checkCopy } from './copycheck.ts';

const lines = new WeakMap<TestInfo, string[]>();
const failedTarget = new WeakMap<TestInfo, string>();

/** The element description of the phrase that failed (for the diagnosis to look it up). */
export function noteFailedTarget(ti: TestInfo | undefined, description: string): void {
  if (ti) failedTarget.set(ti, description);
}
const found = new WeakMap<TestInfo, { evidence: Evidence[]; files: string[] }>();

/** The evidence the copy found for the elements a failure names, and where it was kept. */
export function failureEvidence(ti: TestInfo): { evidence: Evidence[]; files: string[] } {
  return found.get(ti) ?? { evidence: [], files: [] };
}

/** The copy's settings: off, on (3 s budget), or a budget and a cut. */
export function failureCopyOf(v: unknown): { on: boolean; budgetMs: number; cut: number } {
  if (v === 'off' || v === false) return { on: false, budgetMs: 0, cut: 0 };
  const o = (typeof v === 'object' && v ? v : {}) as { budgetMs?: number; cut?: number };
  return { on: true, budgetMs: o.budgetMs ?? 3000, cut: o.cut ?? 500 };
}

/**
 * The composite of the page at a failure, within the level in force for that moment's diagnosis:
 * read from outside, and in the page only where that level reaches page (a browser without DevTools,
 * print emulation, a DOMSnapshot that failed); below it there is none, and the error says why.
 */
export function compositeAt(page: Page, reach: Reach, canvasText = false): Promise<SnapshotFile> {
  return new BrowserDriver(page).snapshot(RECIPES.failure, { reach, canvasText });
}

/** At the end of a failed test, while the page is open: the copy and the composite. Never throws. */
export async function keepFailureCopy(ti: TestInfo, page: Page | undefined): Promise<void> {
  if (ti.status === ti.expectedStatus || !page || page.isClosed?.()) return;
  const want = failureCopyOf(currentSettings(getTestScope(ti)).failureDiagnosis);
  if (!want.on) return;
  const out: string[] = [];
  const kept = { evidence: [] as Evidence[], files: [] as string[] };
  found.set(ti, kept);
  const dir = ti.outputPath('diagnosis');
  mkdirSync(dir, { recursive: true });
  let copyHtml: string | undefined;
  try {
    const copy = await completeCopy(page, {
      budgetMs: want.budgetMs,
      cut: want.cut,
      secretFields: secretFieldsOf(ti),
    });
    copyHtml = copy.html;
    if (copy.html) {
      // The self-check: the copy drawn again beside the live viewport; marked when they differ.
      const checked = await checkCopy(page, copy.html).catch(() => ({ html: copy.html!, check: undefined }));
      copy.html = checked.html;
      copyHtml = checked.html;
      const f = join(dir, 'copy.html');
      writeFileSync(f, maskText(copy.html));
      kept.files.push('diagnosis/copy.html');
      await ti
        .attach('diagnosis: complete copy', { path: f, contentType: 'text/html' })
        .catch(() => undefined);
      out.push(
        `- The complete copy of the page (every frame and shadow root, typed values, no scripts; ${copy.frames} frame(s), ${copy.shadows} shadow root(s), ${copy.ms} ms${copy.note ? `; ${copy.note}` : ''}): \`diagnosis/copy.html\``,
      );
      if (checked.check && !checked.check.reliable)
        out.push(
          `- The copy differs from what was on screen in ${Math.round(checked.check.differs * 100)}% of the viewport: its positions and pictures are not reliable (the composite's are)`,
        );
    } else out.push(`- No complete copy: ${copy.note}`);
  } catch (e) {
    out.push(`- No complete copy: ${(e as Error).message.split('\n')[0]}`);
  }
  // The full accessibility tree, read by DevTools from outside.
  try {
    const ax = await fullAxTree(page);
    if (ax) {
      const f = join(dir, 'ax.json');
      writeFileSync(f, maskText(JSON.stringify(ax)));
      kept.files.push('diagnosis/ax.json');
      out.push(
        `- The full accessibility tree (${ax.nodes.length} nodes, roles and names, from DevTools${ax.cut ? `; ${ax.cut} more cut` : ''}): \`diagnosis/ax.json\``,
      );
    }
  } catch {}
  // The level of the test that failed (this runs after its body, outside its scope).
  try {
    const file = await compositeAt(
      page,
      reachOf('hardFailure', getTestScope(ti)),
      currentSettings(getTestScope(ti)).canvasText,
    );
    const f = join(dir, 'snapshot.json');
    writeFileSync(f, maskText(JSON.stringify(file)));
    kept.files.push('diagnosis/snapshot.json');
    await ti
      .attach('diagnosis: composite', { path: f, contentType: 'application/json' })
      .catch(() => undefined);
    out.push(
      '- The composite at the failure, every element with its level and why: `diagnosis/snapshot.json` (`playblocks snapshot evidence diagnosis/snapshot.json <ref>` for one element)',
    );
    // The viewer: the picture with the captured tree drawn over it, a still page.
    if (currentSettings(getTestScope(ti)).viewer !== 'off') {
      const v = join(dir, 'viewer.html');
      writeFileSync(v, maskText(viewerHtml(file, { title: `${ti.title}: the page at the failure` })));
      kept.files.push('diagnosis/viewer.html');
      await ti.attach('diagnosis: viewer', { path: v, contentType: 'text/html' }).catch(() => undefined);
      out.push(
        '- The viewer: the screenshot with every element drawn over it as a box to click: `diagnosis/viewer.html`',
      );
    }
    // The elements the failure names: their evidence in one line each.
    const snap = new Snapshot(file);
    // The page's style fingerprint: the colours of its common controls.
    recordEvent({ type: 'style', ...styleFingerprint(snap.nodes) });
    const msg = ti.errors.map((e) => e.message ?? '').join('\n');
    const named = [...new Set(msg.match(/\b(?:[fw]\d+)?n\d+\b/g) ?? [])].filter((r) => snap.byRef.has(r));
    // The failing step's own element, when the message names no node: its description, looked up
    // in the composite (full mode: hidden ones too).
    const own = failedTarget.get(ti);
    if (!named.length && own)
      try {
        const hit = query(snap, own, { mode: 'full' })[0];
        if (hit) named.push(hit.ref);
      } catch {}
    const refs = named.slice(0, 3);
    // The focus mode: the area around the broken element as its own mini composite, linked
    // to the full one, so a picture, colour or OCR check needs only that region.
    if (refs[0])
      try {
        const fo = focusOf(snap, { ref: refs[0], margin: 80, parentFile: 'diagnosis/snapshot.json' });
        writeFileSync(join(dir, 'focus.json'), maskText(JSON.stringify(fo)));
        kept.files.push('diagnosis/focus.json');
        out.push(
          `- The area around ${refs[0]} as its own composite (${fo.focus.nodes} of ${fo.focus.of} nodes, linked to the full one): \`diagnosis/focus.json\``,
        );
      } catch {}
    let sized = false;
    for (const r of refs) {
      const ev = evidence(snap, r);
      kept.evidence.push(ev);
      out.push(
        `- ${r} (${ev.role} "${ev.name}"): ${ev.level}${evidenceLine(ev) ? `; ${evidenceLine(ev)}` : ''}`,
      );
      // Other sizes, on the copy: is it seen in a wider or narrower window? One element, a
      // short budget; the live page is not touched.
      // Only when the page's styles change with the window's width (a cheap look at the copy).
      if (
        !sized &&
        ev.level !== 'visible' &&
        copyHtml &&
        ev.name &&
        /@media[^{]*\b(?:min|max)-width|\bwidth\s*[<>]/.test(copyHtml)
      ) {
        sized = true;
        const browser = page.context().browser() ?? undefined;
        const q = `role=${ev.role}[name="${ev.name.replace(/"/g, '')}"]`;
        const views = await Promise.race([
          otherSizes(copyHtml, q, { browser }).then((x) => x.views),
          new Promise<undefined>((done) => setTimeout(() => done(undefined), 2500)),
        ]).catch(() => undefined);
        if (views) out.push(`  - at other sizes, on the copy: ${sizesLine(views)}`);
      }
    }
  } catch (e) {
    out.push(`- No composite at the failure: ${(e as Error).message.split('\n')[0]}`);
  }
  lines.set(ti, out);
}

/** The lines the copy adds to diagnosis.md. */
export function failureCopyLines(ti: TestInfo): string[] {
  const l = lines.get(ti);
  return l?.length ? ['', '### The page at the failure', '', ...l, ''] : [];
}

const softCount = new WeakMap<TestInfo, number>();

/**
 * A soft failure (the test carries on): the diagnosis digs on the offline copy at that moment, never
 * live. The complete copy and the composite are kept, within the level in force after a soft
 * failure; where the page cannot be read at that level the run log says why there is none.
 * Kept in diagnosis/soft-<n>/. Never throws.
 */
export async function keepSoftCopy(
  ti: TestInfo | undefined,
  page: Page | undefined,
): Promise<string | undefined> {
  if (!ti || !page || page.isClosed?.() || typeof page.evaluate !== 'function') return undefined;
  const want = failureCopyOf(currentSettings().failureDiagnosis);
  if (!want.on) return undefined;
  const n = (softCount.get(ti) ?? 0) + 1;
  softCount.set(ti, n);
  if (n > 5) return undefined;
  const dir = ti.outputPath('diagnosis', `soft-${n}`);
  mkdirSync(dir, { recursive: true });
  try {
    const copy = await completeCopy(page, {
      budgetMs: want.budgetMs,
      cut: want.cut,
      secretFields: secretFieldsOf(ti),
    });
    if (copy.html) writeFileSync(join(dir, 'copy.html'), maskText(copy.html));
    try {
      const file = await compositeAt(page, reachOf('softFailure'), currentSettings().canvasText);
      writeFileSync(join(dir, 'snapshot.json'), maskText(JSON.stringify(file)));
    } catch (e) {
      recordEvent({
        type: 'log',
        level: 'info',
        msg: `soft failure: no composite in diagnosis/soft-${n}: ${(e as Error).message.split('\n')[0]}`,
      });
    }
    return `diagnosis/soft-${n}`;
  } catch {
    return undefined;
  }
}

/**
 * The definitions of secret-looking fields a failure's files hide: none unless hideSecrets is on.
 * PlayBlocks' own, then those the profiles in force define (their secretFields lists).
 */
export function secretFieldsOf(ti?: TestInfo): SecretFieldDef[] | false {
  try {
    const hide = currentSettings(ti ? getTestScope(ti) : undefined).hideSecrets;
    if (!hide) return false;
    // One switched off by name (replaces with off) drops every definition of that name before it.
    const all: SecretFieldDef[] = [];
    for (const d of [...SECRET_FIELD_DEFAULTS, ...profileSections().secretFields])
      if (d.replaces && d.off) {
        for (let k = all.length - 1; k >= 0; k--) if (secretFieldKey(all[k]) === d.replaces) all.splice(k, 1);
      } else all.push(d);
    return all;
  } catch {
    return false;
  }
}

/**
 * The values in secret-looking fields of every frame, reported as secrets when a test fails, so
 * every file written about the failure masks them, Playwright's own error-context.md included.
 * Only with the setting hideSecrets on (off by default); which
 * fields count is defined in the profiles in force. Values explicitly marked secret are
 * masked anyway. Read-only; never throws.
 */
export async function maskFieldSecrets(page: Page | undefined, ti?: TestInfo): Promise<number> {
  if (!page || page.isClosed?.() || typeof page.frames !== 'function') return 0;
  const defs = secretFieldsOf(ti);
  if (!defs) return 0;
  // The fields are read in the page's own world: the level page after a hard failure. Refused, the
  // run log says the values could not be read, so they are not hidden.
  try {
    mayRun(
      "reading the page's secret-looking fields",
      'page',
      reachOf('hardFailure', ti && getTestScope(ti)),
    );
  } catch (e) {
    recordEvent({ type: 'log', level: 'warn', msg: `hideSecrets: ${(e as Error).message}` });
    return 0;
  }
  const { onSecretValue } = await import('../records/index.ts');
  // One expression with the rule's text and the definitions in it (in-page code cannot import).
  const expr = `(() => { const by = (${isSecretFieldBy.toString()}); const d = ${JSON.stringify(defs)};
    return Array.from(document.querySelectorAll('input, textarea')).filter((i) => by(i, d))
      .map((i) => i.value).filter((v) => v.length >= 3); })()`;
  let n = 0;
  for (const f of page.frames()) {
    const values = await f.evaluate<string[]>(expr).catch(() => [] as string[]);
    for (const v of values) {
      onSecretValue(v);
      n++;
    }
  }
  return n;
}
