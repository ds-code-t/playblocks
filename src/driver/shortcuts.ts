// Keys by system. "Control" is the real Control key
// on every system. A key block has a slot for each system and presses the one for the system it
// runs on; the built-in shortcuts (Select all, Copy, Paste …) are made from that block, so opening
// one shows exactly which keys it presses, and a project makes its own the same way.

export type System = 'mac' | 'windows' | 'linux';
export const SYSTEMS: readonly System[] = ['mac', 'windows', 'linux'];

/** The keys for each system; `otherwise` covers the systems not named. */
export type KeysBySystem = Partial<Record<System | 'otherwise', string>>;

/** The system the keys are pressed on: the machine where the browser or the app runs (here). */
export function currentSystem(platform: string = process.platform): System {
  return platform === 'darwin' ? 'mac' : platform === 'win32' ? 'windows' : 'linux';
}

/** The keys for one system from a key block; undefined when it has none for that system. */
export function keysFor(block: KeysBySystem, system: System = currentSystem()): string | undefined {
  return block[system] ?? block.otherwise;
}

export interface Shortcut {
  name: string;
  keys: KeysBySystem;
  builtIn: boolean;
}

const ctrl = (k: string): KeysBySystem => ({ mac: `Meta+${k}`, otherwise: `Control+${k}` });

const BUILT_IN: [string, KeysBySystem][] = [
  ['Select all', ctrl('A')],
  ['Copy', ctrl('C')],
  ['Cut', ctrl('X')],
  ['Paste', ctrl('V')],
  ['Undo', ctrl('Z')],
  ['Redo', { mac: 'Meta+Shift+Z', windows: 'Control+Y', linux: 'Control+Shift+Z' }],
  ['Save', ctrl('S')],
  ['Find', ctrl('F')],
  ['Reload', ctrl('R')],
  ['New tab', ctrl('T')],
  ['Close tab', ctrl('W')],
  ['Next tab', { otherwise: 'Control+Tab' }],
  ['Previous tab', { otherwise: 'Control+Shift+Tab' }],
];

const table = new Map<string, Shortcut>();
for (const [name, keys] of BUILT_IN) table.set(name.toLowerCase(), { name, keys, builtIn: true });

/** A shortcut of the project's own, made like the built-in ones: one key block. */
export function defineShortcut(name: string, keys: KeysBySystem): void {
  table.set(name.trim().toLowerCase(), { name: name.trim(), keys, builtIn: false });
}

/** Every shortcut, built-in first. */
export function shortcutList(): Shortcut[] {
  return [...table.values()].sort((a, b) => Number(b.builtIn) - Number(a.builtIn));
}

/** Shortcut names from the profiles in force: above the project's and the built-ins. */
const fromProfiles = new Map<string, Shortcut>();

/** Shortcut names the profiles switch off ("off"): not there, built-in or not. */
const offInProfiles = new Set<string>();

/** Put the profiles' shortcut names in force, replacing the set before; "off" switches one off. */
export function setProfileShortcuts(map: Record<string, KeysBySystem | 'off'>): void {
  fromProfiles.clear();
  offInProfiles.clear();
  for (const [name, keys] of Object.entries(map))
    if (keys === 'off') offInProfiles.add(name.trim().toLowerCase());
    else fromProfiles.set(name.trim().toLowerCase(), { name: name.trim(), keys, builtIn: false });
}

/** A shortcut by its name (any case), or undefined. */
export function shortcut(name: string): Shortcut | undefined {
  const k = name.trim().toLowerCase();
  if (offInProfiles.has(k)) return undefined;
  return fromProfiles.get(k) ?? table.get(k);
}

/**
 * The keys to press for what a step says: a shortcut's name becomes its keys for this system;
 * anything else is a key expression and stays as it is. Undefined: nothing to press here.
 */
export function resolveKeys(
  value: string,
  bySystem?: KeysBySystem,
  system: System = currentSystem(),
): string | undefined {
  const picked = bySystem ? keysFor(bySystem, system) : value;
  if (picked === undefined) return undefined;
  const sc = shortcut(picked);
  return sc ? keysFor(sc.keys, system) : picked;
}
