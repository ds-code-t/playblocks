// The surface: the only thing a word's doer touches. It knows no word of the grammar, only
// mechanics: the frame (the stored tree of the app now), visiting the elements a step names, giving
// a gesture, and a browser's own controls where there are some. Two adapters give it: the page
// (`pageadapter.ts`, Playwright's locators and real input) and a driver acting by ref
// (`driveradapter.ts`, desktops, remote machines and the Workbench's `step`).
import type { NamedElement } from '../data/index.ts';
import type { Gesture, MousePath } from '../driver/index.ts';
import { PbError, type Level } from '../registry/index.ts';
import type { LookMode, Snapshot } from '../snapshot/index.ts';
import type { WentIn } from '../watch/index.ts';
import type { StepAction, Target } from './grammar.ts';

/** Among a look's states: a box ticked partly (a dash), neither checked nor unchecked. */
export const PARTLY = 'partly checked';

/**
 * What a person sees of an element: its role (`checkbox`, `combobox`, `textbox` …), its states
 * (`checked`, `disabled`, `editable` for a box that takes typing, `PARTLY` for one ticked partly) and the
 * value it holds, as the field has it (a number field's with a point, whatever the locale).
 */
export interface Look {
  role: string;
  states: readonly string[];
  value?: string;
  /** For a field drawn in parts, what they make: a `date`, a `time`, a `month`, a `week`, a `datetime-local`. */
  inParts?: string;
  /** It is the browser's own field for a number, which holds one the way a program writes it (`1.5`). */
  number?: true;
  /** A drop-down the page draws round its text box: its value is what is chosen, not what is typed. */
  list?: true;
}

/** A list the page draws itself (no `<select>`), as it shows now. */
export interface ShownList<H> {
  /** Whether it is open, where it says so. */
  open?: boolean;
  /** The options are in it, or in what it opens; else they are all that show, whosever they are. */
  own: boolean;
  options: { ref: string; words: string; chosen: boolean; hit(): Promise<H> }[];
  /** It only suggests: what is typed is meant to stand without it (a `<datalist>`, a box to search with, a text of several lines, a calendar). */
  aside?: true;
  /** It holds several at once, where it says so or shows more than one chosen: a press on a chosen one takes that away. */
  several?: true;
  /** How far the wheel takes it to its next options (CSS pixels), up and down, where it goes on. */
  up?: number;
  down?: number;
  /** The option the wheel is turned over: in the middle of those in sight, since a list keeps the one under the mouse whole. */
  over?(): Promise<H>;
  /** The arrow that opens it, where a press on what it stands beside is there to type in. */
  arrow?(): Promise<H>;
}

/** What was read off an element, and for a value which of the ways to tell one it was read by. */
export interface Read {
  value: unknown;
  by?: string;
}

/**
 * What a person sees of an element now, as a claim reads it: its text, what it holds, its states
 * and the rest. Each adapter reads it its own way; a check reads only this.
 */
export interface Seen {
  tag: string;
  /** What a person reads of it: its rendered text. */
  text: string;
  /** What it holds when it holds a value of its own: what is typed in a field, the options chosen in a dropdown. */
  held?: string;
  /** Its value (a field's typed value), a number as a person of the locale writes it. */
  value?: string;
  /**
   * What it holds, as `word` compares it with a value: ticked or not for a box, a radio button or a switch, else
   * what is typed or chosen in it, or its text. A word that looks into a text (`contains`) reads the words on
   * a box. Undefined for what is drawn with no words (a picture), whose value nothing tells.
   */
  holds(word: string, type?: string): unknown;
  /**
   * Each way a claim of its words is asked of it, what it holds first: what no field is says too what a person
   * reads there with the words its style draws (`42 kg`), and a Text says all that it is called by.
   */
  says(word: string, type?: string): unknown[];
  /** A disclosure's state: open (true) or shut (false); undefined when it is none. */
  expanded?: boolean;
  /** The app's own window: nothing above it is a window (a desktop's). */
  top?: boolean;
  /** Why a person cannot see it, in a few words, when that is known (covered, too faint to read). */
  why(): Promise<string | undefined>;
  /** Which of these types it is, the first that it is, as the types are found. */
  isA(types: readonly string[]): string | undefined;
  /** A state, by the type's own way, the project's or the state table; one nothing says how to tell is an error. */
  state(word: string, type?: string): Promise<boolean>;
  /** What it is read as: a member of it (`memberRead`), its text, or its value, by its type's own way. */
  read(as?: string, type?: string): Read;
}

/** A browser's own controls: going to an address, back, forward, reloading. */
export interface PageControls {
  goto(url: string): Promise<unknown>;
  back(): Promise<unknown>;
  forward(): Promise<unknown>;
  reload(): Promise<unknown>;
  /** The browser's own last dialog: what it said, and whether that is over. */
  dialog?(): OwnDialog | undefined;
}

/** A dialog of the browser's own (an alert, a question); `over`: something else was done since. */
export interface OwnDialog {
  readonly said: string;
  readonly over?: boolean;
}

/**
 * Where a step's words are done. `H` is the adapter's own hold on an element (a locator, a node of
 * the latest snapshot); a doer only hands it back.
 */
export interface Surface<H = unknown> {
  /** How far this adapter reaches into the app (principle 19). */
  readonly level: Level;
  /** The tags of where it runs (`browser`, `desktop`, `windows` …), for a tag's own way of a word. */
  readonly tags: readonly string[];
  /** The latest frame: the app's tree now, as the snapshot engine reads it. */
  frame(): Promise<Snapshot>;
  /**
   * Visit the element a step's thing names, found, waited for and revealed by the settings in
   * force, or each one when it names every one (each found again before its turn).
   */
  each(a: StepAction, thing: Target, visit: (hit: H) => Promise<unknown>): Promise<void>;
  /** How many elements a thing names now. */
  count(a: StepAction, thing: Target): Promise<number>;
  /**
   * The elements a thing names now, without waiting or revealing (none is an answer); hidden ones
   * too in `full`. The first is `it` for the phrase after.
   */
  now(a: StepAction, thing: Target, mode?: LookMode): Promise<H[]>;
  /**
   * What a check found: `it` and `them` for the phrase after are these elements, one or a group
   * (none leaves nothing to refer to).
   */
  them(hits: H[]): Promise<void>;
  /** How many of those `it` stands for a look at it (`now`), which gave these, did not give: they are not there. */
  gone(hits: H[]): Promise<number>;
  /** Of how many that are there one of those could be any, where nothing tells which: nobody can say it is gone. */
  mayBe(hits: H[]): Promise<number>;
  /** Why a thing not found may stand somewhere else on the page (it is looked for in the Main Area). */
  elsewhere(thing: Target): Promise<string | undefined>;
  /** What a person sees of an element now; undefined when it is gone. */
  seen(hit: H): Promise<Seen | undefined>;
  /** The same of an element a look has just given (`now`), as that look has it: each of a set is told from one frame. */
  told(hit: H): Promise<Seen | undefined>;
  /** An element kept as it is now, with the words that find it again and the type they name. */
  kept(hit: H, words: string, type?: string): Promise<NamedElement>;
  /** The first element inside one that a query names (a disclosure's summary, a Close Button). */
  inside(hit: H, q: string): Promise<H | undefined>;
  /** Ask an element to do something its own way, by a script in the page; only a surface with scripts in the page has it. */
  own?(hit: H, how: 'show' | 'close'): Promise<void>;
  /** The address and the title now. */
  where(): Promise<{ url: string; title: string }>;
  /** Whether an element is one of these types (the first that it is), as the types are found. */
  isA(hit: H, types: readonly string[]): Promise<string | undefined>;
  /** Give one gesture at an element, or where the focus is (no element). */
  input(at: H | undefined, g: Gesture): Promise<void>;
  /**
   * Press on an element, move to another (or by an offset) along a path, and let go, the way a
   * person drags.
   */
  drag(from: H, to: H | { by: { x: number; y: number } }, path: MousePath): Promise<void>;
  /** What a person sees of an element now: its role, its states and the value it holds. */
  look(hit: H): Promise<Look>;
  /**
   * Take note of the very element that a text is about to go into; what comes back says whether the page drew it
   * away before it was in it. A browser's page alone tells it.
   */
  drawnAway?(hit: H): Promise<(it: WentIn) => Promise<boolean>>;
  /** The list an element is, or opens, where the page draws it itself; undefined for the system's own. */
  list(hit: H): Promise<ShownList<H> | undefined>;
  /**
   * Follow what the app asks its server from now on, while it `counts`, until it is stopped: whether it
   * waits for an answer. There is none where nothing tells.
   */
  asks?(counts: () => boolean): { open(): boolean; stop(): void };
  /** Bring an element into view as a person does (the wheel), or say it cannot be. */
  show(hit: H): Promise<void>;
  /** The element the context in force gives, when it takes text (`in the "Notes" Textbox, enter "hi"`). */
  here(): Promise<H | undefined>;
  /** The browser's own controls, where the surface has a browser page. */
  readonly page?: PageControls;
}

/** The browser's controls of a surface, or the word's clear refusal where it has none. */
export function pageControls(s: Surface, word: string): PageControls {
  if (s.page) return s.page;
  throw new PbError(
    'E_UNSUPPORTED',
    `"${word}" needs a browser page; this is a ${s.tags[0] ?? 'surface'} with none`,
    {
      possibleCause:
        'the step may be running in an app, not a browser ("switch to the 1st Browser" moves to one)',
    },
  );
}
