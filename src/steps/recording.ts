// The failure recording (Dan, 2026-12-03, locked at 21:24; Phase 57;
// docs/proposals/diagnosis-hooks-audit.md). While a test runs, a rolling recording keeps only its
// most recent stretch; when the test fails, that stretch is saved into its diagnosis. Off
// everywhere by default (setting `diagnosis`, or PLAYBLOCKS_DIAGNOSIS for a whole run).
//
//   light: slow frames, layout shifts and slow interactions (an in-page observer, Long Animation
//          Frames, Chrome 123+), and the accessibility view at the moment of failure.
//   full:  also the last seconds of the screen (Playwright's screencast frames) and Chrome's own
//          performance trace, kept by Chrome in a ring buffer (CDP Tracing, recordContinuously).
//
// Every part is passive: it starts lazily, switches itself off quietly when something is missing
// (another browser, an older Playwright, a remote browser without CDP), and never fails a test. A
// part that could not run is noted in the diagnosis with the reason.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import type { CDPSession, Locator, Page, TestInfo } from '@playwright/test';
import { durationMs, maskText } from '../template/index.ts';
import { currentSettings, type DiagnosisLevel, type DiagnosisSetting } from './settings.ts';

const RANK: Record<DiagnosisLevel, number> = { off: 0, light: 1, full: 2 };

/** The setting, read as one shape. */
export function diagnosisOf(v: DiagnosisLevel | DiagnosisSetting | undefined): {
  level: DiagnosisLevel;
  screen: boolean;
  window: number;
} {
  const d = typeof v === 'string' || v === undefined ? { level: v ?? 'off' } : v;
  const level = d.level ?? 'off';
  const w = d.window ?? '30 seconds';
  return {
    level,
    screen: d.screen ?? level === 'full',
    window: typeof w === 'number' ? w : durationMs(w),
  };
}

interface Frame {
  at: number;
  data: Buffer;
}

interface PageRec {
  observed?: boolean;
  frames: Frame[];
  screencast?: { [Symbol.asyncDispose]?: () => Promise<void> } | undefined;
}

interface Rec {
  level: DiagnosisLevel;
  screen: boolean;
  window: number;
  pages: Map<Page, PageRec>;
  trace?: { cdp: CDPSession; paused?: boolean };
  /** Parts that could not run, with why: shown in the diagnosis. */
  off: Map<string, string>;
  /** What was saved, for diagnosis.md. */
  summary?: string[];
  /** What listens to the element a failed phrase acted on (G18). */
  listeners?: Listening[];
}

const recs = new WeakMap<TestInfo, Rec>();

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
 * window, with where each handler is defined (G18). Chromium only; read at once, while the element
 * is still there, and written with the rest of the recording.
 */
export async function noteFailingElement(
  ti: TestInfo | undefined,
  page: Page | undefined,
  loc: Locator,
): Promise<void> {
  const rec = ti ? recs.get(ti) : undefined;
  if (!rec || rec.level === 'off' || !page || page.isClosed?.()) return;
  let cdp: CDPSession | undefined;
  try {
    cdp = await page.context().newCDPSession(page);
  } catch {
    rec.off.set('event listeners', 'Chromium only');
    return;
  }
  try {
    const urls = new Map<string, string>();
    cdp.on('Debugger.scriptParsed', (e: { scriptId: string; url: string }) => urls.set(e.scriptId, e.url));
    await cdp.send('Debugger.enable');
    await loc.first().evaluate((el) => el.setAttribute('data-pb-failing', ''), undefined, { timeout: 1000 });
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
          handler: (l.handler?.description ?? '').replace(/\s+/g, ' ').slice(0, 160),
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
    await loc
      .first()
      .evaluate((el) => el.removeAttribute('data-pb-failing'), undefined, { timeout: 1000 })
      .catch(() => {});
    rec.listeners = out;
  } catch (e) {
    rec.off.set('event listeners', (e as Error).message.split('\n')[0]);
  } finally {
    await cdp.detach().catch(() => {});
  }
}

/** In the page: a small ring of slow frames, layout shifts and slow interactions. */
const OBSERVER = `(() => {
  if (window.__pbPerf) return;
  const ring = [];
  const keep = (e) => { ring.push(e); if (ring.length > 200) ring.shift(); };
  Object.defineProperty(window, '__pbPerf', { value: ring, enumerable: false });
  const on = (type, fn, opts) => {
    try { new PerformanceObserver((l) => l.getEntries().forEach(fn)).observe({ type, buffered: true, ...(opts || {}) }); } catch {}
  };
  on('long-animation-frame', (e) => keep({
    kind: 'frame', at: Date.now() - (performance.now() - e.startTime), ms: Math.round(e.duration),
    blocking: Math.round(e.blockingDuration || 0),
    scripts: (e.scripts || []).slice(0, 3).map((s) => ({ src: s.sourceURL || s.name, fn: s.sourceFunctionName || '', ms: Math.round(s.duration), invoker: s.invoker || '' })),
  }));
  on('layout-shift', (e) => { if (e.hadRecentInput) return; keep({
    kind: 'shift', at: Date.now() - (performance.now() - e.startTime), value: Math.round(e.value * 1000) / 1000,
    sources: (e.sources || []).slice(0, 3).map((s) => (s.node && s.node.nodeType === 1 ? (s.node.tagName.toLowerCase() + (s.node.id ? '#' + s.node.id : '')) : '?')),
  }); });
  on('event', (e) => keep({
    kind: 'interaction', at: Date.now() - (performance.now() - e.startTime), ms: Math.round(e.duration), name: e.name,
    target: e.target && e.target.nodeType === 1 ? e.target.tagName.toLowerCase() + (e.target.id ? '#' + e.target.id : '') : '',
  }), { durationThreshold: 104 });
})()`;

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
 * at each step (so a block can raise the level for itself); safe to call again.
 */
export async function recordPage(ti: TestInfo | undefined, page: Page | undefined): Promise<void> {
  if (!ti || !page || typeof page.evaluate !== 'function' || page.isClosed?.()) return;
  const want = diagnosisOf(currentSettings().diagnosis);
  const had = recs.get(ti);
  if (!had && want.level === 'off') return;
  const rec: Rec = had ?? {
    level: 'off',
    screen: false,
    window: want.window,
    pages: new Map(),
    off: new Map(),
  };
  recs.set(ti, rec);
  if (RANK[want.level] > RANK[rec.level]) rec.level = want.level;
  rec.screen ||= want.screen;
  rec.window = Math.max(rec.window, want.window);
  if (rec.level === 'off') return;
  let pr = rec.pages.get(page);
  if (!pr) {
    pr = { frames: [] };
    rec.pages.set(page, pr);
  }
  // The observers run in the page: never with "never intrusive" (the screen and trace are read
  // from outside, so they stay).
  if (!pr.observed && currentSettings().intrusiveness?.never) {
    pr.observed = true;
    rec.off.set('slow frames', 'off: diagnosis is never intrusive here (intrusiveness.never)');
  }
  if (!pr.observed) {
    pr.observed = true;
    try {
      await page.addInitScript(OBSERVER);
      await page.evaluate(OBSERVER);
    } catch (e) {
      rec.off.set('slow frames', (e as Error).message.split('\n')[0]);
    }
  }
  if (rec.screen && !pr.screencast) await startScreen(rec, pr, page);
  if (rec.level === 'full' && !rec.trace) await startTrace(rec, page);
}

async function startScreen(rec: Rec, pr: PageRec, page: Page): Promise<void> {
  const sc = (page as Page & { screencast?: Page['screencast'] }).screencast;
  if (!sc || typeof sc.start !== 'function') {
    rec.off.set('screen recording', 'needs Playwright 1.59 or later');
    pr.screencast = {};
    return;
  }
  try {
    pr.screencast = await sc.start({
      size: { width: 800, height: 600 },
      quality: 50,
      fps: 5,
      onFrame: ({ data }) => {
        const now = Date.now();
        pr.frames.push({ at: now, data });
        while (pr.frames.length && pr.frames[0].at < now - rec.window) pr.frames.shift();
      },
    });
  } catch (e) {
    rec.off.set('screen recording', (e as Error).message.split('\n')[0]);
    pr.screencast = {};
  }
}

async function startTrace(rec: Rec, page: Page): Promise<void> {
  try {
    // Tracing is browser-wide, but it must start from the page's own session so the trace names
    // its frames (the DevTools trace engine needs them).
    const cdp = await page.context().newCDPSession(page);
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
    rec.trace = { cdp };
  } catch (e) {
    rec.trace = undefined;
    rec.off.set('performance trace', `${(e as Error).message.split('\n')[0]} (Chromium with CDP only)`);
    // Don't try again for this test.
    rec.trace = { cdp: undefined as unknown as CDPSession, paused: true };
  }
}

/** Another tool needs Chrome's tracing (a Lighthouse audit): the recorder steps aside, and says so. */
export async function pauseTrace(ti: TestInfo | undefined, why: string): Promise<void> {
  const rec = ti && recs.get(ti);
  if (!rec?.trace?.cdp || rec.trace.paused) return;
  await endTrace(rec.trace.cdp, false).catch(() => undefined);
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

/** Stop Chrome's trace; with keep, give back its text (JSON). */
async function endTrace(cdp: CDPSession, keep: boolean): Promise<string | undefined> {
  const done = new Promise<{ stream?: string }>((r) =>
    cdp.once('Tracing.tracingComplete' as never, r as never),
  );
  await cdp.send('Tracing.end');
  const { stream } = await done;
  if (!stream) return undefined;
  let text = '';
  try {
    if (keep)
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
  return keep ? text : undefined;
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
export function slowWork(entries: PerfEntry[], since: number): string[] {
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

/** The flip-book of the last seconds: a page that plays the saved frames. */
function flipBook(names: string[]): string {
  return `<!doctype html><meta charset="utf-8"><title>The last seconds before the failure</title>
<style>body{font:14px system-ui;margin:16px;background:#1d1f23;color:#eee}img{max-width:100%;border:1px solid #555}</style>
<p>The last ${names.length} frames before the failure. <button id="play">Play</button> <input id="at" type="range" min="0" max="${names.length - 1}" value="${names.length - 1}"> <span id="n"></span></p>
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

/**
 * When the test ends, while its pages are still open: if it failed, save the recording into the
 * test's diagnosis folder; either way stop recording. Never throws.
 */
export async function finishRecording(ti: TestInfo): Promise<void> {
  const rec = recs.get(ti);
  if (!rec) return;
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
      // The accessibility view at the moment of failure.
      try {
        const aria = maskText(await page.locator('body').ariaSnapshot({ timeout: 3000 }));
        const f = join(dir, `aria${tag}.yaml`);
        writeFileSync(f, aria);
        await attach(`diagnosis: accessibility${tag}`, f, 'text/yaml');
        lines.push(`- What the screen reader saw${tag ? ` (page ${n})` : ''}: \`diagnosis/aria${tag}.yaml\``);
      } catch (e) {
        rec.off.set('accessibility view', (e as Error).message.split('\n')[0]);
      }
      // Slow frames, layout shifts and slow interactions in the window.
      try {
        const entries = (await page.evaluate('window.__pbPerf ? [...window.__pbPerf] : []')) as PerfEntry[];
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
    // The screen: frames kept in memory, saved only on failure.
    const stop = pr.screencast?.[Symbol.asyncDispose];
    if (stop) await stop.call(pr.screencast).catch(() => undefined);
    if (failed && pr.frames.length) {
      const sdir = join(dir, `screen${tag}`);
      mkdirSync(sdir, { recursive: true });
      const names: string[] = [];
      for (const [i, fr] of pr.frames.entries()) {
        const name = `${String(i + 1).padStart(4, '0')}.jpg`;
        writeFileSync(join(sdir, name), fr.data);
        names.push(`screen${tag}/${name}`);
      }
      const f = join(dir, `screen${tag}.html`);
      writeFileSync(f, flipBook(names));
      await attach(`diagnosis: screen${tag}`, f, 'text/html');
      lines.push(`- The last ${pr.frames.length} frames of the screen: \`diagnosis/screen${tag}.html\``);
    }
    pr.frames = [];
  }
  // Chrome's performance trace: read only when the test failed, else just stopped.
  if (rec.trace?.cdp && !rec.trace.paused) {
    try {
      const text = await endTrace(rec.trace.cdp, failed);
      if (failed && text) {
        mkdirSync(dir, { recursive: true });
        const f = join(dir, 'perf-trace.json.gz');
        writeFileSync(f, gzipSync(maskText(text)));
        await attach('diagnosis: performance trace', f, 'application/gzip');
        lines.push(
          "- Chrome's performance trace of the last stretch: `diagnosis/perf-trace.json.gz` (open it in DevTools' Performance panel, or run `playblocks diagnose <record> --perf` for its findings)",
        );
      }
    } catch (e) {
      rec.off.set('performance trace', (e as Error).message.split('\n')[0]);
    }
    await rec.trace.cdp.detach().catch(() => undefined);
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
