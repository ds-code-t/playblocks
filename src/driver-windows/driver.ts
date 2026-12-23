// Windows UI Automation driver behind the shared driver interface.
import {
  buttonGesture,
  type Driver,
  type Gesture,
  gestureKind,
  type MousePath,
  type OverlayItem,
  resolveKeys,
  type WaitCondition,
} from '../driver/index.ts';
import { later, masked, PbError, valueShort } from '../registry/index.ts';
import {
  graftHost,
  graftPage,
  holdRead,
  type RevealAction,
  showsNow,
  Snapshot,
  type SnapshotFile,
} from '../snapshot/index.ts';
import type { OverlayShape, UiaBackend, WindowInfo, WindowTarget } from './backend.ts';
import { type ConvertResult, RuntimeRefs, type UiaNode, uiaToMarkup } from './uia.ts';

/**
 * How many page targets an app's DevTools port lists: 0 when it does not answer within the time,
 * or answers with none (a program with no web content). Read-only: /json/list.
 */
export async function graftPageCount(port: number, timeoutMs = 1000): Promise<number> {
  try {
    const r = await fetch(`http://127.0.0.1:${port}/json/list`, { signal: AbortSignal.timeout(timeoutMs) });
    if (!r.ok) return 0;
    const list = (await r.json()) as { type?: string }[];
    return list.filter((t) => t.type === 'page').length;
  } catch {
    return 0;
  }
}

/** Soon after attaching, a tree smaller than this has the program's main window read again. */
const REROOT_WITHIN_MS = 15_000;
const SMALL_TREE = 12;
export const REPLACED_NOTE = "the window was replaced: reading the program's main window again";
const AWARENESS: Record<number, 'unaware' | 'system' | 'per-monitor'> = {
  0: 'unaware',
  1: 'system',
  2: 'per-monitor',
};

function countNodes(n: UiaNode): number {
  let c = 1;
  for (const k of n.children ?? []) c += countNodes(k);
  return c;
}

/**
 * The frame's scale and screen from the window's facts: device pixels per
 * box unit is the window's DPI over 96 for an unaware helper (its boxes are scaled), the DPI over the
 * system DPI for a system-aware one, and 1 for a per-monitor aware one (its boxes are real pixels).
 */
export function scaleFacts(info: WindowInfo | undefined): {
  scale?: number;
  screen?: { x: number; y: number; w: number; h: number };
} {
  if (!info) return {};
  const base = info.aware === 2 ? info.dpi : info.aware === 1 ? (info.systemDpi ?? 96) : 96;
  const scale = Math.round((info.dpi / base) * 1000) / 1000;
  const s = info.screen;
  return { scale, ...(s ? { screen: { x: s[0], y: s[1], w: s[2], h: s[3] } } : {}) };
}

export class WindowsDriver implements Driver {
  readonly kind = 'desktop' as const;
  readonly backend: UiaBackend;
  readonly target: WindowTarget;
  root = '';
  pid = 0;
  #last?: ConvertResult;
  /** The refs of this window's snapshots, kept from one to the next (`RuntimeRefs`). */
  #ids: RuntimeRefs;
  #tree?: UiaNode;
  timeout = 10_000;

  constructor(backend: UiaBackend, target: WindowTarget) {
    this.backend = backend;
    this.target = target;
    this.#ids = new RuntimeRefs({ live: backend.liveIds === true });
  }

  /** Where the driver's own notes go (the run log, set by the step layer). */
  onNote?: (msg: string) => void;
  #attachedAt = 0;

  /** How the window was found when the app was opened, and how long it took. */
  opened?: { found?: string; ms?: number };
  /** The window was already open before the app was started: the session did not launch it. */
  preexisting = false;

  /**
   * The embedded web graft: the DevTools port an Electron or WebView2 app PlayBlocks
   * launched listens on (127.0.0.1 only). Its pages replace the accessibility tree's view of them.
   */
  graft?: { port: number };
  #cdp?: { browser: import('@playwright/test').Browser };
  #graftSince?: number;
  /** Where PlayBlocks last put the mouse (screen pixels), for mouse paths. */
  #mouse?: { x: number; y: number };
  /** Grafted pages by prefix (w0, w1, ...): their browser drivers act on their refs. */
  #pages = new Map<string, import('../driver-browser/index.ts').BrowserDriver>();

  /** The app's pages through its DevTools port, connected once; nothing when it does not answer. */
  async #webPages(): Promise<import('@playwright/test').Page[]> {
    if (!this.graft) return [];
    if (!this.#cdp?.browser.isConnected()) {
      // A quick knock first: an app with no web content never opens the port, and asking it again
      // on every snapshot would only cost time. After 20 s without an answer it is not asked again.
      const answered = await fetch(`http://127.0.0.1:${this.graft.port}/json/version`, {
        signal: AbortSignal.timeout(500),
      })
        .then((r) => r.ok)
        .catch(() => false);
      if (!answered) {
        this.#graftSince ??= Date.now();
        if (Date.now() - this.#graftSince > 20_000) this.graft = undefined;
        return [];
      }
      const { chromium } = await later(() => import('@playwright/test'));
      const browser = await chromium.connectOverCDP(`http://127.0.0.1:${this.graft.port}`, { timeout: 3000 });
      this.#cdp = { browser };
    }
    const pages = this.#cdp.browser.contexts().flatMap((c) => c.pages());
    const shown: import('@playwright/test').Page[] = [];
    for (const p of pages)
      if (await p.evaluate(() => document.visibilityState === 'visible').catch(() => false)) shown.push(p);
    return shown;
  }

  /**
   * Wait (up to `ms`) until the app's DevTools port answers with a visible page whose document has
   * loaded, so a snapshot taken now has the grafted web nodes. Used before a failure's capture: an
   * Electron window shows its frame before its web content.
   * True when there is web content to graft; false at once for an app with no graft port.
   */
  async settleGraft(ms = 5000): Promise<boolean> {
    if (!this.graft) return false;
    // A quick look first (every launched app gets a graft port, and Notepad has no web page, so a
    // failing step would wait the whole 5 s). No answer within about a second, or an answer with no
    // page: nothing to wait for.
    if ((await graftPageCount(this.graft.port)) === 0) return false;
    const end = Date.now() + ms;
    this.#graftSince = undefined;
    for (;;) {
      const pages = await this.#webPages().catch(() => []);
      const ready = await Promise.all(
        pages.map((p) => p.evaluate(() => document.readyState === 'complete').catch(() => false)),
      );
      if (ready.some(Boolean)) return true;
      if (Date.now() + 250 > end || !this.graft) return false;
      await new Promise((r) => setTimeout(r, 250));
    }
  }

  /** Graft the app's visible pages into the snapshot, each at the node that shows it. */
  async #graft(file: SnapshotFile, tree: UiaNode, c: ConvertResult): Promise<SnapshotFile> {
    let pages: import('@playwright/test').Page[];
    try {
      pages = await this.#webPages();
    } catch (e) {
      file.sources = [
        ...(file.sources ?? []),
        {
          name: 'cdp',
          ms: 0,
          nodes: 0,
          note: `port ${this.graft?.port} not reachable: ${(e as Error).message.split('\n')[0]}`,
        },
      ];
      return file;
    }
    if (!pages.length) return file;
    const { BrowserDriver } = await later(() => import('../driver-browser/index.ts'));
    const [ox, oy] = tree.rect ?? [0, 0];
    const byRid = new Map<string, UiaNode>();
    const walk = (n: UiaNode) => {
      byRid.set(n.runtimeId, n);
      for (const k of n.children ?? []) walk(k);
    };
    walk(tree);
    const nodes = [...c.refs].map(([ref, rid]) => {
      const n = byRid.get(rid);
      const r = c.rects.get(ref);
      return {
        ref,
        type: n?.type ?? '',
        rect: r && ([r[0] - ox, r[1] - oy, r[2], r[3]] as [number, number, number, number]),
      };
    });
    this.#pages.clear();
    let out = file;
    for (const [k, page] of pages.entries()) {
      const prefix = `w${k}`;
      const d = new BrowserDriver(page);
      const pf = await d.snapshot();
      const dpr = (await page.evaluate(() => window.devicePixelRatio).catch(() => 1)) || 1;
      const host = graftHost(nodes, pf.viewport, dpr);
      // No node the size of the page: the page fills the bottom of the window (the app's own
      // controls, if any, above it).
      const rw = tree.rect?.[2] ?? pf.viewport.width * dpr;
      const rh = tree.rect?.[3] ?? pf.viewport.height * dpr;
      const at = host
        ? { host: host.ref, x: host.rect[0], y: host.rect[1], scale: host.rect[2] / pf.viewport.width }
        : {
            x: Math.max(0, (rw - pf.viewport.width * dpr) / 2),
            y: Math.max(0, rh - pf.viewport.height * dpr),
            scale: dpr,
          };
      out = graftPage(out, pf, prefix, at);
      this.#pages.set(prefix, d);
    }
    return out;
  }

  /** A grafted ref (w0n12): the page's driver and its own ref. */
  #webRef(
    ref: string,
  ): { driver: import('../driver-browser/index.ts').BrowserDriver; ref: string } | undefined {
    const m = /^(w\d+)(.+)$/.exec(ref);
    const driver = m && this.#pages.get(m[1]);
    return driver ? { driver, ref: m![2] } : undefined;
  }

  async attach(): Promise<this> {
    const r = (await this.backend.attach(this.target)) as {
      pid: number;
      root: string;
      found?: string;
      ms?: number;
      preexisting?: boolean;
    };
    this.root = r.root;
    this.pid = r.pid;
    this.preexisting = r.preexisting === true;
    this.#attachedAt = Date.now();
    if (r.found || r.ms !== undefined) this.opened = { found: r.found, ms: r.ms };
    return this;
  }

  async snapshot(): Promise<SnapshotFile> {
    if (!this.root) await this.attach();
    let treeAt = Date.now();
    let tree = await this.backend.tree(this.root);
    let replaced = false;
    // A program can replace its first window at once (a fresh Notepad keeps a tree of only its tab
    // strip). Soon after attaching, a tree that small has the program's main window read again; when it
    // is another window, that one is used from now on.
    if (
      this.backend.mainWindow &&
      Date.now() - this.#attachedAt < REROOT_WITHIN_MS &&
      countNodes(tree) < SMALL_TREE
    ) {
      const m = await this.backend.mainWindow().catch(() => undefined);
      if (m?.changed && m.root !== this.root) {
        this.root = m.root;
        this.onNote?.(REPLACED_NOTE);
        treeAt = Date.now();
        tree = await this.backend.tree(this.root);
        replaced = true;
      }
    }
    this.#tree = tree;
    const info = await this.backend.windowInfo?.().catch(() => undefined);
    const c = uiaToMarkup(tree, this.#ids);
    this.#last = c;
    const file: SnapshotFile = {
      v: 1,
      kind: 'desktop',
      viewport: c.viewport,
      html: c.html,
      meta: {
        title: tree.name,
        app: this.target.app ?? this.target.window,
        capturedAt: new Date().toISOString(),
      },
      sources: [
        {
          name: this.backend.name === 'jxa' ? 'ax-mac' : this.backend.name === 'atspi' ? 'atspi' : 'uia',
          ms: Date.now() - treeAt,
          nodes: (c.html.match(/data-pb-id=/g) ?? []).length,
          ...(tree.bulk || replaced
            ? {
                note: [
                  tree.bulk &&
                    `fetched by ${tree.bulk}${tree.providers && tree.providers !== 'loaded' ? `; client-side providers ${tree.providers}` : ''}`,
                  replaced && REPLACED_NOTE,
                ]
                  .filter(Boolean)
                  .join('; '),
              }
            : {}),
        },
      ],
      // Boxes are relative to the window; the window's place on the screen is its origin.
      frame: {
        scroll: { x: 0, y: 0 },
        ...(tree.rect ? { origin: { x: tree.rect[0], y: tree.rect[1] } } : {}),
        ...scaleFacts(info),
        treeAt,
      },
    };
    if (info) {
      file.meta = { ...file.meta, dpi: info.dpi };
      const aware = AWARENESS[info.aware];
      if (aware) file.meta.dpiAware = aware;
    }
    holdRead(file, c.held);
    return this.graft ? this.#graft(file, tree, c) : file;
  }

  /** Count elements whose native path matches (exact, or prefix with a trailing *). */
  async find(locator: string): Promise<number> {
    if (!this.#last) await this.snapshot();
    const html = this.#last!.html;
    const paths = [...html.matchAll(/data-pb-path="([^"]*)"/g)].map((m) =>
      m[1]
        .replace(/&#39;|&apos;/g, "'")
        .replace(/&quot;/g, '"')
        .replace(/&amp;/g, '&'),
    );
    return locator.endsWith('*')
      ? paths.filter((p) => p.startsWith(locator.slice(0, -1))).length
      : paths.filter((p) => p === locator).length;
  }

  /**
   * Words the system's OCR reads in the window, as source records with boxes
   * relative to the window, ready for the merge engine. Undefined when the backend has no OCR.
   */
  async ocrRecords(): Promise<
    | {
        source: string;
        key: string;
        name: string;
        text: string;
        box: { x: number; y: number; w: number; h: number };
      }[]
    | undefined
  > {
    if (!this.backend.ocr) return undefined;
    const rect = this.#tree?.rect;
    if (!rect) return undefined;
    const words = await this.backend.ocr(rect);
    return words.map((w, i) => ({
      source: 'ocr',
      key: `w${i}`,
      name: w.text,
      text: w.text,
      box: { x: w.rect[0] - rect[0], y: w.rect[1] - rect[1], w: w.rect[2], h: w.rect[3] },
    }));
  }

  /**
   * Nodes a merge added (found only by pixels or OCR) get positions, so actions can go there by
   * position, with the same covered check as any click.
   */
  adoptFound(file: SnapshotFile): void {
    const [ox, oy] = this.#tree?.rect ?? [0, 0];
    for (const m of file.html.matchAll(/<pb-found\b[^>]*>/g)) {
      const id = /data-pb-id="([^"]+)"/.exec(m[0])?.[1];
      const box = /data-pb-box="([^"]+)"/.exec(m[0])?.[1]?.split(',').map(Number);
      if (id && box && this.#last) this.#last.rects.set(id, [box[0] + ox, box[1] + oy, box[2], box[3]]);
    }
  }

  #center(ref: string): [number, number] {
    const r = this.#last?.rects.get(ref);
    if (!r)
      throw new PbError('E_STALE_REF', `element ${ref} has no position`, {
        possibleCause:
          'the window may have changed since the snapshot (a new snapshot gives current positions)',
      });
    return [Math.round(r[0] + r[2] / 2), Math.round(r[1] + r[3] / 2)];
  }

  /**
   * The live element behind each ref of the last snapshot: its UI Automation runtime id. A reader
   * whose ids are places in the tree (the Mac and Linux helpers) knows no live element.
   */
  liveOf(): ((ref: string) => string | undefined) | undefined {
    const refs = this.backend.liveIds ? this.#last?.refs : undefined;
    return refs ? (ref) => refs.get(ref) : undefined;
  }

  #rid(ref: string): string {
    const id = this.#last?.refs.get(ref);
    if (!id)
      throw new PbError('E_STALE_REF', `unknown ref "${ref}"`, {
        possibleCause: 'the ref may be from an earlier snapshot (a new snapshot gives current refs)',
      });
    return id;
  }

  #node(ref: string): UiaNode | undefined {
    const rid = this.#last?.refs.get(ref);
    const walk = (n: UiaNode): UiaNode | undefined =>
      n.runtimeId === rid ? n : n.children?.map(walk).find(Boolean);
    return this.#tree && rid ? walk(this.#tree) : undefined;
  }

  /**
   * Where to click an element. A minimized window (or one restored since the snapshot) has no
   * usable positions: bring it to the front and read the element's position again, by its
   * runtime id, without changing the refs of the agent's snapshot.
   */
  async #point(ref: string): Promise<[number, number]> {
    const usable = (r?: [number, number, number, number]) =>
      !!r && r.every(Number.isFinite) && r[2] > 0 && r[3] > 0 && r[0] > -10_000 && r[1] > -10_000;
    // A minimized window is parked off screen, but UI Automation can still report the button
    // where it was before that (an on-screen box). Clicking that box lands in the window after
    // it is restored, and misses the button (Notepad's Close after Minimize).
    const parked = () => {
      const w = this.#tree;
      if (!w) return false;
      if (w.winState === 'Minimized') return true;
      const wr = w.rect;
      return !!wr && (wr[0] < -10_000 || wr[1] < -10_000);
    };
    const r = this.#last?.rects.get(ref);
    if (!parked() && usable(r)) return [Math.round(r![0] + r![2] / 2), Math.round(r![1] + r![3] / 2)];
    const rid = this.#rid(ref);
    await this.backend.front?.();
    const walk = (n: UiaNode): UiaNode | undefined =>
      n.runtimeId === rid ? n : n.children?.map(walk).find(Boolean);
    const now = walk(await this.backend.tree(this.root))?.rect;
    if (!usable(now))
      throw new PbError('E_STATE', `element ${ref} is not on screen`, {
        possibleCause: 'it may be hidden or its window minimized; take a new snapshot',
      });
    return [Math.round(now![0] + now![2] / 2), Math.round(now![1] + now![3] / 2)];
  }

  /**
   * Type text and check that the element got exactly that text. A busy app can drop keys or read Shift
   * late, so the value is read back after each chunk. Everything is counted in user-perceived
   * characters (grapheme clusters): one Backspace removes a whole emoji, and a chunk never ends inside
   * one (counting UTF-16 units would delete one good character per emoji and fail). Chunks start at 64
   * characters and grow to 256 after three clean chunks in a row. Before comparing, the driver waits
   * for the app to catch up, with a time budget from the rate measured so far (about 15 ms a character
   * in Notepad), so a slow app is not mistaken for a wrong one. On a real mismatch only the characters
   * after the first wrong one are removed, and the rest is typed in smaller, slower chunks. If the text
   * still does not arrive, act fails and says how much did. A cancelled call (the client went away)
   * stops between chunks. Elements with no readable value (a calculator display) are typed into
   * unchecked.
   */
  async #typeChecked(rid: string, text: string, signal?: AbortSignal): Promise<void> {
    const b = this.backend;
    const norm = (v: string | null) => (v ?? '').replace(/\r/g, '');
    const first = b.value ? await b.value(rid).catch(() => null) : null;
    if (first === null || first === undefined) {
      for (const part of chunksOf(graphemes(text), 256)) {
        cancelled(signal);
        await b.type(part.join(''));
      }
      return;
    }
    const before = graphemes(norm(first));
    const want = graphemes(norm(text));
    const read = async () => graphemes(norm(await b.value!(rid)));
    // Where the typed text sits in the value: after `head` and before `tail` of what was there
    // (a selection that typing replaced is neither).
    let head: number | undefined;
    let tail = 0;
    const middle = (v: string[]): string[] | undefined => {
      if (head === undefined) {
        let p = 0;
        while (p < before.length && p < v.length && before[p] === v[p]) p++;
        let q = 0;
        while (
          q < before.length - p &&
          q < v.length - p &&
          before[before.length - 1 - q] === v[v.length - 1 - q]
        )
          q++;
        head = p;
        tail = q;
      }
      if (v.length < head + tail) return undefined;
      for (let k = 0; k < head; k++) if (v[k] !== before[k]) return undefined;
      for (let k = 0; k < tail; k++)
        if (v[v.length - 1 - k] !== before[before.length - 1 - k]) return undefined;
      return v.slice(head, v.length - tail);
    };
    const same = (x: string[] | undefined, y: string[]) =>
      !!x && x.length === y.length && x.every((c, i) => c === y[i]);
    let done = 0;
    let size = 64;
    let slow = 0;
    let clean = 0;
    let retries = 0;
    // Milliseconds per character the app has taken so far (about 15 in Notepad).
    let rate = 15;
    while (done < want.length) {
      cancelled(signal);
      const chunk = want.slice(done, done + size);
      const t0 = Date.now();
      await b.type(chunk.join(''), { slow });
      const goal = want.slice(0, done + chunk.length);
      // Wait for the app to catch up: until the text is right, or it has as many characters as
      // expected, or it stops changing for a while, or the budget from the measured rate is spent.
      const end = t0 + 1500 + 3 * rate * chunk.length * (slow + 1);
      let mid = middle(await read());
      let last = mid?.length;
      let still = Date.now();
      while (
        !same(mid, goal) &&
        (mid === undefined || mid.length < goal.length) &&
        Date.now() < end &&
        Date.now() - still < Math.max(800, 4 * rate)
      ) {
        await new Promise((r) => setTimeout(r, 30));
        cancelled(signal);
        mid = middle(await read());
        if (mid?.length !== last) {
          last = mid?.length;
          still = Date.now();
        }
      }
      if (same(mid, goal)) {
        rate = Math.max(1, Math.min(100, (rate + (Date.now() - t0) / Math.max(1, chunk.length)) / 2));
        done = goal.length;
        retries = 0;
        if (++clean >= 3) {
          size = Math.min(256, size * 2);
          clean = 0;
        }
        slow = Math.max(0, slow - (clean === 0 ? 1 : 0));
        continue;
      }
      clean = 0;
      if (mid === undefined)
        throw new PbError('E_STATE', 'the field changed in a way typing does not explain', {
          possibleCause:
            'something else may have changed the field while typing (the app, or another input; a new snapshot shows it)',
        });
      let k = rightPrefix(mid, goal);
      if (++retries > 6)
        throw new PbError(
          'E_STATE',
          `typed text did not arrive: ${k} of ${want.length} characters are right (the field has ${heldSaid(mid.join(''), text)})`,
          { possibleCause: 'the app may be busy or change what is typed; try again, or paste long text' },
        );
      if (mid.length > k) await b.type('\b'.repeat(mid.length - k), { slow: 1 });
      // A broken half of an emoji may not go away with the Backspaces counted for it:
      // read the field again and remove whatever is still wrong after the right part.
      for (let again = 0; again < 3; again++) {
        await new Promise((r) => setTimeout(r, 60 + 4 * rate));
        const now = middle(await read());
        if (now === undefined) break;
        const ok = rightPrefix(now, goal);
        if (now.length <= ok && ok <= k) {
          k = ok;
          break;
        }
        const cut = Math.min(ok, k);
        if (now.length > cut) await b.type('\b'.repeat(now.length - cut), { slow: 1 });
        k = cut;
      }
      done = k;
      size = Math.max(8, Math.floor(size / 4));
      slow = Math.min(3, slow + 1);
    }
  }

  /**
   * Paste text as a person does: the helper puts it on the clipboard, presses Ctrl+V and puts the
   * person's clipboard back. The field is read back when it has a value; text that does not
   * arrive is an error, never a silent ok.
   */
  async #paste(rid: string, text: string): Promise<void> {
    const b = this.backend;
    if (!b.paste) throw new PbError('E_UNSUPPORTED', `the ${b.name} backend cannot paste`);
    const norm = (v: string | null) => (v ?? '').replace(/\r/g, '');
    const before = b.value ? await b.value(rid).catch(() => null) : null;
    if (before === null || before === undefined) {
      // No readable value: give the app a moment to read the clipboard before it is put back.
      await b.paste(text, () => new Promise((r) => setTimeout(r, 500)));
      return;
    }
    const was = norm(before);
    const want = norm(text);
    // The text that arrived: what is new between the unchanged start and end of the old value
    // (a selection the paste replaced is neither). Text already in the field does not count.
    const arrived = (now: string): string => {
      let p = 0;
      while (p < was.length && p < now.length && was[p] === now[p]) p++;
      let q = 0;
      while (q < was.length - p && q < now.length - p && was[was.length - 1 - q] === now[now.length - 1 - q])
        q++;
      return now.slice(p, now.length - q);
    };
    await b.paste(text, async () => {
      // Wait for the paste to land (the clipboard is given back only after it has).
      const end = Date.now() + 3000 + text.length;
      let got = arrived(norm(await b.value!(rid)));
      while (got !== want && Date.now() < end) {
        await new Promise((r) => setTimeout(r, 30));
        got = arrived(norm(await b.value!(rid)));
      }
      if (got !== want)
        throw new PbError(
          'E_STATE',
          got
            ? `the pasted text did not arrive as sent (${got.length} of ${want.length} characters, ${heldSaid(got, text)})`
            : 'the pasted text did not arrive',
          { possibleCause: 'the field may refuse or change pasted text; use type instead' },
        );
    });
  }

  async act(ref: string, g: Gesture): Promise<void> {
    // Grafted web content is acted on through the page, as in a browser.
    const web = this.#webRef(ref);
    if (web) return web.driver.act(web.ref, g);
    const b = this.backend;
    if ('pointer' in g && g.pointer === 'press' && (g.button === 'middle' || g.hold?.length))
      throw new PbError(
        'E_UNSUPPORTED',
        g.hold?.length
          ? `pressing with ${g.hold.join('+')} held is not given on a Windows desktop`
          : 'the middle mouse button is not given on a Windows desktop',
      );
    if (buttonGesture(g))
      throw new PbError(
        'E_UNSUPPORTED',
        `holding the mouse's button ${g.pointer} is not given on a Windows desktop`,
        {
          possibleCause: 'this may be because the step presses and lets go apart; drag … to … is given',
        },
      );
    if ('pointer' in g && g.pointer === 'move' && g.by) {
      const from = this.#mouse;
      if (!from) throw new PbError('E_STATE', 'moving the mouse by an offset needs a place it was put first');
      this.#mouse = { x: from.x + g.by.x, y: from.y + g.by.y };
      return b.move(this.#mouse.x, this.#mouse.y);
    }
    if ('keys' in g && g.hold)
      throw new PbError('E_UNSUPPORTED', `holding ${g.keys} down is not given on a Windows desktop`, {
        possibleCause:
          'this may be because the step holds a key round others (Control[A B]); a chord pressed at once (Control+A) is given',
      });
    if (ref === 'page') {
      if ('keys' in g) return b.keys(g.keys);
      // Pasting with no element, or putting a text in at once: into whatever has the keyboard focus.
      if ('text' in g && (g.how === 'paste' || g.how === 'set')) {
        await b.front?.();
        const focusedRid = findFocused(await b.tree(this.root).catch(() => undefined))?.runtimeId;
        if (focusedRid) return this.#paste(focusedRid, g.text);
        return b.type(g.text);
      }
      // Typing with no element: into whatever has the keyboard focus, as a person types.
      if ('text' in g && g.how === 'type') {
        await b.front?.();
        // Checked like typing into an element when the focused element has a value to read back (a plain
        // type into Notepad can drop keys).
        const focusedRid = b.value
          ? findFocused(await b.tree(this.root).catch(() => undefined))?.runtimeId
          : undefined;
        if (focusedRid) return this.#typeChecked(focusedRid, g.text, g.signal);
        return b.type(g.text);
      }
      if ('scroll' in g) {
        const [x, y] = this.#center('n0');
        return b.wheel(x, y, g.scroll.dx, g.scroll.dy);
      }
      throw new PbError('E_INPUT', `a ${gestureKind(g)} on a desktop needs an element`);
    }
    if ('files' in g)
      throw new PbError(
        'E_UNSUPPORTED',
        'giving files is a browser input; type the path into the file dialog instead',
      );
    const [x, y] = await this.#point(ref);
    // Clicking an element that already has the keyboard focus would move the caret or drop
    // a selection (Ctrl+A then Delete), so keys go straight to it.
    const keyed = 'keys' in g || ('text' in g && (g.how === 'type' || g.how === 'paste'));
    const focused =
      keyed &&
      (b.hasFocus ? await b.hasFocus(this.#rid(ref)).catch(() => false) : this.#node(ref)?.focused === true);
    const from = this.#mouse;
    // The driver remembers where it put the mouse: every gesture that presses or moves there, so
    // the next path starts from the right place.
    if (('pointer' in g || ('text' in g && g.how !== 'set')) && !focused) this.#mouse = { x, y };
    if ('pointer' in g) {
      if (g.pointer === 'press')
        return b.click(x, y, {
          ...(g.button === 'right' ? { button: 'right' as const } : {}),
          ...(g.count === 2 ? { count: 2 } : {}),
        });
      // A mouse path: one side of the corner first, from where it is.
      if ((g.path === 'horizontally' || g.path === 'vertically') && from)
        await b.move(g.path === 'horizontally' ? x : from.x, g.path === 'horizontally' ? from.y : y);
      return b.move(x, y);
    }
    if ('focus' in g) return b.focus(this.#rid(ref));
    if ('keys' in g) {
      if (!focused) await b.click(x, y);
      return b.keys(g.keys);
    }
    if ('text' in g) {
      if (g.how === 'set') return b.setValue(this.#rid(ref), g.text);
      if (g.how === 'replace') {
        await b.click(x, y);
        // Select all for this system: Command+A on a Mac (Control is the real Control key).
        await b.keys(resolveKeys('Select all') ?? 'Control+A');
        await b.keys('Backspace');
        return g.text ? this.#typeChecked(this.#rid(ref), g.text, g.signal) : undefined;
      }
      if (!focused) await b.click(x, y);
      if (g.how === 'paste') return this.#paste(this.#rid(ref), g.text);
      return this.#typeChecked(this.#rid(ref), g.text, g.signal);
    }
    if ('choose' in g) {
      // Open the list the way a person would, then click the option by name.
      await b.click(x, y);
      const { html, viewport, rects } = uiaToMarkup(await b.tree(this.root));
      const want = g.choose[0] ?? '';
      const option = new Snapshot({ v: 1, kind: 'desktop', viewport, html }).nodes.find(
        (n) => n.role === 'option' && n.name === want,
      );
      if (!option) throw new PbError('E_NOT_FOUND', `no option "${want}"`);
      const r = rects.get(option.ref)!;
      return b.click(Math.round(r[0] + r[2] / 2), Math.round(r[1] + r[3] / 2));
    }
    return b.wheel(x, y, g.scroll.dx, g.scroll.dy);
  }

  /** Drag an element onto another one, or by an offset in pixels. */
  async drag(ref: string, to: { ref?: string; dx?: number; dy?: number; path?: MousePath }): Promise<void> {
    const b = this.backend;
    if (!b.drag) throw new PbError('E_UNSUPPORTED', `the ${b.name} backend cannot drag`);
    const [x1, y1] = await this.#point(ref);
    const [x2, y2] = to.ref ? await this.#point(to.ref) : [x1 + (to.dx ?? 0), y1 + (to.dy ?? 0)];
    // Straight unless the step or the target's type says horizontally or vertically: one side of
    // the corner first, then the other.
    const corner =
      to.path === 'horizontally' ? { x: x2, y: y1 } : to.path === 'vertically' ? { x: x1, y: y2 } : undefined;
    this.#mouse = { x: x2, y: y2 };
    return b.drag(x1, y1, x2, y2, corner);
  }

  async reveal(steps: RevealAction[]): Promise<void> {
    const b = this.backend;
    for (const s of steps) {
      const web = s.target ? this.#webRef(s.target) : undefined;
      if (web) {
        await web.driver.reveal([{ ...s, target: web.ref }]);
        continue;
      }
      if (s.action === 'scroll') {
        const [x, y] = s.target === 'page' ? this.#center('n0') : this.#center(s.target);
        await b.wheel(x, y, s.dx ?? 0, s.dy ?? 0);
      } else if (s.action === 'expand' || s.action === 'open' || s.action === 'select') {
        const [x, y] = this.#center(s.target);
        await b.click(x, y);
      } else if (s.action === 'hover') {
        const [x, y] = this.#center(s.target);
        await b.move(x, y);
      } else if (s.action === 'resize') {
        await b.resize(this.root, s.width ?? 1280, s.height ?? 720);
      } else if (s.action === 'dismiss') {
        await b.keys('Escape');
      }
    }
  }

  async wait(c: WaitCondition, timeoutMs = this.timeout): Promise<void> {
    if ('ms' in c) {
      await new Promise((r) => setTimeout(r, c.ms));
      return;
    }
    if ('load' in c) {
      await new Promise((r) => setTimeout(r, 200));
      return;
    }
    const end = Date.now() + timeoutMs;
    const inOne = (text = '') => text.replace(/\s+/g, ' ').trim();
    const sought = inOne(c.text);
    for (;;) {
      const snap = new Snapshot(await this.snapshot());
      // Words that stand in a shut menu are on no screen.
      const found = snap.nodes.some(
        (n) =>
          showsNow(n) && [n.name, n.text, snap.heldValue(n)].some((said) => inOne(said).includes(sought)),
      );
      if (found !== !!c.gone) return;
      if (Date.now() > end)
        throw new PbError('E_TIMEOUT', `text "${c.text}" did not ${c.gone ? 'disappear' : 'appear'}`);
      await new Promise((r) => setTimeout(r, 250));
    }
  }

  async screenshot(): Promise<Buffer> {
    const r = this.#tree?.rect ?? (await this.backend.tree(this.root)).rect;
    if (!r) throw new PbError('E_STATE', 'the window has no position');
    // The window's own picture first (at 125% and 150% the screen copy is flat pixels, and a window
    // past the screen's edge shows the taskbar): drawn by the window itself, in the boxes' pixels. The
    // screen copy when the window cannot draw itself.
    if (this.backend.windowShot) {
      const shot = await this.backend.windowShot(r[2], r[3]).catch(() => undefined);
      if (shot?.length) return shot;
    }
    return this.backend.screenshot(r);
  }

  /**
   * Draw highlights, arrows, labels and question cards over the app, lined up with its elements (boxes
   * measured from the window), in a see-through, always-on-top window that lets clicks through and
   * never takes the focus; the helper keeps it on the window as the window moves. An empty list takes
   * it away. Refs come from the latest snapshot; an item whose element has no position goes to the
   * window's top right corner, as an item with no ref does.
   */
  async overlay(items: OverlayItem[]): Promise<void> {
    if (!this.backend.overlay)
      throw new PbError('E_UNSUPPORTED', `the ${this.backend.name} desktop backend draws no overlay`, {
        possibleCause:
          'the overlay may be built for Windows only so far; the chat window guides the person here',
      });
    const win = this.#tree?.rect;
    const shapes: OverlayShape[] = [];
    for (const it of items) {
      const r = it.ref ? this.#last?.rects.get(it.ref) : undefined;
      const ok = !!r && !!win && r.every(Number.isFinite) && r[2] > 0 && r[3] > 0;
      const box: [number, number, number, number] | undefined = ok
        ? [Math.round(r![0] - win![0]), Math.round(r![1] - win![1]), Math.round(r![2]), Math.round(r![3])]
        : undefined;
      const text =
        it.kind === 'checklist'
          ? (it.items ?? []).map((x) => `${x.done ? '[x]' : '[ ]'} ${x.text}`).join(' / ')
          : it.kind === 'badge' && it.n !== undefined
            ? String(it.n)
            : it.choices?.length
              ? `${it.text ?? ''} (${it.choices.join(' / ')})`
              : it.text;
      shapes.push({ kind: it.kind, ...(box ? { box } : {}), ...(text ? { text } : {}) });
    }
    await this.backend.overlay(shapes);
  }

  /** Stop the session: a window the session launched is closed; one it attached to stays open. */
  async close(): Promise<void> {
    // The DevTools connection to grafted pages goes first (it would keep the process alive).
    await this.#cdp?.browser.close().catch(() => {});
    this.#cdp = undefined;
    // Only a window this session started is closed: one that was already open is let go.
    return this.backend.close(this.root, { launched: !!this.target.app && !this.preexisting });
  }
}

const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

/** Text as user-perceived characters: an emoji, a flag or a letter with its accents is one. */
export function graphemes(text: string): string[] {
  return Array.from(segmenter.segment(text), (s) => s.segment);
}

/** What a field holds in place of the text typed into it, as a message says it: how a secret arrived is a part of it. */
const heldSaid = (held: string, typed: string): string =>
  masked(typed) === typed ? valueShort(held) : 'a part of a masked value';

/** A grapheme that is not a whole character: a replacement character or a lone surrogate half. */
export function broken(g: string): boolean {
  return /\uFFFD|[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/.test(g);
}

/**
 * How many graphemes at the start of the field are right. A broken half of an emoji counts as
 * wrong, and so does the grapheme before it (the app may have joined them into one character, so
 * Backspaces counted per grapheme leave a piece behind).
 */
export function rightPrefix(have: string[], goal: string[]): number {
  let k = 0;
  while (k < have.length && k < goal.length && have[k] === goal[k] && !broken(have[k])) k++;
  const bad = have.findIndex((g) => broken(g));
  if (bad >= 0 && bad <= k + 1) k = Math.max(0, Math.min(k, bad) - 1);
  return k;
}

function chunksOf<T>(xs: T[], n: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < xs.length; i += n) out.push(xs.slice(i, i + n));
  return out;
}

function cancelled(signal?: AbortSignal): void {
  if (signal?.aborted) throw new PbError('E_STATE', 'the call was cancelled (the client went away)');
}

/** The element with the keyboard focus in a tree, if any (the deepest one). */
function findFocused(n: UiaNode | undefined): UiaNode | undefined {
  if (!n) return undefined;
  for (const c of n.children ?? []) {
    const f = findFocused(c);
    if (f) return f;
  }
  return n.focused ? n : undefined;
}
