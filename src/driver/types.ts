import type { Recipe, RevealAction, SnapshotFile } from '../snapshot/index.ts';

export type ActionName =
  | 'click'
  | 'dblclick'
  | 'rightclick'
  | 'hover'
  | 'focus'
  | 'type'
  | 'clear'
  | 'fill'
  | 'paste'
  | 'press'
  | 'select'
  | 'check'
  | 'uncheck'
  | 'scroll'
  | 'upload';

/** Actions a person can do. Everything else (fill) is control tier. */
export const HUMAN_ACTIONS: ReadonlySet<ActionName> = new Set<ActionName>([
  'click',
  'dblclick',
  'rightclick',
  'hover',
  'focus',
  'type',
  'clear',
  'paste',
  'press',
  'select',
  'check',
  'uncheck',
  'scroll',
  'upload',
]);

export const ACTION_NAMES: readonly ActionName[] = [...HUMAN_ACTIONS, 'fill'];

/**
 * The path the mouse takes to an element: one of the grammar's path adverbs (`straight` when
 * unset). `horizontally` goes along first, then up or down; `vertically` up or down first, then
 * along; any other goes straight.
 */
export type MousePath = string;

export interface Action {
  name: ActionName;
  /** Text to type or fill. */
  text?: string;
  /** Key or chord for press, e.g. "Enter" or "Control+A". */
  key?: string;
  /** Option labels for select. */
  values?: string[];
  dx?: number;
  dy?: number;
  /** A point on the page (CSS pixels from its top left): a click, double-click or hover there, on the page itself. */
  at?: [number, number];
  files?: string[];
  /** Stops a long action (typing) between chunks when the caller has gone (the client disconnected). */
  signal?: AbortSignal;
  /** The path the mouse takes to the element (hover). */
  path?: MousePath;
}

export type WaitCondition =
  | { ms: number }
  | { text: string; gone?: boolean }
  | { load: 'load' | 'domcontentloaded' | 'networkidle' };

/**
 * Something drawn over a desktop app: a highlight, border, arrow, label, badge,
 * comment, question card or checklist, lined up with an element (ref) or, with no ref, the window's
 * top right corner. The same kinds the page overlay draws.
 */
export interface OverlayItem {
  kind: string;
  ref?: string;
  text?: string;
  n?: number;
  items?: { text: string; done?: boolean }[];
  /** A question card's choices. */
  choices?: string[];
}

/**
 * One interface for every target (browser pages, desktop windows). Drivers produce
 * snapshot input and perform actions; querying, human view, and identity live in
 * the snapshot engine.
 */
export interface Driver {
  readonly kind: 'browser' | 'desktop';
  /** Capture the canonical tree with capture attributes. Refs stay valid until the next snapshot. */
  /** The composite now; a recipe says how much to gather; drivers ignore parts that do not apply. */
  snapshot(recipe?: Recipe): Promise<SnapshotFile>;
  /** Count live matches of a native locator (CSS or XPath for browsers, native path for desktops). */
  find(locator: string): Promise<number>;
  /** Act on an element by ref from the latest snapshot. */
  act(ref: string, action: Action): Promise<void>;
  /**
   * Press on an element and move to another element (to.ref) or by an offset (to.dx, to.dy), then
   * let go, the way a person drags.
   */
  drag?(ref: string, to: { ref?: string; dx?: number; dy?: number; path?: MousePath }): Promise<void>;
  /** Perform reveal actions the way a person would. */
  reveal(steps: RevealAction[]): Promise<void>;
  wait(cond: WaitCondition, timeoutMs?: number): Promise<void>;
  /**
   * The live element behind each ref of the latest snapshot (in a browser the ref itself, made from DevTools' backend node id), for the
   * identity check's first link; absent where the capture does not know it.
   */
  liveOf?(): ((ref: string) => string | undefined) | undefined;
  screenshot(opts?: { fullPage?: boolean }): Promise<Buffer>;
  /**
   * Desktop only: draw these over the app in a see-through, always-on-top window that lets
   * clicks through and never takes the focus; an empty list takes the overlay away.
   */
  overlay?(items: OverlayItem[]): Promise<void>;
  close(): Promise<void>;
}
