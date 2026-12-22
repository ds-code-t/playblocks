// The built-in profiles a page switches on (`platformsOf` reads them off its frame), with the setting
// `builtInProfiles` in force, and the run log's line on them.
import type { Page } from '@playwright/test';
import { recordEvent } from '../records/index.ts';
import { currentSettings } from '../settings/index.ts';
import { type Platforms, platformsOf, type Snapshot } from '../snapshot/index.ts';

/** The built-in profiles on for a frame of a page, under the pins in force. */
export function profilesOn(snap: Snapshot): Platforms {
  return platformsOf(snap, currentSettings().builtInProfiles);
}

/** What was last said of each page. */
const said = new WeakMap<Page, string>();

/** Say in the run log which built-in profiles each frame of a page switched on and why, when they are others than before. */
export function sayProfiles(page: Page, snap: Snapshot): void {
  const { frames } = profilesOn(snap);
  const now = frames.map((f) => `${f.frame}: ${f.on.join(', ')}`).join(' | ');
  if ((said.get(page) ?? '') === now) return;
  said.set(page, now);
  const why = frames.map((f) => `${f.frame}: ${f.why.join('; ')}`).join(' | ');
  recordEvent({ type: 'log', level: 'info', msg: `built-in profiles: ${why || 'none'}` });
}
