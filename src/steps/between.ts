// What stands between two phrases of a line: a pause for the page to react, and the focus a person's next
// move would take away.
import type { Page } from '@playwright/test';
import { withHands } from '../driver/index.ts';
import { mayRun } from '../registry/index.ts';
import { currentSettings, reachOf } from '../settings/index.ts';
import { IsolatedWorld } from '../watch/index.ts';
import { movesOnPage, type StepAction, typesText } from './grammar.ts';

/**
 * The joiner between two phrases, in a test and on a live session: after a page interaction, the normal
 * joiner leaves a short pause for the page to react and may drop focus (by default after text
 * fields); the chained joiner (;) goes straight on and keeps focus. Both are settings.
 */
export async function betweenPhrases(
  a: StepAction,
  next: StepAction | undefined,
  page: Page | undefined,
): Promise<void> {
  if (!next || next.gesture || !page || !movesOnPage(a)) return;
  const st = currentSettings();
  const rule = next.chained ? st.focus.chained : st.focus.normal;
  // Dropping focus is a script of PlayBlocks' own in its isolated world: it needs the level isolated.
  if (rule === 'any' || (rule === 'text' && typesText(a))) {
    mayRun('dropping focus between phrases (the setting focus)', 'isolated', reachOf('steps'));
    await withHands(page, async (hands) => {
      const left = hands.left();
      if (!left) return dropFocus(page);
      // Another line had the hands since, and the focus is where that one put it: this one has it nowhere.
      left.focus = () => dropFocus(page).then(() => true);
      hands.none();
    });
  }
  const pause = next.chained ? st.chainedPause : st.phrasePause;
  if (pause > 0) await new Promise((r) => setTimeout(r, pause));
}

/** Each page's world for PlayBlocks' own scripts that act (dropping focus). */
const actWorlds = new WeakMap<Page, Promise<IsolatedWorld | undefined>>();

/** The page's focused element lets go of the focus, from PlayBlocks' isolated world. */
async function dropFocus(page: Page): Promise<void> {
  let w = actWorlds.get(page);
  if (!w) {
    w = (async () => {
      const world = new IsolatedWorld(page, { name: 'playblocks-act' });
      await world.start('');
      return world;
    })().catch(() => undefined);
    actWorlds.set(page, w);
  }
  const world = await w;
  const top = world?.top();
  if (world && top) await world.evaluate(top, 'document.activeElement?.blur?.()');
}
