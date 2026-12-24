// The settings table: one row per setting, and nothing about a setting is said anywhere else. A row
// holds its key, what it does, how it is written, the kind of value it takes (with each part's
// label, default and choices), its group in the panel, when it is read (and so who may set it, and
// how), and how a block's value joins the one above. The settings type, the defaults, the check, the join, the
// environment's variable names, the panel's rows and the registry's entries are read from the rows.
import { PROJECT_PARTS, projectProblem } from '../backbone/index.ts';
import { NETWORK_DEFAULTS, type NetworkSettings } from '../config/index.ts';
import { HEAP_VALVE_DEFAULT } from '../data/index.ts';
import { BLANKS } from '../lexicon/index.ts';
import {
  ownMatchProblem,
  SIGNAL_SCAN_DEFAULTS,
  type SignalDef,
  type SignalScan,
  VISUAL_DEFAULTS,
  type VisualSettings,
  whereProblem,
} from '../records/index.ts';
import { PACKS } from '../element-types/index.ts';
import { editDistance, type Level, LEVELS, nearBy, PbError, TAG_AXES } from '../registry/index.ts';
import { type RecipeSetting, THRESHOLDS, type Thresholds } from '../snapshot/index.ts';
import {
  any,
  asMap,
  checkValue,
  choice,
  defaultOf,
  either,
  type Field,
  fieldOf,
  flag,
  fromEnv,
  holdsReference,
  joinValue,
  type Kind,
  layers,
  list,
  ms,
  named,
  num,
  type PatchOf,
  parts,
  type Ref,
  type References,
  isOne,
  piecesOf as piecesOfKind,
  shaped,
  text,
  unset,
  type ValueOf,
  type When,
} from './kinds.ts';
import { fillValue, valueFrom } from './fill.ts';
import { MASTER_FILE } from './master.ts';
import {
  DEFAULT_HOOKS,
  DEFAULT_ROWS,
  DEFAULT_TRIGGERS,
  type Hooks,
  type HooksPatch,
  mergeHooks,
  mergeTriggers,
  type Triggers,
} from './whenever.ts';

/** What a Workbench run is, for the settings that have a value of their own there. */
interface WorkbenchRun {
  /** How many tests it runs. */
  tests: number;
  /** It runs in a sandbox: a throw-away copy of the project. */
  sandbox: boolean;
}

/** One row of the table. */
interface Row {
  /** What the setting does. */
  about: string;
  /** How it is written. */
  example: string;
  /** Its group in the settings panel; none: a headline setting. */
  group?: string;
  /** When it is read (`WHEN` says what each means); none: each time it is needed. */
  when?: When;
  /** It changes only what is kept for after the run, so no step reads it: a test never depends on it. */
  keepsOnly?: true;
  /** Why its value is never a reference, where when it is read does not say. */
  noReference?: string;
  /** What holds while nothing sets it, for a setting with no default ("Playwright's own wait applies"). */
  unset?: string;
  /**
   * Filled by whenever lines, never written as a setting: how deep its rows are named (1: by their
   * name; 2: by their moment, then their name).
   */
  rows?: 1 | 2;
  /** Why no line on a live session reads it, though one may set it there: only a test does. `but`: the part one does read. */
  session?: { why: string; but?: string };
  /** Its value for a run the Workbench starts, under the person's own choices; none: as any run. */
  workbench?: (run: WorkbenchRun) => unknown;
  /** The kind of value it takes; its default, its label and how it joins are the kind's. */
  value: Kind;
  /** How a block's value joins the one above, where the kind cannot say it. */
  joinWith?: (above: never, own: never) => unknown;
}

/** What each time a setting is read means: said of the setting, and why it is not given in a way. */
const WHEN: Record<
  When,
  {
    /** The sentence the setting's explanation ends with. */
    says?: string;
    /** Why a block below the root profile does not set it. */
    block?: string;
    /** Why a line does not change it, and where it is set. */
    line?: string;
    /** Why its value is never a reference. */
    reference?: string;
  }
> = {
  needed: {},
  start: {
    says: 'Read once, as a test, a browser or an app starts.',
    line: 'it is read once, as a test, a browser or an app starts: set it on the block that opens the browser or the app',
  },
  end: {
    says: 'Read once from the test, as it ends.',
    line: "it is read once from the test, as it ends: set it on the test's own block",
  },
  block: {
    says: 'About a whole block, from its start.',
    line: 'it is about a whole block: use the settings block',
  },
  reading: {
    says: 'It decides which words exist, so it is read before the lines are.',
    line: 'it decides which words exist, so a line cannot change it: set it on a block',
    reference: 'it decides which words exist, and lines are read without running anything',
  },
  run: {
    says: `Run-wide: the whole run has one value, set on the root profile (${MASTER_FILE}) or the launch block.`,
    block: `it is set on the root profile (${MASTER_FILE}) or the launch block`,
    line: 'the whole run has one value: set it on the root profile or the launch block',
    reference: 'the whole run has one value, read outside every test; its variable gives it from outside',
  },
  workbench: {
    says: 'Read by agents and the Workbench only.',
    line: 'no step of a test reads it',
  },
};

const DIAGNOSIS_LEVELS = ['off', 'light', 'full'] as const;
/** How much a run keeps for after it: the words of the setting timeline. */
const DENSITIES = ['light', 'onFailure', 'dense'] as const;
export type Density = (typeof DENSITIES)[number];
/**
 * Plain runs keep a failure's full record from the run that broke: a passing test pays about a
 * fifth of a second for the ring it drops (measured on short tests; nothing at two workers).
 */
const PLAIN_DENSITY: Density = 'onFailure';

/** The diagnosis part of timeline: a level, or the level with what it covers. */
const DIAGNOSIS = either(
  [
    choice(DIAGNOSIS_LEVELS),
    parts(
      {
        level: choice(DIAGNOSIS_LEVELS, { required: true }),
        screen: flag(),
        window: either([text(), ms()]),
      },
      { whole: true },
    ),
  ],
  {
    label: 'Failure recording (saved when a test fails)',
    says: 'off, light or full (or { level, screen, window })',
    about:
      "The failure recording, saved into the diagnosis when a test fails: off, light (slow frames, layout shifts, the bell's small pictures of the window taken as it changed while the steps acted or waited, the accessibility view), or full (also Chrome's performance trace). Or { level, screen, window }: screen also keeps the last seconds of the screen at full size, at most five pictures a second (dense sets it); window is how long a stretch is kept (30 seconds).",
    example: "timeline: { diagnosis: 'light' }",
  },
);

/**
 * The parts of timeline: what is kept for after the run, each set by the density unless a block
 * sets it itself. None changes what a step sees, waits on or decides.
 */
const TIMELINE_PARTS = {
  diagnosis: DIAGNOSIS,
  logDepth: choice(['normal', 'deep', 'trace'], {
    label: 'How much the log keeps',
    about:
      'How much the log keeps: normal, deep (also what finding, waiting, hooks and triggers did, and full values) or trace. Deep entries are kept per keepDeep.',
    example: "timeline: { logDepth: 'trace' }",
  }),
  keepDeep: choice(['onFailure', 'always'], {
    label: 'Keep the deep log entries',
    about: 'Deep log entries are kept onFailure (only for a test, or a block, that failed) or always.',
    example: "timeline: { keepDeep: 'always' }",
  }),
  pictureReach: choice(['page', 'window', 'screen'], {
    label: 'How much a step picture covers',
    about:
      "How much each step picture covers: page (what the page shows, works headless), window (the whole browser window, with anything native over it such as a file picker), or screen (every monitor: notifications, other windows, the taskbar). Window and screen are taken from outside with the platform's own helper; a headless run has no desktop and falls back to the page, saying so once.",
    example: "timeline: { pictureReach: 'window' }",
  }),
  keepPictures: flag({
    label: 'Keep the step pictures (off with scoring on: score only)',
    about:
      'Keep the step pictures. Off with visual.score on: each picture is scored where it was taken, then dropped; both off: no step picture is taken.',
    example: 'timeline: { keepPictures: false }',
  }),
  bell: choice(['light', 'heavy'], {
    label: 'The bell for something that appears while a step acts or waits',
    about:
      "The bell that rings when something appears while a step acts or waits (a toast, a dialog, a menu), so its picture and the page are kept while it shows: light (the page's stamp read from outside four times a second and, when it moved, one small picture compared with the one before: about 6% of a core for each page while something animates, nothing while the page is still) or heavy (the live picture as the bell: it also catches what shows for less than a quarter of a second, at about 30% of a core for each page while something animates). The same at every density.",
    example: "timeline: { bell: 'heavy' }",
  }),
  failureDiagnosis: choice(['on', 'off'], {
    label: 'Failure diagnosis: explain a failure from the page at that moment',
    about:
      "Failure diagnosis: when a test fails, explain it from the page at that moment, while it is still open: the page kept as a frame of the run record (its tree, style sheets and pictures, read from outside, so the page cannot see it; its Drawable copy is checked against the window's picture and opened at other window sizes for an element that is not seen), the composite with each element's level and why, and the full accessibility tree, in its diagnosis; a soft failure keeps its frame too.",
    example: "timeline: { failureDiagnosis: 'off' }",
  }),
  ownProfile: flag({
    label: "Profile PlayBlocks' own process",
    about:
      "Profile PlayBlocks' own process from here to the test's end, for when PlayBlocks is slow or its memory climbs: where the time goes and what holds the memory, by function, in own.cpuprofile and own.heapprofile in the run's folder (Chrome's DevTools opens them). They hold function names and numbers, nothing a test typed or read. Off at every density: PlayBlocks' own work takes 13 to 40% longer while it is on.",
    example: 'timeline: { ownProfile: true }',
  }),
};

/** What each density keeps, part by part; a part a block sets itself wins over its density's. */
const LIGHT = {
  diagnosis: 'off',
  logDepth: 'normal',
  keepDeep: 'onFailure',
  pictureReach: 'page',
  keepPictures: true,
  bell: 'light',
  failureDiagnosis: 'on',
  ownProfile: false,
} as const;
const DENSITY_PARTS = {
  light: LIGHT,
  // Light, plus a dense ring in memory written only when the test or the block fails: the failure
  // recording (the bell's small pictures, Chrome's trace) and the deep log.
  onFailure: { ...LIGHT, diagnosis: 'full', logDepth: 'deep' },
  // Everything written as it comes: the deep log of a passing test too, and (read where requests are
  // watched) each request's async stack; and the failure recording keeps the screen at full size too.
  dense: {
    ...LIGHT,
    diagnosis: { level: 'full', screen: true },
    logDepth: 'deep',
    keepDeep: 'always',
  },
} as const satisfies Record<Density, unknown>;

/** The timeline in force with every part filled: the density's, then what a block set itself. */
type TimelineParts = {
  -readonly [K in keyof typeof TIMELINE_PARTS]: ValueOf<(typeof TIMELINE_PARTS)[K]>;
};
type Timeline = TimelineParts & { density: Density };
type TimelinePatch =
  | Density
  | Ref
  | ({ density?: Density | Ref } & {
      -readonly [K in keyof typeof TIMELINE_PARTS]?: PatchOf<(typeof TIMELINE_PARTS)[K]>;
    });
/** The setting level's parts: a level for each moment. */
const LEVEL_PARTS = parts(
  {
    steps: choice(LEVELS, {
      label: 'The steps of a test may reach',
      default: 'isolated',
      about:
        "The steps of a test. A browser step finds and reads in the frame, which is read from outside, and acts through Playwright, whose checks before input run in its isolated world, so browser steps need isolated, and below it each one fails, saying so; a step that runs a script in the page's own world (a dialog's own show or close, canvas text) needs page; a step of a desktop app needs outside.",
      example: "level: 'page'",
    }),
    hardFailure: choice(LEVELS, {
      label: 'After a hard failure, diagnosis may reach',
      default: 'anything',
      about:
        "Diagnosis after a hard failure (the test has stopped): anything by default; the page kept as a frame and the composite are read from outside, the failing element's listeners need anything.",
      example: "level: { hardFailure: 'outside' }",
    }),
    softFailure: choice(LEVELS, {
      label: 'After a soft failure, diagnosis may reach',
      default: 'outside',
      about:
        'Diagnosis after a soft failure (the test carries on, and the digging happens on the page kept at that moment): outside by default.',
      example: "level: { softFailure: 'outside' }",
    }),
    agents: choice(LEVELS, {
      label: 'The Workbench and agents may reach',
      default: 'anything',
      about:
        "The Workbench's and agents' operations, each with its own level (ops lists them): anything by default.",
      example: "level: { agents: 'page' }",
      when: 'workbench',
    }),
  },
  { env: true },
);
type LevelParts = ValueOf<typeof LEVEL_PARTS>;
/** What an agent sees of a page after each step. */
const GLANCE = parts({ lines: num({ label: 'Lines in all', default: 40, min: 5, wholeNumber: true }) });
/** When a remote machine is benched. */
const BENCH = parts({
  after: num({ label: 'Bench a machine after this many problems in a row', default: 3, min: 0 }),
  timeoutsAcross: num({
    label: 'Plain timeouts count when this many tests time out there',
    default: 2,
    min: 0,
  }),
});
const FOCUS_RULES = ['never', 'text', 'any'] as const;
/** What an audit covers. */
export const AUDIT_CATEGORIES = ['performance', 'accessibility', 'best-practices', 'seo'] as const;
const HTTP = /^https?:\/\//;
const PUBLISH_TO = /^(pages:[\w.-]+\/[\w.-]+|folder:.+)$/;
/** The health checks PlayBlocks ships, each with its label. */
const HEALTH_SHIPPED = {
  network: 'Network health check',
  browsers: 'Browsers installed check',
  versions: 'Versions check',
  machines: 'Remote machines check',
};

const HEALTH_KINDS = ['check', 'url', 'call', 'step'];
function oneHealthKind(v: Record<string, unknown>, name: string, where: string): void {
  const kinds = HEALTH_KINDS.filter((k) => v[k] !== undefined);
  if (kinds.length > 1)
    throw new PbError('E_INPUT', `setting "${name}" in ${where} has ${kinds.join(' and ')}: give one`);
}

function signalOn(on: unknown, name: string, where: string): void {
  if (!on || typeof on !== 'object' || !['text', 'image', 'blank', 'log', 'own'].some((x) => x in on))
    throw new PbError('E_INPUT', `setting "${name}" in ${where} is { text | image | blank | log | own }`);
  const wrong = 'own' in on && ownMatchProblem(on.own);
  if (wrong) throw new PbError('E_INPUT', `setting "${name}" in ${where}: ${wrong}`);
}

function signalWhere(at: unknown, name: string, where: string): void {
  const wrong = whereProblem(at);
  if (wrong) throw new PbError('E_INPUT', `setting "${name}" in ${where}: ${wrong}`);
}

// The key is never written in settings (they are committed): a secret holds it, named there.
function noKeyInSettings(v: Record<string, unknown>, name: string, where: string): void {
  for (const k of ['apiKey', 'token'])
    if (v[k] !== undefined)
      throw new PbError(
        'E_INPUT',
        `setting "${name}" in ${where} has "${k}": the API key is never written in settings`,
        {
          possibleCause:
            'the API key may have been written in the settings (it belongs in a secret, PLAYBLOCKS_SECRET_REPORT_PORTAL_API_KEY or a secret provider, named with apiKeySecret if not reportPortalApiKey)',
        },
      );
}

function grammarParts(v: Record<string, unknown>, name: string, where: string): void {
  const wrong = projectProblem(v);
  if (wrong) throw new PbError('E_INPUT', `setting "${name}" in ${where} is a grammar: ${wrong}`);
}

/** Checks the names in a map that switches what there is on or off: `also` says of any other that it may be one. */
const known =
  (what: string, names: () => string[], also: (name: string) => boolean = () => false) =>
  (v: Record<string, unknown>, key: string, where: string): void => {
    for (const name of Object.keys(v))
      if (!names().includes(name) && !also(name)) throw nobody(what, name, `${key}.${name}`, where, names());
  };

/** The refusal of a name in a setting that nothing goes by, with the one it may have meant. */
export function nobody(what: string, name: string, key: string, where: string, names: string[]): PbError {
  const near = names.find((n) => nearBy(name, n) !== undefined);
  return new PbError(
    'E_INPUT',
    `setting "${key}" in ${where}: there is no ${what} "${name}"${near ? `; did you mean "${near}"?` : ''}`,
    { candidates: names },
  );
}

/** Set by the services' definitions (they are read above this module): checks a services value. */
let checkServices: ((v: unknown, where: string) => void) | undefined;
export function onCheckServices(fn: (v: unknown, where: string) => void): void {
  checkServices = fn;
}

/** Every setting, in the panel's order. */
export const SETTINGS = {
  launchName: {
    about:
      "The run's name, recorded on the launch, every run record, the ledger, the dashboard and ReportPortal. One run: PLAYBLOCKS_LAUNCH_NAME.",
    example: "launchName: 'nightly'",
    when: 'run',
    unset: "the project's folder name is the run's",
    value: text({
      label: "The run's name (on every record, the ledger and the dashboard)",
      filled: true,
      match: /^.{1,200}$/s,
      says: 'a name (1 to 200 characters)',
    }),
  },
  phrasePause: {
    about: 'The pause after a page interaction before the next phrase, with the normal joiner (ms).',
    example: 'phrasePause: 100',
    value: ms({ label: 'Pause between phrases (normal joiner), ms', default: 50 }),
  },
  waitTime: {
    about: 'How long a step waits for an element or a check before it fails (ms).',
    example: 'waitTime: 10000',
    unset: "Playwright's own wait applies",
    value: ms({ label: 'Wait time for elements and checks, ms' }),
  },
  humanMode: {
    about:
      'Human mode for everything that touches the screen: strict (default: a step that cannot see its element fails), fallback (a thing a step names that a person sees nothing of is found in full mode, each by itself, with a warning in the log; whatever a person sees some of is as in strict, and counted as they see it, so of three Buttons with one out of sight there is no 3rd; a loop and `wait for` go by what a person sees), or full (full mode throughout, a loop and a wait too: what no pointer gets to is pressed by an event of its own, a key goes only where a thing takes the focus, and what a wait is to see gone is gone once no person sees it; the blocks show an outline).',
    example: "humanMode: 'fallback'",
    session: { why: 'each call says how it sees (--mode full)' },
    value: choice(['strict', 'fallback', 'full'], {
      label: 'Human mode (when a person could not see the element)',
      default: 'strict',
    }),
  },
  user: {
    about:
      'Who the steps act as: a user of the project by the name its definition gives (`define(\'user\', \'Alice\', …)`), or `I`, the person running the test, who is no user. What is known of the user is read as {{$USER.email}}. A line that names a user (`User "Alice" clicks …`) sets it for the rest of its group, and `set the "user" setting to "Alice"` from there on; a block, a flow included, sets it for all that is in it.',
    example: "user: 'Alice'",
    value: text({ label: 'The user the steps act as (I: no user)', default: 'I', filled: true }),
  },
  timeline: {
    about:
      "How much a run keeps for after it: light (the log, a picture after each step, the page kept before each phrase, and a failure explained), onFailure (plain runs: light, plus a dense ring in memory written only when the test or the block fails, so a flaky failure keeps its full record from the run that broke: the failure recording's small pictures of the window and Chrome's trace, and the deep log), or dense (everything written as it comes: the deep log of passing tests too, each request's async stack, and the failure recording's screen at full size; a Workbench run of one test, a switch in the Run menu, while a Workbench run of several tests is light). Or { density, and any of its parts }: a part set on a block wins over its density's. It never changes what a step sees, waits on or decides; every run record states it, and a difference between runs of different densities is flagged. PLAYBLOCKS_TIMELINE=dense for one run (each part has its variable too, PLAYBLOCKS_TIMELINE_DIAGNOSIS=full); pin: ['timeline'] on the launch block (PLAYBLOCKS_PIN=timeline) holds a whole run to it.",
    example: "timeline: 'dense'",
    session: { why: 'a session keeps no record of its steps', but: 'timeline.density' },
    group: 'Logs and pictures',
    // One test keeps everything as it comes; several are light, as a regression is.
    workbench: (run) => (run.tests > 1 ? 'light' : 'dense'),
    keepsOnly: true,
    value: shaped<{ density: Density } & Partial<TimelineParts>, TimelinePatch>()(
      either(
        [
          choice(DENSITIES),
          parts(
            { density: choice(DENSITIES, { label: 'How much the run keeps' }), ...TIMELINE_PARTS },
            { env: true },
          ),
        ],
        {
          word: 'density',
          label: 'How much the run keeps (light, onFailure or dense)',
          default: { density: PLAIN_DENSITY },
          says: `light, onFailure or dense (or { density, ${Object.keys(TIMELINE_PARTS).join(', ')} })`,
        },
      ),
    ),
  },
  pin: {
    about:
      'Settings held from this block down: a setting named here keeps the value it has here, whatever a block, a step or a layer below sets. Pins add up and are never taken off below; a line that sets a pinned setting changes nothing, and the log says so. On the launch block (PLAYBLOCKS_PIN=timeline, or a JSON list) it holds a whole run, CI included. Run-wide settings and whenever rows are never pinned.',
    example: "pin: ['timeline']",
    when: 'block',
    noReference: 'it names settings, which are known before anything is filled',
    joinWith: (above: string[] | undefined, own: string | string[]) => [
      ...new Set([...(above ?? []), ...(Array.isArray(own) ? own : [own])]),
    ],
    value: shaped<string[], string | string[]>()(
      either([text({ filled: true }), list(text({ filled: true }))], {
        default: [] as string[],
        says: "a setting's name, or a list of them",
        check: (v: string | string[], name: string, where: string) => {
          for (const k of Array.isArray(v) ? v : [v]) {
            const row = ROWS[k];
            if (!row || row.rows || row.when === 'run' || k === 'pin')
              throw new PbError(
                'E_INPUT',
                `setting "${name}" in ${where} names "${k}", which is no setting a block can pin`,
                {
                  candidates: Object.keys(ROWS).filter(
                    (x) => !ROWS[x]!.rows && ROWS[x]!.when !== 'run' && x !== 'pin',
                  ),
                },
              );
          }
        },
      }),
    ),
  },
  chainedPause: {
    about: 'The pause with the chained joiner ";" (ms); usually none.',
    example: 'chainedPause: 0',
    group: 'Joiners and pauses',
    value: ms({ label: 'Pause with the chained joiner ";", ms', default: 0 }),
  },
  stepPause: {
    about: 'The pause between steps (ms).',
    example: 'stepPause: 250',
    session: { why: 'its lines come one call at a time' },
    group: 'Joiners and pauses',
    value: ms({ label: 'Pause between steps, ms', default: 0 }),
  },
  conditionLook: {
    about: 'How long an if, while or until condition looks before it counts as false (ms).',
    example: 'conditionLook: 500',
    group: 'Joiners and pauses',
    value: ms({ label: 'How long a condition looks, ms', default: 250 }),
  },
  focus: {
    about:
      'When each joiner drops focus between phrases: never, only after text fields and text areas (text), or after any page interaction (any).',
    example: "focus: { normal: 'any' }",
    group: 'Joiners and pauses',
    value: parts({
      normal: choice(FOCUS_RULES, {
        label: 'Normal joiner drops focus',
        default: 'text',
        about:
          'When the normal joiner drops focus between phrases: never, after text fields (text), or after any interaction (any).',
        example: "focus: { normal: 'any' }",
      }),
      chained: choice(FOCUS_RULES, {
        label: 'Chained joiner drops focus',
        default: 'never',
        about: 'When the chained joiner drops focus: never (default), text, or any.',
        example: "focus: { chained: 'text' }",
      }),
    }),
  },
  dialogWait: {
    about:
      'How long "accept the Dialog" (or dismiss) waits for a desktop dialog to open before it fails (ms).',
    example: 'dialogWait: 5000',
    group: 'Joiners and pauses',
    value: ms({ label: 'How long "accept the Dialog" waits for a desktop dialog, ms', default: 3000 }),
  },
  level: {
    about: `How far PlayBlocks may reach into the app: ${LEVELS.join(', ')} (least first). ${LEVELS.map((l) => `${l}: ${TAG_AXES.level.values[l]}`).join('; ')}. Every part of PlayBlocks says the level it needs; a part that needs more than the level in force fails and says so, and the level is never raised quietly. The word alone is what the steps of a test may reach. Or { steps, hardFailure, softFailure, agents }, a level for each of four moments: the steps of a test, diagnosis after a hard failure, diagnosis after a soft failure (whose failures are noted, never failing the test), and agents and the Workbench. A run on a live site that must stay outside everywhere writes level: { steps: 'outside', hardFailure: 'outside' } with pin: 'level' on the master block. Each step's entry in the run record says the level it ran at.`,
    example: "level: 'page'",
    session: {
      why: "a session explains no failure of a test, and an agent's calls go by the project's own",
      but: 'level.steps',
    },
    group: 'Level and diagnosis',
    value: shaped<LevelParts, Level | Ref | { [K in keyof LevelParts]?: LevelParts[K] | Ref }>()(
      either([choice(LEVELS), LEVEL_PARTS], {
        word: 'steps',
        default: LEVEL_PARTS.default,
        says: `${LEVELS.slice(0, -1).join(', ')} or ${LEVELS.at(-1)} (or { ${Object.keys(LEVEL_PARTS.parts!).join(', ')} })`,
      }),
    ),
  },
  glance: {
    about: `The glance: what an agent (over MCP or the command line) sees of the page with the reply of each step that changed it, as a person sees it at a glance: where it is, what shouts, what came or went, and the controls it can act on. { lines: ${GLANCE.default.lines} } is how many lines at most, or off. --profile '{"glance":"off"}' on a call and session.profile set it for that call or that session. A plain run reads nothing for it: the operation glance works it out for any step of a run from the pages the run kept.`,
    example: 'glance: { lines: 20 }',
    group: 'Level and diagnosis',
    when: 'workbench',
    value: either([choice(['off']), GLANCE], {
      label: 'What an agent sees of the page after a step (lines at most, or off)',
      default: GLANCE.default,
      says: 'off or { lines }',
    }),
  },
  canvasText: {
    about:
      "Find text a page draws on a canvas (a label on a chart): off by default. On, PlayBlocks notes each piece of text as the page draws it (it wraps the canvas's fillText, strokeText and clearRect in the page's own world, which the page can notice), from the block it is set on; the capture then shows each piece where it is drawn, so a step can find, read and click it. Text drawn before it was on is not known. It needs the level page (level.steps) and is refused below it. Off, nothing of it enters the page.",
    example: 'canvasText: true',
    group: 'Level and diagnosis',
    value: flag({
      label: 'Find text drawn on a canvas (wraps the drawing calls in the page)',
      default: false,
    }),
  },
  hideSecrets: {
    about:
      "Hide what secret-looking fields hold (a password, a card number, a one-time code, what a definition of the kind secret field names) in the runner's own files about a failure, its error-context.md: off by default. What a step or an agent types into such a field is hidden everywhere all the same, and so is every value marked secret ({{secret:...}}, $mask(...), kept secret); the pages PlayBlocks keeps, and the record's copy of that file, never hold what such a field holds. This setting is for what the page itself filled in.",
    example: 'hideSecrets: true',
    session: { why: 'it is about the files of a test that failed' },
    group: 'Level and diagnosis',
    value: flag({
      label: 'Hide secret-looking fields (passwords, card numbers, codes) in failure files',
      default: false,
    }),
  },
  audit: {
    about:
      'The audit toggle (Workbench runs only): on runs a Lighthouse audit from the start of this block to its end, covering everything nested; off here switches an inherited one off for this block. Or { categories, snapshot }: which categories (performance, accessibility, best-practices, seo; all by default) and whether to audit the page as it stands at the end (on by default; accessibility and SEO come only from that). Never readable by steps.',
    example: "audit: { categories: ['accessibility'] }",
    group: 'Level and diagnosis',
    when: 'block',
    value: either(
      [
        choice(['on', 'off']),
        parts({ categories: list(choice(AUDIT_CATEGORIES)), snapshot: flag() }, { whole: true }),
      ],
      { label: 'Audit this block (Workbench runs only)', default: 'off' },
    ),
  },
  reveal: {
    about:
      'What a step may do on its own to reach its target, one switch per kind of reveal. Scrolling is on; expanding, opening, selecting a tab, hovering, dismissing a cover and resizing the window are off, so the test says them. When a needed reveal is off, the step fails and names what would show the element.',
    example: 'reveal: { expand: true }',
    group: 'Reveal',
    value: parts({
      scroll: flag({ label: 'Steps may scroll to their element', default: true }),
      expand: flag({ label: 'Steps may expand a closed section', default: false }),
      open: flag({ label: 'Steps may open a menu or dropdown', default: false }),
      select: flag({ label: 'Steps may select a tab', default: false }),
      hover: flag({ label: 'Steps may hover to show a menu', default: false }),
      dismiss: flag({ label: 'Steps may dismiss a cover', default: false }),
      resize: flag({ label: 'Steps may resize the window', default: false }),
    }),
  },
  visibility: {
    about:
      'Visibility cut-offs: { opacity: 0.05 (multiplied down the tree, filter opacity included; under it is transparent), size: 1 (px; a smaller box has no size), sliver: 8 (px at the screen edge), ink: 1.05 (text contrast under it has no ink; blend modes and background images are counted), text: 4 (px; text drawn smaller, after zoom and scaling, cannot be read), veil: 0.2 (0 to 1; what lies over an element and hides this much of it, a dimmed page behind a dialog, covers it; less is looked through) }.',
    example: 'visibility: { opacity: 0.1 }',
    group: 'Visibility cut-offs',
    value: parts({
      opacity: num({
        default: THRESHOLDS.opacity,
        label: 'Below this opacity, an element is hidden',
        min: 0,
        decimal: true,
      }),
      size: num({
        default: THRESHOLDS.size,
        label: 'Below this size (px), an element is hidden',
        min: 0,
        decimal: true,
      }),
      sliver: num({
        default: THRESHOLDS.sliver,
        label: 'A sliver this thin (px) does not count as shown',
        min: 0,
        decimal: true,
      }),
      ink: num({
        default: THRESHOLDS.ink,
        label: 'Contrast below this, text is not seen',
        min: 0,
        decimal: true,
      }),
      text: num({
        default: THRESHOLDS.text,
        label: 'Text drawn smaller than this (px) cannot be read',
        min: 0,
        decimal: true,
      }),
      veil: num({
        default: THRESHOLDS.veil,
        label: 'What lies over an element and hides this much of it covers it',
        min: 0,
        decimal: true,
      }),
    }),
  },
  network: {
    about:
      'Proxies and certificates: { proxies: { name: { url, noProxy, username, passwordVar } | "system" }, certificates: { name: { file } | { subject } | { fingerprint } | "system" }, proxy: name, certificate: name, strict, downloadHost }. "system" (the machine\'s own settings) is the default entry of each map; strict uses only named entries. PlayBlocks passes the chosen entries to programs it starts (HTTPS_PROXY, NO_PROXY, NODE_EXTRA_CA_CERTS, PLAYWRIGHT_DOWNLOAD_HOST). `playblocks network doctor` checks them.',
    example: "network: { proxies: { office: { url: 'http://proxy.example.com:8080' } }, proxy: 'office' }",
    group: 'Network and certificates',
    when: 'start',
    value: shaped<NetworkSettings, Partial<Omit<NetworkSettings, 'strict'>> & { strict?: boolean | Ref }>()(
      parts(
        {
          proxies: named(any<unknown>('a proxy entry')()),
          certificates: named(any<unknown>('a certificate entry')()),
          proxy: text({
            says: 'a name',
            label: 'Proxy entry used when nothing names one',
            about: 'The proxy entry used when nothing names one ("system" by default).',
            example: "network: { proxy: 'office' }",
          }),
          certificate: text({
            says: 'a name',
            label: 'Certificate entry used when nothing names one',
            about: 'The certificate entry used when nothing names one ("system" by default).',
            example: "network: { certificate: 'company-root' }",
          }),
          strict: flag({
            label: 'Only named entries (never "system" or "environment")',
            about: 'Only named entries: "system" is never used, even as a default.',
            example: 'network: { strict: true }',
          }),
          downloadHost: text({
            label: 'Browser download host',
            about: 'A host for browser downloads (PLAYWRIGHT_DOWNLOAD_HOST).',
            example: "network: { downloadHost: 'https://mirror.example.com/playwright' }",
          }),
        },
        { default: NETWORK_DEFAULTS },
      ),
    ),
  },
  health: {
    about:
      'Health checks by name: { check: network | browsers | versions | machines } (built in), { url, status }, { call: a service call }, or { step: a sentence } (below the master block); onFail: warn (default) or stop; at: start, launch (default), end (the master block only); ifSignals: { signal: count } (end checks run only when the run saw that many); about. Name: off switches an inherited one off. On the master block checks run before anything resolves (start), after the launch settings apply (launch) and when the run ends (end); on a test, flow or step, before its first step, once per test.',
    example: "health: { api: { url: 'https://api.example.com/health', status: 200 } }",
    group: 'Health checks',
    when: 'run',
    value: named(
      parts(
        {
          check: choice(Object.keys(HEALTH_SHIPPED)),
          url: text(),
          status: num(),
          call: text(),
          step: text({ asWritten: true }),
          onFail: choice(['warn', 'stop'], { label: 'on failure' }),
          at: list(choice(['start', 'launch', 'end'])),
          ifSignals: unset(named(num(), { whole: true })),
          about: text({ asWritten: true }),
        },
        { check: oneHealthKind },
      ),
      {
        off: true,
        shipped: HEALTH_SHIPPED,
        default: {
          network: { check: 'network', at: ['launch'], onFail: 'warn' },
          browsers: { check: 'browsers', at: ['start'], onFail: 'warn' },
          versions: { check: 'versions', at: ['start'], onFail: 'warn' },
          machines: { check: 'machines', at: ['launch'], onFail: 'warn' },
        },
      },
    ),
  },
  runOn: {
    about:
      'Where browsers and apps under this block run: a machine\'s name, or a requirement such as "Windows 11 with Edge" or "tag:finance" (the least busy matching machine); "here": this computer. Browsers take the value in force when a worker starts (master block, launch, PLAYBLOCKS_RUN_ON); apps, the value when they open.',
    example: "runOn: 'Windows 11 with Edge'",
    group: 'Remote machines',
    when: 'start',
    unset: 'browsers and apps run on this computer',
    value: text({
      label: 'Run browsers and apps on (a machine, or "Windows 11 with Edge")',
      says: 'a machine\'s name or a requirement ("Windows 11 with Edge")',
    }),
  },
  desktop: {
    about:
      "This test or flow controls a machine's desktop: its lease is taken when the test starts. Tests whose own steps open or use an app are marked by the scan without it; a desktop step reached on a machine with nothing reserved fails at once and says to set this.",
    example: 'desktop: true',
    group: 'Remote machines',
    when: 'start',
    value: flag({ label: "This block controls a machine's desktop (reserve it)", default: false }),
  },
  priority: {
    about:
      "A number on a test's top block, inherited: among tests waiting for a machine's slot or desktop, higher starts first (0 by default; a test can also say test('...', { annotation: { type: 'priority', description: '5' } }, ...)).",
    example: 'priority: 5',
    group: 'Remote machines',
    when: 'start',
    value: num({
      label: 'Priority among tests waiting for a machine (higher first)',
      default: 0,
      decimal: true,
    }),
  },
  exclusive: {
    about: 'Take every slot of the machine for this test (nothing else runs there meanwhile).',
    example: 'exclusive: true',
    group: 'Remote machines',
    when: 'start',
    value: flag({ label: 'Take every slot of the machine', default: false }),
  },
  desktopLease: {
    about:
      'The desktop lease on a machine: { expires: 3600000 (ms without a desktop step before it lapses), maxWait: 600000 (ms a conflict waits, with a warning, before it fails naming the holder), mode: auto | force (take it over) | ignore (do not ask) }.',
    example: 'desktopLease: { maxWait: 120000 }',
    group: 'Remote machines',
    when: 'start',
    value: parts({
      mode: choice(['auto', 'force', 'ignore'], {
        label: 'Desktop lease',
        default: 'auto',
        about: 'auto (default), force (take the lease over from another run) or ignore (do not ask for it).',
        example: "desktopLease: { mode: 'force' }",
      }),
      expires: ms({
        label: 'Desktop lease lapses without a desktop step after, ms',
        default: 3600000,
        about: 'How long the desktop lease lasts without a desktop step (ms; 1 hour by default).',
        example: 'desktopLease: { expires: 1800000 }',
        above: 0,
      }),
      maxWait: ms({
        label: 'Wait for a desktop another run holds, ms',
        default: 600000,
        about:
          'How long a test waits for a desktop another run holds before it fails, naming the holder (ms).',
        example: 'desktopLease: { maxWait: 120000 }',
        above: 0,
      }),
    }),
  },
  bench: {
    about: `Benching: { after: ${BENCH.default.after} (machine problems in a row: failed connections, browsers that do not start, hung desktop steps; not ordinary test failures), timeoutsAcross: ${BENCH.default.timeoutsAcross} (plain timeouts count only when that many different tests time out in a row there) } or off. A benched machine takes no new tests until put back on the Machines page.`,
    example: 'bench: { after: 5 }',
    group: 'Remote machines',
    when: 'run',
    value: either([choice(['off']), BENCH], {
      default: BENCH.default,
      says: 'off or { after, timeoutsAcross }',
    }),
  },
  liveReport: {
    about:
      "Live reporting from this block down: off (the default), or an always-on dashboard server's address (dashboard.serve --live there) that every event of the tests under the block goes to as it happens, masked as in the run record; { url, tokenEnv } names the environment variable with the server's token (PLAYBLOCKS_LIVE_TOKEN unless named). A server that cannot be reached is said once; the run goes on.",
    example: "liveReport: 'https://dashboard.example.com'",
    session: { why: 'it sends what a run records' },
    group: 'Results',
    value: either(
      [
        choice(['off']),
        text({ match: HTTP }),
        parts({ url: text({ match: HTTP, required: true }), tokenEnv: text() }, { whole: true }),
      ],
      {
        label: 'Live reporting to a dashboard server (its address, or off)',
        default: 'off',
        says: 'off, an http(s) address, or { url, tokenEnv }',
      },
    ),
  },
  emptyEvery: {
    about: 'What "every" does on an empty set: fail (the default), warn, or silent.',
    example: "emptyEvery: 'warn'",
    group: 'Advanced',
    value: choice(['fail', 'warn', 'silent'], {
      label: 'What "every" does on an empty set',
      default: 'fail',
    }),
  },
  checkGap: {
    about: 'The gap between checks of an `until` loop or a wait (ms).',
    example: 'checkGap: 500',
    group: 'Advanced',
    value: ms({ label: 'Gap between the checks of an until loop or a wait, ms', default: 200 }),
  },
  namedFallback: {
    about:
      'A named element ({{order}}, from for every Row as "order": or a save) is found again by {{order.live}} (the same element by identity, wherever it moved) or {{order.query}} (its description run again where it was found the first time; for the member of a loop, the one at its place in the set). When one finds nothing it falls back to the other, though never from the element to a description that says its place or its state (the last Row, the checked Checkbox), which is true of another once it is gone: warn (default; the step is flagged and the run log says which was used), error (the step fails), or silent.',
    example: "namedFallback: 'error'",
    group: 'Advanced',
    value: choice(['warn', 'error', 'silent'], {
      label: 'A named element found again by its looks only',
      default: 'warn',
    }),
  },
  isolated: {
    about:
      "Whether a flow runs in isolation: its steps read only what it is passed, never what the test saved, and what they save ends with it unless the run has a key. `in isolation` on the line, and { isolated } in a call from code, say it for one run. The run's values, the project's definitions and its data files are read either way.",
    example: 'isolated: true',
    session: { why: 'flows run in a test' },
    group: 'Masking and values',
    value: flag({ label: 'Flows read only what they are passed, never what the test saved', default: false }),
  },
  desktopGuide: {
    about:
      'How the Workbench guides a person on a desktop app: chat window (default: the separate chat window) or overlay (highlights, arrows, labels and question cards drawn over the app in a see-through, always-on-top window that lets clicks through and never takes the focus; best on a still window, since a moving app can leave it lagging, and an app running as administrator may sit above it). An agent may choose per session (guide.mode).',
    example: "desktopGuide: 'overlay'",
    group: 'Advanced',
    when: 'workbench',
    value: choice(['chat window', 'overlay'], {
      label: 'How a person is guided on a desktop app',
      default: 'chat window',
    }),
  },
  signalScan: {
    about: `{ passed: later (passed tests are scanned by \`playblocks signals scan\`) | end (${SIGNAL_SCAN_DEFAULTS.passed} by default), budgetMs: ${SIGNAL_SCAN_DEFAULTS.budgetMs} (per failed test; past it, what was not checked is said) }.`,
    example: "signalScan: { passed: 'end', budgetMs: 5000 }",
    group: 'Logs and pictures',
    when: 'end',
    value: parts({
      passed: choice(['later', 'end'], {
        label: 'Scan passed tests for signals',
        default: SIGNAL_SCAN_DEFAULTS.passed,
      }),
      budgetMs: ms({
        label: 'Time for the signal scan of a failed test, ms',
        default: SIGNAL_SCAN_DEFAULTS.budgetMs,
      }),
    }),
  },
  profile: {
    about:
      "The profile in force: a folder under profiles/ (its element types, verbs by variant, flows and settings), with the folders and built-in profiles it includes (its settings block profiles/<Name>/profile.ts: includes, ordered, winners). The order: PlayBlocks' default profile, the project's default profile (profiles/default/), the loaded profile (built-in profiles too), profiles nested in it, the project's edits; two includes defining one type fail until the profile's settings block settles it. Empty: none.",
    example: "profile: 'Pega/Claims'",
    group: 'Element types',
    when: 'reading',
    value: text({
      label: 'The profile in force (a folder under profiles/)',
      default: '',
      says: 'the name of a folder under profiles/',
    }),
  },
  profileEvaluation: {
    about:
      "For vetting a new profile: every identity fallback (an element found again by text, labels or position instead of an attribute the profile trusts) becomes a warning starting 'identity review:' that the dashboard lists, instead of an info line. Off by default.",
    example: 'profileEvaluation: true',
    session: { why: "it changes a line of a run's log" },
    group: 'Element types',
    value: flag({
      label: 'Vetting a profile: every identity fallback is a warning for review',
      default: false,
    }),
  },
  visual: {
    about: `Screenshots compared step by step: each step shows the share of the screen that changed against the step before. { bigChange: unset (a share at or above this is also labelled big; off by default), noiseCells: ${VISUAL_DEFAULTS.noiseCells} (changed groups of at most this many touching cells dropped as noise; 0: none), cellBrightness: ${VISUAL_DEFAULTS.cellBrightness} and cellColour: ${VISUAL_DEFAULTS.cellColour} (how different a cell must be to count as changed), score: ${VISUAL_DEFAULTS.score} (score each step picture; with timeline.keepPictures off, each picture is scored where it was taken, then dropped), ignore: [[x, y, w, h]] (areas never compared) }. Areas that change by themselves are learned and reported.`,
    example: 'visual: { bigChange: 0.3, ignore: [[0, 0, 200, 40]] }',
    session: { why: 'a session keeps no step pictures' },
    group: 'Logs and pictures',
    when: 'end',
    value: parts({
      score: flag({
        label: 'Score each step picture (how much changed, where, its hash)',
        default: VISUAL_DEFAULTS.score,
        when: 'needed',
      }),
      noiseCells: num({
        label: 'Ignore changes of at most this many cells (0: none)',
        default: VISUAL_DEFAULTS.noiseCells,
      }),
      bigChange: num({
        label: 'Also label a change this big (share, 0 to 1; unset: no label)',
        decimal: true,
      }),
      cellBrightness: num({
        label: 'A cell changes at this brightness difference (of 255)',
        default: VISUAL_DEFAULTS.cellBrightness,
      }),
      cellColour: num({
        label: 'A cell changes at this colour difference (of 255)',
        default: VISUAL_DEFAULTS.cellColour,
      }),
      ignore: any<VisualSettings['ignore']>('a list of boxes [x, y, w, h]')({
        default: VISUAL_DEFAULTS.ignore,
      }),
    }),
  },
  maskScreenshots: {
    about:
      "Paint over masked values (secret keys, $mask(...)) on every stored picture of a page (on by default); the page itself is never changed. While one shows, a window or screen picture (pictureReach) is the page's own. Canvas text cannot be found.",
    example: 'maskScreenshots: false',
    session: { why: 'its lines take no pictures' },
    group: 'Masking and values',
    value: flag({ label: 'Paint over masked values in pictures', default: true }),
  },
  maskShortValues: {
    about:
      'Also mask values shorter than 3 characters inside free text (logs, page text); off by default, since masking every "4" wrecks the logs.',
    example: 'maskShortValues: true',
    group: 'Masking and values',
    value: flag({ label: 'Also mask values under 3 characters in free text', default: false }),
  },
  unresolved: {
    about:
      'Templates still unfilled when a value is used (typed, selected, navigated to, sent in a service call or a health check, any action): warn (default; the step goes on, the run log has a warning, the step is flagged, and a later failure names it as a possible cause), error (the step fails at once and names them) or off (sent as written, no flag; a block that means to send a reference as written sets it for itself; allow is read as off). Saving a value keeps its templates; they are filled when read. Only a real template counts: a whole {{...}} on one line with no whitespace just inside either brace ({{ price }} and an unclosed {{ are plain text).',
    example: "unresolved: 'error'",
    group: 'Masking and values',
    value: choice(['warn', 'error', 'off'], {
      label: 'Templates still unfilled where a value is used (warn flags the step)',
      default: 'warn',
    }),
  },
  publish: {
    about:
      'When the run ends, its results are added to a shared dashboard: pages:owner/repo (GitHub Pages) or folder:path. Or { to, token }: token names the environment variable holding the GitHub token (GITHUB_TOKEN in GitHub Actions). Off by default, never a default target; each publish adds to what is there and never replaces it.',
    example: "publish: 'pages:acme/test-results'",
    group: 'Results',
    when: 'run',
    value: either(
      [
        choice(['off']),
        text({ match: PUBLISH_TO }),
        parts(
          { to: text({ match: PUBLISH_TO, required: true }), token: text({ match: /^[A-Za-z_]\w*$/ }) },
          { whole: true },
        ),
      ],
      {
        label: 'When the run ends, publish to (pages:owner/repo or folder:path; off)',
        default: 'off',
        says: 'off, pages:owner/repo, folder:path, or { to, token } (token: the name of an environment variable)',
      },
    ),
  },
  localDashboard: {
    about:
      'Rebuild the local dashboard from the run records when the run ends. On for runs started from the Workbench (not in a sandbox); a plain run turns it on with PLAYBLOCKS_LOCAL_DASHBOARD=true. The records themselves are always kept.',
    example: 'localDashboard: true',
    group: 'Results',
    workbench: (run) => (run.sandbox ? undefined : true),
    when: 'run',
    keepsOnly: true,
    value: flag({ label: 'Rebuild the local dashboard when the run ends', default: false }),
  },
  composite: {
    about:
      "The composite recipe for each step's capture: light, step (the default), big-page, agent or failure, or { recipe, … } to change parts of one.",
    example: "composite: 'light'",
    session: { why: 'a session reads its page whole at each look' },
    group: 'Advanced',
    value: shaped<RecipeSetting>()(
      either([text(), parts({ recipe: text() }, { open: true, whole: true })], {
        label: 'The composite recipe for each step (light, step, big-page, agent, failure)',
        default: 'step',
      }),
    ),
  },
  liveCache: {
    about:
      'How long a live value ($BROWSERS, $BROWSER, a defineLive of the project) is kept before it is worked out again (ms; 0: always fresh).',
    example: 'liveCache: 0',
    session: { why: '{{$BROWSER}} and its like are read in a test' },
    group: 'Advanced',
    value: ms({ label: 'Advanced: how long a live value ($BROWSER …) is kept, ms', default: 250 }),
  },
  autoScroll: {
    about:
      'Steps scroll what they act on and check into view (on, the default). Off: acting on something out of view fails, and "visible" means in the viewport now ("displayed" still means rendered).',
    example: 'autoScroll: false',
    group: 'Reveal',
    value: flag({ label: 'Steps scroll what they act on into view', default: true }),
  },
  whenever: {
    about:
      "Switch named whenever rows for this block and what is inside it: name: 'off' switches one off (PlayBlocks' default rows: screenshot after each page interaction, keep page before each element action, loop limit; or a row from above, named by its line), name: 'on' switches on a default that is off by default (accessibility snapshot, audit snapshot, wait for loading, pause). Whenever rows themselves are whenever lines, never settings.",
    example: "whenever: { screenshot: 'off' }",
    session: { why: 'whenever rows run in a test', but: 'whenever.loop limit' },
    value: named(choice(['on', 'off']), {
      // A row of the project's own goes by its line.
      check: known(
        'whenever row',
        () => Object.keys(DEFAULT_ROWS),
        (name) => /^whenever\s/i.test(name),
      ),
    }),
  },
  comparison: {
    about:
      'The comparison a comparison makes when it names none, by its adverb: tidily (the default: white space tidied, case counted, two texts compared as texts), numerically (both sides read as numbers), loosely (case not counted), precisely or literally (no clean-up of spacing), or one a profile defines. A comparison names its own with the adverb before its word: loosely contains "x".',
    example: "comparison: 'loosely'",
    group: 'Masking and values',
    value: text({
      label: 'The comparison where a step names none (its adverb)',
      default: 'tidily',
      filled: true,
      says: 'a comparing adverb (loosely, precisely …)',
    }),
  },
  cleanUp: {
    about:
      'Keeping runs: local run records older than days go, oldest first, and past size together the oldest go first; on lists the moments that clean (run, workbench, dashboard, ledger; all four by default). Pinned runs, the newest launch and the running one are always kept.',
    example: "cleanUp: { days: 30, size: '5GB', on: ['run', 'workbench'] }",
    when: 'run',
    unset: 'runs older than 3 days go, and the oldest past 2GB',
    value: unset(parts({ days: num(), size: either([text(), num()]), on: list(text()) }, { open: true })),
  },
  signals: {
    about:
      "Signals to flag, by name: { about, level: info | warn | error, on: { text: ['\"Exact\"', \"'any case'\", '/regex/'], image: { builtin | file, likeness }, blank: 0.99995, log: { source, level, status: '>=500', text }, own: { ms: 'budget' } | { climbs: 50, stretches: 3 } }, where: { url: words of the page's address, step: words of the step } (only there) }. PlayBlocks' own are on (page-not-found, something-went-wrong, server-5xx, ...; playblocks-slow and playblocks-memory flag PlayBlocks' own cost). What a signal is is defined in a profile (the root profile or a named one); any block switches one off for itself with name: 'off'. Signals never change what a test does.",
    example:
      "signals: { 'out-of-stock': { about: 'The shop ran out', level: 'warn', on: { text: ['\"Out of stock\"'] } } }",
    session: { why: 'signals are looked for in a run' },
    value: named(
      shaped<SignalDef>()(
        parts(
          {
            on: any<SignalDef['on']>('{ text | image | blank | log | own }')({
              check: signalOn,
              required: true,
            }),
            where: any<NonNullable<SignalDef['where']>>('{ url, step }')({ check: signalWhere }),
          },
          { open: true, asWritten: true },
        ),
      ),
      { off: true },
    ),
  },
  reportPortal: {
    about:
      "Stream results live to ReportPortal (the official agent, @reportportal/agent-js-playwright, installed by the project): off (default) or { endpoint, project, apiKeySecret (the name of the secret holding the API key, default reportPortalApiKey; the key itself is never written in settings), launch (default: launchName), pictures: failure (default: the failure's picture, and the step before it when the two differ) | failureOnly | every | none, includeTestSteps (default true), and any other agent option (attributes, description, mode, rerun, rerunOf, ...) }. Each distinct picture is sent once per launch; a repeat is a line saying which step showed it first. One part at a time from the environment: PLAYBLOCKS_REPORT_PORTAL_ENDPOINT, ..._PROJECT, ..._PICTURES.",
    example: "reportPortal: { endpoint: 'https://rp.example.com/api/v1', project: 'shop' }",
    when: 'end',
    value: either(
      [
        choice(['off']),
        parts(
          {
            endpoint: text({ filled: true }),
            project: text({ filled: true }),
            apiKeySecret: text({ filled: true }),
            launch: text({ filled: true }),
            pictures: choice(['failure', 'failureOnly', 'every', 'none']),
            includeTestSteps: flag(),
            mode: text(),
            description: text(),
          },
          { open: true, env: true, check: noKeyInSettings },
        ),
      ],
      { default: 'off', says: 'off or a map' },
    ),
  },
  names: {
    about:
      "Names inside attributes (id, name, title, href, src): { prefixes: [] (your own prefixes dropped from the front, such as cx; the general list px, py, pz, x, k, ag, slds, mat, mdc, ant, mui, pi and the consonant-pair pattern (pxTable, czButton) are on the global built-in profile, each platform's own on its built-in profile), noise: [btn, icon, ico, img, lbl, txt, div, container, wrapper] (words dropped anywhere), iconPictures: true (buttons named by their look are matched against reference icon pictures as the last resort) }. The run log says when a name came from an attribute and what it was cleaned to.",
    example: "names: { prefixes: ['cx'] }",
    group: 'Element types',
    value: parts({
      prefixes: list(text(), { default: [] }),
      noise: list(text(), {
        default: ['btn', 'icon', 'ico', 'img', 'lbl', 'txt', 'div', 'container', 'wrapper'],
      }),
      iconPictures: flag({
        label: 'Match buttons named by their look against the reference icons',
        default: true,
      }),
    }),
  },
  builtInProfiles: {
    about:
      "Built-in profiles (Pega, Salesforce, Angular Material, MUI, Ant Design, SAP, ServiceNow, Oracle JET, Dynamics, Workday, AG Grid, Kendo, DevExpress, Bootstrap, Fluent and more): what PlayBlocks knows of one platform's markup, such as what is a Row or a Dropdown there, the prefixes of its names and, for some, the Main Area. A page switches one on by the markers one of its frames shows, counted inside shadow roots too and read off the frame, with nothing asked of the page (auto, the default); or it is pinned by name: { pega: on, bootstrap: off }. A marker that other sites use too needs a second clue. What it adds is found on that page alone, beside what a type finds by its own rule, the project's or the shipped one; no type changes its words or its tags. A profile that ships a Main Area has it on once the profile is on; a project replaces it by defining Main Area itself. The run log names the profiles switched on in each frame.",
    example: "builtInProfiles: { pega: 'on', bootstrap: 'off' }",
    value: named(choice(['auto', 'on', 'off']), {
      check: known('built-in profile', () => Object.keys(PACKS)),
    }),
  },
  grammar: {
    about:
      "Only on a block's own unnamed profile: words it adds, takes out or gives a meaning to for the steps inside it, as the grammar has them ({ words, remove, meanings, templates, kinds, tags }). The grammar is proved with the profiles in force before a step inside reads (a change that makes a line read two ways fails at once), and the spec check reads each step with the blocks around it. A named profile's words are definitions of its own, a file each in its folder, the project's in profiles/default.",
    example: "grammar: { words: [{ key: 'archived', kind: 'state', about: 'Moved to the archive.' }] }",
    when: 'reading',
    value: layers(
      any<Record<string, unknown>>(`a grammar: { ${PROJECT_PARTS.join(', ')} }`)({
        check: grammarParts,
        asWritten: true,
      }),
    ),
  },
  serviceValues: {
    about:
      "The values of the project's own services, { <key>: { <field>: value } }, inherited field by field. What a service is (its fields with a type, help, default and whether they are secret) is defined in a profile's services. Secret fields are never written here: they come from the environment variable the definition names, and are masked. Code reads them with serviceSettings('<key>').",
    example: "serviceValues: { tracker: { project: 'SHOP' } }",
    value: named(any<Record<string, unknown>>("a map of the service's fields")(), {
      check: (v: unknown, _name: string, where: string) => checkServices?.(v, where),
    }),
  },
  heapValve: {
    about:
      'The heap safety valve: how full the memory may get, as a share of its limit (0.85 by default), before the largest saved values (64 KB and up) move to disk in the run folder; a step reads them back as they were, and the run log notes what moved. off keeps every value in memory.',
    example: 'heapValve: 0.75',
    value: either([choice(['off']), num({ above: 0, below: 1 })], {
      default: HEAP_VALVE_DEFAULT,
      says: 'a share between 0 and 1 (0.85), or off',
    }),
  },
  dateOrder: {
    about:
      'How a date written with the day and month either way round reads (03/04/2026): month-first or day-first. A date whose day is over 12 (25/12/2026) and "2026-03-04" always read. A locale profile sets it.',
    example: "dateOrder: 'day-first'",
    group: 'Masking and values',
    unset: 'a date with the day and month either way round is not read',
    value: choice(['month-first', 'day-first'], { label: 'How 03/04/2026 reads' }),
  },
  decimalMark: {
    about:
      "The decimal mark numbers and money are written with: '.' (1,234.50) or ',' (1.234,50). A number with both marks or one mark used twice reads without it. A locale profile sets it.",
    example: "decimalMark: ','",
    group: 'Masking and values',
    unset: 'a number that reads two ways (1,234) is not read',
    value: choice(['.', ','], { label: 'The decimal mark numbers are written with' }),
  },
  currencySigns: {
    about:
      'Which currency a sign stands for: { $: USD }. € is EUR and £ is GBP everywhere; a sign no setting names ($, ¥) stands only for itself, so $40 and 40 USD do not compare. The first one named is the currency of an amount that names none ("40" money); with none named that is $. A locale profile sets it.',
    example: "currencySigns: { $: 'AUD' }",
    value: named(text({ match: /^[A-Z]{3}$/, says: 'a currency code' }), {
      whole: true,
      says: "{ <sign>: <currency code> } ({ $: 'AUD' })",
    }),
  },
  blanks: {
    about:
      'The writings that mean no value is there, case and spaces not counted: empty, N/A, NA, null, nil and a lone dash. A search skips a blank value quietly (another value that cannot be read is skipped with a warning), and a check on one fails saying it is blank. A profile extends the list by writing it with its own added.',
    example: "blanks: ['', 'N/A', 'NA', 'null', 'nil', '-', '–', '—', 'n.v.']",
    value: list(text(), { default: [...BLANKS], says: "a list of texts (['N/A', 'null'])" }),
  },
  identity: {
    about:
      'How far finding an element again reads (the same element after a redraw, `it`, a loop over rows): { rows: the most members of a group (rows of a table, items of a list) whose texts are compared, 3000; spots: the most places read inside one member, 60 }. A bigger group is found again by its attributes only.',
    example: 'identity: { rows: 20000 }',
    group: 'Advanced',
    value: parts({
      rows: num({
        label: 'Finding an element again: the most members of a group compared',
        default: 3000,
        wholeNumber: true,
        min: 1,
      }),
      spots: num({
        label: 'Finding an element again: the most spots read inside one member',
        default: 60,
        wholeNumber: true,
        min: 1,
      }),
    }),
  },
  machines: {
    about:
      'Remote machines by name: { address, port (4460), fingerprint (the machine\'s certificate, pinned), tls: system (an organisation certificate), relay (host:port when the machine dials out), tags, min (its least share of tests), proxy, notes, off }. A block adds or replaces entries by name; "off" removes one. Edited on the Machines page.',
    example: "machines: { lab1: { address: 'lab1.example.com', tags: ['windows'] } }",
    when: 'run',
    value: named(
      parts({
        address: text(),
        port: num({ min: 0 }),
        fingerprint: text(),
        tls: choice(['pinned', 'system']),
        relay: text(),
        tags: list(text()),
        min: num({ min: 0 }),
        proxy: text(),
        notes: text(),
        off: flag(),
      }),
      { off: true },
    ),
  },
  hooks: {
    about:
      'What runs before and after each phrase and each step, by name per moment. Never written as a setting: whenever lines fill it, and the whenever setting switches a named row.',
    example: 'whenever a phrase ends, take a screenshot',
    rows: 2,
    joinWith: mergeHooks,
    value: any<Hooks, HooksPatch>('whenever rows')({ default: DEFAULT_HOOKS }),
  },
  triggers: {
    about:
      'The whenever rows on events, timers and watchdogs, by name. Never written as a setting: whenever lines fill it, and the whenever setting switches a named row.',
    example: 'whenever the page loads, log "loaded"',
    rows: 1,
    joinWith: mergeTriggers,
    value: any<Triggers>('whenever rows')({ default: DEFAULT_TRIGGERS }),
  },
} satisfies Record<string, Row>;

type Table = typeof SETTINGS;
type Set<K extends keyof Table> = Table[K]['value'] extends { default: {} | null } ? true : false;
type Flat<T> = { [K in keyof T]: T[K] };

/** The settings in force: every row's value; a row with no default may be unset. */
export type Settings = Flat<
  { -readonly [K in keyof Table as Set<K> extends true ? K : never]: ValueOf<Table[K]['value']> } & {
    -readonly [K in keyof Table as Set<K> extends true ? never : K]?: ValueOf<Table[K]['value']>;
  }
>;
/** Why a row's value is never a reference, as the row says it: its type takes none then. */
type Takes<R, P> = R extends { when: 'run' | 'reading' } | { noReference: string } ? Written<P> : P;
/** A value without the references its kind would take. */
type Written<P> = P extends Ref ? never : P extends object ? { [K in keyof P]: Written<P[K]> } : P;
/** Part of the settings, as a project, test, flow, block or step sets them: a value may be a reference. */
export type SettingsPatch = { -readonly [K in keyof Table]?: Takes<Table[K], PatchOf<Table[K]['value']>> };

/** The shapes other modules name, each read from its row. */
export type HealthItem = Exclude<Settings['health'][string], 'off'>;
export type MachineSetting = Exclude<Settings['machines'][string], 'off'>;
export type PublishSetting = Settings['publish'];
export type DiagnosisLevel = (typeof DIAGNOSIS_LEVELS)[number];
export type DiagnosisSetting = Exclude<TimelineParts['diagnosis'], string>;
export type AuditSetting = Exclude<Settings['audit'], string>;
export type ReportPortalSetting = Exclude<Settings['reportPortal'], 'off'>;

const ROWS: Record<string, Row> = SETTINGS;

/** PlayBlocks' defaults: each row's own. */
export const SETTINGS_DEFAULTS = Object.fromEntries(
  Object.entries(ROWS)
    .map(([k, r]) => [k, defaultOf(r.value)] as const)
    .filter(([, v]) => v !== undefined),
) as Settings;

// A row that describes a shape another module owns holds exactly that shape.
SETTINGS_DEFAULTS.visibility satisfies Thresholds;
SETTINGS_DEFAULTS.signalScan satisfies SignalScan;
SETTINGS_DEFAULTS.visual satisfies VisualSettings;

/** What a Workbench run sets by itself, under the person's own choices: each row's own. */
export function workbenchDefaults(run: WorkbenchRun): SettingsPatch {
  return Object.fromEntries(
    Object.entries(ROWS).flatMap(([k, row]) => {
      const v = row.workbench?.(run);
      return v === undefined ? [] : [[k, v]];
    }),
  );
}

/** The part of a setting a dotted key names (`visibility.opacity`). */
interface SettingAt {
  row: Row;
  kind: Kind;
  when: When;
  /** The one around it that a block replaces whole, so that the part is never set by itself. */
  within?: string;
}

function rowAt(key: string): SettingAt | undefined {
  const [top, ...path] = key.split('.');
  const row = ROWS[top!];
  if (!row || row.rows) return undefined;
  let kind = row.value;
  let when = row.when ?? 'needed';
  let within: string | undefined;
  let defined = false;
  for (const [i, p] of path.entries()) {
    // What only its own check knows holds what it holds.
    const inner: Kind | undefined = kind.kind === 'any' ? kind : (kind.of ?? partsOf(kind)[p]);
    if (!inner || !p) return undefined;
    if (defined || (kind.join !== 'parts' && kind.join !== 'named'))
      within ??= [top, ...path.slice(0, i)].join('.');
    // Below a definition, everything is the definition's.
    defined = !!inner.asWritten;
    kind = kind.off ? offOr(inner) : inner;
    when = kind.when ?? when;
  }
  return { row, kind, when, ...(within ? { within } : {}) };
}

/** An entry of a map in which the word 'off' switches one off. */
const offOr = (k: Kind): Kind => either([choice(['off']), k]);

/** A setting as it is set and told, piece by piece: the word alone is the part it stands for (`level`: `level.steps`). */
export const pieceOf = (key: string): string => {
  const word = ROWS[key]?.value.word;
  return word ? `${key}.${word}` : key;
};

/** Whether two keys name one setting, or one a part of the other. */
export const overlaps = (a: string, b: string): boolean => {
  const [x, y] = [`${pieceOf(a)}.`, `${pieceOf(b)}.`];
  return x.startsWith(y) || y.startsWith(x);
};

/** Whether a block's settings set one, any part of it, or what it is a part of. */
export const sets = (p: SettingsPatch | undefined, key: string): boolean => {
  const top = key.split('.')[0]!;
  const v = (p as Record<string, unknown> | undefined)?.[top];
  return v !== undefined && piecesOf(top, v).some(([path]) => overlaps(path, key));
};

/** Every setting's key (the whenever rows a block carries beside its settings are none). */
export const settingKeys = (): string[] => Object.keys(ROWS).filter((k) => !ROWS[k]!.rows);

/** Whether a dotted key names a setting, or a part of one. */
export const isSetting = (key: string): boolean => !!rowAt(key);

/** Whether a setting decides which words a line says, itself or by its silence (`comparison`), so that it is read before the line is. */
export const decidesWords = (key: string): boolean => key === 'comparison' || rowAt(key)?.when === 'reading';

/** An unknown setting: the name closest to it, and the names it could have been. */
export function unknownSetting(key: string, where?: string): PbError {
  const above = key.split('.').slice(0, -1).join('.');
  const at = above ? rowAt(above) : undefined;
  const names = at ? Object.keys(partsOf(at.kind)).map((p) => `${above}.${p}`) : settingKeys();
  const close = names.map((n) => ({ n, d: editDistance(key, n) })).sort((x, y) => x.d - y.d)[0];
  const meant = close && close.d <= 2 ? `; did you mean "${close.n}"?` : '';
  return new PbError('E_INPUT', `unknown setting "${key}"${where ? ` in ${where}` : ''}${meant}`, {
    candidates: names,
  });
}

/**
 * Why a setting, or a part of one (`level.agents`), is not given in a way: on a `block` below the root
 * profile, changed by a `line`, given by a `reference`, or read by a step (`read`). Undefined: it may
 * be. The one rule, over when the row says it is read; whoever offers or takes a setting asks it.
 */
export function refusal(key: string, way: 'block' | 'line' | 'reference' | 'read'): string | undefined {
  const at = rowAt(key);
  if (!at) return unknownSetting(key).message;
  if (way === 'read')
    return at.row.keepsOnly
      ? 'it changes only what is kept for after the run, so a test never depends on it'
      : undefined;
  if (way === 'reference' && at.row.noReference) return at.row.noReference;
  return WHEN[at.when][way] ?? (way === 'line' ? notOne(key, at) : undefined);
}

/** Why a line, which gives one value, does not set a setting: it is a list or a map, or a part of what is set whole. */
function notOne(key: string, { kind, within }: SettingAt): string | undefined {
  if (within) return `"${within}" is set whole: use the settings block`;
  if (isOne(kind)) return undefined;
  if (kind.kind === 'list') return 'it is a list: use the settings block';
  const names = Object.keys(kind.parts ?? {});
  return names.length
    ? `it is a map: set one part of it (${names.map((n) => `${key}.${n}`).join(', ')})`
    : `it holds one for each name: set one by its name (${key}.<name>)`;
}

/**
 * Why nothing on a live session reads a setting, or a part of one, that is set there; undefined: a line on a
 * session reads it as one in a test does.
 */
export function unreadOnSession(key: string): string | undefined {
  const at = rowAt(key);
  const { session } = at?.row ?? {};
  if (session) return pieceOf(key) === session.but ? undefined : session.why;
  return at && ['start', 'end', 'block', 'run'].includes(at.when)
    ? 'only a run of tests reads it'
    : undefined;
}

/** The settings not given in a way (`refusal`). */
export const refused = (way: 'block' | 'line' | 'reference' | 'read'): string[] =>
  settingKeys().filter((k) => refusal(k, way));

/**
 * Check a settings map: known keys, each value of its row's kind. A reference is taken where the
 * setting takes one, unless the map holds none at all (`refs`: why, or that they are filled).
 */
export function checkSettings(p: unknown, where: string, refs: References = {}): SettingsPatch {
  if (p === null || typeof p !== 'object' || Array.isArray(p))
    throw new PbError('E_INPUT', `settings in ${where} must be a map`);
  for (const [k, v] of Object.entries(p)) {
    const row = ROWS[k];
    if (row?.rows)
      throw new PbError(
        'E_INPUT',
        `"${k}" in ${where} is not a setting: what runs when something happens is a whenever line`,
        {
          possibleCause:
            "this may be because a hook or trigger is written as a setting: write a whenever line (whenever a phrase ends, take a screenshot), or switch a named one off with whenever: { screenshot: 'off' }",
        },
      );
    if (!row) throw unknownSetting(k, where);
    checkValue(
      row.value,
      v,
      k,
      where,
      refs.filled ? refs : { refused: refs.refused ?? refusal(k, 'reference') },
    );
  }
  return p as SettingsPatch;
}

/**
 * One setting, or a part of one, set to what a line gives it, as a block would write it: read as the kind
 * its row takes, and checked. `written` is the value as the line says it, for what a failure says.
 */
export function settingFrom(key: string, given: unknown, written: string, where: string): SettingsPatch {
  const at = rowAt(key);
  if (!at) throw unknownSetting(key);
  // Of an entry that is a word or a map, a line gives the word (a signal is switched off; what one is, a profile says).
  const word = at.kind.forms?.filter(isOne);
  const kind = word && word.length < at.kind.forms!.length ? either(word) : at.kind;
  const value = valueFrom(kind, given, key, where, written);
  const patch = key.split('.').reduceRight<unknown>((v, name) => ({ [name]: v }), value) as Record<
    string,
    unknown
  >;
  return checkSettings(patch, where, { filled: true });
}

/** Fill the references in a settings map, and say what each piece was given by, under its path. */
export function fillSettings(
  p: SettingsPatch,
  where: string,
  cwd?: string,
): { patch: SettingsPatch; by: Record<string, string>; problems: { key: string; error: unknown }[] } {
  const patch: Record<string, unknown> = {};
  const by: Record<string, string> = {};
  const problems: { key: string; error: unknown }[] = [];
  for (const [k, v] of Object.entries(p)) {
    const row = ROWS[k];
    if (!row || row.rows || !holdsReference(v)) {
      patch[k] = v;
      continue;
    }
    try {
      const filled = fillValue(row.value, v, k, where, cwd);
      patch[k] = filled.value;
      Object.assign(by, filled.by);
    } catch (error) {
      problems.push({ key: k, error });
    }
  }
  return { patch: patch as SettingsPatch, by, problems };
}

/**
 * Join a block's own settings onto the ones above it, each by its row. A setting pinned above
 * (`pin`) keeps its value: the block's own is passed over, unless `pins` is false (two patches of
 * one block joined together).
 */
export function joinSettings<S extends SettingsPatch>(
  above: S,
  own: SettingsPatch | undefined,
  pins = true,
): S {
  if (!own) return above;
  const out: Record<string, unknown> = { ...above };
  const held = pins ? ((above as { pin?: string[] }).pin ?? []) : [];
  for (const [k, v] of Object.entries(own)) {
    const row = ROWS[k];
    if (v === undefined || !row || held.includes(k)) continue;
    const join = row.joinWith as ((above: unknown, own: unknown) => unknown) | undefined;
    out[k] = join ? join(out[k], v) : joinValue(row.value, out[k], v);
  }
  return out as S;
}

/**
 * The pieces of a setting's value that are set one at a time, each under its path (`focus.normal`,
 * `hooks.<moment>.<name>`), as its row joins; a setting replaced whole is one piece, itself.
 */
export function piecesOf(key: string, value: unknown): [string, unknown][] {
  const row = ROWS[key];
  if (!row) return [];
  if (!row.rows) return row.joinWith ? [[key, value]] : piecesOfKind(row.value, key, value);
  let out: [string, unknown][] = [[key, value]];
  for (let depth = 0; depth < row.rows; depth++)
    out = out.flatMap(([path, v]) =>
      Object.entries((v ?? {}) as object)
        // Whether a moment keeps the rows above it is no row.
        .filter(([name]) => name !== 'inherit')
        .map(([name, x]) => [`${path}.${name}`, x] as [string, unknown]),
    );
  return out;
}

/** The parts of a setting that is a map of parts, or a word or such a map; none for any other. */
function partsOf(k: Kind): Record<string, Kind> {
  const map = k.kind === 'either' ? k.forms!.find((f) => f.kind === 'parts') : k;
  return map?.kind === 'parts' ? map.parts! : {};
}

/** Whether each part has a variable of its own: a map of parts has, and a word-or-map that says so. */
const partsFromEnv = (k: Kind): boolean =>
  k.kind === 'parts' || !!k.forms?.some((f) => f.kind === 'parts' && f.env);

/** A setting's variable: dialogWait -> PLAYBLOCKS_DIALOG_WAIT, focus.normal -> PLAYBLOCKS_FOCUS_NORMAL. */
export function settingEnvName(key: string): string {
  return `PLAYBLOCKS_${key
    .replace(/\./g, '_')
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .toUpperCase()}`;
}

/**
 * Every variable a setting can come from: one per setting, and one per part of a setting that is a
 * map of parts, each with how its text is read.
 */
export function settingVariables(): { key: string; name: string; read: (raw: string) => unknown }[] {
  const out: { key: string; name: string; read: (raw: string) => unknown }[] = [];
  for (const [k, row] of Object.entries(ROWS)) {
    if (row.rows) continue;
    out.push({ key: k, name: settingEnvName(k), read: (raw) => fromEnv(row.value, raw) });
    for (const [j, part] of Object.entries(partsFromEnv(row.value) ? partsOf(row.value) : {}))
      out.push({ key: `${k}.${j}`, name: settingEnvName(`${k}.${j}`), read: (raw) => fromEnv(part, raw) });
  }
  return out;
}

/**
 * The settings panel's rows: each setting, or each part of one, that is drawn as one field, as
 * [key, label, the field's kind or its choices, its group (none: a headline setting)].
 */
export function panelRows(): [string, string, Field, string?][] {
  const out: [string, string, Field, string?][] = [];
  const add = (key: string, k: Kind, label: string | undefined, group?: string) => {
    const field = fieldOf(k);
    if (label && field) out.push(group ? [key, label, field, group] : [key, label, field]);
  };
  for (const [k, row] of Object.entries(ROWS)) {
    add(k, row.value, row.value.label, row.group);
    // The part a word alone stands for is the setting's own row, where it has one.
    for (const [j, part] of Object.entries(partsOf(row.value)))
      if (j !== row.value.word || !row.value.label) add(`${k}.${j}`, part, part.label, row.group);
    // The entries PlayBlocks ships, each drawn part by part.
    if (row.value.kind === 'named' && row.value.shipped && row.value.of?.kind === 'parts')
      for (const [name, label] of Object.entries(row.value.shipped))
        for (const [j, part] of Object.entries(row.value.of.parts!))
          add(`${k}.${name}.${j}`, part, part.label && `${label}: ${part.label}`, row.group);
  }
  return out;
}

/** A setting a line may name (`the "waitTime" setting`), for the menu of its name and the field of its value. */
interface NamedSetting {
  key: string;
  label: string;
  about: string;
  /** What a person fills in for it: a field's kind, or its choices; none: any text. */
  field?: Field;
  group?: string;
  /** Whether a line may set it, and whether a step may read it. */
  set: boolean;
  read: boolean;
}

/**
 * Every setting a line may name, as the settings panel has them: its rows, the settings it draws no row
 * for, PlayBlocks' whenever rows and the signals in force. The menus offer only what `refusal` lets by.
 */
export function settingNames(signals: Record<string, { about: string }>): NamedSetting[] {
  const about = Object.fromEntries(settingEntries().map((e) => [e.key, e.about]));
  const drawn = panelRows();
  const others = settingKeys().filter((k) => !drawn.some(([key]) => key.split('.')[0] === k));
  const rows: Omit<NamedSetting, 'set' | 'read'>[] = [
    ...drawn.map(([key, label, field, group]) => ({
      // The part a word alone stands for is named by the word's setting (`level`).
      key: pieceOf(key.split('.')[0]!) === key ? key.split('.')[0]! : key,
      label,
      about: about[key] ?? about[key.split('.')[0]!]!,
      field,
      ...(group ? { group } : {}),
    })),
    ...others.map((key) => ({ key, label: key, about: about[key]!, field: fieldOf(ROWS[key]!.value) })),
    ...Object.entries(DEFAULT_ROWS).map(([name, row]) => ({
      key: `whenever.${name}`,
      label: name,
      about: row.about,
      field: ['on', 'off'] as const,
      group: 'Whenever rows',
    })),
    ...Object.entries(signals).map(([name, s]) => ({
      key: `signals.${name}`,
      label: name,
      about: s.about,
      field: ['off'] as const,
      group: 'Signals',
    })),
  ];
  return rows.map((r) => ({ ...r, set: !refusal(r.key, 'line'), read: !refusal(r.key, 'read') }));
}

/** What a setting does, then what its row says of when it is read and of what holds while it is unset. */
const saidOf = (about: string, when: When | undefined, unset?: string): string =>
  [about, WHEN[when ?? 'needed'].says, unset && `Unset, ${unset}.`].filter(Boolean).join(' ');

/** Every setting as the registry of definitions lists it, and each part that explains itself. */
export function settingEntries(): { key: string; about: string; example: string }[] {
  const out: { key: string; about: string; example: string }[] = [];
  for (const [k, row] of Object.entries(ROWS)) {
    if (row.rows) continue;
    out.push({ key: k, about: saidOf(row.about, row.when, row.unset), example: row.example });
    for (const [j, part] of Object.entries(partsOf(row.value)))
      if (part.about)
        out.push({ key: `${k}.${j}`, about: saidOf(part.about, part.when), example: part.example! });
  }
  return out;
}

/**
 * A setting's value as `{{settings: <key>}}` reads it, a part by its path. It throws for a name no
 * setting has and for one no step reads; undefined: nothing sets it.
 */
export function valueAt(s: Settings, key: string): unknown {
  if (!rowAt(key)) throw unknownSetting(key);
  const no = refusal(key, 'read');
  if (no) throw new PbError('E_INPUT', `the setting "${key}" is not read by a step: ${no}`);
  return inForceAt(s, key);
}

/** What stands under a dotted key, whoever may read it; the timeline's parts are filled from its density. */
export function inForceAt(s: Settings, key: string): unknown {
  return key
    .split('.')
    .reduce<unknown>(
      (v, p) => (v !== null && typeof v === 'object' ? (v as Record<string, unknown>)[p] : undefined),
      key.startsWith('timeline.') ? { ...s, timeline: timelineOf(s) } : s,
    );
}

/** What holds while nothing sets a setting, for a reference that reads it then. */
export function unsetSays(key: string): string {
  const unset = key.includes('.') ? undefined : ROWS[key]?.unset;
  return `the setting "${key}" is not set here${unset ? `, so ${unset}` : ''}`;
}

/** The settings whose word alone stands for one part of their map (timeline: 'dense' is its density). */
export function settingWords(): Record<string, string> {
  return Object.fromEntries(
    Object.entries(ROWS).flatMap(([k, row]) => (row.value.word ? [[k, row.value.word]] : [])),
  );
}

/** The setting timeline in force, every part filled: its density's, then what a block set itself. */
export function timelineOf(s: Pick<Settings, 'timeline'>): Timeline {
  const own = (asMap(ROWS.timeline!.value, s.timeline) ?? {}) as Partial<Timeline>;
  const density = own.density ?? PLAIN_DENSITY;
  const set = Object.fromEntries(Object.entries(own).filter(([, v]) => v !== undefined));
  return { ...DENSITY_PARTS[density], ...set, density } as Timeline;
}
