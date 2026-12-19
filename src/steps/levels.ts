// The level each way of doing a verb needs (how far it reaches into the app, `TAG_AXES.level`), and
// so the level a phrase needs. The table is typed by the plan's verbs, so a verb with no way stated
// here does not compile. A phrase in a desktop app is done by its driver from outside. In a browser
// page a phrase needs the highest of: its verb's own way here; finding a thing it names, whose
// reads (labels, names, sections, keys) run in the page's own world (the source `step-reads`); and,
// for a check about the past, the change feed's observer (`feed-observer`). The capture's parts say
// their own level as sources of the composite.
import { highest, type Level } from '../registry/index.ts';
import { sourceLevel } from '../snapshot/index.ts';
import type { StepAction } from './grammar.ts';

type Way = Level | ((a: StepAction) => Level);

/** Each verb's own way in a browser page, beyond finding what it names. */
const BROWSER_WAYS: Record<StepAction['verb'], Way> = {
  whenever: 'outside',
  navigate: 'outside',
  back: 'outside',
  forward: 'outside',
  reload: 'outside',
  click: 'page',
  dblclick: 'page',
  rightclick: 'page',
  hover: 'page',
  enter: 'page',
  paste: 'page',
  type: 'page',
  overwrite: 'page',
  clear: 'page',
  select: 'page',
  check: 'page',
  uncheck: 'page',
  press: 'page',
  scroll: 'page',
  drag: 'page',
  attach: 'page',
  // Waiting reads the page: for a thing, for loading to finish (the Loading category), for a state.
  wait: 'page',
  switch: 'outside',
  close: 'outside',
  expand: 'page',
  collapse: 'page',
  minimize: 'outside',
  maximize: 'outside',
  // The page's own dialogs are answered from outside; a dialog on the page is found there.
  dialog: (a) => (a.target ? 'page' : 'outside'),
  context: 'outside',
  open: 'page',
  run: 'outside',
  assert: 'outside',
  save: 'outside',
  login: 'outside',
  log: 'outside',
  return: 'outside',
  get: 'outside',
  call: 'outside',
  screenshot: 'outside',
  mouse: 'outside',
  // Going offline and waiting for a request are what a person's network does; an answer made up,
  // or a request blocked, changes what the app gets.
  network: (a) => (a.net === 'offline' || a.net === 'online' || a.net === 'await' ? 'outside' : 'anything'),
  // Playwright's clock puts its own timers in the page's world.
  clock: 'page',
  passkey: 'outside',
  browser: 'outside',
  frozen: () => sourceLevel('frame-drawing'),
  clip: 'outside',
  download: 'outside',
  end: 'outside',
  forget: 'outside',
  track: 'outside',
  if: 'outside',
  elseif: 'outside',
  else: 'outside',
  repeat: 'outside',
  group: 'outside',
};

/** The level a phrase needs in a browser page. */
export function browserNeeds(a: StepAction): Level {
  const way = BROWSER_WAYS[a.verb];
  return highest(
    typeof way === 'function' ? way(a) : way,
    a.target ? sourceLevel('step-reads') : 'outside',
    a.tense ? sourceLevel('feed-observer') : 'outside',
  );
}

/** The level a phrase needs in a desktop app: its driver reads and acts from outside. */
export const APP_NEEDS: Level = 'outside';
