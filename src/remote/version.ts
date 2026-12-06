// The versions a machine and an initiator compare on connect (Dan, 2026-12-06: "the server checks
// the PlayBlocks version on connect and refuses a mismatch").
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

let pb: string | undefined;

/** This PlayBlocks' version: the package's own (src/remote and dist/remote are two folders down). */
export function playblocksVersion(): string {
  if (process.env.PLAYBLOCKS_VERSION_OVERRIDE) return process.env.PLAYBLOCKS_VERSION_OVERRIDE;
  if (pb) return pb;
  try {
    pb = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')).version as string;
  } catch {
    pb = '0.0.0';
  }
  return pb;
}

/** The Playwright version installed beside PlayBlocks (undefined when there is none). */
export function playwrightVersion(): string | undefined {
  try {
    const req = createRequire(import.meta.url);
    return JSON.parse(readFileSync(req.resolve('playwright-core/package.json'), 'utf8')).version as string;
  } catch {
    return undefined;
  }
}

/**
 * Why two sides cannot work together, or undefined when they can. PlayBlocks must match exactly
 * (the lowest layer's commands change between versions); Playwright must share major and minor
 * (its own rule for a remote browser server).
 */
export function versionMismatch(
  here: { playblocks: string; playwright?: string; name: string },
  there: { playblocks?: string; playwright?: string; name?: string },
): string | undefined {
  if (!there.playblocks)
    return `${there.name ?? 'the initiator'} did not say its PlayBlocks version; it is older than the machine server (PlayBlocks ${here.playblocks} on ${here.name})`;
  if (there.playblocks !== here.playblocks)
    return `PlayBlocks ${here.playblocks} runs on ${here.name}, but ${there.name ?? 'the initiator'} has ${there.playblocks}. Install the same version on both: on the machine, npx playblocks machine install --version ${there.playblocks} (or update the project to ${here.playblocks})`;
  const mm = (v?: string) => v?.split('.').slice(0, 2).join('.');
  if (here.playwright && there.playwright && mm(here.playwright) !== mm(there.playwright))
    return `Playwright ${here.playwright} runs on ${here.name}, but ${there.name ?? 'the initiator'} has ${there.playwright}; a remote browser needs the same major and minor version`;
  return undefined;
}
