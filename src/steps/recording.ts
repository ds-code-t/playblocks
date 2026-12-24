// The failure recording. While a test runs, a rolling recording keeps only its most recent stretch;
// when the test fails, that stretch is saved into its diagnosis. Its level is `timeline.diagnosis`:
// off at the density light, full at onFailure and dense (PLAYBLOCKS_TIMELINE for a whole run).
//
//   light: slow frames, layout shifts and slow interactions (the change feed's observer, Long
//          Animation Frames, Chrome 123+), the bell's small pictures of the window (taken when the
//          page changed while a step acted or waited), and the accessibility view at the moment of
//          failure.
//   full:  also Chrome's own performance trace, kept by Chrome in a ring buffer (CDP Tracing,
//          recordContinuously).
//   screen: the last seconds of the screen at full size, at most five pictures a second: at dense,
//          or when a block asks (`diagnosis: { level: 'full', screen: true }`).
//
// Every part is passive: it starts lazily, switches itself off quietly when something is missing
// (another browser, a remote browser without CDP), and never fails a test. A
// part that could not run is noted in the diagnosis with the reason.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import type { CDPSession, ElementHandle, Locator, Page, TestInfo } from '@playwright/test';
import { currentTestInfo } from '../data/index.ts';
import { durationMs } from '../lexicon/index.ts';
import {
  askedOnce,
  maskJson,
  maskText,
  pageSays,
  secretTyped,
  withoutBeginnings,
  withoutValue,
  withoutWords,
} from '../template/index.ts';
import { feedOf } from '../watch/index.ts';
import {
  currentSettings,
  type DiagnosisLevel,
  type DiagnosisSetting,
  onBlockProfile,
  reachOf,
  timelineOf,
} from '../settings/index.ts';
import { openSession } from '../own/index.ts';
import { later, mayRun, toldShort } from '../registry/index.ts';
import { sourceLevel } from '../snapshot/index.ts';
import { outside } from '../driver-browser/index.ts';
import { onSmallPicture, stopBells } from './bell.ts';
import { cutShown, heldSecrets, told } from './heldsecrets.ts';
import { keptSmall, mayShowMasked } from './maskshot.ts';
import { besideMoment, holdPicture, inFile, type Painted } from './pictured.ts';

const RANK: Record<DiagnosisLevel, number> = { off: 0, light: 1, full: 2 };

/** The setting, read as one shape. */
function diagnosisOf(v: DiagnosisLevel | DiagnosisSetting | undefined): {
  level: DiagnosisLevel;
  screen: boolean;
  window: number;
} {
  const d = typeof v === 'string' || v === undefined ? { level: v ?? 'off' } : v;
  const level = d.level ?? 'off';
  const w = d.window ?? '30 seconds';
  return {
    level,
    screen: d.screen ?? false,
    window: durationMs(w),
  };
}

interface Frame {
  at: number;
  /** A PNG or a JPEG; empty while it is painted, and when it could not be. */
  data: Buffer;
  /** What tells, at the test's end, whether it shows what is a secret then. */
  beside: Painted;
}

interface PageRec {
  observed?: boolean;
  /** The bell's small pictures (PNG) in the window. */
  small: Frame[];
  /** The screen's pictures at full size in the window, when asked for. */
  frames: Frame[];
  /** The pictures still being painted over. */
  painting: Set<Promise<void>>;
  /** Stops the screen's pictures; set once they were asked for, working or not. */
  screen?: () => Promise<void>;
}

interface Rec {
  /** The level the test's own blocks set, and the highest a step's block raised it to. */
  own: { level: DiagnosisLevel; screen: boolean };
  raised: { level: DiagnosisLevel; screen: boolean };
  /** In force: the higher of the two. */
  level: DiagnosisLevel;
  screen: boolean;
  window: number;
  pages: Map<Page, PageRec>;
  trace?: { cdp: CDPSession; page: Page; paused?: boolean };
  /** Parts that could not run, with why: shown in the diagnosis. */
  off: Map<string, string>;
  /** What was saved, for diagnosis.md. */
  summary?: string[];
  /** What listens to the element a failed phrase acted on. */
  listeners?: Listening[];
}

const recs = new WeakMap<TestInfo, Rec>();
/** The tests whose recording is saved or stopped: what they left for their end is not recorded. */
const over = new WeakSet<TestInfo>();

/** One element (or the window) and what listens on it. */
interface Listening {
  element: string;
  listeners: {
    type: string;
    capture: boolean;
    passive: boolean;
    once: boolean;
    handler: string;
    at?: string;
  }[];
}

/**
 * The element a failed phrase was acting on: the event listeners on it, its ancestors and the
 * window, with where each handler is defined. Chromium only; read at once, while the element
 * is still there, and written with the rest of the recording.
 */
export async function noteFailingElement(
  ti: TestInfo | undefined,
  page: Page | undefined,
  loc: Locator,
): Promise<void> {
  const rec = ti ? recs.get(ti) : undefined;
  if (!rec || rec.level === 'off' || !page || page.isClosed?.()) return;
  const cdp = await outside(page);
  if (!cdp) {
    rec.off.set('event listeners', 'Chromium only');
    return;
  }
  const urls = new Map<string, string>();
  const parsed = (e: { scriptId: string; url: string }) => urls.set(e.scriptId, e.url);
  let held: ElementHandle<Element> | undefined;
  try {
    cdp.on('Debugger.scriptParsed', parsed);
    await cdp.send('Debugger.enable');
    // The element as a handle (found in Playwright's isolated world); the mark is made in the page's own.
    held = (await loc.first().elementHandle({ timeout: 1000 })) as ElementHandle<Element>;
    await held.evaluate((el) => el.setAttribute('data-pb-failing', ''));
    const name =
      'function(){return this===window?"window":this.nodeType===9?"document":this.tagName.toLowerCase()+(this.id?"#"+this.id:"")+(typeof this.className==="string"&&this.className?"."+this.className.trim().split(/\\s+/).slice(0,2).join("."):"")}';
    const out: Listening[] = [];
    const read = async (objectId: string) => {
      let { listeners } = (await cdp!.send('DOMDebugger.getEventListeners', { objectId })) as {
        listeners: {
          type: string;
          useCapture: boolean;
          passive: boolean;
          once: boolean;
          scriptId: string;
          lineNumber: number;
          columnNumber: number;
          handler?: { description?: string };
        }[];
      };
      // PlayBlocks' and Playwright's own listeners are not the page's.
      listeners = listeners.filter((l) => !l.type.startsWith('__playwright'));
      if (!listeners.length) return;
      const who = (await cdp!.send('Runtime.callFunctionOn', {
        objectId,
        functionDeclaration: name,
        returnByValue: true,
      })) as { result: { value: string } };
      out.push({
        element: who.result.value,
        listeners: listeners.map((l) => ({
          type: l.type,
          capture: l.useCapture,
          passive: l.passive,
          once: l.once,
          handler: toldShort((l.handler?.description ?? '').replace(/\s+/g, ' '), 160),
          ...(urls.get(l.scriptId)
            ? { at: `${urls.get(l.scriptId)}:${l.lineNumber + 1}:${l.columnNumber + 1}` }
            : {}),
        })),
      });
    };
    let { result } = (await cdp.send('Runtime.evaluate', {
      expression: 'document.querySelector("[data-pb-failing]")',
      objectGroup: 'pb',
    })) as { result: { objectId?: string } };
    for (let depth = 0; result.objectId && depth < 30; depth++) {
      await read(result.objectId);
      ({ result } = (await cdp.send('Runtime.callFunctionOn', {
        objectId: result.objectId,
        functionDeclaration: 'function(){return this.parentNode}',
        objectGroup: 'pb',
      })) as { result: { objectId?: string } });
    }
    const win = (await cdp.send('Runtime.evaluate', { expression: 'window', objectGroup: 'pb' })) as {
      result: { objectId?: string };
    };
    if (win.result.objectId) await read(win.result.objectId);
    await held.evaluate((el) => el.removeAttribute('data-pb-failing')).catch(() => {});
    await held.dispose().catch(() => {});
    rec.listeners = out;
  } catch (e) {
    rec.off.set('event listeners', (e as Error).message.split('\n')[0]);
  } finally {
    // The page's kept session is left as it was found: no debugger, no objects held.
    cdp.off('Debugger.scriptParsed', parsed);
    await cdp.send('Runtime.releaseObjectGroup', { objectGroup: 'pb' }).catch(() => {});
    await cdp.send('Debugger.disable').catch(() => {});
  }
}

/** Chrome's own performance categories (as the Performance panel records), plus its filmstrip in full. */
const CATEGORIES = [
  'devtools.timeline',
  'v8.execute',
  'disabled-by-default-devtools.timeline',
  'disabled-by-default-devtools.timeline.frame',
  'disabled-by-default-devtools.timeline.stack',
  'toplevel',
  'blink.console',
  'blink.user_timing',
  'latencyInfo',
  'loading',
];

/**
 * A page the test uses: start what the setting in force asks for. Called when a page is watched and
 * at each step (so a block can raise the level for itself); safe to call again. The first call, as
 * the test's page starts, gives the test's own level, which its own block may set again
 * (`onBlockProfile`); a step's call may only raise it, for the rest of the test.
 */
export async function recordPage(ti: TestInfo | undefined, page: Page | undefined): Promise<void> {
  if (!ti || over.has(ti) || !page || typeof page.evaluate !== 'function' || page.isClosed?.()) return;
  const want = diagnosisOf(timelineOf(currentSettings()).diagnosis);
  let rec = recs.get(ti);
  if (!rec) {
    rec = {
      own: want,
      raised: { level: 'off', screen: false },
      level: 'off',
      screen: false,
      window: want.window,
      pages: new Map(),
      off: new Map(),
    };
    recs.set(ti, rec);
  } else {
    // What is no more than the test's own is no raise: it goes when the test's own does.
    const { own, raised } = rec;
    if (RANK[want.level] > Math.max(RANK[own.level], RANK[raised.level])) raised.level = want.level;
    raised.screen ||= want.screen && !own.screen;
    rec.window = Math.max(rec.window, want.window);
  }
  if (!rec.pages.has(page)) rec.pages.set(page, { small: [], frames: [], painting: new Set() });
  await follow(ti, rec);
}

/** Start or stop the parts as the level in force now asks: the test's own, or a step's above it. */
async function follow(ti: TestInfo, rec: Rec): Promise<void> {
  const { own, raised } = rec;
  rec.level = RANK[raised.level] > RANK[own.level] ? raised.level : own.level;
  rec.screen = own.screen || raised.screen;
  if (rec.level === 'off' || !rec.screen)
    for (const pr of rec.pages.values()) {
      const stop = pr.screen;
      pr.screen = undefined;
      await stop?.();
    }
  if (rec.level !== 'full' && rec.trace?.cdp && !rec.trace.paused) {
    await dropTrace(rec.trace.cdp);
    rec.trace = undefined;
  }
  if (rec.level === 'off') return;
  for (const [page, pr] of rec.pages) {
    if (page.isClosed?.()) continue;
    // The slow frames come from the change feed's observer, an isolated script, kept while the
    // steps run: it needs the level isolated there (the screen and trace are read from outside, so
    // they stay). Refused, it is noted, never failing the test.
    if (!pr.observed) {
      pr.observed = true;
      try {
        mayRun('the slow frames of the failure recording', sourceLevel('feed-observer'), reachOf('steps'));
        await feedOf(page).keep('perf');
      } catch (e) {
        rec.off.set('slow frames', (e as Error).message.split('\n')[0]);
      }
    }
    if (rec.screen && !pr.screen) await startScreen(ti, rec, pr, page);
    if (rec.level === 'full' && !rec.trace) await startTrace(rec, page);
  }
}

// The test's own block sets the timeline again (`profile` in its body): its level is the test's
// own from then on, lower or higher; what a step raised stays.
onBlockProfile((scope) => {
  if (scope.kind !== 'test') return;
  const ti = currentTestInfo();
  const rec = ti && recs.get(ti);
  if (!rec) return;
  try {
    const want = diagnosisOf(timelineOf(currentSettings()).diagnosis);
    rec.own = want;
    rec.window = want.window;
  } catch {
    return;
  }
  void follow(ti, rec).catch(() => undefined);
});

/** Keep a picture in a ring, dropping what is older than the window. */
function keepIn(ring: Frame[], frame: Frame, window: number): void {
  ring.push(frame);
  while (ring.length && ring[0].at < frame.at - window) ring.shift();
}

// The bell's small pictures go into the ring of the test's page.
onSmallPicture((ti, page, p) => {
  const rec = recs.get(ti);
  const pr = rec && rec.level !== 'off' ? rec.pages.get(page) : undefined;
  if (!pr || !rec) return;
  const frame: Frame = { at: p.at, data: Buffer.alloc(0), beside: besideMoment(ti, page) };
  keepIn(pr.small, frame, rec.window);
  painted(pr, frame, () => keptSmall(page, p));
});

/** Fill a kept frame with its picture, a masked value painted over in it; the test's end waits for it. */
function painted(pr: PageRec, frame: Frame, take: () => Promise<Buffer>): Promise<void> {
  const work: Promise<void> = take()
    .then((data) => {
      frame.data = data;
    })
    .catch(() => undefined)
    .finally(() => pr.painting.delete(work));
  pr.painting.add(work);
  return work;
}

async function startScreen(ti: TestInfo, rec: Rec, pr: PageRec, page: Page): Promise<void> {
  pr.screen = async () => {};
  try {
    const { screenPictures, shot } = await later(() => import('../driver-browser/index.ts'));
    // Once a masked value may show, the window is pictured anew at each of Chrome's, painted over:
    // where the value stood in a picture sent a moment ago is not known, and a JPEG is not painted
    // here. One at a time, and once more when the screen changed meanwhile.
    let taking = false;
    let changed = false;
    const take = async () => {
      if (taking) {
        changed = true;
        return;
      }
      taking = true;
      do {
        changed = false;
        // While a secret is typed the screen shows how it begins.
        if (secretTyped()) continue;
        const frame: Frame = { at: Date.now(), data: Buffer.alloc(0), beside: besideMoment(ti, page) };
        keepIn(pr.frames, frame, rec.window);
        await painted(pr, frame, () => shot(page, { scale: 'css', timeout: 3000 }));
      } while (changed && !page.isClosed());
      taking = false;
    };
    // Chrome sends at most five a second (each acknowledged late), the newest each time.
    pr.screen = await screenPictures(page, ({ jpeg, at }) => {
      if (mayShowMasked()) void take();
      else keepIn(pr.frames, { at, data: jpeg, beside: besideMoment(ti, page) }, rec.window);
    });
  } catch (e) {
    rec.off.set('screen recording', (e as Error).message.split('\n')[0]);
  }
}

/**
 * A passing test's trace, left running: its page closes with the test's browser context, which ends
 * it in a few milliseconds, where ending it here makes Chrome write the whole ring out first (a
 * tenth of a second or more) for nobody. Ended here only when its page is still open as the next
 * trace starts.
 */
let loose: { cdp: CDPSession; page: Page } | undefined;

function letLoose(cdp: CDPSession, page: Page): void {
  loose = { cdp, page };
  page.once('close', () => {
    if (loose?.page === page) loose = undefined;
  });
}

async function startTrace(rec: Rec, page: Page): Promise<void> {
  if (loose && !loose.page.isClosed()) await dropTrace(loose.cdp);
  loose = undefined;
  try {
    // Tracing is browser-wide, but it must start from the page's own session so the trace names
    // its frames (the DevTools trace engine needs them): a session of its own, which the page
    // keeps until it closes.
    const cdp = await openSession(page);
    await cdp.send('Tracing.start', {
      traceConfig: {
        recordMode: 'recordContinuously',
        traceBufferSizeInKb: 32_000,
        includedCategories: rec.screen
          ? [...CATEGORIES, 'disabled-by-default-devtools.screenshot']
          : CATEGORIES,
        excludedCategories: ['*'],
      },
      transferMode: 'ReturnAsStream',
    } as never);
    rec.trace = { cdp, page };
  } catch (e) {
    rec.off.set('performance trace', `${(e as Error).message.split('\n')[0]} (Chromium with CDP only)`);
    // Don't try again for this test.
    rec.trace = { cdp: undefined as unknown as CDPSession, page, paused: true };
  }
}

/** Another tool needs Chrome's tracing (a Lighthouse audit): the recorder steps aside, and says so. */
export async function pauseTrace(ti: TestInfo | undefined, why: string): Promise<void> {
  const rec = ti && recs.get(ti);
  if (!rec?.trace?.cdp || rec.trace.paused) return;
  await dropTrace(rec.trace.cdp);
  rec.trace.paused = true;
  rec.off.set('performance trace (part)', `paused while ${why}`);
}

/** Start again after a pause (a new ring: what came before the pause is gone). */
export async function resumeTrace(ti: TestInfo | undefined, page: Page | undefined): Promise<void> {
  const rec = ti && recs.get(ti);
  if (!rec?.trace?.paused || !rec.trace.cdp || !page) return;
  rec.trace = undefined;
  await startTrace(rec, page);
}

/** Stop Chrome's trace and let its text go. */
async function dropTrace(cdp: CDPSession): Promise<void> {
  const done = new Promise((r) => cdp.once('Tracing.tracingComplete' as never, r as never));
  try {
    await cdp.send('Tracing.end');
    const { stream } = (await done) as { stream?: string };
    if (stream) await cdp.send('IO.close', { handle: stream });
  } catch {}
}

/**
 * A performance trace of a page, as it is written to a file: known secrets masked. Chrome writes every
 * address the page asked for, at each key of a secret too, each header of the answer and each mark a script
 * makes: one that says a secret in its own way tells it, and one that tells how it begins keeps the place it
 * goes to, and no more.
 */
export function keptTrace(page: Page, trace: string): string {
  const feed = feedOf(page);
  const kept = askedOnce((said) => {
    pageSays(() => said);
    return withoutBeginnings(said, (t) => feed.tells(t));
  });
  return maskJson(
    trace
      .replace(/\b[a-z][\w+.-]*:\/\/(?:[^"\\\s]|\\.)+/gi, kept)
      .replace(
        /("(?:value|name)":")((?:[^"\\]|\\.)*)(?=")/g,
        (_all, key: string, said: string) => key + kept(said),
      ),
  );
}

/** Stop Chrome's trace and give back its text (JSON). */
async function endTrace(cdp: CDPSession): Promise<string | undefined> {
  const done = new Promise<{ stream?: string }>((r) =>
    cdp.once('Tracing.tracingComplete' as never, r as never),
  );
  await cdp.send('Tracing.end');
  const { stream } = await done;
  if (!stream) return undefined;
  let text = '';
  try {
    for (;;) {
      const r = (await cdp.send('IO.read', { handle: stream, size: 1 << 20 })) as {
        data: string;
        base64Encoded?: boolean;
        eof: boolean;
      };
      text += r.base64Encoded ? Buffer.from(r.data, 'base64').toString('utf8') : r.data;
      if (r.eof) break;
    }
  } finally {
    await cdp.send('IO.close', { handle: stream }).catch(() => undefined);
  }
  return text;
}

interface PerfEntry {
  kind: 'frame' | 'shift' | 'interaction';
  at: number;
  ms?: number;
  blocking?: number;
  value?: number;
  name?: string;
  target?: string;
  sources?: string[];
  scripts?: { src: string; fn: string; ms: number; invoker: string }[];
}

/** A few lines on slow work in the window: the slowest frames with their scripts, shifts, slow interactions. */
function slowWork(entries: PerfEntry[], since: number): string[] {
  const recent = entries.filter((e) => e.at >= since);
  const out: string[] = [];
  const frames = recent.filter((e) => e.kind === 'frame').sort((a, b) => (b.ms ?? 0) - (a.ms ?? 0));
  for (const f of frames.slice(0, 5)) {
    const s = f.scripts?.[0];
    out.push(
      `- slow frame ${f.ms} ms (blocking ${f.blocking ?? 0} ms)${
        s
          ? `: ${s.fn ? `${s.fn} in ` : ''}${s.src || 'inline script'}${s.invoker ? ` (${s.invoker})` : ''}, ${s.ms} ms`
          : ''
      }`,
    );
  }
  const shifts = recent.filter((e) => e.kind === 'shift');
  if (shifts.length) {
    const total = Math.round(shifts.reduce((n, e) => n + (e.value ?? 0), 0) * 1000) / 1000;
    const big = [...shifts].sort((a, b) => (b.value ?? 0) - (a.value ?? 0))[0];
    out.push(
      `- layout shifts: ${shifts.length}, total ${total}; the largest ${big.value}${big.sources?.length ? ` moved ${big.sources.join(', ')}` : ''}`,
    );
  }
  for (const i of recent
    .filter((e) => e.kind === 'interaction')
    .sort((a, b) => (b.ms ?? 0) - (a.ms ?? 0))
    .slice(0, 3))
    out.push(`- slow ${i.name} on ${i.target || 'the page'}: ${i.ms} ms to the next paint`);
  return out;
}

/** The flip-book of the last seconds: a page that plays the saved pictures. */
function flipBook(names: string[], what: string): string {
  return `<!doctype html><meta charset="utf-8"><title>The last seconds before the failure</title>
<style>body{font:14px system-ui;margin:16px;background:#1d1f23;color:#eee}img{max-width:100%;min-width:640px;border:1px solid #555;image-rendering:auto}</style>
<p>The last ${names.length} ${what} before the failure. <button id="play">Play</button> <input id="at" type="range" min="0" max="${names.length - 1}" value="${names.length - 1}"> <span id="n"></span></p>
<img id="frame" alt="">
<script>
const names = ${JSON.stringify(names)};
const img = document.getElementById('frame'), at = document.getElementById('at'), n = document.getElementById('n');
const show = (i) => { img.src = names[i]; at.value = i; n.textContent = (i + 1) + ' / ' + names.length; };
at.oninput = () => show(+at.value);
document.getElementById('play').onclick = () => { let i = 0; const t = setInterval(() => { show(i++); if (i >= names.length) clearInterval(t); }, 200); };
show(names.length - 1);
</script>`;
}

/** Write a ring of pictures into the diagnosis folder with a flip-book; its file, or nothing. */
function writeRing(ti: TestInfo, dir: string, name: string, kept: Frame[], what: string): string | undefined {
  const ring = kept.filter((f) => f.data.length);
  if (!ring.length) return undefined;
  const sdir = join(dir, name);
  mkdirSync(sdir, { recursive: true });
  const names: string[] = [];
  for (const [i, fr] of ring.entries()) {
    const file = `${String(i + 1).padStart(4, '0')}.${fr.data[0] === 0x89 ? 'png' : 'jpg'}`;
    writeFileSync(join(sdir, file), fr.data);
    names.push(`${name}/${file}`);
    holdPicture(ti, { ...fr.beside, ...inFile(join(sdir, file)) });
  }
  const f = join(dir, `${name}.html`);
  writeFileSync(f, flipBook(names, what));
  return f;
}

/**
 * When the test ends, while its pages are still open: if it failed, save the recording into the
 * test's diagnosis folder; either way stop recording. Asked again, only the bells of the steps since
 * are stopped. Never throws.
 */
export async function finishRecording(ti: TestInfo): Promise<void> {
  // The bells stop first: nothing reads the pages any more while the recording is saved.
  await stopBells(ti);
  if (over.has(ti)) return;
  over.add(ti);
  const rec = recs.get(ti);
  if (!rec) return;
  if (rec.level === 'off') {
    recs.delete(ti);
    return;
  }
  const failed = ti.status !== ti.expectedStatus;
  const dir = ti.outputPath('diagnosis');
  const lines: string[] = [];
  const attach = async (name: string, file: string, contentType: string) => {
    await ti.attach(name, { path: file, contentType }).catch(() => undefined);
  };
  const since = Date.now() - rec.window;
  let n = 0;
  for (const [page, pr] of rec.pages) {
    n++;
    const tag = rec.pages.size > 1 ? `-${n}` : '';
    if (failed && !page.isClosed?.()) {
      mkdirSync(dir, { recursive: true });
      // The accessibility view at the moment of failure, with no secret field's value: Playwright's
      // view shows what a password field holds, so each such value is taken out by what the page
      // read from outside holds for it.
      try {
        const secrets = await heldSecrets(page);
        if (!secrets) throw new Error("the page's secret fields could not be read, so it is not written");
        let aria = maskText(await page.locator('body').ariaSnapshot({ timeout: 3000 }));
        aria = withoutWords(aria, cutShown.get(page) ?? []);
        for (const v of told(secrets)) aria = withoutValue(aria, v);
        const f = join(dir, `aria${tag}.yaml`);
        writeFileSync(f, aria);
        await attach(`diagnosis: accessibility${tag}`, f, 'text/yaml');
        lines.push(`- What the screen reader saw${tag ? ` (page ${n})` : ''}: \`diagnosis/aria${tag}.yaml\``);
      } catch (e) {
        rec.off.set('accessibility view', (e as Error).message.split('\n')[0]);
      }
      // Slow frames, layout shifts and slow interactions in the window.
      try {
        const entries = (await feedOf(page).perf()) as PerfEntry[];
        const slow = slowWork(entries, since);
        const f = join(dir, `slow-work${tag}.json`);
        writeFileSync(
          f,
          JSON.stringify(
            entries.filter((e) => e.at >= since),
            null,
            1,
          ),
        );
        await attach(`diagnosis: slow work${tag}`, f, 'application/json');
        if (slow.length)
          lines.push(`### Slow work near the failure${tag ? ` (page ${n})` : ''}`, '', ...slow, '');
        else
          lines.push(
            `- No slow frames, layout shifts or slow interactions in the last ${Math.round(rec.window / 1000)} s.`,
          );
      } catch {}
    }
    // The pictures: kept in memory, saved only on failure.
    await pr.screen?.();
    if (failed) {
      await Promise.all(pr.painting);
      const small = writeRing(
        ti,
        dir,
        `pictures${tag}`,
        pr.small,
        'small pictures of the window, taken as it changed',
      );
      if (small) {
        await attach(`diagnosis: small pictures${tag}`, small, 'text/html');
        lines.push(
          `- The last ${pr.small.length} small pictures of the window, taken as it changed while the steps acted or waited: \`diagnosis/pictures${tag}.html\``,
        );
      }
      const screen = writeRing(ti, dir, `screen${tag}`, pr.frames, 'pictures of the screen');
      if (screen) {
        await attach(`diagnosis: screen${tag}`, screen, 'text/html');
        lines.push(`- The last ${pr.frames.length} pictures of the screen: \`diagnosis/screen${tag}.html\``);
      }
    }
    pr.small = [];
    pr.frames = [];
  }
  // Chrome's performance trace: read only when the test failed, else left to end with its page.
  if (rec.trace?.cdp && !rec.trace.paused && !failed) letLoose(rec.trace.cdp, rec.trace.page);
  else if (rec.trace?.cdp && !rec.trace.paused) {
    try {
      const text = await endTrace(rec.trace.cdp);
      if (text) {
        mkdirSync(dir, { recursive: true });
        const f = join(dir, 'perf-trace.json.gz');
        writeFileSync(f, gzipSync(keptTrace(rec.trace.page, text)));
        await attach('diagnosis: performance trace', f, 'application/gzip');
        lines.push(
          "- Chrome's performance trace of the last stretch: `diagnosis/perf-trace.json.gz` (open it in DevTools' Performance panel, or run `playblocks records open <record> --perf` for its findings)",
        );
      }
    } catch (e) {
      rec.off.set('performance trace', (e as Error).message.split('\n')[0]);
    }
  }
  if (failed && rec.listeners) {
    mkdirSync(dir, { recursive: true });
    const f = join(dir, 'listeners.json');
    writeFileSync(f, JSON.stringify(rec.listeners, null, 1));
    await attach('diagnosis: event listeners', f, 'application/json');
    const types = [...new Set(rec.listeners.flatMap((x) => x.listeners.map((l) => l.type)))];
    lines.push(
      `- What listens to the element the failed phrase acted on (and its ancestors): ${types.slice(0, 12).join(', ') || 'nothing'} in \`diagnosis/listeners.json\``,
    );
  }
  if (failed) {
    for (const [part, why] of rec.off) lines.push(`- Not recorded: ${part} (${why})`);
    rec.summary = lines;
  }
  rec.pages.clear();
  rec.trace = undefined;
}

/** The lines the recording adds to diagnosis.md (empty when nothing was recorded). */
export function recordingLines(ti: TestInfo): string[] {
  const rec = recs.get(ti);
  recs.delete(ti);
  if (!rec?.summary?.length) return [];
  return ['', `## Failure recording (${rec.level})`, '', ...rec.summary];
}
