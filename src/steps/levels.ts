// The level a phrase needs (how far it reaches into the app, `TAG_AXES.level`). A phrase in a
// desktop app is done by its driver from outside. In a browser page a phrase needs the highest of:
// its word's own way there (what the word acts on); finding a thing it names, which is read from
// the frame and held for input by Playwright's locators in their isolated world (the source
// `locators`); and, for a check about the past, the change feed's observer (`feed-observer`). The
// capture's parts say their own level as sources of the composite.
import { highest, type Level } from '../registry/index.ts';
import { sourceLevel } from '../snapshot/index.ts';
import { WORDS } from '../backbone/index.ts';
import { customLevel } from './customrun.ts';
import { looksBack, type StepAction } from './grammar.ts';

/** The shipped grammar's verbs by key, for what each word is tagged and takes. */
const VERB_DEFS = new Map(WORDS.filter((w) => w.kind === 'verb').map((w) => [w.key, w]));

/**
 * A phrase's own way in a browser page, beyond finding what it names: what its word acts on. A
 * word tagged `input` or `outcome` acts on the page's elements through Playwright's own checks,
 * which run in its isolated world; a window, a tab, the browser, the browser's history and the
 * clock of the machine are reached from outside, and so is anything that only reads, saves or runs.
 */
function ownWay(a: StepAction): Level {
  // A custom step says how far its code reaches.
  if (a.custom !== undefined) return customLevel(a);
  // Going offline and waiting for a request are what a person's network does; an answer made up,
  // or a request blocked, changes what the app gets.
  if (a.net) return a.net === 'offline' || a.net === 'online' || a.net === 'await' ? 'outside' : 'anything';
  // Playwright's clock puts its own timers in the page's world.
  if (a.clock) return 'page';
  if (a.kept) return a.kept === 'Frozen Page' ? sourceLevel('frame-drawing') : 'outside';
  // The page's own dialogs are answered from outside; a dialog on the page is found there.
  if (a.dialog) return a.target ? 'isolated' : 'outside';
  if (a.mouse || a.browserOp || a.passkey || a.download || a.setting !== undefined) return 'outside';
  if (a.kind !== undefined && a.kind !== 'element') return 'outside';
  const def = VERB_DEFS.get(a.word);
  if (!def || !(def.tags ?? []).some((t) => t === 'input' || t === 'outcome')) return 'outside';
  if (def.needs === 'windowed' || a.saveAs !== undefined) return 'outside';
  // A word that takes no thing (going to an address, back, forward, reloading) acts on the browser.
  return JSON.stringify(def.uses ?? []).includes('Thing') ? 'isolated' : 'outside';
}

/** The level a phrase needs in a browser page. */
export function browserNeeds(a: StepAction): Level {
  return highest(
    ownWay(a),
    a.target ? sourceLevel('locators') : 'outside',
    looksBack(a) ? sourceLevel('feed-observer') : 'outside',
  );
}

/** The level a phrase needs in a desktop app: its driver reads and acts from outside. */
export const APP_NEEDS: Level = 'outside';
