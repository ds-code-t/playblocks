import type { Recipe, RevealAction, SnapshotFile, SNode } from '../snapshot/index.ts';

/**
 * The path the mouse takes to an element: one of the grammar's path adverbs (`straight` when
 * unset). `horizontally` goes along first, then up or down; `vertically` up or down first, then
 * along; any other goes straight.
 */
export type MousePath = string;

/**
 * What a driver does at an element, or at the page: mechanics only, never a word of the grammar.
 * What a word does is its doer's (`src/steps`), which gives these.
 *
 * - `pointer: 'press'`: press and let go, `count` times, with a button and the keys held.
 * - `pointer: 'move'`: move the pointer there, along a path, or `by` so many pixels from where it is.
 * - `pointer: 'down'` and `'up'`: press the mouse's button where it is, or let it go.
 * - `focus`: give it the keyboard focus.
 * - `keys`: press a key or a chord (`Enter`, `Control+A`), at the element or wherever the focus is;
 *   with `hold`, only hold one key down or let it go (a chord held while others are pressed).
 * - `text`: `type` it key by key, `paste` it at once, `replace` what is there (select all, delete,
 *   then type), or `set` the value straight (control tier: no key is pressed); with no element, `set` puts
 *   it in at once where the caret is.
 * - `choose`: pick options of the browser's own list, or an app's, by their labels.
 * - `scroll`: turn the wheel over it by so many pixels.
 * - `files`: give a file input these files.
 *
 * `at` is a point on the page (CSS pixels from its top left) for a press or a move at the page
 * itself: what is drawn rather than listed (a canvas) is reached this way. `on` is where on the element
 * the mouse goes, from the corner inside its border, when that is not its middle (`aimed`). `away` says why
 * no pointer gets to the element (`display none`), which full mode gives something all the same: its press is
 * an event of its own on that very element, and a key or a text goes there only where it takes the focus.
 */
export type Gesture = { on?: Spot; away?: string } & (
  | {
      pointer: 'press';
      button?: 'left' | 'right' | 'middle';
      count?: 1 | 2;
      hold?: string[];
      at?: [number, number];
      /** A text comes after it: a page's scripts get the time they need with the press, and the caret goes to where the text goes on. */
      toType?: true;
    }
  | { pointer: 'move'; path?: MousePath; at?: [number, number]; by?: { x: number; y: number } }
  | { pointer: 'down' | 'up' }
  | { focus: true }
  | { keys: string; hold?: 'down' | 'up' }
  | {
      text: string;
      how: 'type' | 'paste' | 'replace' | 'set';
      signal?: AbortSignal;
      /** It goes into the field that was just pressed for it (`toType`). */
      pressed?: true;
      /** It holds a masked value: nothing that tells of the gesture (a title in a report) may say it. */
      untold?: boolean;
      /** Hears what the page did with it that the field does not tell afterwards. */
      noted?: (said: string) => void;
      /** Hears that the page wrote a pasted text into its fields itself: the one it was pasted into may hold what it held. */
      filled?: () => void;
    }
  | {
      choose: string[];
      /** Also an option the page takes out of its list (`hidden`), which no person finds in it. */
      unseen?: boolean;
    }
  | { scroll: { dx: number; dy: number } }
  | { files: string[] }
);
type Spot = NonNullable<SNode['spot']>;

/** Where a drag goes, and where on what it starts and ends on the mouse is. */
export interface DragTo {
  ref?: string;
  dx?: number;
  dy?: number;
  path?: MousePath;
  from?: Spot;
  on?: Spot;
}

/** A gesture given to an element whose middle something lies over: its mouse goes to the spot of it that shows. */
export function aimed(g: Gesture, spot: Spot | undefined): Gesture {
  return spot && !('at' in g && g.at) && !buttonGesture(g) ? { ...g, on: spot } : g;
}

/** Whether a gesture holds the mouse's button down or lets it go, where the mouse is. */
export function buttonGesture(g: Gesture): g is { pointer: 'down' | 'up' } {
  return 'pointer' in g && (g.pointer === 'down' || g.pointer === 'up');
}

/** Whether a person could make this gesture: every one but setting a value straight. */
export function humanGesture(g: Gesture): boolean {
  return !('how' in g && g.how === 'set');
}

/** The gesture's kind in one word, for the run log and error messages. */
export function gestureKind(
  g: Gesture,
): 'press' | 'move' | 'down' | 'up' | 'focus' | 'keys' | 'text' | 'choose' | 'scroll' | 'files' {
  if ('pointer' in g) return g.pointer;
  if ('focus' in g) return 'focus';
  if ('keys' in g) return 'keys';
  if ('text' in g) return 'text';
  if ('choose' in g) return 'choose';
  if ('scroll' in g) return 'scroll';
  return 'files';
}

/**
 * Runs the part of an input that waits for its element to be ready, which may be called off by its signal: nothing
 * was given then.
 */
export type MayWait = (act: (off: AbortSignal) => Promise<void>) => Promise<void>;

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
  /**
   * Give a gesture at an element by ref from the latest snapshot, or at `page` itself. A driver that waits for the
   * element to be ready for it does so in `waits`.
   */
  act(ref: string, gesture: Gesture, waits?: MayWait): Promise<void>;
  /**
   * Press on an element and move to another element (to.ref) or by an offset (to.dx, to.dy), then
   * let go, the way a person drags. `from` and `on`: where on the one and on the other, when that is not
   * its middle. What is dragged is waited for in `waits`, as for a press.
   */
  drag?(ref: string, to: DragTo, waits?: MayWait): Promise<void>;
  /** Perform reveal actions the way a person would. */
  reveal(steps: RevealAction[]): Promise<void>;
  wait(cond: WaitCondition, timeoutMs?: number): Promise<void>;
  /**
   * The live element behind each ref of the latest snapshot (in a browser the ref itself, made from DevTools' backend node id), for the
   * identity check's first link; absent where the capture does not know it.
   */
  liveOf?(): ((ref: string) => string | undefined) | undefined;
  /** A picture to keep, or one only measured and thrown away (`measured`: nothing is painted over). */
  screenshot(opts?: { fullPage?: boolean; measured?: boolean }): Promise<Buffer>;
  /**
   * Desktop only: draw these over the app in a see-through, always-on-top window that lets
   * clicks through and never takes the focus; an empty list takes the overlay away.
   */
  overlay?(items: OverlayItem[]): Promise<void>;
  close(): Promise<void>;
}
