// Human and agent collaboration state: chat, questions, placements, pointing,
// walkthroughs, recording, and shared control. One Collab per Workbench process.
import type { Page } from '@playwright/test';
import { EventEmitter } from 'node:events';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { Hub, type HubEvent, type Session, type SessionManager } from '../agent/index.ts';
import { shot } from '../driver-browser/index.ts';
import { invokeActor, invokeSurface, PbError } from '../registry/index.ts';
import { notePersonInput } from '../steps/index.ts';
import { type Identity, identityOf, query, replay, type Snapshot, type SNode } from '../snapshot/index.ts';
import { type FrameAt, FrameWorlds } from './frameworld.ts';
import { installOverlay } from './overlay.ts';
import { currentSettings } from '../settings/index.ts';

/** Floating UI, vendored for overlay placements (see scripts/vendor.ts). */
/** Largest chat attachment, in bytes (attachments are sent inline to every page). */
export const ATTACHMENT_LIMIT = 5_000_000;

const FLOATING = join(dirname(import.meta.filename), 'site', 'vendor', 'floating.js');

interface Message {
  id: string;
  from: 'agent' | 'person';
  text: string;
  at: number;
  read: boolean;
  file?: { name: string; url: string };
  /**
   * What the message is about: a Workbench target (wb:block:…, wb:file:…, wb:control:…) or an element
   * on the page; the person's "Show" points at it.
   */
  anchor?: string;
}

interface Question {
  id: string;
  text: string;
  choices?: string[];
  input?: 'text' | 'file';
  at: number;
}

export type PlacementKind =
  | 'highlight'
  | 'border'
  | 'label'
  | 'arrow'
  | 'spotlight'
  | 'magnifier'
  | 'badge'
  | 'comment'
  | 'checklist'
  | 'cursor'
  | 'caret';

export interface Placement {
  id: string;
  kind: PlacementKind;
  ref?: string;
  text?: string;
  n?: number;
  items?: { text: string; done?: boolean }[];
  /** Its element left the page and could not be found again. */
  lost?: boolean;
  /** A "Do it for me" button on it: the Workbench does the step for the person. */
  doIt?: boolean;
  /** The page it was placed on (origin and path): drawn only there, found again there after a reload. */
  url?: string;
  /**
   * The page's document when it was placed: a same-document navigation (pushState, a
   * query or hash change by script) keeps it, a new document does not.
   */
  gen?: number;
}

/** An error as a person reads it: the reason, without Playwright's call log or stack. */
export function shortError(e: Error): string {
  const cause = (e as { possibleCause?: string }).possibleCause;
  const first = e.message
    .replace(/\u001b\[[0-9;]*m/g, '')
    .split(/\n\s*Call log:|\n\s*=+ logs =+/)[0]
    .split('\n')
    .filter((l) => l.trim() && !/^\s+at /.test(l))
    .slice(0, 3)
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 300);
  return cause && !first.includes(cause) ? `${first} (possible cause: ${cause})` : first;
}

/**
 * Which page an address is, for placements: its origin and path. The query and hash are left out
 *: a reload after pushState('?tab=3'), or coming back with another query, is the
 * same page, whatever was pushed to the overlay in between. Another path is another page.
 */
export const pageKey = (u: string): string => {
  try {
    const x = new URL(u);
    return x.origin === 'null' ? u.replace(/[?#].*$/, '') : `${x.origin}${x.pathname}`;
  } catch {
    return u.replace(/[?#].*$/, '');
  }
};

/** An element the person picked into the palette, kept for later steps. */
interface PaletteItem {
  id: string;
  /** The element as a step says it: the "Save" Button (when the grammar can say it). */
  phrase?: string;
  category?: string;
  role: string;
  name: string;
  /** What the element showed and its attributes when it was picked. */
  attrs: Record<string, string>;
  url?: string;
}

export const CATALOG: { kind: PlacementKind | string; options: string; use: string }[] = [
  { kind: 'highlight', options: 'target', use: 'outline an element' },
  { kind: 'border', options: 'target', use: 'dashed border around an element' },
  { kind: 'label', options: 'target, text', use: 'text tag above an element' },
  { kind: 'arrow', options: 'target', use: 'arrow pointing at an element' },
  { kind: 'spotlight', options: 'target', use: 'dim everything except the element' },
  { kind: 'magnifier', options: 'target', use: 'enlarged view next to the element' },
  { kind: 'badge', options: 'target, n', use: 'numbered step badge' },
  { kind: 'comment', options: 'target, text', use: 'pinned comment card' },
  { kind: 'checklist', options: 'text, items[]', use: 'checklist card the person ticks off' },
  {
    kind: 'cursor',
    options: 'target, text',
    use: 'a pretend cursor that glides to the element and shows a click, in a loop, with a caption',
  },
  {
    kind: 'caret',
    options: 'target, text',
    use: 'a blinking caret in a field, showing where to type; text appears faintly as what to type',
  },
  { kind: 'chat', options: 'chat.send text [--file]', use: 'message in the chat panel' },
  {
    kind: 'question',
    options: 'ask text [--choices a,b] [--input text|file]',
    use: 'question card; returns the answer',
  },
  {
    kind: 'walkthrough',
    options: 'guide.walkthrough steps[{target,text}]',
    use: 'one step at a time; waits for the person',
  },
  { kind: 'point', options: 'point [--prompt]', use: 'person clicks an element; returns its identity' },
  { kind: 'demo', options: 'demo steps[{action,target,text}]', use: 'perform actions visibly' },
];

interface RecordedStep {
  sentence?: string;
  code: string;
}

const ROLE_CATEGORY: Record<string, string> = {
  button: 'Button',
  link: 'Link',
  textbox: 'Textbox',
  searchbox: 'Textbox',
  checkbox: 'Checkbox',
  radio: 'Radio',
  combobox: 'Dropdown',
  listbox: 'Listbox',
  option: 'Option',
  tab: 'Tab',
  menuitem: 'Menu item',
  heading: 'Heading',
  img: 'Image',
  cell: 'Cell',
  switch: 'Switch',
  treeitem: 'Tree item',
  slider: 'Slider',
};

const q = (s: string) => JSON.stringify(s);

/** A person's action as a reusable step sentence when the grammar can say it, else Playwright code. */
export function describeAction(
  snap: Snapshot,
  n: SNode,
  action: string,
  value?: string,
  key?: string,
): RecordedStep {
  const cat = ROLE_CATEGORY[n.role];
  let target: string | undefined;
  // Human mode names only what a person sees: when the element's name is one only
  // a screen reader hears, record the words it shows, or else its place among its kind.
  const shownAttr = n.el?.getAttribute?.('data-pb-shown');
  const shownParts = shownAttr ? shownAttr.split(' | ').filter(Boolean) : [];
  const hiddenName =
    shownAttr !== null &&
    shownAttr !== undefined &&
    !!n.name &&
    !shownParts.some((p) => p.replace(/\s+/g, ' ').trim() === n.name.replace(/\s+/g, ' ').trim());
  const name = hiddenName ? (shownParts[0]?.replace(/\s+/g, ' ').trim() ?? '') : n.name;
  if (cat && !name && hiddenName) {
    const same = query(snap, `role=${n.role}`);
    const i = same.findIndex((m) => m.ref === n.ref);
    if (i >= 0)
      target = `the ${i === same.length - 1 && i > 0 ? 'last' : `${i + 1}${['st', 'nd', 'rd'][i] ?? 'th'}`} ${cat}`;
  }
  if (cat && name) {
    const base = `the ${q(name)} ${cat}`;
    const all = query(snap, base, { mode: 'full' });
    // One match, or none (an element that left the page with its action): its plain description.
    if (all.length <= 1) target = base;
    else {
      const i = all.findIndex((m) => m.ref === n.ref);
      if (i >= 0)
        target = `the ${i === all.length - 1 ? 'last' : `${i + 1}${['st', 'nd', 'rd'][i] ?? 'th'}`} ${q(name)} ${cat}`;
    }
  }
  const roleLoc =
    n.name && n.role !== 'generic'
      ? `page.getByRole(${q(n.role)}, { name: ${q(n.name)}, exact: true })`
      : undefined;
  const textLoc = n.text ? `page.getByText(${q(n.text.slice(0, 60))}, { exact: true })` : undefined;
  const loc = roleLoc ?? textLoc ?? `page.locator(${q(n.tag)})`;
  switch (action) {
    case 'click':
      return { sentence: target && `click ${target}`, code: `await ${loc}.click();` };
    case 'fill':
      return {
        sentence: target && `enter ${q(value ?? '')} into ${target}`,
        code: `await ${loc}.fill(${q(value ?? '')});`,
      };
    case 'select':
      return {
        sentence: target && `select ${q(value ?? '')} from ${target}`,
        code: `await ${loc}.selectOption({ label: ${q(value ?? '')} });`,
      };
    // check and uncheck are not verbs: the box was clicked.
    case 'check':
      return { sentence: target && `click ${target}`, code: `await ${loc}.check();` };
    case 'uncheck':
      return { sentence: target && `click ${target}`, code: `await ${loc}.uncheck();` };
    case 'press':
      return {
        sentence: `press ${q(key ?? 'Enter')}`,
        code: `await page.keyboard.press(${q(key ?? 'Enter')});`,
      };
    default:
      return { code: `// ${action}` };
  }
}

interface Waiter<T> {
  resolve: (v: T) => void;
  reject: (e: Error) => void;
  timer: NodeJS.Timeout;
}

function waiter<T>(ms: number, label: string, store: Set<Waiter<T>>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const w: Waiter<T> = {
      resolve: (v) => {
        clearTimeout(w.timer);
        store.delete(w);
        resolve(v);
      },
      reject,
      timer: setTimeout(() => {
        store.delete(w);
        reject(
          new PbError('E_TIMEOUT', `no ${label} within ${Math.round(ms / 1000)} s`, {
            possibleCause:
              'the answer may take longer than the wait (asking again, or --timeout, waits longer)',
          }),
        );
      }, ms),
    };
    store.add(w);
  });
}

export class Collab extends EventEmitter {
  readonly messages: Message[] = [];
  readonly questions = new Map<
    string,
    Question & { resolve: (v: unknown) => void; reject: (e: Error) => void; timer: NodeJS.Timeout }
  >();
  placements: Placement[] = [];
  /** Who drives input: "agent", "person", or "" (nobody claimed it). */
  #control: 'agent' | 'person' | '' = '';
  #personTimer?: NodeJS.Timeout;
  /**
   * Who has control. While the person has it, desktop steps of tests on this machine wait their turn:
   * the person's use of the machine is noted for them.
   */
  get control(): 'agent' | 'person' | '' {
    return this.#control;
  }
  set control(v: 'agent' | 'person' | '') {
    this.#control = v;
    clearInterval(this.#personTimer);
    this.#personTimer = undefined;
    if (v === 'person') {
      notePersonInput();
      this.#personTimer = setInterval(() => notePersonInput(), 500);
      this.#personTimer.unref();
    }
  }
  recording = false;
  readonly recorded: RecordedStep[] = [];
  readonly attached = new WeakSet<object>();
  #n = 0;
  readonly #replyWaiters = new Set<Waiter<Message[]>>();
  readonly #pointWaiters = new Set<Waiter<Record<string, unknown>>>();
  readonly #didWaiters = new Set<Waiter<string>>();
  #recQueue: Promise<void> = Promise.resolve();
  /** Each page's child-frame worlds (the recorder and the shield). */
  readonly #worlds = new WeakMap<Page, FrameWorlds>();
  /** The agent's input in progress: what a frame records meanwhile is the agent's own. */
  #agentActing = 0;
  /** Each page's document, counted: a new one on every main-frame load of a new document. */
  readonly #gen = new WeakMap<object, number>();
  /** The page's current document number. */
  docGen(s: Session): number {
    return (s.page && this.#gen.get(s.page)) || 0;
  }

  /**
   * End everything still waiting on the person (open questions, chat waits, pointing, walkthrough
   * steps) so their timers do not keep a stopping hub alive (N1: `host stop` hung with an open ask).
   */
  close(): void {
    const gone = () => new PbError('E_STATE', 'the Workbench stopped');
    for (const q of this.questions.values()) {
      clearTimeout(q.timer);
      q.reject(gone());
    }
    this.questions.clear();
    for (const g of this.#gui.values()) {
      clearTimeout(g.timer);
      g.reject(gone());
    }
    this.#gui.clear();
    for (const set of [this.#replyWaiters, this.#pointWaiters, this.#didWaiters] as Set<Waiter<unknown>>[]) {
      for (const w of set) {
        clearTimeout(w.timer);
        w.reject(gone());
      }
      set.clear();
    }
  }
  /** How to find each placement's element again after the page re-renders it. */
  readonly #ids = new Map<string, Identity>();
  /** The hub's event log; what the person does goes in as topic "person". */
  readonly hub: Hub;
  readonly sessions: SessionManager;
  readonly cwd: string;
  /**
   * Open the overlay's shadow root (for PlayBlocks' own tests and debugging). Closed by default;
   * PLAYBLOCKS_OVERLAY=open opens it.
   */
  overlayOpen = process.env.PLAYBLOCKS_OVERLAY === 'open';
  /** Runs a live step typed in the overlay, a full sentence; set by the host. */
  live?: (s: Session, sentence: string) => Promise<string>;

  constructor(sessions: SessionManager, cwd: string, hub: Hub = new Hub()) {
    super();
    this.hub = hub;
    this.sessions = sessions;
    this.cwd = cwd;
    // Shared control: agent input is refused while the person drives. Input made for the person (an
    // agent playing the person in a trial, through the human-mode tools) is the person's own: it is
    // not marked as the agent's, so the page reports it as the person's, and it is never refused.
    // The Workbench page is the person's own window: what they do there (Run, Play from here, Try
    // on the page) is theirs too.
    const persons = () => invokeActor() === 'person' || /^gui/.test(invokeSurface() ?? '');
    sessions.wrapInput = async (s, fn) => {
      if (persons()) return fn();
      // Every frame carries the mark: a frame from another origin cannot read the top page's.
      const mark = async (on: boolean) => {
        if (!s.page || s.page.isClosed()) return;
        await Promise.all([
          s.page.evaluate((v) => ((window as any).__pbAgentActing = v), on).catch(() => {}),
          this.#worlds.get(s.page)?.call('(v) => (window.__pbAgentActing = v)', on),
        ]);
      };
      this.#agentActing++;
      await mark(true);
      try {
        return await fn();
      } finally {
        await mark(false);
        this.#agentActing--;
      }
    };
    sessions.gate = (_s, actor) => {
      if (actor === 'agent' && !persons() && this.control === 'person') {
        throw new PbError('E_STATE', 'the person has control', {
          possibleCause:
            'the person may have taken control (they hand it back, or control.status shows when)',
        });
      }
    };
  }

  /** Add what the person did to the hub's event log (topic "person"), waking anyone waiting. */
  log(type: string, data: Record<string, unknown> = {}): HubEvent {
    return this.hub.publish('person', type, data);
  }

  /** What the person did after a cursor (see Hub.wait). */
  waitEvents(
    after: number,
    opts: { timeout: number; until?: string; id?: string; types?: string[] },
  ): ReturnType<Hub['wait']> {
    return this.hub.wait(after, { ...opts, topics: ['person'] });
  }

  id(prefix: string): string {
    return `${prefix}${++this.#n}`;
  }

  /** Install the overlay in a session's page (once) and wire the page binding. */
  async attach(s: Session): Promise<void> {
    const page = s.page;
    if (!page)
      throw new PbError(
        'E_UNSUPPORTED',
        'the in-page overlay needs a browser session; use the Workbench chat window for desktop apps',
      );
    if (!this.attached.has(page)) {
      this.attached.add(page);
      // The overlay looks refs up in the page (placements, pointing, recording): from here on each
      // snap hands them over.
      this.sessions.wantRefs(s);
      await page.exposeBinding('__pbToHost', (src, msg: Record<string, unknown>) => {
        if (src.frame !== page.mainFrame()) return;
        void this.fromPage(s, msg).catch((e) => this.emit('error', e));
      });
      // Child frames: the recorder and the shield in an isolated world of their own (frameworld.ts).
      const worlds = new FrameWorlds(page, (msg, at) => {
        void this.fromPage(s, msg, at).catch((e) => this.emit('error', e));
      });
      this.#worlds.set(page, worlds);
      await worlds.start().catch((e) => this.emit('error', e));
      if (this.overlayOpen)
        await page.addInitScript(() => {
          (window as any).__pbOverlayOpen = true;
        });
      if (existsSync(FLOATING)) await page.addInitScript({ path: FLOATING });
      await page.addInitScript(installOverlay);
      // A new document (not a pushState or hash change, which do not fire it).
      this.#gen.set(page, 1);
      page.on('domcontentloaded', () => this.#gen.set(page, (this.#gen.get(page) ?? 0) + 1));
      page.on('load', () => {
        const p = this.reanchor(s)
          .catch(() => {})
          .then(() => this.push(s))
          .catch(() => {});
        this.#settling.set(page, p);
        void p;
      });
    }
    // A page held by a dialog, or closed, answers nothing: reading it would hang the caller
    // (HCR-35: chat send waited 20 s). Its overlay is brought up to date once the dialog closes.
    if (page.isClosed() || s.watch?.openDialog) {
      this.behind.add(s.id);
      return;
    }
    if (this.overlayOpen)
      await page
        .evaluate(() => {
          (window as any).__pbOverlayOpen = true;
        })
        .catch(() => {});
    if (existsSync(FLOATING)) await page.evaluate(readFileSync(FLOATING, 'utf8')).catch(() => {});
    await page.evaluate(installOverlay).catch(() => {});
    // An overlay that opens after a snap finds that snapshot's refs.
    await this.sessions.handRefs(s);
    await this.push(s);
  }

  /** Elements the person (or the agent) picked, for later steps. */
  palette: PaletteItem[] = [];
  /** "Do it for me" handlers, by placement id (set by a walkthrough step). */
  readonly doers = new Map<string, () => Promise<void>>();
  #zooming = false;
  #zoomNext: { s: Session; x: number; y: number; r: number } | undefined;

  /** The person's step done for them: the walkthrough waiting on it moves on. */
  resolveDid(ref: string): void {
    for (const w of [...this.#didWaiters]) w.resolve(ref);
  }

  async addToPalette(item: Omit<PaletteItem, 'id'>): Promise<PaletteItem> {
    const it = { id: this.id('e'), ...item };
    this.palette.push(it);
    this.log('palette', { added: it.id, phrase: it.phrase ?? `${it.role} "${it.name}"` });
    this.emit('event', { type: 'palette', palette: this.palette });
    await this.push();
    return it;
  }

  async removeFromPalette(id?: string): Promise<void> {
    this.palette = id ? this.palette.filter((x) => x.id !== id) : [];
    this.emit('event', { type: 'palette', palette: this.palette });
    await this.push();
  }

  /** The magnifier: a fresh picture of the spot under the lens, newest request only. */
  async zoom(s: Session, x: number, y: number, r: number): Promise<void> {
    this.#zoomNext = { s, x, y, r };
    if (this.#zooming) return;
    this.#zooming = true;
    try {
      while (this.#zoomNext) {
        const z = this.#zoomNext;
        this.#zoomNext = undefined;
        if (!z.s.page) continue;
        const vp = z.s.page.viewportSize();
        const half = Math.max(5, Math.min(200, z.r));
        const left = Math.max(0, Math.min((vp?.width ?? 1e6) - half * 2, z.x - half));
        const top = Math.max(0, Math.min((vp?.height ?? 1e6) - half * 2, z.y - half));
        const png = await shot(z.s.page, {
          clip: { x: left, y: top, width: half * 2, height: half * 2 },
          scale: 'css',
        }).catch(() => undefined);
        if (png)
          await z.s.page
            .evaluate((m) => (window as any).__pbFromHost?.(m), {
              type: 'zoomed',
              x: left + half,
              y: top + half,
              data: png.toString('base64'),
            })
            .catch(() => {});
      }
    } finally {
      this.#zooming = false;
    }
  }

  // ---- the Workbench as a GUI the agent drives ----
  /** What the Workbench window shows now, as it last reported it. */
  guiState: Record<string, unknown> = {};
  readonly #gui = new Map<
    string,
    { resolve(v: unknown): void; reject(e: Error): void; timer: NodeJS.Timeout }
  >();

  /** Ask the open Workbench window to do something; it answers when done (or the call times out). */
  gui(action: Record<string, unknown>, ms = 15_000): Promise<unknown> {
    const id = this.id('w');
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.#gui.delete(id);
        reject(
          new PbError('E_TIMEOUT', 'no Workbench window answered', {
            possibleCause: 'no Workbench window may be open (npx playblocks workbench prints its address)',
          }),
        );
      }, ms);
      this.#gui.set(id, { resolve, reject, timer });
      // A snapshot read is not something the person did or saw: it stays out of the event log.
      if (action.action !== 'snap') this.log('wb', { id, ...action });
      this.emit('event', { type: 'wb', id, ...action });
    });
  }

  /** The Workbench window finished an action. */
  guiDone(id: string, ok: boolean, result?: unknown, err?: string): void {
    const p = this.#gui.get(id);
    if (!p) return;
    this.#gui.delete(id);
    clearTimeout(p.timer);
    if (ok) p.resolve(result ?? {});
    else p.reject(new PbError('E_INPUT', err ?? 'the Workbench could not do that'));
  }

  /** Opens the Workbench's chat window when a page can't pop its panel out (set by the Workbench). */
  onPopout?: () => Promise<unknown>;

  /** The chat window goes back into the page: every page's panel returns, the window closes. */
  async dock(): Promise<void> {
    this.log('chat', { docked: true });
    for (const t of this.sessions.sessions.values())
      if (t.page && this.attached.has(t.page))
        await t.page.evaluate((m) => (window as any).__pbFromHost?.(m), { type: 'docked' }).catch(() => {});
    this.emit('event', { type: 'docked' });
  }

  /** Send the current state to the page overlay (if any) and to GUI listeners. */
  /** Sessions whose page missed a state push while a dialog blocked it (sent when it closes). */
  behind = new Set<string>();

  async push(s?: Session): Promise<void> {
    const state = {
      type: 'state',
      messages: this.messages,
      control: this.control,
      recording: this.recording,
      palette: this.palette,
    };
    this.emit('event', state);
    const targets = s ? [s] : [...this.sessions.sessions.values()];
    for (const t of targets) {
      if (!t.page || !this.attached.has(t.page)) continue;
      // A page with a dialog open answers nothing until it is answered: pushing to it would hang
      // the call (chat send waited 20 s in HCR-35). The page gets the state once the dialog closes.
      if (t.page.isClosed() || t.watch?.openDialog) {
        this.behind.add(t.id);
        continue;
      }
      this.behind.delete(t.id);
      await t.page.evaluate((m) => (window as any).__pbFromHost?.(m), state).catch(() => {});
      await this.toFrames(t);
      await t.page
        .evaluate((m) => (window as any).__pbFromHost?.(m), {
          type: 'place',
          placements: this.placementsFor(t),
        })
        .catch(() => {});
      // Questions still open come back after a reload or a navigation.
      for (const q of this.questions.values()) {
        const { resolve: _r, reject: _j, timer: _t, ...question } = q;
        await t.page
          .evaluate((m) => (window as any).__pbFromHost?.(m), { type: 'question', question })
          .catch(() => {});
      }
    }
  }

  /**
   * Who drives and whether a recording runs, to the page's child frames: their shield holds the
   * person's input there, and their recorder keeps only text typed since the recording started.
   */
  async toFrames(s: Session, only?: FrameAt): Promise<void> {
    if (!s.page || s.page.isClosed()) return;
    await this.#worlds
      .get(s.page)
      ?.call(
        '(m) => window.__pbFromHost?.(m)',
        { type: 'state', control: this.control, recording: this.recording },
        only,
      );
  }

  /**
   * The placements as one page shows them. One made in this document stays, wherever script moved
   * the address since (pushState, a new query). One made in an earlier document is away when
   * the page now has another path than where it was placed: never drawn on a page that only looks
   * the same. On its own path again it is found by its identity (reanchor).
   */
  placementsFor(s: Session): (Placement & { away?: boolean })[] {
    const here = s.page && !s.page.isClosed() ? pageKey(s.page.url()) : '';
    const gen = this.docGen(s);
    return this.placements.map((p) => {
      if (p.gen === undefined || p.gen === gen) return p;
      return p.url && here && p.url !== here ? { ...p, away: true } : p;
    });
  }

  /**
   * After a load: the placements made on this page find their elements again (the page's refs are new
   * after a reload, and a comment is found again after going back to its page).
   */
  async reanchor(s: Session): Promise<void> {
    if (!s.page || s.page.isClosed()) return;
    const here = pageKey(s.page.url());
    const gen = this.docGen(s);
    const mine = this.placements.filter((p) => p.ref && p.url === here && this.#ids.has(p.id));
    if (!mine.length) return;
    const snap = await this.sessions.snap(s).catch(() => undefined);
    if (!snap) return;
    for (const p of mine) {
      try {
        const liveOf = s.driver.liveOf?.();
        const ref = replay(snap, this.#ids.get(p.id)!, { liveOf }).ref;
        p.ref = ref;
        p.lost = undefined;
        p.gen = gen;
        this.#ids.set(p.id, identityOf(snap, ref, { live: liveOf?.(ref) }));
      } catch {
        p.lost = true;
      }
    }
  }

  // ---- desktop guiding ----

  /** The way each desktop session guides the person, when an agent chose one (guide.mode). */
  readonly desktopModes = new Map<string, 'chat window' | 'overlay'>();

  /** How a desktop session guides the person: its own choice, else the desktopGuide setting. */
  desktopMode(s: Session): 'chat window' | 'overlay' {
    return this.desktopModes.get(s.id) ?? currentSettings().desktopGuide ?? 'chat window';
  }

  /** Choose a desktop session's way of guiding; leaving the overlay takes it away. */
  async setDesktopMode(s: Session, mode: 'chat window' | 'overlay'): Promise<void> {
    if (s.page || s.kind !== 'desktop')
      throw new PbError(
        'E_INPUT',
        `session ${s.id} is a browser session: the overlay is in its page already`,
      );
    if (mode === 'overlay' && !s.driver.overlay)
      throw new PbError('E_UNSUPPORTED', `session ${s.id}'s desktop driver draws no overlay`, {
        possibleCause:
          'the overlay may be built for Windows only so far; the chat window guides the person here',
      });
    const was = this.desktopMode(s);
    this.desktopModes.set(s.id, mode);
    if (mode === 'overlay') await this.drawDesktop(s);
    else if (was === 'overlay') await s.driver.overlay?.([]).catch(() => {});
  }

  /**
   * Draw a desktop session's placements and open questions over its app, when it guides through the
   * overlay; the chat window shows the questions either way, and answers come from there (the
   * overlay lets every click through, so its cards are read, not clicked).
   */
  async drawDesktop(s: Session): Promise<void> {
    if (s.page || s.kind !== 'desktop' || this.desktopMode(s) !== 'overlay' || !s.driver.overlay) return;
    const items = [
      ...this.placements
        .filter((p) => !p.lost)
        .map((p) => ({ kind: p.kind, ref: p.ref, text: p.text, n: p.n, items: p.items })),
      ...[...this.questions.values()].map((q) => ({
        kind: 'question',
        text: `${q.text} (answer in the chat window)`,
        choices: q.choices,
      })),
    ];
    await s.driver.overlay(items);
  }

  async toPage(s: Session | undefined, msg: Record<string, unknown>): Promise<void> {
    this.emit('event', msg);
    if (s && !s.page && s.kind === 'desktop') {
      await this.drawDesktop(s).catch((e) => this.log('overlay', { error: (e as Error).message }));
      return;
    }
    if (!s?.page || !this.attached.has(s.page)) return;
    await s.page.evaluate((m) => (window as any).__pbFromHost?.(m), msg).catch(() => {});
  }

  // ---- chat ----

  async say(from: 'agent' | 'person', text: string, file?: string, anchor?: string): Promise<Message> {
    const m: Message = {
      id: this.id('m'),
      from,
      text,
      at: Date.now(),
      read: false,
      ...(anchor ? { anchor } : {}),
    };
    if (file) {
      // Attachments travel inline to every page and subscriber, so they are kept small.
      const size = statSync(file).size;
      if (size > ATTACHMENT_LIMIT)
        throw new PbError(
          'E_INPUT',
          `the file is ${Math.round(size / 1e6)} MB; chat attachments are at most 5 MB`,
          {
            possibleCause: 'the file may be too large for a chat attachment (a link or a smaller file fits)',
          },
        );
      const data = readFileSync(file);
      m.file = {
        name: basename(file),
        url: `data:application/octet-stream;base64,${data.toString('base64')}`,
      };
    }
    this.messages.push(m);
    if (from === 'person') this.log('chat', { id: m.id, text: m.text });
    if (from === 'person') for (const w of [...this.#replyWaiters]) w.resolve([m]);
    await this.push();
    return m;
  }

  waitReply(ms: number): Promise<Message[]> {
    return waiter(ms, 'reply from the person', this.#replyWaiters);
  }

  markRead(ids: string[]): void {
    for (const m of this.messages) if (ids.includes(m.id)) m.read = true;
    this.emit('event', { type: 'read', ids });
  }

  // ---- questions ----

  ask(
    s: Session | undefined,
    text: string,
    opts: { choices?: string[]; input?: 'text' | 'file'; timeout: number },
  ): { id: string; answer: Promise<unknown> } {
    const qn: Question = { id: this.id('q'), text, choices: opts.choices, input: opts.input, at: Date.now() };
    const answer = new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.questions.delete(qn.id);
        this.log('timeout', { id: qn.id });
        reject(new PbError('E_TIMEOUT', 'the person did not answer in time'));
        // Take the card away everywhere, as after an answer: it can no longer be answered.
        this.emit('event', { type: 'answered', qid: qn.id, expired: true });
        for (const x of this.sessions.sessions.values())
          void this.toPage(x, { type: 'answered', qid: qn.id });
      }, opts.timeout);
      this.questions.set(qn.id, { ...qn, resolve, reject, timer });
      void this.toPage(s, { type: 'question', question: qn });
    });
    // A caller that does not wait still gets the answer (or the timeout) as an event.
    answer.catch(() => {});
    return { id: qn.id, answer };
  }

  async answer(qid: string, value: unknown): Promise<void> {
    const qn = this.questions.get(qid);
    if (!qn) throw new PbError('E_NOT_FOUND', `no open question ${qid}`);
    clearTimeout(qn.timer);
    this.questions.delete(qid);
    let out = value;
    if (value && typeof value === 'object' && 'data' in value) {
      const v = value as { name: string; data: string };
      const dir = join(this.cwd, '.playblocks', 'uploads');
      mkdirSync(dir, { recursive: true });
      const file = join(dir, `${Date.now()}-${basename(v.name)}`);
      writeFileSync(file, Buffer.from(v.data, 'base64'));
      out = { file };
    }
    qn.resolve(out);
    this.log('answer', { id: qid, value: out });
    this.emit('event', { type: 'answered', qid });
    for (const s of this.sessions.sessions.values()) await this.toPage(s, { type: 'answered', qid });
  }

  // ---- placements, pointing, walkthroughs ----

  async place(s: Session, items: Placement[], replace: boolean): Promise<Placement[]> {
    const url = s.page && !s.page.isClosed() ? pageKey(s.page.url()) : undefined;
    const gen = this.docGen(s);
    for (const p of items) {
      if (p.ref && url && !p.url) p.url = url;
      if (p.gen === undefined) p.gen = gen;
    }
    this.placements = replace ? items : [...this.placements, ...items];
    if (replace) this.#ids.clear();
    for (const p of items) {
      if (p.ref && s.last?.nodes.some((n) => n.ref === p.ref))
        this.#ids.set(p.id, identityOf(s.last, p.ref, { live: s.driver.liveOf?.()?.(p.ref) }));
    }
    await this.toPage(s, { type: 'place', placements: this.placementsFor(s) });
    return this.placements;
  }

  /** A placement's element left the page: find it again, or mark the placement lost. */
  async relocate(s: Session, id: string): Promise<void> {
    const p = this.placements.find((x) => x.id === id);
    if (!p?.ref) return;
    const old = this.#ids.get(id);
    let ref: string | undefined;
    if (old) {
      // Give a re-rendering page a moment to put the new element in place.
      for (let i = 0; i < 3 && !ref; i++) {
        if (i) await new Promise((r) => setTimeout(r, 150));
        const snap = await this.sessions.snap(s).catch(() => undefined);
        if (!snap) break;
        try {
          const liveOf = s.driver.liveOf?.();
          ref = replay(snap, old, { liveOf }).ref;
          this.#ids.set(id, identityOf(snap, ref, { live: liveOf?.(ref) }));
        } catch {}
      }
    }
    if (ref) {
      p.ref = ref;
      p.lost = undefined;
      this.log('found', { id, ref });
      this.emit('event', { type: 'found', id, ref });
    } else {
      p.lost = true;
      this.log('lost', { id, ref: p.ref });
      this.emit('event', { type: 'lost', id, ref: p.ref });
    }
    await this.toPage(s, { type: 'place', placements: this.placementsFor(s) });
  }

  /** Whether each placement can be seen, why not, and what it overlaps (from the page). */
  /** A reload's re-anchoring under way, per page: a report waits for it to land. */
  #settling = new WeakMap<object, Promise<void>>();

  async report(s: Session): Promise<Record<string, Record<string, unknown>>> {
    if (s.page) await this.#settling.get(s.page);
    if (!s.page || !this.attached.has(s.page)) return {};
    const list = (await s.page
      .evaluate(() => (window as any).__pbOverlay?.report?.() ?? [])
      .catch(() => [])) as Record<string, unknown>[];
    return Object.fromEntries(list.map((r) => [String(r.id), r]));
  }

  waitPoint(ms: number): Promise<Record<string, unknown>> {
    return waiter(ms, 'element pointed at', this.#pointWaiters);
  }

  waitDid(ms: number): Promise<string> {
    return waiter(ms, 'step done by the person', this.#didWaiters);
  }

  /** Map an element the overlay remembered (window.__pbRecEls[i]) to a snapshot node. */
  /** Start a new recording: the steps of the last one are gone (the panel and record start). */
  startRecording(): void {
    this.recorded.length = 0;
    this.recording = true;
  }

  /**
   * Stop a recording with nothing lost (the panel's button and record stop). Every attached page
   * and frame is asked to flush first: a field the person typed into and has not left yet sends
   * its text, which its change event would send only later. Then the actions the pages sent
   * before they answered are turned into steps, in order, and only then does recording end.
   */
  async stopRecording(): Promise<void> {
    if (this.recording) {
      for (const { id } of this.sessions.list()) {
        const page = this.sessions.get(id).page;
        // A page held by a dialog answers nothing, and a closed one has nothing left to send.
        if (!page || !this.attached.has(page) || page.isClosed() || this.sessions.get(id).watch?.openDialog)
          continue;
        await page.evaluate(() => (window as any).__pbRecFlush?.()).catch(() => undefined);
        await this.#worlds.get(page)?.call('() => window.__pbRecFlush?.()', null);
      }
      // What a page sent before its flush returned is already queued; an action being turned
      // into a step may queue no more, so the queue is drained until it stays the same.
      for (let q = this.#recQueue; ; q = this.#recQueue) {
        await q;
        if (q === this.#recQueue) break;
      }
    }
    this.recording = false;
  }

  async nodeOf(
    s: Session,
    index: number,
    at?: FrameAt,
  ): Promise<{ snap: Snapshot; node: SNode } | undefined> {
    const snap = await this.sessions.snap(s);
    const ref = at
      ? await this.#worlds.get(s.page!)?.refOf(at, index)
      : await s.page!.evaluate(
          ([i, key]) =>
            (window as any)[Symbol.for(key)]?.byEl.get((window as any).__pbRecEls?.[i]) as string | undefined,
          [index, 'playblocks.refs'] as const,
        );
    if (!ref) return undefined;
    // Clicks often land on an inner span: use the nearest named, meaningful ancestor.
    let n: SNode | undefined = snap.node(ref);
    for (let k = 0; k < 4 && n && (!n.name || n.role === 'generic'); k++)
      n = n.parent ? snap.node(n.parent) : undefined;
    return { snap, node: n?.name ? n : snap.node(ref) };
  }

  async #record(s: Session, msg: Record<string, unknown>, at?: FrameAt): Promise<void> {
    let hit = await this.nodeOf(s, Number(msg.el), at).catch(() => undefined);
    const hint = msg.hint as { role: string; name: string; tag: string } | undefined;
    if (!hit && hint?.name) {
      // The page moved on (a submit navigated): describe the element from what the page saw.
      // The page may still be loading: try a few times before giving up on the step.
      let snap: Snapshot | undefined;
      for (let i = 0; i < 10 && !snap; i++) {
        if (i) await new Promise((r) => setTimeout(r, 200));
        snap = await this.sessions.snap(s).catch(() => undefined);
      }
      if (snap)
        hit = { snap, node: { ref: '', role: hint.role, name: hint.name, tag: hint.tag, text: '' } as SNode };
    }
    if (!hit) return;
    // The name the element had when the person acted: the snapshot is taken after the page's own
    // handler ran, and a button that renames itself ("Save" to "Saved") would be recorded by its
    // new name.
    if (hint?.name && hit.node.name !== hint.name && hit.node.role === hint.role)
      // The words it showed when clicked are the ones a person read: no shown-name check after it changed.
      hit = { snap: hit.snap, node: { ...hit.node, name: hint.name, el: undefined as unknown as Element } };
    const step = describeAction(
      hit.snap,
      hit.node,
      String(msg.action),
      msg.value as string,
      msg.key as string,
    );
    this.recorded.push(step);
    this.log('recorded', { ...step });
    this.emit('event', { type: 'recorded', step });
  }

  // ---- messages from the page ----

  async fromPage(s: Session, msg: Record<string, unknown>, at?: FrameAt): Promise<void> {
    switch (msg.type) {
      case 'ready':
        // A child frame's recorder and shield: it only needs to know who drives.
        if (at) await this.toFrames(s, at);
        else await this.push(s);
        break;
      case 'chat':
        await this.say('person', String(msg.text));
        break;
      case 'read':
        this.markRead(msg.ids as string[]);
        break;
      case 'answer':
        await this.answer(String(msg.qid), msg.value);
        break;
      case 'zoom':
        await this.zoom(s, Number(msg.x), Number(msg.y), Number(msg.r ?? 40));
        break;
      case 'pick': {
        const hit = await this.nodeOf(s, Number(msg.el)).catch(() => undefined);
        const attrs = (msg.attrs ?? {}) as Record<string, string>;
        const hint = msg.hint as { role: string; name: string; tag: string } | undefined;
        const node = hit?.node;
        const role = node?.role ?? hint?.role ?? 'generic';
        const name = node?.name ?? hint?.name ?? '';
        const sentence = hit ? describeAction(hit.snap, hit.node, 'click').sentence : undefined;
        await this.addToPalette({
          ...(sentence ? { phrase: sentence.replace(/^click /, '') } : {}),
          ...(ROLE_CATEGORY[role] ? { category: ROLE_CATEGORY[role] } : {}),
          role,
          name,
          attrs,
          url: s.page?.url(),
        });
        break;
      }
      case 'unpick':
        await this.removeFromPalette(String(msg.id));
        break;
      case 'do': {
        const f = this.doers.get(String(msg.pid));
        if (!f) break;
        this.log('guide.do', { id: String(msg.pid) });
        await f().catch((e: Error) => this.say('agent', `I couldn't do that step: ${e.message}`));
        break;
      }
      case 'popout':
        // The browser can't pop the panel out itself: the Workbench opens its chat window.
        this.log('chat', { popped: 'chat window' });
        this.emit('event', { type: 'popped', how: 'chat window' });
        await this.onPopout?.().catch(() => {});
        break;
      case 'popped':
        this.log('chat', { popped: String(msg.how) });
        this.emit('event', { type: 'popped', how: String(msg.how) });
        break;
      case 'dock':
        this.log('chat', { docked: true });
        this.emit('event', { type: 'docked' });
        break;
      case 'take-control':
        this.log('control', { who: 'person' });
        this.control = 'person';
        await this.push();
        break;
      case 'check': {
        const p = this.placements.find((x) => x.id === msg.pid);
        if (p?.items?.[Number(msg.i)]) p.items[Number(msg.i)].done = !!msg.done;
        this.log('check', { id: msg.pid, i: Number(msg.i), done: !!msg.done });
        this.emit('event', { type: 'checklist', id: msg.pid, items: p?.items });
        break;
      }
      case 'lost':
        await this.relocate(s, String(msg.id));
        break;
      case 'did':
        for (const w of [...this.#didWaiters]) w.resolve(String(msg.ref));
        break;
      case 'point': {
        const hit = await this.nodeOf(s, Number(msg.el));
        const info = hit
          ? {
              ref: hit.node.ref,
              role: hit.node.role,
              name: hit.node.name,
              identity: identityOf(hit.snap, hit.node.ref).strategies,
            }
          : { ref: null };
        this.log('point', info);
        this.emit('event', { type: 'pointed', ...info });
        for (const w of [...this.#pointWaiters]) w.resolve(info);
        break;
      }
      case 'rec-start':
        // The panel's Record button starts afresh, as the agent's record start does.
        this.startRecording();
        await this.push();
        break;
      case 'rec-stop':
        await this.stopRecording();
        await this.push();
        break;
      case 'rec': {
        // A child frame's recorder always sends; it counts only while recording.
        if (!this.recording) break;
        // In a frame from another origin the agent's mark may not be read in time: what a frame
        // sends while the agent acts is the agent's own.
        if (at && this.#agentActing > 0) break;
        // One recorded action at a time, in the order the page sent them.
        const run = this.#recQueue.then(() => this.#record(s, msg, at));
        this.#recQueue = run.catch(() => {});
        await run;
        break;
      }
      case 'live': {
        const out = this.live
          ? await this.live(s, String(msg.sentence)).catch((e: Error) => {
              // The person reads the reason; Playwright's call log goes to the log.
              this.log('live-error', { sentence: msg.sentence, error: e.message });
              return `failed: ${shortError(e)}`;
            })
          : 'live steps are not available';
        await this.say('agent', out);
        break;
      }
    }
  }
}
