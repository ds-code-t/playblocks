// The outcome verbs on an element: open, close, dismiss, expand, collapse, minimize, maximize. One
// doer for both adapters. A type's own way of the word has had its turn (its `verbs` part, a tag's,
// the profile's); this is the shipped way, on what a person sees of the element: a disclosure is
// pressed open or shut, a dialog shown or closed, a window's own Minimize, Maximize or Close button
// pressed, a Close Button inside pressed. Then the doer waits for the state the word says it ends
// in, and fails clearly when it never comes.
import { recordEvent } from '../records/index.ts';
import { PbError } from '../registry/index.ts';
import type { Description } from '../element-types/index.ts';
import { lookUntil } from './checks.ts';
import { verbRead } from './core.ts';
import { type DoKit, defineDoer } from './doers.ts';
import { said as stepSaid, type StepAction } from './grammar.ts';
import type { Surface } from './surface.ts';

/** The words whose way ends in a state of the element. */
const OUTCOMES = ['open', 'close', 'dismiss', 'expand', 'collapse', 'minimize', 'maximize'];

/** A Close Button inside the element: the Close Button type in force, else a button named Close. */
async function closeButton(s: Surface, hit: unknown): Promise<unknown> {
  return (await s.inside(hit, 'the Close Button')) ?? (await s.inside(hit, 'the "Close" Button'));
}

/** One thing done, each of a set (`every`, `any`, `them`) in its turn. */
async function outcome(a: StepAction, k: DoKit): Promise<unknown> {
  const s = k.surface;
  const said = stepSaid(a);
  const t = a.target!;
  // What is opened may not be shown yet (a closed dialog). In human mode what is not shown is not
  // there, so it is opened by what a person uses; outside human mode it is looked for among the
  // hidden too.
  const shown = await s.now(a, t);
  if (!('it' in t) && !t.every && t.quantity !== 'any') {
    // One to press open or shut is come to as any thing a step names: what covers it waited for, and said.
    const open = shown.length ? (await s.seen(shown[0]))?.expanded : undefined;
    const turned = open !== undefined && open !== ['open', 'expand'].includes(a.word);
    if (shown.length && !turned) return outcomeOf(a, k, shown[0]);
    if (!shown.length && ['open', 'expand', 'maximize'].includes(a.word)) {
      if (k.mode === 'human')
        throw new PbError('E_NOT_FOUND', `${said}: it is not shown, so in human mode it is not there`, {
          possibleCause:
            'this may be because it is opened by something a person clicks (click that), or its type needs an open verb in its definition',
        });
      const [hidden] = await s.now(a, t, 'full');
      if (hidden) return outcomeOf(a, k, hidden);
    }
  }
  // Found, waited for and revealed as any thing a step names.
  return s.each(a, t, (h) => outcomeOf(a, k, h));
}

async function outcomeOf(a: StepAction, k: DoKit, hit: unknown): Promise<unknown> {
  const s = k.surface;
  // Dismissing a thing that is no Dialog closes it, as `close` does.
  const verb = a.word === 'dismiss' ? 'close' : a.word;
  const said = stepSaid(a);
  const t = a.target!;
  const type = 'it' in t ? undefined : (t as Description).category;
  const seen = await s.seen(hit);
  if (!seen) throw new PbError('E_NOT_FOUND', `${said}: it is gone`);
  const press = (at: unknown) => s.input(at, { pointer: 'press' });
  // A details element opens and shuts by its summary.
  const toggle = async () =>
    press(seen.tag === 'details' ? ((await s.inside(hit, 'css=details > summary')) ?? hit) : hit);
  const ends = verbRead(a.word)?.ends;
  let state = ends;
  if ((verb === 'expand' || verb === 'open') && seen.expanded !== undefined) {
    if (!seen.expanded) await toggle();
    state = 'expanded';
  } else if ((verb === 'collapse' || verb === 'close') && seen.expanded !== undefined) {
    if (seen.expanded) await toggle();
    state = 'collapsed';
  } else if (verb === 'open' && seen.tag === 'dialog') {
    await ownWay(s, hit, 'show', said);
  } else if (verb === 'close' && seen.tag === 'dialog' && !(await closeButton(s, hit))) {
    await ownWay(s, hit, 'close', said);
  } else if (verb === 'close') {
    const b = await closeButton(s, hit);
    if (!b)
      throw new PbError('E_NOT_FOUND', `${said}: no Close Button in it`, {
        possibleCause:
          'this may be because it closes another way (give its type a close verb in its definition, or click the button meant)',
      });
    recordEvent({ type: 'log', level: 'info', msg: `${said}: clicks the Close Button in it` });
    await press(b);
  } else if (verb === 'minimize' || verb === 'maximize') {
    if (state && (await seen.state(state, type).catch(() => false))) {
      recordEvent({ type: 'log', level: 'info', msg: `${said}: it is already ${state}` });
      return undefined;
    }
    const name = verb === 'minimize' ? 'Minimize' : 'Maximize';
    const b = await s.inside(hit, `the "${name}" Button`);
    if (!b)
      throw new PbError('E_NOT_FOUND', `${said}: no ${name} button in it`, {
        possibleCause: `this may be because it ${verb}s another way (give its type a ${verb} verb in its definition)`,
      });
    await press(b);
  } else {
    throw new PbError('E_INPUT', `${said}: it does not say how it is ${ends}`, {
      possibleCause: `this may be because it is neither a disclosure (details, aria-expanded) nor a dialog; give its type a ${verb} verb in its definition`,
    });
  }
  // The outcome: the word's state, waited for (a closed thing may be gone altogether).
  const ok = await lookUntil(k, async () => {
    const now = await s.seen(hit);
    if (state === 'not visible') {
      if (now && (await now.state('visible'))) return false;
      // The app's own window: closed when no window is left. A second one is a prompt (a save
      // dialog), which will not close on its own.
      if (!seen.top || verb !== 'close') return true;
      const windows = (await s.frame()).nodes.filter((w) => w.role === 'window' && w.level === 'visible');
      if (windows.length > 1)
        throw new PbError('E_ASSERT', `${said}: it did not become closed, but the window is still open`, {
          possibleCause: 'a prompt in the window may need an answer first (for example a save dialog)',
        });
      return windows.length === 0;
    }
    return !!now && (await now.state(state!, type));
  });
  // A thing closed is said so.
  const now = state === 'not visible' && verb === 'close' ? 'closed' : state;
  if (!ok)
    throw new PbError('E_ASSERT', `${said}: it did not become ${now}`, {
      possibleCause: `this may be because the app did not respond to the ${verb}, or its type ${verb}s another way (give the type a ${verb} verb)`,
    });
  recordEvent({ type: 'log', level: 'info', msg: `${said}: it is ${now}` });
  return undefined;
}

/** A dialog shown or closed its own way, where the surface has scripts in the page. */
async function ownWay(s: Surface, hit: unknown, how: 'show' | 'close', said: string): Promise<void> {
  if (!s.own)
    throw new PbError(
      'E_UNSUPPORTED',
      `${said}: it has no ${how === 'show' ? 'button' : 'Close Button'} in it to press, and only a script in the page could ${how} it, which a live session does not run`,
      {
        possibleCause: `this may be because a person ${how === 'show' ? 'opens it by something else on the page (click that)' : 'closes it another way (click the button that does, or press "Escape")'}; its type may also say how, by ${how === 'show' ? 'an open' : 'a close'} verb in its definition`,
      },
    );
  await s.own(hit, how);
}

/** An outcome verb does the element; a browser, a tab, an app or a window is the side's own. */
for (const w of OUTCOMES) defineDoer(w, outcome, (a) => a.kind === undefined || a.kind === 'element');
