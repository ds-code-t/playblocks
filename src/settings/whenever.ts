// The whenever rows a block carries beside its settings: what runs before and after each phrase and
// each step (hooks), and the events, timers and watchdogs (triggers). Whenever lines fill them; a
// block switches a named one with the `whenever` setting. What each does when it fires is the
// runner's (src/steps/hooks.ts, src/steps/triggers.ts).

/** The four moments a hook can run at. */
export const HOOK_MOMENTS = ['beforePhrase', 'afterPhrase', 'beforeStep', 'afterStep'] as const;
export type HookMoment = (typeof HOOK_MOMENTS)[number];

/** One whenever row on a moment: a step to run (a row's own), or one of PlayBlocks' built-in items. */
export interface HookItem {
  do?: string;
  step?: string;
  /** What the given lines above its whenever line named, for its step alone. */
  names?: Record<string, unknown>;
  when?: {
    position?: 'first' | 'last' | 'only' | 'any';
    verbs?: string[];
    kinds?: ('page' | 'element' | 'check' | 'wait')[];
    status?: 'passed' | 'failed';
  };
  /** A default row that is off until a block switches it on (whenever: { name: 'on' }). */
  off?: true;
  /** Fire at most once (per test). */
  once?: boolean;
  /** At least this many ms between firings. */
  gap?: number;
  /** Start only this many ms after the test started. */
  delay?: number;
}

/** Hooks by moment, each a map of named items; 'off' switches an inherited item off. */
export type Hooks = Partial<Record<HookMoment, Record<string, HookItem | 'off'>>>;
/** Hooks as a block sets them: also inherit: false to start a moment empty. */
export type HooksPatch = Partial<Record<HookMoment, Record<string, HookItem | 'off' | boolean>>>;

/** PlayBlocks' default whenever rows on the moments, each named; the off ones are switched on by name. */
export const DEFAULT_HOOKS: Hooks = {
  beforePhrase: {
    'keep page': { do: 'keep page', when: { kinds: ['element'] } },
    'wait for loading': { do: 'wait for loading', off: true },
  },
  afterPhrase: { screenshot: { do: 'screenshot', when: { kinds: ['page'] } } },
  afterStep: {
    'accessibility snapshot': { do: 'accessibility snapshot', off: true },
    'audit snapshot': { do: 'audit snapshot', off: true },
    pause: { do: 'pause', off: true },
  },
};

/** Merge hooks by name: a patch adds items, merges into an inherited item of the same name, switches one off, or starts a moment empty. */
export function mergeHooks(into: Hooks, p: HooksPatch | undefined): Hooks {
  if (!p) return into;
  const out: Hooks = { ...into };
  for (const m of HOOK_MOMENTS) {
    const patch = p[m];
    if (!patch) continue;
    const base: Record<string, HookItem | 'off'> = patch.inherit === false ? {} : { ...(into[m] ?? {}) };
    for (const [name, it] of Object.entries(patch)) {
      if (name === 'inherit') continue;
      if (it === 'off' || it === false) base[name] = 'off';
      else if (it && typeof it === 'object') {
        const had = base[name];
        base[name] = had && had !== 'off' ? { ...had, ...it } : { ...it };
      }
    }
    out[m] = base;
  }
  return out;
}

const TRIGGER_ON = [
  'url change',
  'page load',
  'page change',
  'every',
  'step time',
  'test time',
  'loop',
  'signal',
  // The page is blocked: a dialog that freezes it (alert,
  // confirm, prompt, "leave this page?"). It fires the moment one opens, not at a safe point: the
  // page answers nothing until then. Its step is the answer: accept, dismiss or answer "…" to the Dialog.
  'page blocked',
] as const;
type TriggerOn = (typeof TRIGGER_ON)[number];

export interface TriggerItem extends HookItem {
  on: TriggerOn;
  /** every: how often, in seconds. */
  seconds?: number;
  /** step time, test time: the limit in ms. loop: the time limit of one loop, in ms. */
  over?: number;
  /** loop: the most passes of one loop. */
  passes?: number;
  /** step time, test time, loop: what follows when the limit is reached. */
  onLimit?: 'fail' | 'end step';
  /** With onLimit: end step, a sentence to run after the step is stopped. */
  cleanup?: string;
  /** signal: the signal it reacts to; it pays for checking it live, after each step, on the text the page shows. */
  signal?: string;
}

export type Triggers = Record<string, TriggerItem | 'off'>;

/** PlayBlocks' default whenever row that is not on a moment (DEFAULT_ROWS says what it is). */
export const DEFAULT_TRIGGERS: Triggers = {
  'loop limit': {
    on: 'loop',
    passes: 1000,
    over: 10 * 60_000,
    onLimit: 'fail',
  },
};

/** Merge triggers by name, as hooks merge: add, merge into an inherited one, or switch one off. */
export function mergeTriggers(into: Triggers, p: Triggers | undefined): Triggers {
  if (!p) return into;
  const out: Triggers = { ...into };
  for (const [name, it] of Object.entries(p)) {
    const had = out[name];
    out[name] = it !== 'off' && had && had !== 'off' ? { ...had, ...it } : it;
  }
  return out;
}

// ---------- at run time ----------
/**
 * PlayBlocks' default whenever rows, by name: what each is and how it reads as a whenever line.
 * Their definitions are the default hooks and triggers below; a block switches one by its name.
 */
export const DEFAULT_ROWS: Record<string, { about: string; example: string }> = {
  screenshot: {
    about:
      'A screenshot after each page interaction (a phrase that navigates, clicks or types), of the page or the app\'s window it was in, captioned "after: <phrase>". On by default.',
    example: "whenever: { screenshot: 'off' }",
  },
  'keep page': {
    about:
      "The page before each element action, kept in the run record as a frame (its tree, and the style sheets and pictures a drawing of it needs, all read from outside the page), for picture mode and the Run view; in a desktop app, its window's tree. On by default.",
    example: "whenever: { 'keep page': 'off' }",
  },
  'loop limit': {
    about:
      "Stops a loop that runs too long, in a line or in code: more than 1000 passes or 10 minutes fails the step. One that says itself how long it runs (`or the Step's round is greater than 5000` after until, max and maxTime of a repeat) goes by that. On by default.",
    example: "whenever: { 'loop limit': 'off' }",
  },
  'wait for loading': {
    about: 'Waits for loading to finish (the Loading element type) before each phrase. Off by default.',
    example: "whenever: { 'wait for loading': 'on' }",
  },
  'accessibility snapshot': {
    about:
      'The page as a screen reader sees it, attached as text after each step that ends on one. Off by default.',
    example: "whenever: { 'accessibility snapshot': 'on' }",
  },
  'audit snapshot': {
    about:
      "A Lighthouse snapshot of the page after each step that ends on one, in the test's audit report. Workbench runs only; off by default.",
    example: "whenever: { 'audit snapshot': 'on' }",
  },
  pause: {
    about: 'Stops after each step like a breakpoint until Continue. Workbench runs only; off by default.',
    example: "whenever: { pause: 'on' }",
  },
};
