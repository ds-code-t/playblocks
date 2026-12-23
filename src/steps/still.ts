// Auto-scroll off (the setting `autoScroll`), in a test and on a live session: a phrase that works a thing,
// or moves the mouse to it, scrolls nowhere on its own, and fails where the thing is out of view.
import { PbError } from '../registry/index.ts';
import { currentSettings } from '../settings/index.ts';
import type { SNode, Snapshot } from '../snapshot/index.ts';
import { carriesTag } from './core.ts';
import { said, type StepAction } from './grammar.ts';
import { inWindow } from './seen.ts';

/** Does a word work the thing it acts on (the tag `operates`), which an inert one refuses? */
export const operates = (w: string): boolean => carriesTag('verb', w, 'operates');

/** Whether a phrase scrolls nowhere on its own here. */
export const staysStill = (a: StepAction): boolean =>
  currentSettings().autoScroll === false && (operates(a.word) || carriesTag('verb', a.word, 'mouse'));

/** What such a phrase may do by itself to bring a thing into view. */
export const withoutScroll = () => ({ ...currentSettings().reveal, scroll: false });

/** The things a phrase that stays still is on, where one is out of view: the phrase fails, before any is worked. */
export function refuseOutOfView(a: StepAction, things: SNode[], { last }: { last?: Snapshot }): void {
  if (!last || things.every((n) => inWindow(last, n))) return;
  throw new PbError('E_STATE', `${said(a)}: it is out of view, and auto-scroll is off`, {
    possibleCause:
      'this may be because the page must be scrolled to it first (scroll to it), or auto-scroll is meant to be on',
  });
}
