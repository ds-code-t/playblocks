import { setCallNetwork } from '../calls/index.ts';
import {
  callProxy,
  chooseCertificate,
  NETWORK_DEFAULTS,
  type NetworkSettings,
  playwrightProxy,
} from '../config/index.ts';
import { join } from 'node:path';
import {
  currentScope,
  HEAP_VALVE_DEFAULT,
  onHeapRelief,
  readBlockFile,
  type Scope,
  useHeapValve,
} from '../data/index.ts';
import { type RecipeSetting, THRESHOLDS, type Thresholds } from '../snapshot/index.ts';
import { PROJECT_PARTS } from '../backbone/index.ts';
import { PACKS, readInclude } from '../describe/index.ts';
import { BLANKS } from '../lexicon/index.ts';
import { PbError } from '../registry/index.ts';
import {
  type LiveTarget,
  recordEvent,
  type SignalDef,
  type SignalScan,
  useLiveTarget,
  type VisualSettings,
} from '../records/index.ts';
import { useMaskShort } from '../template/index.ts';
import {
  MASTER_FILE,
  MASTER_NAME,
  type ProfileBlock,
  type ProfileBodyInput,
  profileBlock,
  readMaster,
  wantProfileBody,
  writeMasterHeader,
} from './master.ts';
import { DEFAULT_TRIGGERS, mergeTriggers, type Triggers } from './triggers.ts';

/** When a joiner drops focus: never, only after text fields and text areas, or after any page interaction. */
export type FocusRule = 'never' | 'text' | 'any';

export interface Settings {
  /** The normal joiner's pause after a page interaction, in ms. */
  phrasePause: number;
  /** The chained joiner's pause, in ms (much shorter). */
  chainedPause: number;
  /** The pause between steps, in ms. */
  stepPause: number;
  /** How long a step waits for an element or a check before failing, in ms (unset: Playwright's). */
  waitTime?: number;
  /** How long an if, while or until condition looks before it counts as false, in ms. */
  conditionLook: number;
  /**
   * Auto-scroll (a setting like any other): steps scroll what they act on and
   * check into view (on, the default). Off: an action on something out of view fails, and `visible`
   * means in the viewport now (`displayed` still means rendered, scrolled away or not).
   */
  autoScroll?: boolean;
  /**
   * `every` on an empty set: fail (the default), warn, or silent. `any` is always
   * silent and `no` is true on an empty set.
   */
  emptyEvery: 'fail' | 'warn' | 'silent';
  /** The gap between checks of a `wait until` or a `repeat until|while` claim, in ms. */
  checkGap: number;
  /** Whether each joiner drops focus between phrases, and when. */
  focus: { normal: FocusRule; chained: FocusRule };
  /**
   * What runs before and after each phrase and each step, by name per moment: the whenever rows on
   * those conditions (PlayBlocks' default rows, and those of the whenever blocks in force). Never
   * written as a setting: whenever lines fill it.
   */
  hooks: Hooks;
  /**
   * The failure recording: a rolling recording kept
   * while a test runs and saved into the diagnosis when it fails. Off everywhere by default.
   */
  diagnosis: DiagnosisLevel | DiagnosisSetting;
  /**
   * The audit toggle: a Lighthouse timespan from the
   * start of the block that switches it on to its end, covering everything nested; a nested block
   * can switch it off or start its own. Workbench runs only: nothing at all on plain runs.
   */
  audit: 'off' | 'on' | AuditSetting;
  /** How long live reserved objects ($BROWSERS, $BROWSER, a project's defineLive) are kept, in ms. */
  liveCache: number;
  /** How full the heap may get (a share of its limit) before the largest saved values move to disk; off. */
  heapValve: number | 'off';
  /**
   * How far finding an element again reads (src/snapshot/same.ts): the most members of a group whose
   * texts are compared (rows), and the most spots read inside one member (spots).
   */
  identity: { rows: number; spots: number };
  /** How a date written 03/04/2026 reads: month first or day first; unset, such a date is not read. */
  dateOrder?: 'month-first' | 'day-first';
  /** The decimal mark numbers are written with: a point (1,234.50) or a comma (1.234,50). */
  decimalMark?: '.' | ',';
  /** Which currency a sign stands for (`$`: USD, CAD, AUD …); a sign no setting names is only itself. */
  currencySigns: Record<string, string>;
  /** The writings that mean no value is there (N/A, null …): a search skips them quietly. */
  blanks: string[];
  /** Live reporting: off, or the dashboard server the block's events go to as they happen. */
  liveReport: 'off' | string | { url: string; tokenEnv?: string };
  /**
   * How long `accept the Dialog` (or dismiss) waits for a desktop dialog to open, in ms (3 s by
   * default).
   */
  dialogWait: number;
  /**
   * Masking in screenshots: masked values are blanked on the page for the instant of
   * each screenshot. On by default; text masking (logs, records) is always on.
   */
  maskScreenshots: boolean;
  /** Mask values shorter than 3 characters in free text too (off: masking every "4" wrecks logs). */
  maskShortValues: boolean;
  /**
   * The other whenever rows in force, by name (src/steps/triggers.ts): events, timers and watchdogs.
   * One built in: "loop limit", the repeat block's passes and time. Never written as a setting.
   */
  triggers: Triggers;
  /**
   * Switching named whenever rows for a block: 'off' switches one off (a default such as
   * screenshot, or a row from above), 'on' switches on a default that is off by default.
   */
  whenever: Record<string, 'on' | 'off'>;
  /**
   * Human mode: strict (default: a step that cannot see its element
   * fails), fallback (that step runs in full mode, with a warning), or full (full mode throughout).
   */
  humanMode: 'strict' | 'fallback' | 'full';
  /**
   * How the Workbench guides a person on a desktop app:
   * `chat window` (default: the separate chat window) or `overlay` (highlights, arrows, labels and
   * question cards drawn over the app in a see-through window that never takes its focus). An agent
   * may choose per session (`guide.mode`).
   */
  desktopGuide: 'chat window' | 'overlay';
  /**
   * Templates still unfilled where a value is used: warn (default: a warning and a
   * flag on the step, named by a later failure), error (the step fails), or off (sent as written;
   * `allow` is read as off).
   */
  unresolved: 'error' | 'warn' | 'off' | 'allow';
  /**
   * A named element's `.live` or `.query` that finds nothing falls back to the other (batch 21,
   * G170): warn (default: the step is flagged and the run log says so), error, or silent.
   */
  namedFallback: 'warn' | 'error' | 'silent';
  /** The comparison where a comparison names none, by its adverb: numerically by default. */
  comparison: string;
  /**
   * The publish block: when the block that sets it
   * finishes (the run, for the master or launch block), its results are added to the target: a
   * GitHub Pages repository or a folder. Off by default; there is never a default target.
   */
  publish: PublishSetting;
  /**
   * The local dashboard: a launch-block setting, on in the Workbench's layer;
   * a plain run turns it on with PLAYBLOCKS_LOCAL_DASHBOARD=true. At the run's end the local
   * dashboard is rebuilt from the run records.
   */
  localDashboard: boolean;
  /**
   * Explaining a failure with the complete copy: when a test fails,
   * the complete offline copy of the page and the composite at that moment go into its diagnosis.
   * On by default with a time budget: 'on' (3 s), 'off', or { budgetMs, cut }.
   */
  failureDiagnosis: 'on' | 'off' | { budgetMs?: number; cut?: number };
  /**
   * When the complete copy (the heavy level of capture: the page itself, reloadable) is kept besides
   * a failure: 'failure' (default; what failure diagnosis does), 'steps'
   * (with every step picture too), 'never'. Inherited like every setting, so it can be forced on
   * one step, a block, a test or the master block.
   */
  completeCopy: 'failure' | 'steps' | 'never';
  /** How much a step picture covers: the page, the browser window, or every screen. */
  pictureReach: 'page' | 'window' | 'screen';
  /**
   * Names inside attributes: the platform prefixes dropped from the front of a name
   * (px, py, pz, and a project's own) and the noise words dropped anywhere (btn, icon, ...), when
   * an id, name, title, href or src names an element; and whether the picture match against the
   * reference icons runs as the last resort for buttons named by their look (on).
   */
  names: { prefixes: string[]; noise: string[]; iconPictures: boolean };
  /**
   * Built-in profiles (called packs until batch 11): switched on per frame by
   * what the frame shows (auto), or pinned on or off by name: { pega: 'on', salesforce: 'off' }.
   */
  builtInProfiles: Record<string, 'auto' | 'on' | 'off'>;
  /**
   * The profile in force: a folder under profiles/ whose element types,
   * with what it includes, sit above the project's own. Empty: none.
   */
  profile: string;
  /**
   * The evaluation setting for vetting a new profile: every identity
   * fallback (found again by text, labels or position, not a trusted attribute) is a warning the
   * dashboard lists for review, not only an info line.
   */
  profileEvaluation: boolean;
  /**
   * Hide the values of secret-looking fields in the files about a failure (off by default). Which
   * fields count is defined in profiles (their secretFields list) over PlayBlocks' own definitions.
   * Values explicitly marked secret (data, the value map) are always hidden, whatever this says.
   */
  hideSecrets: boolean;
  /**
   * Words the blocks around a step change: each block's unnamed profile's grammar (the shape of a
   * grammar.json: words, remove, meanings, templates, kinds), outermost first, proved with the chain.
   */
  grammar: Record<string, unknown>[];
  /**
   * The values of the project's own services: one map per service, by its key, inherited field by
   * field like every setting. What a service is (its fields) is defined in a profile's services;
   * secrets never live here (they come from the environment).
   */
  serviceValues: Record<string, Record<string, unknown>>;
  /**
   * The run's name (as in ReportPortal): set on the master
   * block, recorded on the launch, every run record, the ledger and the dashboard. Default: the
   * project's folder name.
   */
  launchName?: string;
  /**
   * Health checks: named items from one registry, attached
   * at any level. On the master block they run at start, after the launch settings, and at the end;
   * below it, before the block's first step. Each passes, warns or stops the run.
   */
  health: Record<string, HealthItem | 'off'>;
  /**
   * How much the log keeps (diagnostic depth by scope):
   * normal (the default), deep (also finding, waiting, hooks, triggers and full values) or trace.
   * Workbench runs default to deep, kept only on failure.
   */
  logDepth: 'normal' | 'deep' | 'trace';
  /** Deep entries kept onFailure (default: only when the test or the step that raised depth failed) or always. */
  keepDeep: 'onFailure' | 'always';
  /**
   * Signals: things to flag in a run, by name. PlayBlocks'
   * universal ones are on; a block adds its own or switches one off ({ 'client-4xx': 'off' }).
   */
  signals: Record<string, SignalDef | 'off'>;
  /** When signals are scanned: passed tests at the end (end) or only later (later, default); the budget per failed test. */
  signalScan: Partial<SignalScan>;
  /** Screenshots compared step by step: { bigChange, ignore: [[x, y, w, h]], ... }. */
  visual: Partial<VisualSettings>;
  /**
   * The ReportPortal block: results stream live to a ReportPortal server
   * through its official Playwright agent. Off by default; inherited like any setting.
   */
  reportPortal: 'off' | ReportPortalSetting;
  /**
   * The composite recipe for each step's capture: light, step (default), big-page, agent or
   * failure, or { recipe, hits, axNames, closedRoots, picture } to change parts of one.
   */
  composite: RecipeSetting;
  /**
   * What a step may do on its own to reach its target: one
   * switch per kind of reveal. Scrolling is on (a person scrolls without thinking); expanding,
   * opening, selecting a tab, hovering, dismissing a cover and resizing the window are off (the
   * test says them). When a needed reveal is off, the step fails and names what would show it.
   */
  reveal: RevealPermissions;
  /** Visibility cut-offs: opacity, size, sliver, ink. */
  visibility: Thresholds;
  /**
   * How far diagnosis may touch the page: after a hard
   * failure it may go live and deep; after a soft failure only the offline copy is used; the
   * Workbench and agents at their declared tier; and one switch, never, turns it all off.
   */
  intrusiveness: Intrusiveness;
  /**
   * The viewer in reports: the screenshot with the captured
   * tree drawn over it. failures (default): kept with every failure; steps: also after each page
   * interaction; off.
   */
  viewer: 'failures' | 'steps' | 'off';
  /**
   * Proxies and certificates: named maps, referenced by name
   * by an app, a browser or a service call. Each map's default entry is "system" (the machine's own).
   */
  network: NetworkSettings;
  /**
   * Remote machines. The machines list:
   * named entries (address, port, fingerprint, tags, relay, min, proxy, notes, off), found by name
   * wherever they are defined; a block adds or replaces entries by name, "off" removes one.
   */
  machines: Record<string, MachineSetting | 'off'>;
  /**
   * Where browsers and apps under this block run: a machine's name or a requirement ("Windows 11
   * with Edge", "tag:finance"); unset or "here": this computer. Browsers follow the value in force
   * when a worker starts (the master block, the launch, PLAYBLOCKS_RUN_ON); apps, the value in force
   * when they open.
   */
  runOn?: string;
  /** This test or flow controls a machine's desktop: reserve it when the test starts. */
  desktop: boolean;
  /** The desktop lease: { expires (ms, 1 hour), maxWait (ms before a conflict fails, 10 minutes), mode: auto | force | ignore }. */
  desktopLease: DesktopLeaseSetting;
  /** A number on a test's top block, inherited: higher starts first among the tests waiting for a machine. */
  priority: number;
  /** Take the whole machine (every slot) for the test. */
  exclusive: boolean;
  /** Benching: { after: machine problems in a row (3), timeoutsAcross: tests whose plain timeouts count (2) } or off. */
  bench: { after: number; timeoutsAcross: number } | 'off';
}

/** One machine in the list (its name is the key). */
export interface MachineSetting {
  address?: string;
  port?: number;
  fingerprint?: string;
  tls?: 'pinned' | 'system';
  relay?: string;
  tags?: string[];
  min?: number;
  proxy?: string;
  notes?: string;
  off?: boolean;
}

export interface DesktopLeaseSetting {
  expires: number;
  maxWait: number;
  mode: 'auto' | 'force' | 'ignore';
}

export const DESKTOP_LEASE_DEFAULTS: DesktopLeaseSetting = {
  expires: 3_600_000,
  maxWait: 600_000,
  mode: 'auto',
};

/**
 * Diagnosis levels: live (anything, on the running page), copy (the complete offline copy and the
 * composite, read without changing anything), quiet (only what can be read from outside the page).
 */
export interface Intrusiveness {
  hardFailure: 'live' | 'copy' | 'quiet';
  softFailure: 'copy' | 'quiet';
  agents: 'any' | 'quiet';
  /** Real automation on production sites: no probing, nothing changed, even when a step fails. */
  never: boolean;
}

export const INTRUSIVENESS_DEFAULTS: Intrusiveness = {
  hardFailure: 'live',
  softFailure: 'copy',
  agents: 'any',
  never: false,
};

/** One switch per kind of reveal (the snapshot's reveal actions). */
export interface RevealPermissions {
  scroll: boolean;
  expand: boolean;
  open: boolean;
  select: boolean;
  hover: boolean;
  dismiss: boolean;
  resize: boolean;
}

export const REVEAL_DEFAULTS: RevealPermissions = {
  scroll: true,
  expand: false,
  open: false,
  select: false,
  hover: false,
  dismiss: false,
  resize: false,
};

/** Where a block's results go when it finishes: off, a target, or a target and its token's variable. */
export type PublishSetting = 'off' | string | { to: string; token?: string };

export type DiagnosisLevel = 'off' | 'light' | 'full';
export interface DiagnosisSetting {
  level: DiagnosisLevel;
  /** The short screen recording (on in full, off in light unless set). */
  screen?: boolean;
  /** How far back the recording reaches: "30 seconds" or ms. */
  window?: string | number;
}

/** The audit toggle's submenu: Lighthouse categories and the snapshot at the block's end (all on by default). */
export interface AuditSetting {
  categories?: ('performance' | 'accessibility' | 'best-practices' | 'seo')[];
  snapshot?: boolean;
}
export const AUDIT_CATEGORIES = ['performance', 'accessibility', 'best-practices', 'seo'] as const;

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

/** Part of the settings, as a project, test, flow, block or step sets them. */
export type SettingsPatch = Partial<
  Omit<
    Settings,
    | 'focus'
    | 'hooks'
    | 'reveal'
    | 'visibility'
    | 'intrusiveness'
    | 'network'
    | 'desktopLease'
    | 'bench'
    | 'names'
  >
> & {
  names?: Partial<Settings['names']>;
  desktopLease?: Partial<DesktopLeaseSetting>;
  bench?: Partial<{ after: number; timeoutsAcross: number }> | 'off';
  intrusiveness?: Partial<Intrusiveness>;
  network?: Partial<NetworkSettings>;
  visibility?: Partial<Thresholds>;
  focus?: Partial<Settings['focus']>;
  reveal?: Partial<RevealPermissions>;
  hooks?: HooksPatch;
};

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

export const SETTINGS_DEFAULTS: Settings = {
  phrasePause: 50,
  chainedPause: 0,
  stepPause: 0,
  conditionLook: 250,
  emptyEvery: 'fail',
  checkGap: 200,
  focus: { normal: 'text', chained: 'never' },
  // PlayBlocks' default whenever rows on the moments, each named; the off ones are switched on by name.
  hooks: {
    beforePhrase: {
      'freeze page': { do: 'freeze page', when: { kinds: ['element'] } },
      'wait for loading': { do: 'wait for loading', off: true },
    },
    afterPhrase: { screenshot: { do: 'screenshot', when: { kinds: ['page'] } } },
    afterStep: {
      'accessibility snapshot': { do: 'accessibility snapshot', off: true },
      'audit snapshot': { do: 'audit snapshot', off: true },
      pause: { do: 'pause', off: true },
    },
  },
  diagnosis: 'off',
  audit: 'off',
  liveCache: 250,
  heapValve: HEAP_VALVE_DEFAULT,
  identity: { rows: 3000, spots: 60 },
  currencySigns: {},
  blanks: [...BLANKS],
  liveReport: 'off',
  dialogWait: 3000,
  maskScreenshots: true,
  maskShortValues: false,
  triggers: DEFAULT_TRIGGERS,
  whenever: {},
  humanMode: 'strict',
  desktopGuide: 'chat window',
  unresolved: 'warn',
  namedFallback: 'warn',
  comparison: 'numerically',
  publish: 'off',
  localDashboard: false,
  failureDiagnosis: 'on',
  completeCopy: 'failure',
  pictureReach: 'page',
  names: {
    // The general list is on the global built-in profile now; this is the project's own.
    prefixes: [],
    noise: ['btn', 'icon', 'ico', 'img', 'lbl', 'txt', 'div', 'container', 'wrapper'],
    iconPictures: true,
  },
  builtInProfiles: {},
  profile: '',
  profileEvaluation: false,
  hideSecrets: false,
  grammar: [],
  serviceValues: {},
  health: {
    network: { check: 'network', at: ['launch'], onFail: 'warn' },
    browsers: { check: 'browsers', at: ['start'], onFail: 'warn' },
    versions: { check: 'versions', at: ['start'], onFail: 'warn' },
    machines: { check: 'machines', at: ['launch'], onFail: 'warn' },
  },
  composite: 'step',
  logDepth: 'normal',
  keepDeep: 'onFailure',
  signals: {},
  signalScan: {},
  visual: {},
  reportPortal: 'off',
  reveal: REVEAL_DEFAULTS,
  visibility: THRESHOLDS,
  intrusiveness: INTRUSIVENESS_DEFAULTS,
  network: NETWORK_DEFAULTS,
  viewer: 'failures',
  machines: {},
  desktop: false,
  desktopLease: DESKTOP_LEASE_DEFAULTS,
  priority: 0,
  exclusive: false,
  bench: { after: 3, timeoutsAcross: 2 },
};

/** Every setting: what it does and how it is written. The one place a setting is explained. */
export const SETTINGS_DEFS: Record<string, { about: string; example: string }> = {
  phrasePause: {
    about: 'The pause after a page interaction before the next phrase, with the normal joiner (ms).',
    example: 'phrasePause: 100',
  },
  chainedPause: {
    about: 'The pause with the chained joiner ";" (ms); usually none.',
    example: 'chainedPause: 0',
  },
  stepPause: { about: 'The pause between steps (ms).', example: 'stepPause: 250' },
  waitTime: {
    about: "How long a step waits for an element or a check before it fails (ms). Unset: Playwright's own.",
    example: 'waitTime: 10000',
  },
  conditionLook: {
    about: 'How long an if, while or until condition looks before it counts as false (ms).',
    example: 'conditionLook: 500',
  },
  autoScroll: {
    about:
      'Steps scroll what they act on and check into view (on, the default). Off: acting on something out of view fails, and "visible" means in the viewport now ("displayed" still means rendered).',
    example: 'autoScroll: false',
  },
  emptyEvery: {
    about: 'What "every" does on an empty set: fail (the default), warn, or silent.',
    example: "emptyEvery: 'warn'",
  },
  checkGap: {
    about: 'The gap between checks of an `until` loop or a wait (ms).',
    example: 'checkGap: 500',
  },
  'focus.normal': {
    about:
      'When the normal joiner drops focus between phrases: never, after text fields (text), or after any interaction (any).',
    example: "focus: { normal: 'any' }",
  },
  'focus.chained': {
    about: 'When the chained joiner drops focus: never (default), text, or any.',
    example: "focus: { chained: 'text' }",
  },
  whenever: {
    about:
      "Switch named whenever rows for this block and what is inside it: name: 'off' switches one off (PlayBlocks' default rows: screenshot after each page interaction, freeze page before each element action, loop limit; or a row from above, named by its line), name: 'on' switches on a default that is off by default (accessibility snapshot, audit snapshot, wait for loading, pause). Whenever rows themselves are whenever lines, never settings.",
    example: "whenever: { screenshot: 'off' }",
  },
  diagnosis: {
    about:
      "The failure recording, saved into the diagnosis when a test fails: off (default), light (slow frames, layout shifts, the accessibility view), or full (also the last seconds of the screen and Chrome's performance trace). Or { level, screen, window }. PLAYBLOCKS_DIAGNOSIS sets it for a whole run (CI included).",
    example: "diagnosis: 'light'",
  },
  audit: {
    about:
      'The audit toggle (Workbench runs only): on runs a Lighthouse audit from the start of this block to its end, covering everything nested; off here switches an inherited one off for this block. Or { categories, snapshot }: which categories (performance, accessibility, best-practices, seo; all by default) and whether to audit the page as it stands at the end (on by default; accessibility and SEO come only from that). Never readable by steps.',
    example: "audit: { categories: ['accessibility'] }",
  },
  unresolved: {
    about:
      'Templates still unfilled when a value is used (typed, selected, navigated to, sent in a service call or a health check, any action): warn (default; the step goes on, the run log has a warning, the step is flagged, and a later failure names it as a possible cause), error (the step fails at once and names them) or off (sent as written, no flag; a block that means to send a reference as written sets it for itself; allow is read as off). Saving a value keeps its templates; they are filled when read. Only a real template counts: a whole {{...}} on one line with no whitespace just inside either brace ({{ price }} and an unclosed {{ are plain text).',
    example: "unresolved: 'error'",
  },
  comparison: {
    about:
      'The comparison a comparison makes when it names none, by its adverb: numerically (the default: white space tidied, case counted, numbers compared as numbers), loosely (case not counted), precisely or literally (no clean-up of spacing), or one a profile defines (defineDefinition). A comparison names its own with the adverb before its word: loosely contains "x".',
    example: "comparison: 'loosely'",
  },
  namedFallback: {
    about:
      'A named element ({{order}}, from for every Row as "order": or a save) is found again by {{order.live}} (the same element by identity, wherever it moved) or {{order.query}} (its description run again). When one finds nothing it falls back to the other: warn (default; the step is flagged and the run log says which was used), error (the step fails), or silent.',
    example: "namedFallback: 'error'",
  },
  publish: {
    about:
      'Run-wide (the root profile or the launch block only): when the run ends, its results are added to a shared dashboard: pages:owner/repo (GitHub Pages) or folder:path. Or { to, token }: token names the environment variable holding the GitHub token (GITHUB_TOKEN in GitHub Actions). Off by default, never a default target; each publish adds to what is there and never replaces it.',
    example: "publish: 'pages:acme/test-results'",
  },
  cleanUp: {
    about:
      'Run-wide (the root profile only): keeping runs. Local run records older than days go, oldest first, and past size together the oldest go first; on lists the moments that clean (run, workbench, dashboard, ledger; all four by default). Pinned runs, the newest launch and the running one are always kept; 3 days and 2GB by default.',
    example: "cleanUp: { days: 30, size: '5GB', on: ['run', 'workbench'] }",
  },
  localDashboard: {
    about:
      'Run-wide (the root profile or the launch block only). Rebuild the local dashboard from the run records when the run ends. On for runs started from the Workbench; a plain run turns it on with PLAYBLOCKS_LOCAL_DASHBOARD=true. The records themselves are always kept.',
    example: 'localDashboard: true',
  },
  logDepth: {
    about:
      'How much the log keeps: normal (default), deep (also what finding, waiting, hooks and triggers did, and full values) or trace. Set on any block; Workbench runs use deep. Deep entries are kept per keepDeep.',
    example: "logDepth: 'deep'",
  },
  keepDeep: {
    about:
      'Deep log entries are kept onFailure (default: only for a test, or a block, that failed) or always.',
    example: "keepDeep: 'always'",
  },
  signals: {
    about:
      "Signals to flag, by name: { about, level: info | warn | error, on: { text: ['\"Exact\"', \"'any case'\", '/regex/'], image: { builtin | file, likeness }, blank: 0.98, log: { source, level, status: '>=500', text } }, where }. PlayBlocks' own are on (page-not-found, something-went-wrong, server-5xx, ...). What a signal is is defined in a profile (the root profile or a named one); any block switches one off for itself with name: 'off'. Signals never change what a test does.",
    example:
      "signals: { 'out-of-stock': { about: 'The shop ran out', level: 'warn', on: { text: ['\"Out of stock\"'] } } }",
  },
  signalScan: {
    about:
      '{ passed: later (default; passed tests are scanned by `playblocks signals scan`) | end, budgetMs: 2000 (per failed test; past it, what was not checked is said) }.',
    example: "signalScan: { passed: 'end', budgetMs: 5000 }",
  },
  visual: {
    about:
      'Screenshots compared step by step: each step shows the share of the screen that changed against the step before. { bigChange: unset (a share at or above this is also labelled big; off by default), noiseCells: 0 (changed groups of at most this many touching cells dropped as noise; off by default), cellBrightness: 24 and cellColour: 36 (how different a cell must be to count as changed), keepPictures: true and score: true (the two switches: keep the step pictures; score them. Pictures off, scoring on: each picture is scored where it was taken, then dropped), ignore: [[x, y, w, h]] (areas never compared) }. Areas that change by themselves are learned and reported.',
    example: 'visual: { bigChange: 0.3, ignore: [[0, 0, 200, 40]] }',
  },
  reportPortal: {
    about:
      "Stream results live to ReportPortal (the official agent, @reportportal/agent-js-playwright, installed by the project): off (default) or { endpoint, project, apiKeySecret (the name of the secret holding the API key, default reportPortalApiKey; the key itself is never written in settings), launch (default: launchName), pictures: failure (default: the failure's picture, and the step before it when the two differ) | failureOnly | every | none, includeTestSteps (default true), and any other agent option (attributes, description, mode, rerun, rerunOf, ...) }. Each distinct picture is sent once per launch; a repeat is a line saying which step showed it first. One part at a time from the environment: PLAYBLOCKS_REPORT_PORTAL_ENDPOINT, ..._PROJECT, ..._PICTURES.",
    example: "reportPortal: { endpoint: 'https://rp.example.com/api/v1', project: 'shop' }",
  },
  launchName: {
    about:
      "The run's name, recorded on the launch, every run record, the ledger, the dashboard and ReportPortal. Default: the project's folder name. One run: PLAYBLOCKS_LAUNCH_NAME.",
    example: "launchName: 'nightly'",
  },
  health: {
    about:
      'Health checks by name: { check: network | browsers | versions | machines } (built in), { url, status }, { call: a service call }, or { step: a sentence } (below the master block); onFail: warn (default) or stop; at: start, launch (default), end (the master block only); ifSignals: { signal: count } (end checks run only when the run saw that many); about. Name: off switches an inherited one off. On the master block checks run before anything resolves (start), after the launch settings apply (launch) and when the run ends (end); on a test, flow or step, before its first step, once per test.',
    example: "health: { api: { url: 'https://api.example.com/health', status: 200 } }",
  },
  failureDiagnosis: {
    about:
      "Failure diagnosis: when a test fails, explain it from the complete offline copy of the page (every frame and shadow root, typed values, no scripts) and the composite at that moment, with each element's level and why, kept in its diagnosis: on (default, 3 s budget), off, or { budgetMs, cut } (cut: containers with more children are copied as plain markup). Chromium pages; built from outside, so the page cannot see it.",
    example: 'failureDiagnosis: { budgetMs: 5000 }',
  },
  pictureReach: {
    about:
      "How much each step picture covers: page (default; what the page shows, works headless), window (the whole browser window, with anything native over it such as a file picker), or screen (every monitor: notifications, other windows, the taskbar). Window and screen are taken from outside with the platform's own helper; a headless run has no desktop and falls back to the page, saying so once.",
    example: "pictureReach: 'window'",
  },
  names: {
    about:
      "Names inside attributes (id, name, title, href, src): { prefixes: [] (your own prefixes dropped from the front, such as cx; the general list px, py, pz, x, k, ag, slds, mat, mdc, ant, mui, pi and the consonant-pair pattern (pxTable, czButton) are on the global built-in profile, each platform's own on its built-in profile), noise: [btn, icon, ico, img, lbl, txt, div, container, wrapper] (words dropped anywhere), iconPictures: true (buttons named by their look are matched against reference icon pictures as the last resort) }. The run log says when a name came from an attribute and what it was cleaned to.",
    example: "names: { prefixes: ['cx'] }",
  },
  builtInProfiles: {
    about:
      'Built-in profiles (Pega, Salesforce, Angular Material, MUI, Ant Design, SAP, ServiceNow, Oracle JET, Dynamics, Workday, AG Grid, Kendo, DevExpress, Bootstrap, Fluent and more): ordinary profiles PlayBlocks ships, switched on per frame by the markers that frame shows, counted inside shadow roots too (auto, the default), or pinned by name: { pega: on, bootstrap: off }. A marker that other sites use too needs a second clue. A profile that ships a Main Area has it on once the profile is on; a project replaces it by defining Main Area itself. The run log names the profiles switched on in each frame.',
    example: "builtInProfiles: { pega: 'on', bootstrap: 'off' }",
  },
  profile: {
    about:
      "The profile in force: a folder under profiles/ (its element types, verbs by variant, flows and settings), with the folders and built-in profiles it includes (its settings block profiles/<Name>/profile.ts: includes, ordered, winners). The order: PlayBlocks' default profile, the project's default profile (profiles/default/), the loaded profile (built-in profiles too), profiles nested in it, the project's edits; two includes defining one type fail until the profile's settings block settles it. Empty: none.",
    example: "profile: 'Pega/Claims'",
  },
  grammar: {
    about:
      "Only on a block's own unnamed profile: words it adds, takes out or gives a meaning to for the steps inside it, in the shape of a grammar.json ({ words, remove, meanings, templates, kinds }). The grammar is proved with the profiles in force before a step inside reads (a change that makes a line read two ways fails at once), and the spec check reads each step with the blocks around it. A named profile's words live in its grammar.json, the project's in grammar.json at its root.",
    example: "grammar: { words: [{ key: 'archived', kind: 'state', about: 'Moved to the archive.' }] }",
  },
  hideSecrets: {
    about:
      "Hide the values of secret-looking fields in the files about a failure (the complete copy, the runner's error-context.md): off by default. Which fields count is defined in profiles: a profile's secretFields list ({ type, autocomplete: [tokens], words: [words in the field's name, label or placeholder], attribute: { name: regex } }) on top of PlayBlocks' own (password, card, one-time code, named secret). Values explicitly marked secret ({{secret:...}}, the value map) are always hidden.",
    example: 'hideSecrets: true',
  },
  profileEvaluation: {
    about:
      "For vetting a new profile: every identity fallback (an element found again by text, labels or position instead of an attribute the profile trusts) becomes a warning starting 'identity review:' that the dashboard lists, instead of an info line. Off by default.",
    example: 'profileEvaluation: true',
  },
  serviceValues: {
    about:
      "The values of the project's own services, { <key>: { <field>: value } }, inherited field by field. What a service is (its fields with a type, help, default and whether they are secret) is defined in a profile's services. Secret fields are never written here: they come from the environment variable the definition names, and are masked. Code reads them with serviceSettings('<key>').",
    example: "serviceValues: { tracker: { project: 'SHOP' } }",
  },
  completeCopy: {
    about:
      "When the complete copy of the page is kept (the heavy level of capture: the page itself, every frame and shadow root, styles and pictures packed in, scripts removed, so it can be opened and asked questions later): failure (default), steps (also with every step picture, as 'copy: <step>'), never. Between steps the timeline keeps deltas, and every step and every notable appearance a composite.",
    example: "completeCopy: 'steps'",
  },
  desktopGuide: {
    about:
      'How the Workbench guides a person on a desktop app: chat window (default: the separate chat window) or overlay (highlights, arrows, labels and question cards drawn over the app in a see-through, always-on-top window that lets clicks through and never takes the focus; best on a still window, since a moving app can leave it lagging, and an app running as administrator may sit above it). An agent may choose per session (guide.mode).',
    example: "desktopGuide: 'overlay'",
  },
  humanMode: {
    about:
      'Human mode for everything that touches the screen: strict (default: a step that cannot see its element fails), fallback (that step runs in full mode, with a warning in the log), or full (full mode throughout; the blocks show an outline).',
    example: "humanMode: 'fallback'",
  },
  maskScreenshots: {
    about:
      'Blank masked values (secret keys, $mask(...)) on the page for the instant of each screenshot (on by default). Canvas text cannot be found.',
    example: 'maskScreenshots: false',
  },
  maskShortValues: {
    about:
      'Also mask values shorter than 3 characters inside free text (logs, page text); off by default, since masking every "4" wrecks the logs.',
    example: 'maskShortValues: true',
  },
  dialogWait: {
    about:
      'How long "accept the Dialog" (or dismiss) waits for a desktop dialog to open before it fails (ms).',
    example: 'dialogWait: 5000',
  },
  liveReport: {
    about:
      "Live reporting from this block down: off (the default), or an always-on dashboard server's address (dashboard.serve --live there) that every event of the tests under the block goes to as it happens, masked as in the run record; { url, tokenEnv } names the environment variable with the server's token (PLAYBLOCKS_LIVE_TOKEN unless named). A server that cannot be reached is said once; the run goes on.",
    example: "liveReport: 'https://dashboard.example.com'",
  },
  heapValve: {
    about:
      'The heap safety valve: how full the memory may get, as a share of its limit (0.85 by default), before the largest saved values (64 KB and up) move to disk in the run folder; a step reads them back as they were, and the run log notes what moved. off keeps every value in memory.',
    example: 'heapValve: 0.75',
  },
  dateOrder: {
    about:
      'How a date written with the day and month either way round reads (03/04/2026): month-first or day-first. Unset, such a date is not read (a date whose day is over 12, 25/12/2026, and 2026-03-04 always read). A locale profile sets it.',
    example: "dateOrder: 'day-first'",
  },
  decimalMark: {
    about:
      "The decimal mark numbers and money are written with: '.' (1,234.50) or ',' (1.234,50). Unset, a number with both marks or one mark used twice still reads, and 1,234 alone is not read. A locale profile sets it.",
    example: "decimalMark: ','",
  },
  currencySigns: {
    about:
      'Which currency a sign stands for: { $: USD }. € is EUR and £ is GBP everywhere; a sign no setting names ($, ¥) stands only for itself, so $40 and 40 USD do not compare. A locale profile sets it.',
    example: "currencySigns: { $: 'AUD' }",
  },
  blanks: {
    about:
      'The writings that mean no value is there, case and spaces not counted: empty, N/A, NA, null, nil and a lone dash. A search skips a blank value quietly (another value that cannot be read is skipped with a warning), and a check on one fails saying it is blank. A profile extends the list by writing it with its own added.',
    example: "blanks: ['', 'N/A', 'NA', 'null', 'nil', '-', '–', '—', 'n.v.']",
  },
  identity: {
    about:
      'How far finding an element again reads (the same element after a redraw, `it`, a loop over rows): { rows: the most members of a group (rows of a table, items of a list) whose texts are compared, 3000; spots: the most places read inside one member, 60 }. A bigger group is found again by its attributes only.',
    example: 'identity: { rows: 20000 }',
  },
  liveCache: {
    about:
      'How long a live value ($BROWSERS, $BROWSER, a defineLive of the project) is kept before it is worked out again (ms; 0: always fresh).',
    example: 'liveCache: 0',
  },
  intrusiveness: {
    about:
      'How far diagnosis may touch the page: { hardFailure: live (default) | copy | quiet, softFailure: copy (default) | quiet, agents: any (default) | quiet, never: false }. live: anything on the running page (the test has stopped); copy: the complete offline copy and the composite, nothing changed; quiet: only what DevTools can read from outside. never: true turns all of it off, for real automation on production sites.',
    example: "intrusiveness: { softFailure: 'quiet' }",
  },
  'intrusiveness.hardFailure': {
    about: 'After a hard failure: live (default; anything, the test has stopped), copy, or quiet.',
    example: "intrusiveness: { hardFailure: 'copy' }",
  },
  'intrusiveness.softFailure': {
    about:
      'After a soft failure (the test carries on): copy (default; the offline copy at that moment, never live) or quiet.',
    example: "intrusiveness: { softFailure: 'quiet' }",
  },
  'intrusiveness.agents': {
    about: 'The Workbench and agents: any (default, at their declared tier) or quiet.',
    example: "intrusiveness: { agents: 'quiet' }",
  },
  'intrusiveness.never': {
    about:
      'Never intrusive (the most passive level): no probing, no alerts, nothing changed in the page, even when a step fails; diagnosis uses only what can be read quietly from outside. Pages are read only through DevTools: a browser without them (Firefox, WebKit) is refused before the test starts, and a page that needs the reader inside it (over 30,000 elements, print emulation) fails that step, saying so.',
    example: 'intrusiveness: { never: true }',
  },
  network: {
    about:
      'Proxies and certificates: { proxies: { name: { url, noProxy, username, passwordVar } | "system" }, certificates: { name: { file } | { subject } | { fingerprint } | "system" }, proxy: name, certificate: name, strict, downloadHost }. "system" (the machine\'s own settings) is the default entry of each map; strict uses only named entries. PlayBlocks passes the chosen entries to programs it starts (HTTPS_PROXY, NO_PROXY, NODE_EXTRA_CA_CERTS, PLAYWRIGHT_DOWNLOAD_HOST). `playblocks network doctor` checks them.',
    example: "network: { proxies: { office: { url: 'http://proxy.example.com:8080' } }, proxy: 'office' }",
  },
  visibility: {
    about:
      'Visibility cut-offs: { opacity: 0.05 (multiplied down the tree, filter opacity included; under it is transparent), size: 1 (px; a smaller box has no size), sliver: 8 (px at the screen edge), ink: 1.05 (text contrast under it has no ink; blend modes and background images are counted), text: 4 (px; text drawn smaller, after zoom and scaling, cannot be read) }.',
    example: 'visibility: { opacity: 0.1 }',
  },
  viewer: {
    about:
      'The viewer in reports: the screenshot with the captured tree drawn over it as removable boxes (click one for its name, role, states, level and why). failures (default): kept in the diagnosis of every failure, browser pages and desktop apps; steps: also after each page interaction; off.',
    example: "viewer: 'steps'",
  },
  'network.proxy': {
    about: 'The proxy entry used when nothing names one ("system" by default).',
    example: "network: { proxy: 'office' }",
  },
  'network.certificate': {
    about: 'The certificate entry used when nothing names one ("system" by default).',
    example: "network: { certificate: 'company-root' }",
  },
  'network.strict': {
    about: 'Only named entries: "system" is never used, even as a default.',
    example: 'network: { strict: true }',
  },
  'network.downloadHost': {
    about: 'A host for browser downloads (PLAYWRIGHT_DOWNLOAD_HOST).',
    example: "network: { downloadHost: 'https://mirror.example.com/playwright' }",
  },
  machines: {
    about:
      'Remote machines by name: { address, port (4460), fingerprint (the machine\'s certificate, pinned), tls: system (an organisation certificate), relay (host:port when the machine dials out), tags, min (its least share of tests), proxy, notes, off }. A block adds or replaces entries by name; "off" removes one. Edited on the Machines page.',
    example: "machines: { lab1: { address: 'lab1.example.com', tags: ['windows'] } }",
  },
  runOn: {
    about:
      'Where browsers and apps under this block run: a machine\'s name, or a requirement such as "Windows 11 with Edge" or "tag:finance" (the least busy matching machine); "here" or unset: this computer. Browsers take the value in force when a worker starts (master block, launch, PLAYBLOCKS_RUN_ON); apps, the value when they open.',
    example: "runOn: 'Windows 11 with Edge'",
  },
  desktop: {
    about:
      "This test or flow controls a machine's desktop: its lease is taken when the test starts. Tests whose own steps open or use an app are marked by the scan without it; a desktop step reached on a machine with nothing reserved fails at once and says to set this.",
    example: 'desktop: true',
  },
  desktopLease: {
    about:
      'The desktop lease on a machine: { expires: 3600000 (ms without a desktop step before it lapses), maxWait: 600000 (ms a conflict waits, with a warning, before it fails naming the holder), mode: auto | force (take it over) | ignore (do not ask) }.',
    example: 'desktopLease: { maxWait: 120000 }',
  },
  'desktopLease.expires': {
    about: 'How long the desktop lease lasts without a desktop step (ms; 1 hour by default).',
    example: 'desktopLease: { expires: 1800000 }',
  },
  'desktopLease.maxWait': {
    about: 'How long a test waits for a desktop another run holds before it fails, naming the holder (ms).',
    example: 'desktopLease: { maxWait: 120000 }',
  },
  'desktopLease.mode': {
    about: 'auto (default), force (take the lease over from another run) or ignore (do not ask for it).',
    example: "desktopLease: { mode: 'force' }",
  },
  priority: {
    about:
      "A number on a test's top block, inherited: among tests waiting for a machine's slot or desktop, higher starts first (0 by default; a test can also say test('...', { annotation: { type: 'priority', description: '5' } }, ...)).",
    example: 'priority: 5',
  },
  exclusive: {
    about: 'Take every slot of the machine for this test (nothing else runs there meanwhile).',
    example: 'exclusive: true',
  },
  bench: {
    about:
      'Benching: { after: 3 (machine problems in a row: failed connections, browsers that do not start, hung desktop steps; not ordinary test failures), timeoutsAcross: 2 (plain timeouts count only when that many different tests time out in a row there) } or off. A benched machine takes no new tests until put back on the Machines page.',
    example: 'bench: { after: 5 }',
  },
};

const marks = new WeakMap<Scope, SettingsPatch>();

/**
 * The launch block: it always sits between the
 * master block and every test and is never saved to any file. Each run fills it from outside:
 * PLAYBLOCKS_ variables (`PLAYBLOCKS_DIAGNOSIS=full`, `PLAYBLOCKS_DIALOG_WAIT=5000`; maps such as
 * hooks or focus as JSON), then, in the Workbench, the person's own choices (passed to the run as
 * PLAYBLOCKS_LAUNCH, the Workbench layer). Each layer overrides the one before: the master block,
 * then the environment, then the Workbench. A value set or pinned on a test or step beats them all.
 */
export const LAUNCH_ENV = 'PLAYBLOCKS_LAUNCH';

/** A setting's variable: dialogWait -> PLAYBLOCKS_DIALOG_WAIT, focus.normal -> PLAYBLOCKS_FOCUS_NORMAL. */
export function settingEnvName(key: string): string {
  return `PLAYBLOCKS_${key
    .replace(/\./g, '_')
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .toUpperCase()}`;
}

const envValue = (raw: string): unknown => {
  const t = raw.trim();
  if (/^-?\d+(\.\d+)?$/.test(t)) return Number(t);
  if (t === 'true' || t === 'false') return t === 'true';
  if (/^[[{]/.test(t)) {
    try {
      return JSON.parse(t);
    } catch {}
  }
  return t;
};

/** The environment's layer: each setting's PLAYBLOCKS_ variable, with the variable it came from. */
export function envLayer(env: NodeJS.ProcessEnv = process.env): {
  patch: SettingsPatch;
  from: Record<string, string>;
} {
  const patch: Record<string, unknown> = {};
  const from: Record<string, string> = {};
  if (env === process.env) warnUnknownEnv(env);
  for (const key of [
    ...Object.keys(SETTINGS_DEFAULTS),
    'waitTime',
    'launchName',
    'autoScroll',
    'dateOrder',
    'decimalMark',
  ]) {
    const name = settingEnvName(key);
    if (env[name] !== undefined && env[name] !== '') {
      patch[key] = envValue(env[name]!);
      from[key] = name;
    }
  }
  for (const j of ['normal', 'chained']) {
    const name = settingEnvName(`focus.${j}`);
    if (env[name]) {
      patch.focus = { ...((patch.focus as object) ?? {}), [j]: env[name] };
      from[`focus.${j}`] = name;
    }
  }
  // One part of a group at a time: PLAYBLOCKS_INTRUSIVENESS_NEVER=true for a run on a live site.
  for (const [group, keys] of [
    ['intrusiveness', Object.keys(INTRUSIVENESS_DEFAULTS)],
    ['reveal', Object.keys(REVEAL_DEFAULTS)],
    ['reportPortal', RP_ENV_KEYS],
  ] as const)
    for (const j of keys) {
      const name = settingEnvName(`${group}.${j}`);
      if (env[name]) {
        // A part of the ReportPortal block is text as written (a project named "true" stays a name).
        const val = group === 'reportPortal' && j !== 'includeTestSteps' ? env[name] : envValue(env[name]!);
        patch[group] = { ...((patch[group] as object) ?? {}), [j]: val };
        from[`${group}.${j}`] = name;
      }
    }
  for (const [key, name] of Object.entries(from))
    try {
      const top = key.split('.')[0];
      check({ [top]: patch[top] }, name);
    } catch (e) {
      throw new PbError('E_CONFIG', `${name}: ${(e as Error).message}`, {
        possibleCause: `${name} may hold a value of the wrong kind`,
      });
    }
  return { patch: patch as SettingsPatch, from };
}

// PLAYBLOCKS_ variables that are not settings (the rest are checked for typos).
const OTHER_ENV = new Set(
  (
    'BASE_URL LAUNCH_ID BLOCKS_DIR BREAKPOINTS CALLS_DIR CDP_BASE CHANNEL DATA_ROOT DEMO_PORT DESKTOP_DIR DESKTOP_WAIT_MS ' +
    'FROZEN FROZEN_DIR HEADED IN_HOST LAUNCH LIBRARY LOCK_DIR MCP_TOOLS NESTED_RUN NO_DESKTOP OBSCURED OVERLAY UIA_CACHE ' +
    'OVERRIDE PUBLISH_TO PUBLISH_TOKEN PERSON_IDLE_MS PROJECT PYTHON RERUN_OF RESULTS_DIR ROWS RUN_DATA RUN_KIND RUN_STARTED SANDBOX ' +
    'SCREENS SUITE SUITE_MAP SUITE_STEP SURFACE SYSTEM TAGS TRIGGER UIA_FIXTURE WATCH SHORT_SECRET ' +
    'RUN_PREPARED INITIATOR MACHINE QUIET_SUMMARY FLOWS_DIR HEALTH_VERBOSE ENV ' +
    // Remote machines.
    'INITIATOR_NAME INITIATOR_FACTS MACHINE_LOCAL MACHINE_NAME MACHINE_PORT MACHINE_DIR MACHINES_STATE KNOWN_MACHINES RUN_ID RUN_MAP RUN_MAP_KEY RUN_MAP_FP RUN_MAP_RUN RELAY_KEY GITHUB_TOKEN GITHUB_API VERSION_OVERRIDE'
  )
    .split(' ')
    .map((n) => `PLAYBLOCKS_${n}`),
);
const warnedEnv = new Set<string>();

const distance = (a: string, b: string): number => {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0]![j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      d[i]![j] = Math.min(
        d[i - 1]![j]! + 1,
        d[i]![j - 1]! + 1,
        d[i - 1]![j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
  return d[a.length]![b.length]!;
};

/**
 * PLAYBLOCKS_ variables PlayBlocks does not know: a typo would otherwise be ignored without
 * a word. Each comes back with the closest known name, when one is close.
 */
export function unknownEnv(env: NodeJS.ProcessEnv = process.env): { name: string; didYouMean?: string }[] {
  const known = [
    ...[
      ...Object.keys(SETTINGS_DEFAULTS),
      'waitTime',
      'launchName',
      'focus.normal',
      'focus.chained',
      ...Object.keys(INTRUSIVENESS_DEFAULTS).map((j) => `intrusiveness.${j}`),
      ...Object.keys(REVEAL_DEFAULTS).map((j) => `reveal.${j}`),
      ...RP_ENV_KEYS.map((j) => `reportPortal.${j}`),
    ].map(settingEnvName),
    ...OTHER_ENV,
  ];
  const out: { name: string; didYouMean?: string }[] = [];
  for (const name of Object.keys(env)) {
    if (!name.startsWith('PLAYBLOCKS_') || known.includes(name)) continue;
    if (/^PLAYBLOCKS_(SECRET|TEST)_/.test(name)) continue;
    const best = known.map((k) => ({ k, d: distance(name, k) })).sort((a, b) => a.d - b.d)[0];
    out.push({ name, ...(best && best.d <= 3 ? { didYouMean: best.k } : {}) });
  }
  return out;
}

/** Warn once per process about each unknown PLAYBLOCKS_ variable. */
export function warnUnknownEnv(env: NodeJS.ProcessEnv = process.env): void {
  for (const u of unknownEnv(env)) {
    if (warnedEnv.has(u.name)) continue;
    warnedEnv.add(u.name);
    process.emitWarning(
      `${u.name} is not a PlayBlocks setting or variable, so it is ignored${u.didYouMean ? `; did you mean ${u.didYouMean}?` : ''}`,
      { code: 'PLAYBLOCKS_UNKNOWN_ENV' },
    );
  }
}

/** The Workbench's layer: the person's own choices for a Workbench run (PLAYBLOCKS_LAUNCH, JSON). */
export function workbenchLayer(env: NodeJS.ProcessEnv = process.env): SettingsPatch {
  const raw = env[LAUNCH_ENV];
  // Workbench runs log deep, kept only on failure (the suggestion taken).
  const base: SettingsPatch = env.PLAYBLOCKS_RUN_KIND === 'workbench' ? { logDepth: 'deep' } : {};
  if (!raw) return base;
  try {
    return { ...base, ...check(JSON.parse(raw), 'the Workbench (your own choices)') };
  } catch (e) {
    throw new PbError('E_CONFIG', `${LAUNCH_ENV}: ${(e as Error).message}`);
  }
}

/** Keys of a profile's map that say how a named profile is made, not settings. */
export const PROFILE_PARTS = [
  'includes',
  'ordered',
  'winners',
  'under',
  'entries',
  'attributes',
  'learned',
  'verbs',
  'shortcuts',
  'programs',
  'icons',
  'causes',
  'services',
  'secretFields',
];

/**
 * Run-wide settings: the whole run has one value, so they are set only on the root profile
 * (profiles/default/profile.ts) and the launch block beneath it, and are fixed for everything below.
 */
export const RUN_WIDE = ['publish', 'localDashboard', 'launchName', 'health', 'machines', 'bench', 'cleanUp'];

function refuseRunWide(p: Record<string, unknown>, where: string): void {
  for (const k of Object.keys(p))
    if (RUN_WIDE.includes(k))
      throw new PbError(
        'E_INPUT',
        `${where}: ${k} is run-wide: it is set on the root profile (${MASTER_FILE}) or the launch block`,
        {
          possibleCause:
            'this may be because a setting for the whole run is set on a block or a named profile',
        },
      );
}

/** A profile's map split: its settings, and how it is made. */
export function splitProfile(header: Record<string, unknown>): {
  settings: Record<string, unknown>;
  parts: Record<string, unknown>;
} {
  const settings: Record<string, unknown> = {};
  const parts: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(header)) (PROFILE_PARTS.includes(k) ? parts : settings)[k] = v;
  return { settings, parts };
}

/** A profile file's words live in its grammar.json; only a block's unnamed profile carries them inline. */
function refuseGrammar(p: Record<string, unknown>, where: string, file: string): void {
  if ('grammar' in p)
    throw new PbError('E_INPUT', `${where}: a profile file's words live in ${file}, not in grammar:`);
}

/**
 * The settings of the locale profiles a profile includes (`includes: ['builtin:au']`; Dan,
 * 2026-12-18): what differs in a country or a region, under the profile's own settings.
 */
export function localeOf(header: Record<string, unknown>): SettingsPatch | undefined {
  const { parts } = splitProfile(header);
  const inc = Array.isArray(parts.includes) ? parts.includes : [];
  let out: Record<string, unknown> | undefined;
  for (const x of inc) {
    const name = readInclude(x)?.pack;
    const loc = name ? PACKS[name.toLowerCase()]?.locale : undefined;
    if (loc) out = { ...(out ?? {}), ...loc };
  }
  return out as SettingsPatch | undefined;
}

/** The root profile's settings, checked (the master block's header without how the profile is made). */
export function masterSettings(root = process.cwd()): SettingsPatch {
  const { settings } = splitProfile(readMaster(root).header);
  refuseGrammar(settings, MASTER_FILE, 'grammar.json at the project root');
  return check(settings, MASTER_FILE);
}

/** Write the root profile's settings (the Workbench's settings panel), keeping how it is made. */
export function writeMasterSettings(patch: SettingsPatch, root = process.cwd()): string {
  refuseGrammar(patch as Record<string, unknown>, MASTER_FILE, 'grammar.json at the project root');
  check(patch, MASTER_FILE);
  const { parts } = splitProfile(readMaster(root).header);
  return writeMasterHeader(root, { ...parts, ...(patch as Record<string, unknown>) });
}

// What runs on a moment or an event is a whenever line, never a setting: hooks and triggers are
// filled by whenever rows only.
const ROWS = ['hooks', 'triggers'];
const KEYS = new Set([
  ...Object.keys(SETTINGS_DEFAULTS).filter((k) => !ROWS.includes(k)),
  'waitTime',
  'launchName',
  'runOn',
  'autoScroll',
  'cleanUp',
  'dateOrder',
  'decimalMark',
]);
const RULES = ['never', 'text', 'any'];

/** Check a settings map: known keys, the right kinds of value. */
/** Set by settingsblocks.ts (it reads the definitions): checks a services value. */
let checkServicesHook: ((v: unknown, where: string) => void) | undefined;
export function onCheckServices(fn: (v: unknown, where: string) => void): void {
  checkServicesHook = fn;
}

export function checkSettings(p: unknown, where: string): SettingsPatch {
  return check(p, where);
}

function check(p: unknown, where: string): SettingsPatch {
  if (p === null || typeof p !== 'object' || Array.isArray(p))
    throw new PbError('E_INPUT', `settings in ${where} must be a map`);
  for (const [k, v] of Object.entries(p)) {
    if (ROWS.includes(k))
      throw new PbError(
        'E_INPUT',
        `"${k}" in ${where} is not a setting: what runs when something happens is a whenever line`,
        {
          possibleCause:
            "this may be because a hook or trigger is written as a setting: write a whenever line (whenever a phrase ends, take a screenshot), or switch a named one off with whenever: { screenshot: 'off' }",
        },
      );
    if (!KEYS.has(k))
      throw new PbError('E_INPUT', `unknown setting "${k}" in ${where}`, { candidates: [...KEYS] });
    if (
      [
        'phrasePause',
        'chainedPause',
        'stepPause',
        'waitTime',
        'conditionLook',
        'checkGap',
        'liveCache',
        'dialogWait',
      ].includes(k) &&
      typeof v !== 'number'
    )
      throw new PbError('E_INPUT', `setting "${k}" in ${where} is a number of ms`);
    if (
      k === 'liveReport' &&
      v !== 'off' &&
      !(typeof v === 'string' && /^https?:\/\//.test(v)) &&
      !(v && typeof v === 'object' && /^https?:\/\//.test(String((v as { url?: unknown }).url)))
    )
      throw new PbError(
        'E_INPUT',
        `setting "liveReport" in ${where} is off, an http(s) address, or { url, tokenEnv }`,
      );
    if (k === 'dateOrder' && v !== 'month-first' && v !== 'day-first')
      throw new PbError('E_INPUT', `setting "dateOrder" in ${where} is month-first or day-first`);
    if (k === 'decimalMark' && v !== '.' && v !== ',')
      throw new PbError('E_INPUT', `setting "decimalMark" in ${where} is '.' or ','`);
    if (
      k === 'currencySigns' &&
      (!v ||
        typeof v !== 'object' ||
        Object.values(v as Record<string, unknown>).some(
          (c) => typeof c !== 'string' || !/^[A-Z]{3}$/.test(c),
        ))
    )
      throw new PbError(
        'E_INPUT',
        `setting "currencySigns" in ${where} is { <sign>: <currency code> } ({ $: 'AUD' })`,
      );
    if (k === 'blanks' && (!Array.isArray(v) || v.some((x) => typeof x !== 'string')))
      throw new PbError('E_INPUT', `setting "blanks" in ${where} is a list of texts (['N/A', 'null'])`);
    if (
      k === 'identity' &&
      (!v ||
        typeof v !== 'object' ||
        Object.entries(v as Record<string, unknown>).some(
          ([x, n]) => !['rows', 'spots'].includes(x) || !Number.isInteger(n) || (n as number) < 1,
        ))
    )
      throw new PbError(
        'E_INPUT',
        `setting "identity" in ${where} is { rows, spots }, each a whole number above 0 (identity: { rows: 20000 })`,
      );
    if (k === 'heapValve' && v !== 'off' && !(typeof v === 'number' && v > 0 && v < 1))
      throw new PbError(
        'E_INPUT',
        `setting "heapValve" in ${where} is a share between 0 and 1 (0.85), or off`,
      );
    if (k === 'comparison' && (typeof v !== 'string' || !v.trim()))
      throw new PbError(
        'E_INPUT',
        `setting "comparison" in ${where} is a comparing adverb (loosely, precisely …)`,
      );
    if (k === 'autoScroll' && typeof v !== 'boolean')
      throw new PbError('E_INPUT', `setting "autoScroll" in ${where} is true or false`);
    if (k === 'publish' && v !== 'off') {
      const to = typeof v === 'string' ? v : (v as { to?: unknown })?.to;
      const tok = typeof v === 'object' && v ? (v as { token?: unknown }).token : undefined;
      if (
        typeof to !== 'string' ||
        !/^(pages:[\w.-]+\/[\w.-]+|folder:.+)$/.test(to.trim()) ||
        (tok !== undefined && (typeof tok !== 'string' || !/^[A-Za-z_]\w*$/.test(tok)))
      )
        throw new PbError(
          'E_INPUT',
          `setting "publish" in ${where} is off, pages:owner/repo, folder:path, or { to, token } (token: the name of an environment variable)`,
        );
    }
    if (
      (k === 'maskScreenshots' || k === 'maskShortValues' || k === 'localDashboard') &&
      typeof v !== 'boolean'
    )
      throw new PbError('E_INPUT', `setting "${k}" in ${where} is true or false`);
    if (k === 'whenever') {
      if (
        v === null ||
        typeof v !== 'object' ||
        Array.isArray(v) ||
        !Object.values(v).every((x) => x === 'on' || x === 'off')
      )
        throw new PbError('E_INPUT', `setting "whenever" in ${where} is { <row name>: 'on' | 'off' }`);
    }
    if (k === 'audit' && v !== 'on' && v !== 'off') {
      if (v === null || typeof v !== 'object' || Array.isArray(v))
        throw new PbError('E_INPUT', `setting "audit" in ${where} is on, off or { categories, snapshot }`);
      for (const c of (v as AuditSetting).categories ?? [])
        if (!(AUDIT_CATEGORIES as readonly string[]).includes(c))
          throw new PbError('E_INPUT', `no audit category "${c}" in ${where}`, {
            candidates: [...AUDIT_CATEGORIES],
          });
    }
    if (k === 'diagnosis') {
      const lv = typeof v === 'string' ? v : (v as DiagnosisSetting)?.level;
      if (!['off', 'light', 'full'].includes(lv as string))
        throw new PbError(
          'E_INPUT',
          `setting "diagnosis" in ${where} is off, light or full (or { level, screen, window })`,
        );
    }
    if (k === 'visibility') {
      if (v === null || typeof v !== 'object' || Array.isArray(v))
        throw new PbError('E_INPUT', `setting "visibility" in ${where} is a map of cut-offs`);
      for (const [j, n] of Object.entries(v as object))
        if (!(j in THRESHOLDS) || typeof n !== 'number' || n < 0)
          throw new PbError('E_INPUT', `setting "visibility.${j}" in ${where} is a number of 0 or more`, {
            candidates: Object.keys(THRESHOLDS),
          });
    }
    if (k === 'machines') {
      if (v === null || typeof v !== 'object' || Array.isArray(v))
        throw new PbError('E_INPUT', `setting "machines" in ${where} is a map of named machines`);
      const keys = ['address', 'port', 'fingerprint', 'tls', 'relay', 'tags', 'min', 'proxy', 'notes', 'off'];
      for (const [name, e] of Object.entries(v as object)) {
        if (e === 'off') continue;
        if (e === null || typeof e !== 'object' || Array.isArray(e))
          throw new PbError(
            'E_INPUT',
            `machine "${name}" in ${where} is a map ({ address, port, ... }) or off`,
          );
        for (const [j, x] of Object.entries(e as object)) {
          if (!keys.includes(j))
            throw new PbError('E_INPUT', `machine "${name}" in ${where}: "${j}" is unknown`, {
              candidates: keys,
            });
          if ((j === 'port' || j === 'min') && (typeof x !== 'number' || x < 0))
            throw new PbError('E_INPUT', `machine "${name}" in ${where}: ${j} is a number`);
          if (j === 'tags' && (!Array.isArray(x) || x.some((t) => typeof t !== 'string')))
            throw new PbError('E_INPUT', `machine "${name}" in ${where}: tags is a list of words`);
          if (j === 'tls' && x !== 'pinned' && x !== 'system')
            throw new PbError('E_INPUT', `machine "${name}" in ${where}: tls is pinned or system`);
          if (j === 'off' && typeof x !== 'boolean')
            throw new PbError('E_INPUT', `machine "${name}" in ${where}: off is true or false`);
          if (['address', 'fingerprint', 'relay', 'proxy', 'notes'].includes(j) && typeof x !== 'string')
            throw new PbError('E_INPUT', `machine "${name}" in ${where}: ${j} is text`);
        }
      }
    }
    if (k === 'runOn' && typeof v !== 'string')
      throw new PbError(
        'E_INPUT',
        `setting "runOn" in ${where} is a machine's name or a requirement ("Windows 11 with Edge")`,
      );
    if ((k === 'desktop' || k === 'exclusive') && typeof v !== 'boolean')
      throw new PbError('E_INPUT', `setting "${k}" in ${where} is true or false`);
    if (k === 'priority' && (typeof v !== 'number' || !Number.isFinite(v)))
      throw new PbError('E_INPUT', `setting "priority" in ${where} is a number (higher starts first)`);
    if (k === 'desktopLease') {
      if (v === null || typeof v !== 'object' || Array.isArray(v))
        throw new PbError('E_INPUT', `setting "desktopLease" in ${where} is { expires, maxWait, mode }`);
      for (const [j, x] of Object.entries(v as object)) {
        if ((j === 'expires' || j === 'maxWait') && (typeof x !== 'number' || x <= 0))
          throw new PbError('E_INPUT', `setting "desktopLease.${j}" in ${where} is a number of ms`);
        if (j === 'mode' && !['auto', 'force', 'ignore'].includes(x as string))
          throw new PbError('E_INPUT', `setting "desktopLease.mode" in ${where} is auto, force or ignore`);
        if (!['expires', 'maxWait', 'mode'].includes(j))
          throw new PbError('E_INPUT', `setting "desktopLease.${j}" in ${where} is unknown`, {
            candidates: ['expires', 'maxWait', 'mode'],
          });
      }
    }
    if (k === 'bench' && v !== 'off') {
      if (v === null || typeof v !== 'object' || Array.isArray(v))
        throw new PbError('E_INPUT', `setting "bench" in ${where} is off or { after, timeoutsAcross }`);
      for (const [j, x] of Object.entries(v as object))
        if (!['after', 'timeoutsAcross'].includes(j) || typeof x !== 'number' || x < 0)
          throw new PbError('E_INPUT', `setting "bench.${j}" in ${where} is a number`, {
            candidates: ['after', 'timeoutsAcross'],
          });
    }
    if (k === 'launchName' && (typeof v !== 'string' || !v.trim() || v.length > 200))
      throw new PbError('E_INPUT', `setting "launchName" in ${where} is a name (1 to 200 characters)`);
    if (k === 'failureDiagnosis') {
      const ok =
        v === 'on' ||
        v === 'off' ||
        (v !== null &&
          typeof v === 'object' &&
          !Array.isArray(v) &&
          Object.entries(v as object).every(
            ([j, n]) => ['budgetMs', 'cut'].includes(j) && typeof n === 'number',
          ));
      if (!ok) throw new PbError('E_INPUT', `setting "${k}" in ${where} is on, off or { budgetMs, cut }`);
    }
    if (k === 'health') checkHealth(v, where);
    if (k === 'serviceValues') checkServicesHook?.(v, where);
    if (k === 'names') {
      const ok =
        v !== null &&
        typeof v === 'object' &&
        !Array.isArray(v) &&
        Object.entries(v as object).every(([j, x]) =>
          j === 'iconPictures'
            ? typeof x === 'boolean'
            : ['prefixes', 'noise'].includes(j) && Array.isArray(x) && x.every((w) => typeof w === 'string'),
        );
      if (!ok)
        throw new PbError(
          'E_INPUT',
          `setting "names" in ${where} is { prefixes: [words], noise: [words], iconPictures: true | false }`,
        );
    }
    if (k === 'builtInProfiles') {
      if (
        v === null ||
        typeof v !== 'object' ||
        Array.isArray(v) ||
        !Object.values(v as object).every((x) => ['auto', 'on', 'off'].includes(x as string))
      )
        throw new PbError('E_INPUT', `setting "${k}" in ${where} is { <profile>: auto | on | off }`);
    }
    if (k === 'grammar') {
      const parts = PROJECT_PARTS;
      if (
        v === null ||
        typeof v !== 'object' ||
        Array.isArray(v) ||
        !Object.keys(v).every((x) => parts.includes(x))
      )
        throw new PbError('E_INPUT', `setting "grammar" in ${where} is a grammar: { ${parts.join(', ')} }`);
    }
    if (k === 'hideSecrets' && typeof v !== 'boolean')
      throw new PbError('E_INPUT', `setting "hideSecrets" in ${where} is true or false`);
    if (k === 'profileEvaluation' && typeof v !== 'boolean')
      throw new PbError('E_INPUT', `setting "profileEvaluation" in ${where} is true or false`);
    if (k === 'cleanUp' && (v === null || typeof v !== 'object' || Array.isArray(v)))
      throw new PbError('E_INPUT', `setting "cleanUp" in ${where} is { days, size, on }`);
    if (k === 'profile' && typeof v !== 'string')
      throw new PbError('E_INPUT', `setting "profile" in ${where} is the name of a folder under profiles/`);
    if (k === 'signals') {
      if (v === null || typeof v !== 'object' || Array.isArray(v))
        throw new PbError('E_INPUT', `setting "signals" in ${where} is a map of named signals`);
      for (const [name, d] of Object.entries(v as object)) {
        if (d === 'off') continue;
        const on = (d as SignalDef)?.on;
        if (!on || typeof on !== 'object' || !['text', 'image', 'blank', 'log'].some((x) => x in on))
          throw new PbError(
            'E_INPUT',
            `signal "${name}" in ${where} needs on: { text | image | blank | log }`,
          );
      }
    }
    if (k === 'signalScan') {
      const o = v as Partial<SignalScan>;
      if (
        !o ||
        typeof o !== 'object' ||
        (o.passed !== undefined && !['end', 'later'].includes(o.passed)) ||
        (o.budgetMs !== undefined && typeof o.budgetMs !== 'number')
      )
        throw new PbError('E_INPUT', `setting "signalScan" in ${where} is { passed: end | later, budgetMs }`);
    }
    if (k === 'visual' && (v === null || typeof v !== 'object' || Array.isArray(v)))
      throw new PbError('E_INPUT', `setting "visual" in ${where} is a map`);
    if (k === 'reportPortal') checkReportPortal(v, where);
    if (k === 'intrusiveness') {
      if (v === null || typeof v !== 'object' || Array.isArray(v))
        throw new PbError('E_INPUT', `setting "intrusiveness" in ${where} is a map`);
      const allowed: Record<string, unknown[]> = {
        hardFailure: ['live', 'copy', 'quiet'],
        softFailure: ['copy', 'quiet'],
        agents: ['any', 'quiet'],
        never: [true, false],
      };
      for (const [j, x] of Object.entries(v as object))
        if (!allowed[j]?.includes(x))
          throw new PbError(
            'E_INPUT',
            `setting "intrusiveness.${j}" in ${where} is ${(allowed[j] ?? []).join(' or ') || 'unknown'}`,
            { candidates: Object.keys(allowed) },
          );
    }
    if (k === 'network') {
      if (v === null || typeof v !== 'object' || Array.isArray(v))
        throw new PbError('E_INPUT', `setting "network" in ${where} is a map`);
      const keys = ['proxies', 'certificates', 'proxy', 'certificate', 'strict', 'downloadHost'];
      for (const [j, x] of Object.entries(v as object)) {
        if (!keys.includes(j))
          throw new PbError('E_INPUT', `setting "network.${j}" in ${where} is unknown`, { candidates: keys });
        if ((j === 'proxies' || j === 'certificates') && (x === null || typeof x !== 'object'))
          throw new PbError('E_INPUT', `setting "network.${j}" in ${where} is a map of named entries`);
        if (j === 'strict' && typeof x !== 'boolean')
          throw new PbError('E_INPUT', `setting "network.strict" in ${where} is true or false`);
        if ((j === 'proxy' || j === 'certificate' || j === 'downloadHost') && typeof x !== 'string')
          throw new PbError('E_INPUT', `setting "network.${j}" in ${where} is a name`);
      }
    }
    if (k === 'reveal') {
      if (v === null || typeof v !== 'object' || Array.isArray(v))
        throw new PbError('E_INPUT', `setting "reveal" in ${where} is a map of switches`);
      for (const [j, on] of Object.entries(v as object))
        if (!(j in REVEAL_DEFAULTS) || typeof on !== 'boolean')
          throw new PbError('E_INPUT', `setting "reveal.${j}" in ${where} is true or false`, {
            candidates: Object.keys(REVEAL_DEFAULTS),
          });
    }
    if (k === 'focus')
      for (const [j, r] of Object.entries(v as object))
        if (!['normal', 'chained'].includes(j) || !RULES.includes(r as string))
          throw new PbError('E_INPUT', `setting "focus.${j}" in ${where} is never, text or any`);
    // A setting whose row has choices takes one of them (SETTING_ROWS: the panel's list is the
    // check's). Last, so a setting that also takes a map has said so above.
    const choices = settingChoices(k);
    if (choices && typeof v !== 'object' && !choices.includes(v as string))
      throw new PbError(
        'E_INPUT',
        `setting "${k}" in ${where} is ${choices.slice(0, -1).join(', ')} or ${choices.at(-1)}`,
      );
  }
  return p as SettingsPatch;
}

const HEALTH_KINDS = ['check', 'url', 'call', 'step'];
const BUILTIN_HEALTH = ['network', 'browsers', 'versions', 'machines'];
function checkHealth(v: unknown, where: string): void {
  if (v === null || typeof v !== 'object' || Array.isArray(v))
    throw new PbError('E_INPUT', `setting "health" in ${where} is a map of named checks`);
  for (const [name, item] of Object.entries(v as object)) {
    if (item === 'off') continue;
    if (item === null || typeof item !== 'object' || Array.isArray(item))
      throw new PbError('E_INPUT', `health check "${name}" in ${where} is a map, or off`);
    const it = item as HealthItem;
    const kinds = HEALTH_KINDS.filter((k) => (it as Record<string, unknown>)[k] !== undefined);
    if (kinds.length > 1)
      throw new PbError('E_INPUT', `health check "${name}" in ${where} has ${kinds.join(' and ')}: give one`);
    if (it.check !== undefined && !BUILTIN_HEALTH.includes(it.check))
      throw new PbError('E_INPUT', `no built-in health check "${it.check}" in ${where}`, {
        candidates: BUILTIN_HEALTH,
      });
    if (it.onFail !== undefined && !['warn', 'stop'].includes(it.onFail))
      throw new PbError('E_INPUT', `health check "${name}" in ${where}: onFail is warn or stop`);
    for (const a of it.at ?? [])
      if (!['start', 'launch', 'end'].includes(a))
        throw new PbError('E_INPUT', `health check "${name}" in ${where}: at is start, launch or end`);
    for (const k of Object.keys(it))
      if (![...HEALTH_KINDS, 'status', 'onFail', 'at', 'ifSignals', 'about'].includes(k))
        throw new PbError('E_INPUT', `health check "${name}" in ${where}: unknown part "${k}"`);
  }
}

const HOOK_KEYS = new Set([
  'do',
  'step',
  'run',
  'caption',
  'message',
  'ms',
  'categories',
  'when',
  'if',
  'ifItFails',
]);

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

function merge(into: Settings, p: SettingsPatch | undefined): Settings {
  if (!p) return into;
  const {
    focus,
    hooks,
    triggers,
    reveal,
    visibility,
    intrusiveness,
    network,
    health,
    signals,
    signalScan,
    visual,
    reportPortal,
    machines,
    desktopLease,
    bench,
    serviceValues,
    names,
    builtInProfiles,
    grammar,
    whenever,
    ...rest
  } = p;
  return {
    ...into,
    ...rest,
    // Named whenever rows are switched one at a time.
    whenever: { ...(into.whenever ?? {}), ...((whenever as Settings['whenever'] | undefined) ?? {}) },
    // Each block's grammar is a layer on the ones outside it.
    grammar: [
      ...(into.grammar ?? []),
      ...(grammar === undefined
        ? []
        : Array.isArray(grammar)
          ? (grammar as Record<string, unknown>[])
          : [grammar as unknown as Record<string, unknown>]),
    ],
    // A service's values are inherited field by field.
    serviceValues: Object.fromEntries(
      [...new Set([...Object.keys(into.serviceValues ?? {}), ...Object.keys(serviceValues ?? {})])].map(
        (k) => [
          k,
          {
            ...(into.serviceValues?.[k] ?? {}),
            ...((serviceValues as Record<string, Record<string, unknown>> | undefined)?.[k] ?? {}),
          },
        ],
      ),
    ),
    health: mergeNamed(into.health ?? {}, health),
    signals: mergeNamed(into.signals ?? {}, signals),
    signalScan: { ...(into.signalScan ?? {}), ...(signalScan ?? {}) },
    visual: { ...(into.visual ?? {}), ...(visual ?? {}) },
    // Name lists and built-in profiles: a block changes the parts it names and keeps the rest.
    names: { ...(into.names ?? SETTINGS_DEFAULTS.names), ...(names ?? {}) } as Settings['names'],
    builtInProfiles: {
      ...(into.builtInProfiles ?? {}),
      ...(builtInProfiles ?? {}),
    },
    // The ReportPortal block: off, or its parts on top of the inherited ones.
    reportPortal:
      reportPortal === undefined
        ? into.reportPortal
        : reportPortal === 'off'
          ? 'off'
          : { ...(typeof into.reportPortal === 'object' ? into.reportPortal : {}), ...reportPortal },
    // Merging two blocks' own settings (patches) keeps them partial; merging into the full settings
    // fills in the rest. One part at a time, like reveal.
    intrusiveness: { ...into.intrusiveness, ...(intrusiveness ?? {}) },
    // Entries are found by name wherever they are defined; a block adds or replaces entries by name.
    network:
      into.network || network
        ? {
            ...into.network,
            ...(network ?? {}),
            ...(into.network?.proxies || network?.proxies
              ? { proxies: { ...into.network?.proxies, ...(network?.proxies ?? {}) } }
              : {}),
            ...(into.network?.certificates || network?.certificates
              ? { certificates: { ...into.network?.certificates, ...(network?.certificates ?? {}) } }
              : {}),
          }
        : undefined,
    visibility: { ...into.visibility, ...(visibility ?? {}) },
    // Machines are named entries like health checks: added or replaced by name, "off" removes one.
    machines: mergeNamed(into.machines ?? {}, machines),
    desktopLease: { ...(into.desktopLease ?? {}), ...(desktopLease ?? {}) },
    bench:
      bench === 'off'
        ? 'off'
        : bench
          ? { ...(into.bench === 'off' || !into.bench ? {} : into.bench), ...bench }
          : into.bench,
    // One switch at a time: a block that allows expanding keeps the inherited rest.
    reveal: { ...into.reveal, ...(reveal ?? {}) },
    hooks: mergeHooks(into.hooks, hooks),
    triggers: mergeTriggers(into.triggers ?? {}, triggers),
    focus: { ...into.focus, ...(focus ?? {}) },
  } as Settings;
}

/** Named items (health checks): a later map adds or replaces by name; 'off' switches one off. */
function mergeNamed<T>(
  into: Record<string, T | 'off'>,
  p: Record<string, T | 'off'> | undefined,
): Record<string, T | 'off'> {
  if (!p) return into;
  const out = { ...into };
  for (const [k, v] of Object.entries(p)) {
    if (v === 'off') out[k] = 'off';
    else
      out[k] =
        out[k] && out[k] !== 'off' && typeof v === 'object'
          ? ({ ...(out[k] as object), ...(v as object) } as T)
          : v;
  }
  return out;
}

/** The settings a scope set itself (not inherited). */
export function ownSettings(scope: Scope): SettingsPatch | undefined {
  return marks.get(scope);
}

/** Set settings on a scope (a test, a flow, a block or a step); they apply to everything inside it. */
export function setSettings(scope: Scope, patch: SettingsPatch): void {
  putOnScope(scope, check(patch, 'a step'));
}

/** Put whenever rows on a scope: its hooks and triggers (the rows of a whenever block), checked by the grammar. */
export function setRows(scope: Scope, rows: { hooks?: HooksPatch; triggers?: Triggers }): void {
  putOnScope(scope, rows as SettingsPatch);
}

/** Take named whenever rows off a scope again (rows that fuse into the next whenever block). */
export function takeRows(scope: Scope, names: string[]): void {
  const had = marks.get(scope);
  if (!had) return;
  const next = { ...had } as SettingsPatch & { triggers?: Triggers };
  if (next.triggers)
    next.triggers = Object.fromEntries(Object.entries(next.triggers).filter(([n]) => !names.includes(n)));
  if (next.hooks)
    next.hooks = Object.fromEntries(
      Object.entries(next.hooks).map(([m, items]) => [
        m,
        Object.fromEntries(Object.entries(items ?? {}).filter(([n]) => !names.includes(n))),
      ]),
    ) as HooksPatch;
  marks.set(scope, next);
}

function putOnScope(scope: Scope, patch: SettingsPatch): void {
  const had = marks.get(scope);
  const { hooks, ...rest } = patch;
  const merged = merge({ ...(had as Settings) } as Settings, rest) as SettingsPatch;
  // Two patches on one scope: hooks patches combine by name, keeping "inherit: false".
  const hp: HooksPatch = { ...(had?.hooks ?? {}) };
  for (const m of HOOK_MOMENTS) {
    const n = hooks?.[m];
    if (!n) continue;
    const into: Record<string, HookItem | 'off' | boolean> = n.inherit === false ? {} : { ...(hp[m] ?? {}) };
    for (const [name, it] of Object.entries(n)) {
      const had = into[name];
      into[name] = it && typeof it === 'object' && had && typeof had === 'object' ? { ...had, ...it } : it;
    }
    hp[m] = into;
  }
  if (Object.keys(hp).length) merged.hooks = hp;
  else delete merged.hooks;
  marks.set(scope, merged);
  for (const fn of setListeners) fn(scope, rest as SettingsPatch);
}

const setListeners: ((scope: Scope, patch: SettingsPatch) => void)[] = [];

/** Be told when a scope sets settings (the publish block watches for its block's end). */
export function onSettingsSet(fn: (scope: Scope, patch: SettingsPatch) => void): void {
  setListeners.push(fn);
}

/**
 * A block's own profile: an unnamed profile (a map of settings) or a named one switched on (its
 * name). Checked here: a block's unnamed profile holds settings only, and a named profile is switched
 * on by its name, never by a key.
 */
export function blockProfile(p: string | Record<string, unknown>, where = 'a step'): SettingsPatch {
  if (typeof p === 'string') {
    if (!p.trim()) throw new PbError('E_INPUT', `${where}: a profile's name is not empty`);
    return { profile: p.trim() };
  }
  if (p === null || typeof p !== 'object' || Array.isArray(p))
    throw new PbError('E_INPUT', `${where}: a profile is a map of settings or a profile's name`);
  for (const k of Object.keys(p)) {
    if (k === 'profile')
      throw new PbError(
        'E_INPUT',
        `${where}: a named profile is switched on by its name: profile('${String(p.profile)}')`,
      );
    if (PROFILE_PARTS.includes(k))
      throw new PbError(
        'E_INPUT',
        `${where}: ${k} says how a named profile is made; it is written in that profile's file`,
        {
          possibleCause:
            'this may be because a part of a named profile (profiles/<name>/profile.ts) is set on a block',
        },
      );
  }
  refuseRunWide(p, where);
  // What a signal is is defined in a profile's file; a block only switches one off.
  for (const [n, d] of Object.entries((p.signals ?? {}) as Record<string, unknown>))
    if (d !== 'off')
      throw new PbError(
        'E_INPUT',
        `${where}: the signal "${n}" is defined in a profile (its profile.ts); a block only switches one off ('off')`,
      );
  return check(p, where);
}

/** Put a block's own profile on a scope: everything inside it inherits it. */
export function useProfile(scope: Scope, p: string | Record<string, unknown>, where = 'a step'): void {
  setSettings(scope, blockProfile(p, where));
  // A named profile's body (its standalone whenever lines) runs in this block before its next step.
  if (typeof p === 'string') wantProfileBody(scope, p.trim());
}

/**
 * One word for profiles, in both positions. In a test, a flow or the root profile's body it is the
 * block's own profile, for the rest of that block: `profile({ phrasePause: 200 })` an unnamed one,
 * `profile('Pega')` a named one switched on. As a profile file's default export it is the file's
 * profile: `export default profile({ dialogWait: 3000 }, async ({ system }) => { ... })`.
 */
export function profile(name: string): void;
export function profile(
  header: SettingsPatch | Record<string, unknown>,
  body?: (input: ProfileBodyInput) => unknown,
): ProfileBlock;
export function profile(
  p: string | Record<string, unknown>,
  body?: (input: ProfileBodyInput) => unknown,
): ProfileBlock | undefined {
  if (typeof p === 'string') {
    useProfile(currentScope(), p);
    return undefined;
  }
  // A map with a body is the root profile's file; a named profile's file is read, never run. Any
  // other call is the current block's own profile.
  if (!body) useProfile(currentScope(), p);
  return profileBlock(p as Record<string, unknown>, body);
}

/** The levels of a named profile, outermost first: Pega/Claims is Pega, then Pega/Claims. */
const namedLevels = (name: string): string[] => {
  const parts = name.split(/[/]/).filter(Boolean);
  return parts.map((_, i) => parts.slice(0, i + 1).join('/')).filter((n) => n.toLowerCase() !== 'default');
};

/**
 * A named profile's own settings (its settings block, profiles/<name>/profile.ts, without how it
 * is made), checked: a named profile holds no run-wide setting and switches no other profile on.
 */
/** The locale a named profile includes, as settings. */
function namedProfileLocale(root: string, name: string): SettingsPatch | undefined {
  const b = readBlockFile(
    join(root, 'profiles', ...name.split('/'), 'profile.ts'),
    'profile',
    `profiles/${name}/profile.ts`,
  );
  return b ? localeOf(b.header) : undefined;
}

export function namedProfileSettings(root: string, name: string): SettingsPatch {
  const rel = `profiles/${name}/profile.ts`;
  const b = readBlockFile(join(root, 'profiles', ...name.split('/'), 'profile.ts'), 'profile', rel);
  if (!b) return {};
  const { settings } = splitProfile(b.header);
  if ('profile' in settings)
    throw new PbError(
      'E_INPUT',
      `${rel}: a named profile does not switch another one on; it nests inside it (profiles/<outer>/<inner>)`,
    );
  refuseRunWide(settings, rel);
  refuseGrammar(settings, rel, `profiles/${name}/grammar.json`);
  return check(settings, rel);
}

/**
 * Where each value came from: default, the master block (its header, or its body), the
 * environment (the PLAYBLOCKS_ variable), the Workbench (your own choices), or the scope (test,
 * flow, block or step) that set it. A flow run with "bring my settings" takes its caller's chain.
 */
export function settingsWithSources(
  scope: Scope = currentScope(),
  _driver: 'browser' | 'windows' = 'browser',
): { settings: Settings; sources: Record<string, string> } {
  const chain: Scope[] = [];
  for (let s: Scope | undefined = scope; s; s = s.settingsParent ?? s.parent) chain.unshift(s);
  const sources: Record<string, string> = {};
  const note = (p: SettingsPatch | undefined, from: string) => {
    if (!p) return;
    for (const [k, v] of Object.entries(p)) {
      if (k === 'focus') for (const j of Object.keys(v as object)) sources[`focus.${j}`] = from;
      else if (k === 'hooks') {
        for (const [m, items] of Object.entries(v as object))
          for (const n of Object.keys(items as object))
            if (n !== 'inherit') sources[`hooks.${m}.${n}`] = from;
      } else if (k === 'triggers') {
        for (const n of Object.keys(v as object)) sources[`triggers.${n}`] = from;
      } else sources[k] = from;
    }
  };
  for (const k of Object.keys(SETTINGS_DEFAULTS)) {
    if (k === 'focus') for (const j of ['normal', 'chained']) sources[`focus.${j}`] = 'default';
    else if (k === 'hooks') {
      for (const [m, items] of Object.entries(SETTINGS_DEFAULTS.hooks))
        for (const n of Object.keys(items ?? {})) sources[`hooks.${m}.${n}`] = 'default';
    } else if (k === 'triggers') {
      for (const n of Object.keys(SETTINGS_DEFAULTS.triggers)) sources[`triggers.${n}`] = 'default';
    } else sources[k] = 'default';
  }
  let s = merge(structuredClone(SETTINGS_DEFAULTS), undefined);
  // A named profile switched on brings its own settings in at that point, each level once, under
  // what the block that switched it on sets itself.
  const root = process.cwd();
  const applied = new Set<string>();
  const withNamed = (p: SettingsPatch | undefined) => {
    if (typeof p?.profile !== 'string') return;
    for (const n of namedLevels(p.profile)) {
      if (applied.has(n)) continue;
      applied.add(n);
      const loc = namedProfileLocale(root, n);
      s = merge(s, loc);
      note(loc, `the locale of profile ${n}`);
      const own = namedProfileSettings(root, n);
      s = merge(s, own);
      note(own, `profile ${n}`);
    }
  };
  const header = masterSettings();
  withNamed(header);
  // The locale profile the master block includes comes in under its own settings.
  const masterLocale = localeOf(readMaster(root).header);
  s = merge(s, masterLocale);
  note(masterLocale, "the master block's locale");
  s = merge(s, header);
  note(header, 'master');
  // The run, the worker and the master block's body come before the launch block; the test and
  // its steps after it.
  const before = chain.filter((sc) => sc.kind === 'run' || sc.kind === 'worker' || sc.name === MASTER_NAME);
  const after = chain.filter((sc) => !before.includes(sc));
  const fromScope = (sc: Scope) => (sc.name === MASTER_NAME ? 'master' : `${sc.kind} "${sc.name}"`);
  for (const sc of before) {
    const p = marks.get(sc);
    withNamed(p);
    s = merge(s, p);
    note(p, fromScope(sc));
  }
  const env = envLayer();
  withNamed(env.patch);
  s = merge(s, env.patch);
  for (const [k, name] of Object.entries(env.from)) sources[k] = `environment (${name})`;
  const wb = workbenchLayer();
  s = merge(s, wb);
  note(wb, 'Workbench');
  for (const sc of after) {
    const p = marks.get(sc);
    withNamed(p);
    s = merge(s, p);
    note(p, fromScope(sc));
  }
  return { settings: s, sources };
}

/**
 * The launch block as rows (the Workbench shows it between the master block and the tests): each
 * setting's final value before any test changes it, the layer it came from, and every layer's own
 * value in order (the overridden ones are those before the last).
 */
export function launchRows(root = process.cwd()): {
  key: string;
  value: unknown;
  from: string;
  layers: { layer: string; value: unknown }[];
}[] {
  const flat = (p: SettingsPatch): Record<string, unknown> => {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(p))
      if (k === 'focus') for (const [j, r] of Object.entries(v as object)) out[`focus.${j}`] = r;
      else out[k] = v;
    return out;
  };
  const layers: [string, Record<string, unknown>][] = [
    ['default', flat(SETTINGS_DEFAULTS as SettingsPatch)],
    ['master', flat(masterSettings(root))],
    ['environment', flat(envLayer().patch)],
    ['Workbench', flat(workbenchLayer())],
  ];
  const keys = [...new Set(layers.flatMap(([, p]) => Object.keys(p)))];
  return keys.map((key) => {
    const has = layers.filter(([, p]) => key in p).map(([layer, p]) => ({ layer, value: p[key] }));
    const last = has.at(-1)!;
    return { key, value: last.value, from: last.layer, layers: has };
  });
}

/**
 * The whenever rows in force, with the switches applied: a row named 'off' is gone, a default that is
 * off by default is in force only when switched on.
 */
export function rowsInForce(s: Settings): { hooks: Hooks; triggers: Triggers } {
  const on = (name: string, item: unknown): boolean => {
    if (item === 'off' || !item || typeof item !== 'object') return false;
    const sw = s.whenever?.[name];
    return sw === 'off' ? false : (item as { off?: true }).off ? sw === 'on' : true;
  };
  const hooks = Object.fromEntries(
    Object.entries(s.hooks ?? {}).map(([m, items]) => [
      m,
      Object.fromEntries(Object.entries(items ?? {}).filter(([n, it]) => on(n, it))),
    ]),
  ) as Hooks;
  const triggers = Object.fromEntries(
    Object.entries(s.triggers ?? {}).filter(([n, it]) => on(n, it)),
  ) as Triggers;
  return { hooks, triggers };
}

/** The settings in force here. */
export function currentSettings(scope?: Scope, driver?: 'browser' | 'windows'): Settings {
  return settingsWithSources(scope, driver).settings;
}

// The short-value rule follows the settings where the masking happens (cached per scope).
const shortByScope = new WeakMap<Scope, boolean>();
useMaskShort(() => {
  const sc = currentScope();
  let v = shortByScope.get(sc);
  if (v === undefined) {
    try {
      v = currentSettings(sc).maskShortValues;
    } catch {
      v = false;
    }
    shortByScope.set(sc, v);
  }
  return v;
});

/**
 * The triggers in force here and the scope each was last defined on (for its reach). A trigger
 * defined on the master block, the launch block or a default has no scope: it reaches everything.
 */
export function triggersInForce(scope: Scope = currentScope()): {
  triggers: Triggers;
  definedAt: Record<string, Scope | undefined>;
} {
  const chain: Scope[] = [];
  for (let s: Scope | undefined = scope; s; s = s.settingsParent ?? s.parent) chain.unshift(s);
  const definedAt: Record<string, Scope | undefined> = {};
  for (const sc of chain)
    for (const n of Object.keys(marks.get(sc)?.triggers ?? {}))
      definedAt[n] = sc.name === MASTER_NAME ? undefined : sc;
  return { triggers: rowsInForce(currentSettings(scope)).triggers, definedAt };
}

/**
 * How far diagnosis may go for this kind of moment, from the intrusiveness settings (Dan, 2026-12-06
 * 00:22, locked): never turns everything quiet; a soft failure never goes live.
 */
export function diagnosisMay(
  kind: 'hard' | 'soft' | 'agent',
  st: Settings = currentSettings(),
): 'live' | 'copy' | 'quiet' {
  const i = st.intrusiveness ?? INTRUSIVENESS_DEFAULTS;
  if (i.never) return 'quiet';
  if (kind === 'hard') return i.hardFailure;
  if (kind === 'soft') return i.softFailure;
  return i.agents === 'any' ? 'live' : 'quiet';
}

// Service calls use the network map's chosen entries: the proxy, and a named certificate trusted on
// top of the machine's own ("system": nothing added).
setCallNetwork(() => {
  const st = currentSettings().network;
  const proxy = playwrightProxy(st);
  const c = chooseCertificate(st);
  const caFile = st.certificates[c.name] === 'system' ? undefined : c.file;
  // The "system" entry answers per address (the Windows panel, an automatic proxy script).
  const proxyFor = st.proxies[st.proxy] === 'system' ? (url: string) => callProxy(st, url) : undefined;
  return proxy || caFile || proxyFor
    ? { ...(proxy ? { proxy } : {}), ...(caFile ? { caFile } : {}), ...(proxyFor ? { proxyFor } : {}) }
    : undefined;
});

/**
 * The settings for the run as a whole, outside any test (health checks, the launch name, the
 * ledger, publishing): the master block's header, then (from the launch moment on) the
 * environment's PLAYBLOCKS_ variables and the Workbench's layer. The master block's body is code
 * that runs inside each test, so it is not read here.
 */
export function runSettings(root = process.cwd(), moment: 'start' | 'launch' = 'launch'): Settings {
  let s = merge(SETTINGS_DEFAULTS, masterSettings(root));
  if (moment === 'launch') s = merge(merge(s, envLayer().patch), workbenchLayer());
  return s;
}

/** The run's name: the setting, else the project's folder name. */
export function launchNameOf(root = process.cwd(), s: Settings = runSettings(root)): string {
  return s.launchName ?? (root.split(/[\\/]/).filter(Boolean).pop() || 'run');
}

/** The ReportPortal block's own parts; any other key is passed to the agent as it is. */
export interface ReportPortalSetting {
  /** The server's API address, e.g. https://rp.example.com/api/v1. */
  endpoint?: string;
  project?: string;
  /** The name of the secret that holds the API key (default reportPortalApiKey). Never the key. */
  apiKeySecret?: string;
  /** The launch's name in ReportPortal (default: launchName). */
  launch?: string;
  /** Which pictures are sent: failure (default: with the step before when it differs), failureOnly, every or none. */
  pictures?: 'failure' | 'failureOnly' | 'every' | 'none';
  /** Steps as nested items (default true). */
  includeTestSteps?: boolean;
  [option: string]: unknown;
}

/** The parts of the ReportPortal block that can come one at a time from the environment. */
export const RP_ENV_KEYS = [
  'endpoint',
  'project',
  'apiKeySecret',
  'launch',
  'pictures',
  'includeTestSteps',
  'mode',
  'description',
] as const;

function checkReportPortal(v: unknown, where: string): void {
  if (v === 'off') return;
  if (v === null || typeof v !== 'object' || Array.isArray(v))
    throw new PbError('E_INPUT', `setting "reportPortal" in ${where} is off or a map`);
  const o = v as Record<string, unknown>;
  // The key is never written in settings (they are committed): a secret holds it, named here.
  for (const k of ['apiKey', 'token'])
    if (o[k] !== undefined)
      throw new PbError(
        'E_INPUT',
        `setting "reportPortal" in ${where} has "${k}": the API key is never written in settings`,
        {
          possibleCause:
            'the API key may have been written in the settings (it belongs in a secret, PLAYBLOCKS_SECRET_REPORT_PORTAL_API_KEY or a secret provider, named with apiKeySecret if not reportPortalApiKey)',
        },
      );
  for (const k of ['endpoint', 'project', 'apiKeySecret', 'launch'])
    if (o[k] !== undefined && (typeof o[k] !== 'string' || !(o[k] as string).trim()))
      throw new PbError('E_INPUT', `reportPortal.${k} in ${where} is text`);
  if (o.pictures !== undefined && !['failure', 'failureOnly', 'every', 'none'].includes(o.pictures as string))
    throw new PbError('E_INPUT', `reportPortal.pictures in ${where} is failure, failureOnly, every or none`);
  if (o.includeTestSteps !== undefined && typeof o.includeTestSteps !== 'boolean')
    throw new PbError('E_INPUT', `reportPortal.includeTestSteps in ${where} is true or false`);
}

// The heap safety valve reads its threshold from the settings in force, and the run log notes each relief.
useHeapValve(() => {
  try {
    return currentSettings().heapValve;
  } catch {
    return undefined;
  }
});
onHeapRelief((moved, use) =>
  recordEvent({
    type: 'log',
    level: 'warn',
    msg: `memory ${Math.round(use * 100)}% full: ${moved.length} saved value${moved.length === 1 ? '' : 's'} moved to disk (${moved.map((m) => `${m.key}, ${Math.round(m.bytes / 1024)} KB`).join('; ')})`,
  }),
);

// Live reporting reads the setting of the block in force, at most once a second per block.
const liveSeen = new WeakMap<Scope, { at: number; to: LiveTarget | undefined }>();
useLiveTarget(() => {
  const scope = currentScope();
  const had = liveSeen.get(scope);
  if (had && Date.now() - had.at < 1000) return had.to;
  const v = currentSettings(scope).liveReport;
  const to = v === 'off' || !v ? undefined : typeof v === 'string' ? { url: v } : v;
  liveSeen.set(scope, { at: Date.now(), to });
  return to;
});

/**
 * The settings panel's rows (principle 25: the one list): each setting as [key, its label, its kind
 * (text, number, decimal, boolean, secret) or its choices, its group (none: a headline setting)].
 * The panel draws them, and the settings check refuses a value outside a row's choices. Settings
 * are grouped: a few headline settings, then named groups that open in their own panel, on every
 * block; every setting is a row, with no exceptions, advanced ones last.
 */
export const SETTING_ROWS: [string, string, string | string[], string?][] = [
  ['launchName', "The run's name (on every record, the ledger and the dashboard)", 'text'],
  ['phrasePause', 'Pause between phrases (normal joiner), ms', 'number'],
  ['waitTime', 'Wait time for elements and checks, ms', 'number'],
  ['humanMode', 'Human mode (when a person could not see the element)', ['strict', 'fallback', 'full']],
  ['diagnosis', 'Failure recording (saved when a test fails)', ['off', 'light', 'full']],
  ['chainedPause', 'Pause with the chained joiner ";", ms', 'number', 'Joiners and pauses'],
  ['stepPause', 'Pause between steps, ms', 'number', 'Joiners and pauses'],
  ['conditionLook', 'How long a condition looks, ms', 'number', 'Joiners and pauses'],
  ['focus.normal', 'Normal joiner drops focus', ['never', 'text', 'any'], 'Joiners and pauses'],
  ['focus.chained', 'Chained joiner drops focus', ['never', 'text', 'any'], 'Joiners and pauses'],
  [
    'dialogWait',
    'How long "accept the Dialog" waits for a desktop dialog, ms',
    'number',
    'Joiners and pauses',
  ],
  [
    'intrusiveness.never',
    'Never intrusive (real automation on live sites)',
    'boolean',
    'Intrusiveness and diagnosis',
  ],
  [
    'intrusiveness.hardFailure',
    'After a hard failure, diagnosis may go',
    ['live', 'copy', 'quiet'],
    'Intrusiveness and diagnosis',
  ],
  [
    'intrusiveness.softFailure',
    'After a soft failure, diagnosis uses',
    ['copy', 'quiet'],
    'Intrusiveness and diagnosis',
  ],
  ['intrusiveness.agents', 'The Workbench and agents may', ['any', 'quiet'], 'Intrusiveness and diagnosis'],
  [
    'hideSecrets',
    'Hide secret-looking fields (passwords, card numbers, codes) in failure files',
    'boolean',
    'Intrusiveness and diagnosis',
  ],
  [
    'failureDiagnosis',
    'Failure diagnosis: explain a failure from the complete copy of the page',
    ['on', 'off'],
    'Intrusiveness and diagnosis',
  ],
  [
    'completeCopy',
    'Keep the complete copy of the page (the heavy capture) on',
    ['failure', 'steps', 'never'],
    'Intrusiveness and diagnosis',
  ],
  ['audit', 'Audit this block (Workbench runs only)', ['on', 'off'], 'Intrusiveness and diagnosis'],
  ['reveal.scroll', 'Steps may scroll to their element', 'boolean', 'Reveal'],
  ['reveal.expand', 'Steps may expand a closed section', 'boolean', 'Reveal'],
  ['reveal.open', 'Steps may open a menu or dropdown', 'boolean', 'Reveal'],
  ['reveal.select', 'Steps may select a tab', 'boolean', 'Reveal'],
  ['reveal.hover', 'Steps may hover to show a menu', 'boolean', 'Reveal'],
  ['reveal.dismiss', 'Steps may dismiss a cover', 'boolean', 'Reveal'],
  ['reveal.resize', 'Steps may resize the window', 'boolean', 'Reveal'],
  ['visibility.opacity', 'Below this opacity, an element is hidden', 'decimal', 'Visibility cut-offs'],
  ['visibility.size', 'Below this size (px), an element is hidden', 'decimal', 'Visibility cut-offs'],
  ['visibility.sliver', 'A sliver this thin (px) does not count as shown', 'decimal', 'Visibility cut-offs'],
  ['visibility.ink', 'Contrast below this, text is not seen', 'decimal', 'Visibility cut-offs'],
  ['visibility.text', 'Text drawn smaller than this (px) cannot be read', 'decimal', 'Visibility cut-offs'],
  ['network.proxy', 'Proxy entry used when nothing names one', 'text', 'Network and certificates'],
  [
    'network.certificate',
    'Certificate entry used when nothing names one',
    'text',
    'Network and certificates',
  ],
  [
    'network.strict',
    'Only named entries (never "system" or "environment")',
    'boolean',
    'Network and certificates',
  ],
  ['network.downloadHost', 'Browser download host', 'text', 'Network and certificates'],
  ['health.network.onFail', 'Network health check: on failure', ['warn', 'stop'], 'Health checks'],
  ['health.browsers.onFail', 'Browsers installed check: on failure', ['warn', 'stop'], 'Health checks'],
  ['health.versions.onFail', 'Versions check: on failure', ['warn', 'stop'], 'Health checks'],
  ['health.machines.onFail', 'Remote machines check: on failure', ['warn', 'stop'], 'Health checks'],
  // Remote machines (design part 7, 2026-12-06); the machines list itself is the Machines page.
  ['runOn', 'Run browsers and apps on (a machine, or "Windows 11 with Edge")', 'text', 'Remote machines'],
  ['desktop', "This block controls a machine's desktop (reserve it)", 'boolean', 'Remote machines'],
  ['priority', 'Priority among tests waiting for a machine (higher first)', 'decimal', 'Remote machines'],
  ['exclusive', 'Take every slot of the machine', 'boolean', 'Remote machines'],
  ['desktopLease.mode', 'Desktop lease', ['auto', 'force', 'ignore'], 'Remote machines'],
  [
    'desktopLease.expires',
    'Desktop lease lapses without a desktop step after, ms',
    'number',
    'Remote machines',
  ],
  ['desktopLease.maxWait', 'Wait for a desktop another run holds, ms', 'number', 'Remote machines'],
  ['bench.after', 'Bench a machine after this many problems in a row', 'number', 'Remote machines'],
  [
    'bench.timeoutsAcross',
    'Plain timeouts count when this many tests time out there',
    'number',
    'Remote machines',
  ],
  // Every setting is a row here, with no exceptions; advanced ones last.
  ['logDepth', 'How much the log keeps', ['normal', 'deep', 'trace'], 'Logs and pictures'],
  [
    'viewer',
    'The viewer in reports (the picture with the tree over it)',
    ['failures', 'steps', 'off'],
    'Logs and pictures',
  ],
  ['liveReport', 'Live reporting to a dashboard server (its address, or off)', 'text', 'Results'],
  ['emptyEvery', 'What "every" does on an empty set', ['fail', 'warn', 'silent'], 'Advanced'],
  ['checkGap', 'Gap between the checks of an until loop or a wait, ms', 'number', 'Advanced'],
  ['namedFallback', 'A named element found again by its looks only', ['warn', 'error', 'silent'], 'Advanced'],
  ['desktopGuide', 'How a person is guided on a desktop app', ['chat window', 'overlay'], 'Advanced'],
  ['keepDeep', 'Keep the deep log entries', ['onFailure', 'always'], 'Logs and pictures'],
  ['signalScan.passed', 'Scan passed tests for signals', ['later', 'end'], 'Logs and pictures'],
  ['signalScan.budgetMs', 'Time for the signal scan of a failed test, ms', 'number', 'Logs and pictures'],
  ['pictureReach', 'How much a step picture covers', ['page', 'window', 'screen'], 'Logs and pictures'],
  ['profile', 'The profile in force (a folder under profiles/)', 'text', 'Element types'],
  [
    'profileEvaluation',
    'Vetting a profile: every identity fallback is a warning for review',
    'boolean',
    'Element types',
  ],
  [
    'visual.keepPictures',
    'Keep the step pictures (off with scoring on: score only)',
    'boolean',
    'Logs and pictures',
  ],
  [
    'visual.score',
    'Score each step picture (how much changed, where, its hash)',
    'boolean',
    'Logs and pictures',
  ],
  ['visual.noiseCells', 'Ignore changes of at most this many cells (0: none)', 'number', 'Logs and pictures'],
  [
    'visual.bigChange',
    'Also label a change this big (share, 0 to 1; unset: no label)',
    'decimal',
    'Logs and pictures',
  ],
  [
    'visual.cellBrightness',
    'A cell changes at this brightness difference (of 255)',
    'number',
    'Logs and pictures',
  ],
  ['visual.cellColour', 'A cell changes at this colour difference (of 255)', 'number', 'Logs and pictures'],
  ['maskScreenshots', 'Blank masked values in screenshots', 'boolean', 'Masking and values'],
  ['maskShortValues', 'Also mask values under 3 characters in free text', 'boolean', 'Masking and values'],
  [
    'unresolved',
    'Templates still unfilled where a value is used (warn flags the step)',
    ['warn', 'error', 'off'],
    'Masking and values',
  ],
  // Run-wide: the run's results are added to the target when it ends; never a default target.
  ['publish', 'When the run ends, publish to (pages:owner/repo or folder:path; off)', 'text', 'Results'],
  ['localDashboard', 'Rebuild the local dashboard when the run ends', 'boolean', 'Results'],
  [
    'composite',
    'The composite recipe for each step (light, step, big-page, agent, failure)',
    'text',
    'Advanced',
  ],
  ['liveCache', 'Advanced: how long a live value ($BROWSER …) is kept, ms', 'number', 'Advanced'],
];

/** The choices a setting takes, from its row (undefined: not a choice). */
export function settingChoices(key: string): string[] | undefined {
  const k = SETTING_ROWS.find((r) => r[0] === key)?.[2];
  return Array.isArray(k) ? k : undefined;
}
