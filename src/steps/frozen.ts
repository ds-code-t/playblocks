// The frozen page (Dan, 2026-12-03, locked): a copy of the page with its scripts, network and
// services stripped out and its looks kept. Fields keep what was typed (passwords masked), and
// live facts a query needs (hidden, focused) are saved as attributes, so the query language runs
// on it as on a live page. Images, fonts and style files are stored once each, by their content,
// in frozen/assets/ and shared by every frozen page, test and run; a page itself is compressed
// HTML. Things that don't freeze (canvas, video, frames) become pictures inside it.
//
// Each page action in a run freezes the page it acts on (the default "freeze page" hook; on by
// default). The pages are saved next to the tests, in frozen/<spec file>/, one per step, and kept
// in the run's record; a run that sees a page changed updates the file (the run keeps the old).
// checkPage(name, { closeness }) compares the page now with a frozen page by meaning.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';
import type { Page, TestInfo } from '@playwright/test';
import { PbError } from '../registry/index.ts';
import { fromFrozen, type SnapshotFile } from '../snapshot/index.ts';
import { maskText } from '../template/index.ts';
import { log, type LogOptions } from './outcome.ts';

/** Where frozen pages live: frozen/ in the project (PLAYBLOCKS_FROZEN_DIR changes it). */
export function frozenDir(cwd = process.cwd()): string {
  return join(cwd, process.env.PLAYBLOCKS_FROZEN_DIR ?? 'frozen');
}

/** Where shared assets live. */
export const assetsDir = (cwd = process.cwd()) => join(frozenDir(cwd), 'assets');

/** One control or piece of key text, in page order: what a page means, for comparisons. */
export interface PageItem {
  role: string;
  name: string;
}

export interface FrozenPage {
  /** The page's HTML; assets are pb-asset:<sha>.<ext> references. */
  html: string;
  title: string;
  url: string;
  /** What the page means: controls and key text, in order. */
  items: PageItem[];
  /** A hash of the page's structure, to see whether it changed. */
  hash: string;
  /**
   * The window's size when frozen (absent in pages frozen before 2026-12-05). Elements carry their
   * boxes then (`data-pb-box`, as a live capture writes them), so `frozenSnapshot` gives a frozen
   * page the human view: what was on screen, what needed a scroll, what lay under a cover.
   */
  viewport?: { width: number; height: number };
}

const EXT: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/gif': 'gif',
  'image/svg+xml': 'svg',
  'image/webp': 'webp',
  'image/x-icon': 'ico',
  'font/woff2': 'woff2',
  'font/woff': 'woff',
  'font/ttf': 'ttf',
  'font/otf': 'otf',
  'text/css': 'css',
};

/** Store bytes once, by their content; gives the asset's file name. */
export function storeAsset(bytes: Buffer, type: string, cwd = process.cwd()): string {
  const sha = createHash('sha256').update(bytes).digest('hex').slice(0, 24);
  const ext = EXT[type.split(';')[0].trim()] ?? 'bin';
  const name = `${sha}.${ext}`;
  const dir = assetsDir(cwd);
  const file = join(dir, name);
  if (!existsSync(file)) {
    mkdirSync(dir, { recursive: true });
    writeFileSync(file, bytes);
  }
  return name;
}

// Fetched assets, by URL, for this process: a page that repeats them costs nothing more.
const fetched = new Map<string, string | null>();

async function assetFor(page: Page, url: string, cwd: string): Promise<string | null> {
  if (fetched.has(url)) return fetched.get(url)!;
  let name: string | null = null;
  try {
    if (url.startsWith('data:')) {
      const m = /^data:([^;,]+)(;base64)?,(.*)$/s.exec(url);
      if (m)
        name = storeAsset(
          m[2] ? Buffer.from(m[3], 'base64') : Buffer.from(decodeURIComponent(m[3])),
          m[1],
          cwd,
        );
    } else if (/^https?:/.test(url)) {
      const r = await page.context().request.get(url, { timeout: 5000 });
      if (r.ok()) name = storeAsset(Buffer.from(await r.body()), r.headers()['content-type'] ?? '', cwd);
    }
  } catch {
    name = null;
  }
  fetched.set(url, name);
  return name;
}

/**
 * Freeze the page now. The copy is made inside the page (no scripts, no handlers, values and live
 * facts kept as attributes), then its assets are stored by content.
 */
export async function freezePage(page: Page, cwd = process.cwd()): Promise<FrozenPage> {
  // Pictures of what doesn't freeze: canvases, videos and frames, taken from outside through
  // handles, in the same order the copy meets them; nothing is written into the page (call 18).
  const shots: Record<string, string> = {};
  {
    let n = 0;
    for (const h of await page.$$('canvas, video, iframe, embed, object').catch(() => [])) {
      const shown = await h
        .evaluate((el) => {
          const r = el.getBoundingClientRect();
          return !!(r.width && r.height);
        })
        .catch(() => false);
      if (!shown) continue;
      const i = n++;
      const png = await h.screenshot({ timeout: 2000 }).catch(() => undefined);
      if (png) shots[String(i)] = storeAsset(png, 'image/png', cwd);
    }
  }
  const raw = await page.evaluate(() => {
    // Labels found from the labels' side: Chromium's element.labels walks the whole document the
    // first time it is read for each element, 20 s for 20,000 buttons (Grok's Casita retest, 2026-12-06).
    const labelsOf = (e: Element): HTMLLabelElement[] => {
      const r = e.getRootNode() as Document | ShadowRoot;
      const all =
        'getElementsByTagName' in r
          ? (r as Document).getElementsByTagName('label')
          : r.querySelectorAll('label');
      const out: HTMLLabelElement[] = [];
      for (const l of Array.from(all))
        if ((l as HTMLLabelElement).control === e) out.push(l as HTMLLabelElement);
      return out;
    };
    // The same order as the pictures taken above.
    const shotOf = new Map<Element, number>();
    {
      let n = 0;
      for (const el of Array.from(document.querySelectorAll('canvas, video, iframe, embed, object'))) {
        const r = el.getBoundingClientRect();
        if (r.width && r.height) shotOf.set(el, n++);
      }
    }
    const urls = new Set<string>();
    const abs = (u: string) => {
      try {
        return new URL(u, document.baseURI).href;
      } catch {
        return u;
      }
    };
    const cssUrls = (css: string, base: string) =>
      css.replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/g, (_m, _q, u: string) => {
        if (u.startsWith('#')) return `url(${u})`;
        let a = u;
        try {
          a = new URL(u, base).href;
        } catch {}
        urls.add(a);
        return `url("pb-url:${a}")`;
      });
    // Every style sheet the page uses, as text.
    const sheets: string[] = [];
    for (const s of Array.from(document.styleSheets)) {
      try {
        const base = s.href ?? document.baseURI;
        sheets.push(cssUrls(Array.from(s.cssRules, (r) => r.cssText).join('\n'), base));
      } catch {
        if (s.href) sheets.push(`@import url("${s.href}");`);
      }
    }
    const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const attr = (t: string) => t.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
    const VOID = new Set([
      'area',
      'base',
      'br',
      'col',
      'embed',
      'hr',
      'img',
      'input',
      'link',
      'meta',
      'source',
      'track',
      'wbr',
    ]);
    const SKIP = new Set(['script', 'noscript', 'template', 'style', 'link', 'base']);
    const focused = document.activeElement;
    const out: string[] = [];
    const r1 = (v: number) => Math.round(v * 10) / 10;
    const visible = (el: Element) => {
      const h = el as HTMLElement;
      if (!h.getClientRects || !h.getClientRects().length) return false;
      const st = getComputedStyle(h);
      return st.visibility !== 'hidden' && st.display !== 'none';
    };
    // Hit tests, as a live capture does for what one can act on: an element whose middle shows
    // another element is under it (a dialog, a band), so the frozen snapshot's human view sees the
    // cover too (composite deep test). The cover gets an id; the covered element points to it.
    const coverIds = new Map<Element, string>();
    const covered = new Map<Element, string>();
    const actable = Array.from(
      document.querySelectorAll(
        'a[href],button,input,select,textarea,summary,label,[role],[tabindex],[onclick]',
      ),
    ).slice(0, 3000);
    for (const el of actable) {
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      const x = r.left + r.width / 2;
      const y = r.top + r.height / 2;
      if (x < 0 || y < 0 || x >= window.innerWidth || y >= window.innerHeight) continue;
      const hit = document.elementFromPoint(x, y);
      if (!hit || hit === el || el.contains(hit) || hit.contains(el) || hit.closest('[data-pb-overlay]'))
        continue;
      let id = coverIds.get(hit);
      if (!id) {
        id = `fz${coverIds.size}`;
        coverIds.set(hit, id);
      }
      covered.set(el, id);
    }
    const walk = (node: Node) => {
      if (node.nodeType === Node.TEXT_NODE) {
        out.push(esc(node.textContent ?? ''));
        return;
      }
      if (node.nodeType !== Node.ELEMENT_NODE) return;
      const el = node as HTMLElement;
      const tag = el.tagName.toLowerCase();
      if (SKIP.has(tag)) return;
      // PlayBlocks' own overlay is never part of the page.
      if (el.hasAttribute('data-pb-overlay')) return;
      const shot = shotOf.get(el);
      if (shot !== undefined) {
        const r = el.getBoundingClientRect();
        out.push(
          `<img data-pb-was="${tag}" src="pb-shot:${shot}" width="${Math.round(r.width)}" height="${Math.round(r.height)}"${
            el.getAttribute('title') ? ` title="${attr(el.getAttribute('title')!)}"` : ''
          }${el.getAttribute('aria-label') ? ` aria-label="${attr(el.getAttribute('aria-label')!)}"` : ''}>`,
        );
        return;
      }
      const parts = [tag];
      for (const a of Array.from(el.attributes)) {
        const n = a.name.toLowerCase();
        if (
          n.startsWith('on') ||
          n === 'data-pb-shot' ||
          n === 'srcset' ||
          n === 'nonce' ||
          n === 'integrity'
        )
          continue;
        if (n === 'value' && (tag === 'input' || tag === 'textarea')) continue;
        if (n === 'checked' || n === 'selected') continue;
        let v = a.value;
        if (n === 'src' || n === 'poster' || (n === 'href' && tag !== 'a')) {
          v = abs(v);
          urls.add(v);
          v = `pb-url:${v}`;
        } else if (n === 'href') v = abs(v);
        else if (n === 'style') v = cssUrls(v, document.baseURI);
        parts.push(`${n}="${attr(v)}"`);
      }
      if (tag === 'img' && (el as HTMLImageElement).currentSrc) {
        const s = (el as HTMLImageElement).currentSrc;
        urls.add(s);
        const at = parts.findIndex((p) => p.startsWith('src='));
        if (at >= 0) parts[at] = `src="${attr(`pb-url:${s}`)}"`;
        else parts.push(`src="${attr(`pb-url:${s}`)}"`);
      }
      // What was typed or chosen, as attributes (a password is masked).
      if (tag === 'input') {
        const i = el as HTMLInputElement;
        if (i.type === 'checkbox' || i.type === 'radio') {
          if (i.checked) parts.push('checked');
        } else if (i.type !== 'file')
          parts.push(`value="${attr(i.type === 'password' && i.value ? '••••••' : i.value)}"`);
      }
      if (tag === 'option' && (el as HTMLOptionElement).selected) parts.push('selected');
      if (!visible(el) && tag !== 'option' && tag !== 'head' && !el.closest('head'))
        parts.push('data-pb-hidden');
      if (el === focused && el !== document.body) parts.push('data-pb-focused');
      // Where it sat in the window, as a live capture writes it (the snapshot's human view).
      {
        const r = el.getBoundingClientRect();
        // Not for what the browser lays out but does not paint (inside a closed <details>).
        const painted = (el as Element & { checkVisibility?: () => boolean }).checkVisibility?.() !== false;
        if (painted && (r.width > 0 || r.height > 0))
          parts.push(`data-pb-box="${r1(r.left)},${r1(r.top)},${r1(r.width)},${r1(r.height)}"`);
      }
      if (coverIds.has(el)) parts.push(`data-pb-id="${coverIds.get(el)}"`);
      if (covered.has(el)) parts.push(`data-pb-hit="0" data-pb-cover="${covered.get(el)}"`);
      out.push(`<${parts.join(' ')}>`);
      if (VOID.has(tag)) return;
      if (tag === 'textarea') out.push(esc((el as HTMLTextAreaElement).value));
      else {
        if (el.shadowRoot) {
          out.push('<template shadowrootmode="open">');
          for (const c of Array.from(el.shadowRoot.childNodes)) walk(c);
          out.push('</template>');
        }
        for (const c of Array.from(el.childNodes)) walk(c);
      }
      out.push(`</${tag}>`);
    };
    walk(document.body);
    // What the page means: controls and key text, in page order.
    const items: { role: string; name: string }[] = [];
    const ROLE: Record<string, string> = {
      button: 'button',
      a: 'link',
      select: 'combobox',
      textarea: 'textbox',
      h1: 'heading',
      h2: 'heading',
      h3: 'heading',
      h4: 'heading',
      label: 'label',
      legend: 'label',
      table: 'table',
      img: 'img',
    };
    for (const el of Array.from(document.body.querySelectorAll('*'))) {
      if (el.closest('[data-pb-overlay]') || !visible(el)) continue;
      const tag = el.tagName.toLowerCase();
      const input = el as HTMLInputElement;
      let role = el.getAttribute('role') ?? ROLE[tag];
      if (tag === 'input')
        role =
          input.type === 'checkbox'
            ? 'checkbox'
            : input.type === 'radio'
              ? 'radio'
              : input.type === 'submit' || input.type === 'button'
                ? 'button'
                : input.type === 'hidden'
                  ? ''
                  : 'textbox';
      if (!role) continue;
      const lab = labelsOf(el)[0]?.textContent;
      const name = (
        el.getAttribute('aria-label') ??
        lab ??
        el.getAttribute('placeholder') ??
        el.getAttribute('alt') ??
        el.getAttribute('title') ??
        (role === 'textbox' ? '' : (el as HTMLElement).innerText) ??
        ''
      )
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 80);
      items.push({ role, name });
    }
    return {
      body: out.join(''),
      head: `<meta charset="utf-8"><title>${esc(document.title)}</title>`,
      css: sheets.join('\n'),
      title: document.title,
      url: location.href,
      urls: [...urls],
      items,
      lang: document.documentElement.lang,
      viewport: { width: window.innerWidth, height: window.innerHeight },
      pageScroll: (() => {
        const se = document.scrollingElement ?? document.documentElement;
        return `${r1(window.scrollX)},${r1(window.scrollY)},${se.scrollWidth},${se.scrollHeight},${se.clientWidth},${se.clientHeight}`;
      })(),
    };
  });
  const names = new Map<string, string | null>();
  for (const u of raw.urls) names.set(u, await assetFor(page, u, cwd));
  const swap = (t: string) =>
    t
      .replace(/pb-url:([^"')\s]+)/g, (_m, u: string) => {
        const n = names.get(u) ?? names.get(u.replace(/&amp;/g, '&'));
        return n ? `pb-asset:${n}` : u;
      })
      .replace(/pb-shot:(\d+)/g, (_m, i: string) => (shots[i] ? `pb-asset:${shots[i]}` : ''));
  const css = swap(raw.css);
  const body = swap(raw.body);
  const html0 = `<!doctype html><html${raw.lang ? ` lang="${raw.lang}"` : ''} data-pb-frozen="${raw.url.replace(/"/g, '&quot;')}" data-pb-page-scroll="${raw.pageScroll}"><head>${raw.head}<style>${css}</style><style>[data-pb-hidden]:not(html):not(body){visibility:hidden!important}</style></head>${body}</html>`;
  // Values saved under secret keys (and secret sources) never reach a frozen page (Dan, 2026-12-03).
  const html = maskText(html0);
  const hash = createHash('sha1')
    .update(JSON.stringify(raw.items))
    // Boxes move with every pixel of layout: they are not what makes a page different.
    .update(
      body
        .replace(/ data-pb-(box|hit|cover)="[^"]*"/g, '')
        .replace(/ data-pb-id="fz\d+"/g, '')
        .replace(/\s+/g, ' '),
    )
    .digest('hex')
    .slice(0, 16);
  return { html, title: raw.title, url: raw.url, items: raw.items, hash, viewport: raw.viewport };
}

/** A frozen page as a snapshot (the "frozen snapshot"; see `fromFrozen`). */
export function frozenSnapshot(f: FrozenPage): SnapshotFile {
  return fromFrozen(f);
}

/** The frozen page's file, compressed. */
export function writeFrozen(file: string, f: FrozenPage): void {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, gzipSync(Buffer.from(JSON.stringify(f))));
}

export function readFrozen(file: string): FrozenPage {
  return JSON.parse(gunzipSync(readFileSync(file)).toString('utf8')) as FrozenPage;
}

/** The HTML with its assets as links a server (or the file system) can give: base/<name>. */
export function frozenHtml(f: FrozenPage, assetBase: string): string {
  return f.html.replace(/pb-asset:([\w.]+)/g, (_m, n: string) => `${assetBase}${n}`);
}

/** The HTML with every asset inlined as a data URL, to show on its own (the Workbench's picture mode). */
export function frozenHtmlInline(f: FrozenPage, cwd = process.cwd()): string {
  const types = Object.fromEntries(Object.entries(EXT).map(([t, e]) => [e, t]));
  return f.html.replace(/pb-asset:([\w.]+)/g, (_m, n: string) => {
    const file = join(assetsDir(cwd), n);
    if (!/^[\w]+\.\w+$/.test(n) || !existsSync(file)) return '';
    const type = types[n.split('.').pop() ?? ''] ?? 'application/octet-stream';
    return `data:${type};base64,${readFileSync(file).toString('base64')}`;
  });
}

// ---------- comparing by meaning ----------

const key = (i: PageItem) => `${i.role}|${i.name.toLowerCase()}`;

/**
 * How alike two pages are by meaning (0 to 1): the same controls with the same roles and names,
 * the same key text, in roughly the same order (twice the longest common run over both lengths).
 * Class names, ids and other attributes play no part.
 */
export function likeness(
  a: PageItem[],
  b: PageItem[],
): { score: number; missing: string[]; added: string[] } {
  const x = a.map(key);
  const y = b.map(key);
  if (!x.length && !y.length) return { score: 1, missing: [], added: [] };
  const dp: number[][] = Array.from({ length: x.length + 1 }, () => new Array<number>(y.length + 1).fill(0));
  for (let i = x.length - 1; i >= 0; i--)
    for (let j = y.length - 1; j >= 0; j--)
      dp[i][j] = x[i] === y[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const ys = new Set(y);
  const xs = new Set(x);
  // Shown as written on the page, not as compared.
  const shownAs = new Map<string, string>();
  for (const i of [...a, ...b])
    if (!shownAs.has(key(i))) shownAs.set(key(i), i.name ? `${i.role} "${i.name}"` : i.role);
  const show = (k: string) => shownAs.get(k) ?? k;
  return {
    score: (2 * dp[0][0]) / (x.length + y.length),
    missing: [...new Set(x.filter((k) => !ys.has(k)))].map(show),
    added: [...new Set(y.filter((k) => !xs.has(k)))].map(show),
  };
}

// ---------- the frozen page of each step, in a run ----------

const slug = (n: string) =>
  n
    .replace(/[^\w.-]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60);

/** Where a test's frozen pages live: frozen/<spec file>/<test>/. */
export function testFrozenDir(ti: TestInfo, cwd = process.cwd()): string {
  const spec = relative(cwd, ti.file)
    .replace(/\\/g, '/')
    .replace(/\.[cm]?[jt]s$/, '');
  return join(frozenDir(cwd), spec, slug(ti.titlePath.slice(1).join(' > ') || ti.title));
}

export interface StepIndex {
  /** The test's title and its describe path, so the Workbench can find it. */
  title?: string;
  path?: string[];
  steps: {
    n: number;
    sentence: string;
    phrase: string;
    target?: string;
    url?: string;
    file: string;
    hash: string;
  }[];
}

const counters = new WeakMap<TestInfo, number>();
const lastFreeze = new WeakMap<Page, { key: string; f: FrozenPage; slow: boolean }>();
/** A freeze slower than this (the step recipe's budget) is a slow page's. */
const FREEZE_SLOW_MS = 800;
/** The change key without the count of focus and input events: URL, content changes, scroll, size. */
const contentOf = (k: string) => {
  const [url, , scroll, size, m] = k.split('|');
  return `${url}|${scroll}|${size}|${m}`;
};

/** The page's change key without the phrase counter (a freeze is the same page across phrases). */
async function pageKey(page: Page): Promise<string | undefined> {
  const { changeKey } = await import('./capture.ts');
  const k = await changeKey(page);
  return k.includes('gone:') ? undefined : k.slice(k.indexOf('|') + 1);
}

/**
 * Freeze the page an action is about to act on, for picture mode. Saved next to the test (updated
 * when the page changed), and attached to the run's record.
 */
export async function freezeForStep(
  page: Page,
  ti: TestInfo,
  sentence: string,
  phrase: string,
  target: string | undefined,
  cwd = process.cwd(),
): Promise<void> {
  const n = (counters.get(ti) ?? 0) + 1;
  counters.set(ti, n);
  // Nothing changed on the page since its last freeze (same URL, scroll, size and no change seen
  // by the page's change counter): the last frozen copy is the page now, so it is reused instead of
  // reading every element again (Grok's Casita retest, 2026-12-06: on 20,000 rows each freeze cost
  // seconds before every click).
  // On a page where a freeze is slow (over the step budget), focus moving is not a reason to read
  // every element again: only a change to the page's content, URL, scroll or size is.
  const key = await pageKey(page);
  const last = lastFreeze.get(page);
  const unchanged =
    !!last && !!key && (last.slow ? contentOf(last.key) === contentOf(key) : last.key === key);
  let f: FrozenPage;
  if (unchanged && last) f = last.f;
  else {
    const t0 = Date.now();
    try {
      f = await freezePage(page, cwd);
    } catch {
      return;
    }
    if (key) lastFreeze.set(page, { key, f, slow: Date.now() - t0 > FREEZE_SLOW_MS });
  }
  const dir = testFrozenDir(ti, cwd);
  const idxFile = join(dir, 'index.json');
  let idx: StepIndex = { steps: [] };
  try {
    if (existsSync(idxFile)) idx = JSON.parse(readFileSync(idxFile, 'utf8')) as StepIndex;
  } catch {}
  const name = `${String(n).padStart(3, '0')}.page.gz`;
  const file = join(dir, name);
  const was = idx.steps.find((s) => s.n === n);
  const same = was && was.hash === f.hash && was.sentence === sentence && existsSync(file);
  if (!same) {
    writeFrozen(file, f);
    idx.steps = [
      ...idx.steps.filter((s) => s.n !== n),
      { n, sentence, phrase, ...(target ? { target } : {}), url: f.url, file: name, hash: f.hash },
    ].sort((a, b) => a.n - b.n);
    idx.title = ti.title;
    idx.path = ti.titlePath.slice(1);
    mkdirSync(dir, { recursive: true });
    writeFileSync(idxFile, `${JSON.stringify(idx, null, 1)}\n`);
  }
  // The run keeps its own copy, whatever the project's file says later.
  await ti
    .attach(`frozen: ${phrase}`, {
      body: gzipSync(Buffer.from(JSON.stringify(f))),
      contentType: 'application/gzip',
    })
    .catch(() => {});
}

// ---------- the check ----------

export interface CheckPageOptions extends Omit<LogOptions, 'type'> {
  /** How alike the page must be, by meaning (0 to 1; default 0.7). */
  closeness?: number;
}

/** Where a named check's frozen page lives: frozen/checks/<name>.page.gz. */
export function checkFile(name: string, cwd = process.cwd()): string {
  return join(frozenDir(cwd), 'checks', `${slug(name)}.page.gz`);
}

/**
 * Check the frozen page (Dan, 2026-12-03, locked): the page now must be at least `closeness` alike
 * by meaning to the frozen page saved under this name. The first run (or PLAYBLOCKS_FROZEN=update)
 * freezes it instead. With steps inside, the check wraps them: its "if it fails" decides what
 * happens to them. Never automatic: a check is written where it is wanted.
 */
export async function checkPage(
  name: string,
  optsOrFn?: CheckPageOptions | (() => Promise<unknown>),
  maybeFn?: () => Promise<unknown>,
): Promise<boolean> {
  const opts = typeof optsOrFn === 'function' ? {} : (optsOrFn ?? {});
  const fn = typeof optsOrFn === 'function' ? optsOrFn : maybeFn;
  const { closeness = 0.7, ...logOpts } = opts;
  if (!(closeness >= 0 && closeness <= 1))
    throw new PbError('E_INPUT', `closeness is between 0 and 1, got ${closeness}`, {
      possibleCause: 'closeness may be written in another form (a share between 0 and 1: { closeness: 0.7 })',
    });
  return log(
    `check the frozen page "${name}" (at least ${Math.round(closeness * 100)}% alike)`,
    async () => {
      const { pageInFocus } = await import('./run.ts');
      const page = pageInFocus();
      if (!page) throw new PbError('E_STATE', 'checking the frozen page needs a page');
      const file = checkFile(name);
      const now = await freezePage(page);
      if (process.env.PLAYBLOCKS_FROZEN === 'update' || !existsSync(file)) writeFrozen(file, now);
      else {
        const was = readFrozen(file);
        const l = likeness(was.items, now.items);
        if (l.score < closeness) {
          // The run keeps the page it saw, so the Run view can show it beside the saved one and
          // accept it as the new saved page.
          const { currentTestInfo } = await import('./run.ts');
          await currentTestInfo()
            ?.attach(`frozen check: ${name}`, {
              body: gzipSync(Buffer.from(JSON.stringify(now))),
              contentType: 'application/gzip',
            })
            .catch(() => {});
          throw new PbError(
            'E_ASSERT',
            `the page is ${Math.round(l.score * 100)}% alike to the frozen page "${name}" (needs ${Math.round(closeness * 100)}%)${
              l.missing.length ? `; missing: ${l.missing.slice(0, 8).join(', ')}` : ''
            }${l.added.length ? `; new: ${l.added.slice(0, 8).join(', ')}` : ''}`,
            {
              possibleCause:
                'this may be because the page changed since the frozen page was saved, intended or not (PLAYBLOCKS_FROZEN=update saves it again)',
            },
          );
        }
      }
      if (fn) await fn();
    },
    { ...logOpts, type: 'container' },
  );
}
