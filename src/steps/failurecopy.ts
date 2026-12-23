// Explaining a failure from the page at that moment: as a step fails, the page is read
// (`readFailure`) and held in memory; when that failure is the test's, it is kept at the test's end
// (`keepFailureCopy`) as a frame of the run record (its tree and what a drawing of it needs, the one
// way a page is stored) and the composite snapshot read for it, with every node's level and the
// reason, in the test's diagnosis. So neither shows what `afterEach` did to the page since. For a
// failure outside every step, which nothing tells of as it happens, the page is read at the end. On
// by default (`timeline.failureDiagnosis`). Both come from one read from outside (principle 19)
// wherever DevTools can read the page; values in secret fields and masked values never leave. The
// Drawable copy of the frame (a view) is checked against the window's picture, and opened at other
// window sizes for an element that is not seen.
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
  drawFrame,
  type Evidence,
  evidence,
  evidenceLine,
  focusOf,
  query,
  pageWords,
  RECIPES,
  Snapshot,
  type SnapshotFile,
  styleFingerprint,
} from '../snapshot/index.ts';
import type { Reach } from '../registry/index.ts';
import {
  onCutSecrets,
  onHeldSecrets,
  onSecretValues,
  recordEvent,
  type When,
  whenNow,
} from '../records/index.ts';
import { getTestScope } from '../data/index.ts';
import { currentSettings, reachOf, timelineOf } from '../settings/index.ts';
import { maskStamp } from '../template/index.ts';
import { type AxTreeFile, readAxTree, writtenAxTree } from './axtree.ts';
import { checkCopy } from './copycheck.ts';
import { cutShown, heldSecrets, told } from './heldsecrets.ts';
import { keepFrame, keptFrame, maskedFile } from './frames.ts';
import { attachFile, holdPicture, type Shown } from './pictured.ts';
import { tabKey } from './session.ts';
import { later } from '../registry/index.ts';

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

/** What the page kept of a failure is called: the failing step's, or, where that was on none, another one. */
const AT_FAILURE = 'the page at the failure';
const ASIDE = 'a page the step was not on, at the failure';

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
): Promise<{ file: SnapshotFile; sheets: string[]; drawn: DrawnParts; shown: Shown }> {
  const read = await new BrowserDriver(page).read(RECIPES.failure, { reach, canvasText });
  const { sheets, drawn } = read;
  return {
    file: read.file(),
    sheets,
    drawn,
    shown: { boxes: read.shows, width: () => drawn.viewport.width },
  };
}

/** A page as it stood at a failure, read then and held until it is known whether the test failed there. */
export interface FailureRead {
  page: Page;
  when: When;
  file: SnapshotFile;
  /** What a drawing of it needs, or why there is none. */
  drawing: Awaited<ReturnType<typeof frameDrawing>> | Error;
  /** Which masks its pictures were painted over for (`maskStamp`), and where they show a text. */
  masked: number;
  shown: Shown;
  /** Its full accessibility tree, where the browser gives one. */
  ax?: AxTreeFile;
  /** The test carried on after it. */
  soft?: true;
  ms: number;
}

/**
 * Read a page as it stands at a failure: its composite, what a drawing of it needs and its
 * accessibility tree, within the level in force for that kind of failure (`scope`'s, else that of the
 * moment). What its secret-looking fields hold now is told, so that whatever is written of it masks
 * them. An error where the composite cannot be read; nothing where failures are not explained.
 */
export async function readFailure(
  ti: TestInfo,
  page: Page | undefined,
  kind: 'hardFailure' | 'softFailure',
  scope?: ReturnType<typeof getTestScope>,
  withAx = true,
): Promise<FailureRead | undefined> {
  if (!page || page.isClosed?.() || typeof page.evaluate !== 'function') return undefined;
  const set = currentSettings(scope);
  if (!diagnosisOn(timelineOf(set).failureDiagnosis)) return undefined;
  const t0 = performance.now();
  const when = whenNow();
  await maskFieldSecrets(page, ti).catch(() => 0);
  const masked = maskStamp();
  const { file, drawn, sheets, shown } = await compositeAt(page, reachOf(kind, scope), set.canvasText);
  const drawing = await frameDrawing(page, drawn, sheets).catch((e: Error) => e);
  // Read by DevTools from outside, for as long as the rest together.
  const ax = withAx ? await readAxTree(page).catch(() => undefined) : undefined;
  return {
    page,
    when,
    file,
    drawing,
    masked,
    shown,
    ...(ax ? { ax } : {}),
    ...(kind === 'softFailure' ? { soft: true } : {}),
    ms: Math.round(performance.now() - t0),
  };
}

/** The page at a failure as a frame of the run record: kept, its id `told` once it is written. */
function keepFailureFrame(
  ti: TestInfo,
  { page, file, drawing, masked, when }: FailureRead,
  name: string,
  { told, aside }: { told?: (id: string) => void; aside?: string } = {},
): void {
  if (drawing instanceof Error) throw drawing;
  // Of the page as it was read: its file has no more than the beginning of a long value.
  const words = () => pageWords(new Snapshot(file));
  const note = { name, tab: tabKey(ti, page), ...(aside ? { aside } : {}) };
  keepFrame(ti, { file: () => file, drawn: drawing, words, masked }, note, { when, told });
}

/**
 * At the end of a failed test: the frame and the composite of the page its failure was on, as it was
 * read then (`held`), else as it is now. Where the failing step was on no page, `aside` says why and when,
 * and all that is kept says that the page is another one. Never throws.
 */
export async function keepFailureCopy(
  ti: TestInfo,
  page: Page | undefined,
  { held, aside }: { held?: FailureRead; aside?: { why: string; when: When } } = {},
): Promise<void> {
  if (ti.status === ti.expectedStatus || (!held && (!page || page.isClosed?.()))) return;
  if (!diagnosisOn(timelineOf(currentSettings(getTestScope(ti))).failureDiagnosis)) return;
  const name = aside ? ASIDE : AT_FAILURE;
  const out: string[] = aside
    ? [`- The step was on no page (${aside.why}): what follows is of another page the test had open`]
    : [];
  const kept = { evidence: [] as Evidence[], files: [] as string[] };
  found.set(ti, kept);
  const dir = ti.outputPath('diagnosis');
  mkdirSync(dir, { recursive: true });
  // The level of the test that failed (this runs after its body, outside its scope).
  try {
    const read = held ?? (await readFailure(ti, page, 'hardFailure', getTestScope(ti)));
    if (!read) return;
    // Read at the test's end, a page is kept with the step it is told for.
    const at = aside ? { ...read, when: aside.when } : read;
    const ax = at.ax && writtenAxTree(at.ax);
    if (ax) {
      cutShown.set(at.page, ax.words);
      onCutSecrets(ax.words);
      const f = join(dir, 'ax.json');
      writeFileSync(f, ax.text);
      kept.files.push('diagnosis/ax.json');
      out.push(
        `- The full accessibility tree (${ax.nodes} nodes, roles and names, from DevTools${ax.cut ? `; ${ax.cut} more cut` : ''}): \`diagnosis/ax.json\``,
      );
    }
    // Masked before anything is taken from it: a name made of a part of a masked value says that part.
    const file = maskedFile(at.file);
    const snap = new Snapshot(file);
    // The page as a frame of the run record, and its Drawable copy checked against the window.
    let drawn: string | undefined;
    const picture = /^data:image\/png;base64,(.+)$/s.exec(file.screenshot ?? '');
    const png = picture && Buffer.from(picture[1], 'base64');
    try {
      if (at.drawing instanceof Error) throw at.drawing;
      const { assets } = at.drawing;
      drawn = drawFrame(keptFrame(at.file, at.drawing, at.masked), (n) => assets.get(n));
      const line = out.push('- No frame of the page: it could not be written') - 1;
      keepFailureFrame(ti, at, name, {
        aside: aside?.why,
        told: (id) => {
          out[line] =
            `- The page at the failure, kept as frame ${id} of the run record (its tree, style sheets and pictures; no scripts): \`playblocks frames.page --launch <launch> --frame ${id}\` draws it`;
        },
      });
      const check = png
        ? await checkCopy(at.page.context().browser(), drawn, {
            png,
            viewport: file.viewport,
            scroll: file.frame?.scroll,
          }).catch(() => undefined)
        : undefined;
      if (check && !check.reliable)
        out.push(
          `- Its drawing differs from what was on screen in ${Math.round(check.differs * 100)}% of the window: its positions and pictures are not reliable (the composite's are)`,
        );
    } catch (e) {
      out.push(`- No frame of the page: ${(e as Error).message.split('\n')[0]}`);
    }
    const f = join(dir, 'snapshot.json');
    writeFileSync(f, JSON.stringify(file));
    if (png)
      holdPicture(ti, {
        ...at,
        picture: () => png,
        put: (now) =>
          writeFileSync(
            f,
            JSON.stringify({ ...file, screenshot: `data:image/png;base64,${now.toString('base64')}` }),
          ),
      });
    kept.files.push('diagnosis/snapshot.json');
    attachFile(ti, 'diagnosis: composite', f, 'application/json');
    out.push(
      '- The composite at the failure, every element with its level and why: `diagnosis/snapshot.json` (`playblocks snapshot evidence diagnosis/snapshot.json <ref>` for one element)',
    );
    // Its picture, one of the run's pictures.
    if (png) {
      const { attachPicture } = await later(() => import('./run.ts'));
      await attachPicture(`failed: ${name}`, png, at, { ti, when: at.when }).catch(() => undefined);
    }
    out.push(
      '- Its picture with every element to click, at the failure: the flip book of this run (`playblocks dashboard`, the run, "at the failure"; or Runs in the Workbench)',
    );
    // The elements the failure names: their evidence in one line each.
    // The page's style fingerprint: the colours of its common controls.
    recordEvent({ type: 'style', ...styleFingerprint(snap.nodes) });
    const msg = ti.errors.map((e) => e.message ?? '').join('\n');
    const named = [...new Set(msg.match(/\b(?:[fw]\d+)?n\d+\b/g) ?? [])].filter((r) => snap.byRef.has(r));
    // The failing step's own element, when the message names no node: its description, looked up
    // in the composite (full mode: hidden ones too).
    const own = aside ? undefined : failedTarget.get(ti);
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
        writeFileSync(join(dir, 'focus.json'), JSON.stringify(fo));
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
        const browser = at.page.context().browser() ?? undefined;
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

/** The page a test was stopped on, where a check had failed softly before: a frame of the run record too. */
export async function keepStoppedAt(ti: TestInfo, read: FailureRead): Promise<void> {
  keepFailureFrame(ti, read, 'the page the test was stopped on');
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
 * what was read of it, for a test with no harder failure. Never throws.
 */
export async function keepSoftCopy(ti: TestInfo, page: Page | undefined): Promise<FailureRead | undefined> {
  const n = (softCount.get(ti) ?? 0) + 1;
  softCount.set(ti, n);
  if (n > 5) return undefined;
  try {
    // The first is the one a test with no harder failure failed by: its files hold the tree too.
    const at = await readFailure(ti, page, 'softFailure', undefined, n === 1);
    if (!at) return undefined;
    const when = whenNow();
    keepFailureFrame(ti, at, `the page at soft failure ${n}`, {
      told: (id) =>
        recordEvent(
          {
            type: 'log',
            level: 'info',
            msg: `soft failure: the page at that moment is kept as frame ${id} of the run record`,
          },
          when,
        ),
    });
    return at;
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
 * What the page's secret fields hold as a test fails, wherever they came from. The record's own copy of
 * the runner's page of the failure leaves it out, whatever a setting says; with hideSecrets on it is a
 * secret from here on, so Playwright's own error-context.md says none of it either.
 */
export async function maskFieldSecrets(page: Page | undefined, ti?: TestInfo): Promise<void> {
  if (!page || page.isClosed?.() || typeof page.frames !== 'function') return;
  const held = told((await heldSecrets(page)) ?? []);
  onHeldSecrets(held);
  if (currentSettings(ti ? getTestScope(ti) : undefined).hideSecrets) onSecretValues(held);
}
