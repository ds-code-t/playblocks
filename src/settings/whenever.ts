// The whenever rows a block carries beside its settings: what runs before and after each phrase and
// each step (hooks), and the events, timers and watchdogs (triggers). Whenever lines fill them; a
// block switches a named one with the `whenever` setting. What each does when it fires is the
// runner's (src/steps/hooks.ts, src/steps/triggers.ts).

/** The four moments a hook can run at. */
export const HOOK_MOMENTS = ['beforePhrase', 'afterPhrase', 'beforeStep', 'afterStep'] as const;
export type HookMoment = (typeof HOOK_MOMENTS)[number];

/** One hook item: a built-in action (do), or a sentence to run (step, or run "<flow>"). */
/** One whenever row on a moment: a step to run (a row's own), or one of PlayBlocks' built-in items. */
export interface HookItem {
  do?: string;
  step?: string;
  when?: {
    position?: 'first' | 'last' | 'only' | 'any';
    verbs?: string[];
    kinds?: ('page' | 'element' | 'check' | 'wait')[];
    status?: 'passed' | 'failed';
  };
  /** A default row that is off until a block switches it on (whenever: { name: 'on' }). */
  off?: true;
}

/** One health check as a block attaches it (built-in by name, or the project's own). */
export interface HealthItem {
  /** A built-in check: network, browsers, versions, machines. */
  check?: string;
  /** Or: this address answers (with this status; any 2xx or 3xx by default). */
  url?: string;
  status?: number;
  /** Or: this named service call answers without an error. */
  call?: string;
  /** Or (below the master block): this step works. */
  step?: string;
  /** What a failing check does: warn (default) or stop the run (or the test, below the master block). */
  onFail?: 'warn' | 'stop';
  /** When, on the master block: start, launch (default), end. */
  at?: ('start' | 'launch' | 'end')[];
  /** At the end: run only when these signals were hit at least this often in the run. */
  ifSignals?: Record<string, number>;
  /** For people and agents: what a failure means. */
  about?: string;
}

/** Hooks by moment, each a map of named items; 'off' switches an inherited item off. */
export type Hooks = Partial<Record<HookMoment, Record<string, HookItem | 'off'>>>;
/** Hooks as a block sets them: also inherit: false to start a moment empty. */
export type HooksPatch = Partial<Record<HookMoment, Record<string, HookItem | 'off' | boolean>>>;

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
  /** Fire at most once (per test). */
  once?: boolean;
  /** At least this many ms between firings. */
  gap?: number;
  /** Start checking only this many ms after the test started. */
  delay?: number;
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
      'A screenshot after each page interaction (a phrase that navigates, clicks or types), captioned "after: <phrase>". On by default.',
    example: "whenever: { screenshot: 'off' }",
  },
  'freeze page': {
    about: 'A frozen copy of the page before each element action, for picture mode. On by default.',
    example: "whenever: { 'freeze page': 'off' }",
  },
  'loop limit': {
    about:
      'Stops a loop that runs too long: more than 1000 passes or 10 minutes fails the step. On by default.',
    example: "whenever: { 'loop limit': 'off' }",
  },
  'wait for loading': {
    about: 'Waits for loading to finish (the Loading element type) before each phrase. Off by default.',
    example: "whenever: { 'wait for loading': 'on' }",
  },
  'accessibility snapshot': {
    about: 'The page as a screen reader sees it, attached as text after each step. Off by default.',
    example: "whenever: { 'accessibility snapshot': 'on' }",
  },
  'audit snapshot': {
    about:
      "A Lighthouse snapshot of the page after each step, in the test's audit report. Workbench runs only; off by default.",
    example: "whenever: { 'audit snapshot': 'on' }",
  },
  pause: {
    about: 'Stops after each step like a breakpoint until Continue. Workbench runs only; off by default.',
    example: "whenever: { pause: 'on' }",
  },
};
