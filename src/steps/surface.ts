// The surface: the only thing a word's doer touches. It knows no word of the grammar, only
// mechanics: the frame (the stored tree of the app now), visiting the elements a step names, giving
// a gesture, and a browser's own controls where there are some. Two adapters give it: the page
// (`pageadapter.ts`, Playwright's locators and real input) and a driver acting by ref
// (`driveradapter.ts`, desktops, remote machines and the Workbench's `step`).
import type { Gesture, MousePath } from '../driver/index.ts';
import { PbError, type Level } from '../registry/index.ts';
import type { Snapshot } from '../snapshot/index.ts';
import type { StepAction, Target } from './grammar.ts';

/**
 * What a person sees of an element: its role (`checkbox`, `combobox`, `textbox` …), its states
 * (`checked`, `disabled`, `editable` for a box that takes typing), the value it holds and what a
 * person reads of it (a field's value, else its text).
 */
export interface Look {
  role: string;
  states: readonly string[];
  value?: string;
  text?: string;
}

/** A browser's own controls: going to an address, back, forward, reloading. */
export interface PageControls {
  goto(url: string): Promise<unknown>;
  back(): Promise<unknown>;
  forward(): Promise<unknown>;
  reload(): Promise<unknown>;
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
  /** Give one gesture at an element, or where the focus is (no element). */
  input(at: H | undefined, g: Gesture): Promise<void>;
  /**
   * Press on an element, move to another (or by an offset) along a path, and let go, the way a
   * person drags.
   */
  drag(from: H, to: H | { by: { x: number; y: number } }, path: MousePath): Promise<void>;
  /** What a person sees of an element now: its role, its states and the value it holds. */
  look(hit: H): Promise<Look>;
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
