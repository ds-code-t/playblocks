// Explaining a failure from the page at that moment: when a test fails, while its page is still
// open, PlayBlocks keeps the page as a frame of the run record (its tree and what a drawing of it
// needs, the one way a page is stored) and the composite snapshot read for it, with every node's
// level and the reason, in the test's diagnosis. On by default (`timeline.failureDiagnosis`). Both
// come from one read from outside (principle 19) wherever DevTools can read the page; values in
// secret fields and masked values never leave. The Drawable copy of the frame (a view) is checked
// against the window's picture, and opened at other window sizes for an element that is not seen.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Page, TestInfo } from '@playwright/test';
import {
  BrowserDriver,
  type DrawnParts,
  frameDrawing,
  otherSizes,
  sizesLine,
} from '../driver-browser/index.ts';
import {
  isSecretFieldBy,
  SECRET_FIELD_DEFAULTS,
  type SecretFieldDef,
  secretFieldKey,
} from '../driver/index.ts';
import { profileSections } from './profiles.ts';
import {
  drawFrame,
  type Evidence,
  evidence,
  evidenceLine,
  focusOf,
  frameOf,
  query,
  RECIPES,
  Snapshot,
  type SnapshotFile,
  styleFingerprint,
} from '../snapshot/index.ts';
import { mayRun, type Reach } from '../registry/index.ts';
import { onCutSecrets, recordEvent } from '../records/index.ts';
import { maskDrawn, maskText } from '../template/index.ts';
import { getTestScope } from '../data/index.ts';
import { currentSettings, reachOf, timelineOf } from '../settings/index.ts';
import { fullAxTree, maskAxPieces } from './axtree.ts';
import { checkCopy } from './copycheck.ts';
import { cutShown, heldSecrets } from './heldsecrets.ts';
import { keepFrame, maskedFile } from './frames.ts';

const lines = new WeakMap<TestInfo, string[]>();
const failedTarget = new WeakMap<TestInfo, string>();

/** The element description of the phrase that failed (for the diagnosis to look it up). */
export function noteFailedTarget(ti: TestInfo | undefined, description: string): void {
  if (ti) failedTarget.set(ti, description);
}
const found = new WeakMap<TestInfo, { evidence: Evidence[]; files: string[] }>();

/** The evidence the diagnosis found for the elements a failure names, and where it was kept. */
export function failureEvidence(ti: TestInfo): { evidence: Evidence[]; files: string[] } {
  return found.get(ti) ?? { evidence: [], files: [] };
}

/** The name of the picture of the page at a test's failure. */
const FAILED_PICTURE = 'failed: the page at the failure';

/** Whether a failure is explained (timeline.failureDiagnosis). */
function diagnosisOn(v: unknown): boolean {
  return v !== 'off';
}

/**
 * The composite of the page at a failure, and the style sheets the same read found (for the
 * frame's drawing), within the level in force for that moment's diagnosis: read from outside, and
 * in the page only where that level reaches page (a browser without DevTools, print emulation, a
 * DOMSnapshot that failed); below it there is none, and the error says why.
 */
export async function compositeAt(
  page: Page,
  reach: Reach,
  canvasText = false,
): Promise<{ file: SnapshotFile; sheets: string[]; drawn: DrawnParts }> {
  const read = await new BrowserDriver(page).read(RECIPES.failure, { reach, canvasText });
  return { file: read.file(), sheets: read.sheets, drawn: read.drawn };
}

/** The page at a failure as a frame of the run record: kept, and given back to be drawn. */
async function keepFailureFrame(
  ti: TestInfo,
  page: Page,
  at: { file: SnapshotFile; sheets: string[]; drawn: DrawnParts },
  name: string,
): Promise<{ id: string; frame: SnapshotFile; assets: Map<string, Buffer> }> {
  const t0 = performance.now();
  const { drawing, assets } = await frameDrawing(page, at.drawn, at.sheets);
  const frame = frameOf(maskedFile(at.file), drawing);
  const id = await keepFrame(ti, { frame, assets, ms: Math.round(performance.now() - t0) }, { name });
  return { id, frame, assets };
}

/** At the end of a failed test, while the page is open: its frame and its composite. Never throws. */
export async function keepFailureCopy(ti: TestInfo, page: Page | undefined): Promise<void> {
  if (ti.status === ti.expectedStatus || !page || page.isClosed?.()) return;
  if (!diagnosisOn(timelineOf(currentSettings(getTestScope(ti))).failureDiagnosis)) return;
  const out: string[] = [];
  const kept = { evidence: [] as Evidence[], files: [] as string[] };
  found.set(ti, kept);
  const dir = ti.outputPath('diagnosis');
  mkdirSync(dir, { recursive: true });
  // The full accessibility tree, read by DevTools from outside.
  try {
    const ax = await fullAxTree(page);
    if (ax) {
      const words = maskAxPieces(ax);
      cutShown.set(page, words);
      onCutSecrets(words);
      const f = join(dir, 'ax.json');
      writeFileSync(f, maskDrawn(JSON.stringify(ax)));
      kept.files.push('diagnosis/ax.json');
      out.push(
        `- The full accessibility tree (${ax.nodes.length} nodes, roles and names, from DevTools${ax.cut ? `; ${ax.cut} more cut` : ''}): \`diagnosis/ax.json\``,
      );
    }
  } catch {}
  // The level of the test that failed (this runs after its body, outside its scope).
  try {
    const at = await compositeAt(
      page,
      reachOf('hardFailure', getTestScope(ti)),
      currentSettings(getTestScope(ti)).canvasText,
    );
    // Masked before anything is taken from it: a name made of a part of a masked value says that part.
    const file = maskedFile(at.file);
    // The page as a frame of the run record, and its Drawable copy checked against the window.
    let drawn: string | undefined;
    try {
      const fr = await keepFailureFrame(ti, page, at, 'the page at the failure');
      drawn = drawFrame(fr.frame, (n) => fr.assets.get(n));
      out.push(
        `- The page at the failure, kept as frame ${fr.id} of the run record (its tree, style sheets and pictures; no scripts): \`playblocks frames.page --launch <launch> --frame ${fr.id}\` draws it`,
      );
      const check = await checkCopy(page, drawn).catch(() => undefined);
      if (check && !check.reliable)
        out.push(
          `- Its drawing differs from what was on screen in ${Math.round(check.differs * 100)}% of the window: its positions and pictures are not reliable (the composite's are)`,
        );
    } catch (e) {
      out.push(`- No frame of the page: ${(e as Error).message.split('\n')[0]}`);
    }
    const f = join(dir, 'snapshot.json');
    writeFileSync(f, maskText(JSON.stringify(file)));
    kept.files.push('diagnosis/snapshot.json');
    await ti
      .attach('diagnosis: composite', { path: f, contentType: 'application/json' })
      .catch(() => undefined);
    out.push(
      '- The composite at the failure, every element with its level and why: `diagnosis/snapshot.json` (`playblocks snapshot evidence diagnosis/snapshot.json <ref>` for one element)',
    );
    // Its picture, one of the run's pictures.
    const picture = /^data:image\/png;base64,(.+)$/s.exec(file.screenshot ?? '');
    if (picture) {
      const { attachPicture } = await import('./run.ts');
      await attachPicture(FAILED_PICTURE, Buffer.from(picture[1], 'base64'), ti).catch(() => undefined);
    }
    out.push(
      '- Its picture with every element to click, at the failure: the flip book of this run (`playblocks dashboard`, the run, "at the failure"; or Runs in the Workbench)',
    );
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
      // Other sizes, on the page's drawing: is it seen in a wider or narrower window? One element,
      // a short budget; the live page is not touched. Only when the page's styles change with the
      // window's width (a cheap look at the drawing).
      if (
        !sized &&
        ev.level !== 'visible' &&
        drawn &&
        ev.name &&
        /@media[^{]*\b(?:min|max)-width|\bwidth\s*[<>]/.test(drawn)
      ) {
        sized = true;
        const browser = page.context().browser() ?? undefined;
        const q = `role=${ev.role}[name="${ev.name.replace(/"/g, '')}"]`;
        const views = await Promise.race([
          otherSizes(drawn, q, { browser }).then((x) => x.views),
          new Promise<undefined>((done) => setTimeout(() => done(undefined), 2500)),
        ]).catch(() => undefined);
        if (views) out.push(`  - at other sizes, on its drawing: ${sizesLine(views)}`);
      }
    }
  } catch (e) {
    out.push(`- No composite at the failure: ${(e as Error).message.split('\n')[0]}`);
  }
  lines.set(ti, out);
}

/** The lines the page at the failure adds to diagnosis.md. */
export function failureCopyLines(ti: TestInfo): string[] {
  const l = lines.get(ti);
  return l?.length ? ['', '### The page at the failure', '', ...l, ''] : [];
}

const softCount = new WeakMap<TestInfo, number>();

/**
 * A soft failure (the test carries on): any digging happens on the page as it was at that moment,
 * never live. The page is kept as a frame of the run record, within the level in force after a soft
 * failure; where the page cannot be read at that level the run log says why there is none. Gives
 * the frame's id. Never throws.
 */
export async function keepSoftCopy(
  ti: TestInfo | undefined,
  page: Page | undefined,
): Promise<string | undefined> {
  if (!ti || !page || page.isClosed?.() || typeof page.evaluate !== 'function') return undefined;
  if (!diagnosisOn(timelineOf(currentSettings()).failureDiagnosis)) return undefined;
  const n = (softCount.get(ti) ?? 0) + 1;
  softCount.set(ti, n);
  if (n > 5) return undefined;
  try {
    const at = await compositeAt(page, reachOf('softFailure'), currentSettings().canvasText);
    return (await keepFailureFrame(ti, page, at, `the page at soft failure ${n}`)).id;
  } catch (e) {
    recordEvent({
      type: 'log',
      level: 'info',
      msg: `soft failure: no frame of the page: ${(e as Error).message.split('\n')[0]}`,
    });
    return undefined;
  }
}

/**
 * The definitions of secret-looking fields a failure's files hide: none unless hideSecrets is on.
 * PlayBlocks' own, then those the profiles in force define (their secretFields lists).
 */
function secretFieldsOf(ti?: TestInfo): SecretFieldDef[] | false {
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
  const { onHeldSecrets, onSecretValue } = await import('../records/index.ts');
  // What a password, card or one-time-code field holds is never recorded, whatever the setting says:
  // the record's own copy of the runner's page of the failure leaves it out.
  onHeldSecrets((await heldSecrets(page)) ?? []);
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
