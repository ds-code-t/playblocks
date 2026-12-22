// The tags every part of PlayBlocks carries, each axis with one name and one meaning. An operation
// carries input, view, availability, read or write, and level; a hook item carries where it runs,
// passive or active, and level; a source of the composite and a way of doing a verb carry their
// level. Each axis is stated here once, with what each of its values means.
import { PbError } from './errors.ts';

/** Every axis of the tags, its values, and what each value means. */
export const TAG_AXES = {
  input: {
    about: 'how it acts',
    values: {
      human: 'as a person would: real clicks, typing, keys and scrolling',
      control: 'beyond a person: DevTools or BiDi calls, scripts in the page, the network, files',
    },
  },
  view: {
    about: 'what it sees',
    values: {
      human: 'only what a person could see or reach',
      full: 'everything, hidden or not',
    },
  },
  on: {
    about: 'who can call it',
    values: {
      library: 'tests, through the Library',
      cli: 'the playblocks command',
      mcp: 'agents, through the MCP server',
      gui: 'the Workbench',
    },
  },
  effect: {
    about: 'whether it changes something',
    values: {
      read: 'it only reads',
      write: 'it changes something',
    },
  },
  where: {
    about: 'where it can run',
    values: {
      everywhere: 'in every run, plain Playwright included',
      workbench: 'only in runs the Workbench starts; on a plain run it does nothing and is noted once',
    },
  },
  impact: {
    about: 'whether it affects the test',
    values: {
      passive: 'it only watches: a failure of it is noted, never fails the test',
      active: 'it is part of the test: it fails like any step',
    },
  },
  level: {
    about:
      'how far it reaches into the app, least first: what it needs runs only where the level in force (the setting level) reaches it, and a part that needs more than that fails and says so; the level is never raised quietly',
    values: {
      outside:
        "from outside only: DevTools' reads and pictures, the desktop's accessibility, input a person could give; the app's own world sees nothing",
      isolated:
        "an isolated script: a script of PlayBlocks' own in a compartment of the tab the page's scripts cannot see (Playwright's own finding and clicking)",
      page: "scripts in the page: a script in the page's own world, which the page can notice",
      anything:
        "anything: changing what the app gets or runs (network answers made up, a script's own code run in the page, raw DevTools commands)",
    },
  },
} as const;

/** How it acts. */
export type Input = keyof typeof TAG_AXES.input.values;
/** What it sees. */
export type View = keyof typeof TAG_AXES.view.values;
/** Who can call it. */
export type Availability = keyof typeof TAG_AXES.on.values;
/** Whether it only reads. */
export type Effect = keyof typeof TAG_AXES.effect.values;
/** Where it can run. */
export type Where = keyof typeof TAG_AXES.where.values;
/** Whether it affects the test. */
export type Impact = keyof typeof TAG_AXES.impact.values;
/** How far it reaches into the app. */
export type Level = keyof typeof TAG_AXES.level.values;

/** The four levels, least first. */
export const LEVELS = Object.keys(TAG_AXES.level.values) as readonly Level[];

/** Whether the level in force reaches what a part needs. */
export function reaches(inForce: Level, needs: Level): boolean {
  return LEVELS.indexOf(needs) <= LEVELS.indexOf(inForce);
}

/** The highest of some levels: what a whole needs when each of its parts needs one. */
export function highest(...levels: Level[]): Level {
  return levels.reduce((a, b) => (LEVELS.indexOf(b) > LEVELS.indexOf(a) ? b : a), 'outside');
}

/** The level in force for one moment, and where it was set. */
export interface Reach {
  level: Level;
  /** The part of the setting it comes from (`steps`, `hardFailure`, `softFailure`, `agents`). */
  part: string;
  /** Where it was set: `default`, `master`, a block, the environment. */
  from: string;
}

/**
 * The one rule: may a part that needs `needs` run at the level in force here? It throws `E_LEVEL`,
 * naming the level needed, the level in force and where that is set; it never raises the level.
 */
export function mayRun(what: string, needs: Level, reach: Reach): void {
  if (reaches(reach.level, needs)) return;
  throw new PbError(
    'E_LEVEL',
    `${what} needs the level ${needs}, and the level in force here is ${reach.level} (level.${reach.part}, from ${reach.from})`,
    {
      possibleCause: `this may be because level.${reach.part} is ${reach.level} here; a block that may go as far says so: level: ${reach.part === 'steps' ? `'${needs}'` : `{ ${reach.part}: '${needs}' }`}`,
    },
  );
}
