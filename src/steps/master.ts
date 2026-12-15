// The master block is the root profile: the project's default profile, in force everywhere, saved in
// `profiles/default/profile.ts`. Its header holds the settings as plain values (and how the profile
// is made: includes, winners …); its body, a second argument, runs at the start of every test, inside
// the master block, for what depends on something (a value on Windows only is an ordinary condition
// reading the system). Every test and flow runs as if nested inside it, so its settings, hooks and
// triggers cascade like any parent block's.
//
//   import { profile } from 'playblocks';
//   export default profile({ dialogWait: 3000 }, async ({ system }) => {
//     if (system.os === 'windows') profile({ dialogWait: 5000 });
//   });
import { statSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  getTestScope,
  getWorkerScope,
  readBlockFile,
  runInScope,
  type Scope,
  sourceOf,
  useMasterScope,
  writeBlockFile,
} from '../data/index.ts';

/** The root profile's settings block: the project's default profile. */
export const MASTER_FILE = 'profiles/default/profile.ts';
/** The name the master block's scope carries (and the source a setting from its body shows). */
export const MASTER_NAME = 'master block';

/** What the root profile's body is given: the system it runs on. */
export interface ProfileBodyInput {
  system: { os: 'windows' | 'mac' | 'linux' };
}

const PROFILE_BLOCK = Symbol.for('playblocks.profile');

/** A profile as its file exports it: its header and, for the root profile, a body. */
export interface ProfileBlock {
  readonly header: Record<string, unknown>;
  readonly body?: (input: ProfileBodyInput) => unknown;
  readonly [PROFILE_BLOCK]: true;
}

/** A profile's file form: `export default profile({ ... }, body?)`. */
export function profileBlock(
  header: Record<string, unknown>,
  body?: (input: ProfileBodyInput) => unknown,
): ProfileBlock {
  return { header, ...(body ? { body } : {}), [PROFILE_BLOCK]: true } as ProfileBlock;
}

export function masterPath(root: string): string {
  return join(root, MASTER_FILE);
}

/** The root profile's header (its settings and how it is made) and whether it has a body; {} without the file. */
export function readMaster(root: string): { header: Record<string, unknown>; body: boolean; file?: string } {
  const file = masterPath(root);
  const b = readBlockFile(file, 'profile', MASTER_FILE);
  if (!b) return { header: {}, body: false };
  return { header: b.header, body: b.args > 1, file };
}

export { sourceOf };

const INTRO = `// The master block, the root profile: PlayBlocks' settings for the whole project. Every test and
// flow runs as if nested inside it. The header holds the settings as plain values; the Workbench
// shows this file as the block around everything. A body, as a second argument, runs at the start
// of every test: async ({ system }) => { if (system.os === 'windows') profile({ phrasePause: 100 }); }
`;

/** Write the root profile's header, keeping the rest of the file (its body and comments) as it is. */
export function writeMasterHeader(root: string, header: Record<string, unknown>): string {
  writeBlockFile(masterPath(root), 'profile', header, INTRO, MASTER_FILE);
  return MASTER_FILE;
}

// ---------- at run time: the master block around every test ----------

const masterScopes = new WeakMap<object, Scope>();

/**
 * Each test's master block scope: a parent of the test's own, under the worker's. What the body
 * sets there (settings, hooks, saved values) every step of the test inherits, as from any parent.
 */
useMasterScope((info) => {
  let s = masterScopes.get(info);
  if (!s) {
    s = getWorkerScope().child('step', MASTER_NAME);
    masterScopes.set(info, s);
  }
  return s;
});

let bodyCache: { file: string; mtime: number; block?: ProfileBlock } | undefined;

/** The root profile's body, run inside the test's master block scope (before the test's steps). */
export async function runMasterBody(info: object, root = process.cwd()): Promise<void> {
  const m = readMaster(root);
  if (!m.body || !m.file) return;
  const mtime = statSync(m.file).mtimeMs;
  if (bodyCache?.file !== m.file || bodyCache.mtime !== mtime) {
    const mod = (await import(`${pathToFileURL(m.file).href}?v=${mtime}`)) as { default?: ProfileBlock };
    bodyCache = { file: m.file, mtime, block: mod.default };
  }
  const body = bodyCache.block?.body;
  if (!body) return;
  getTestScope(info as never);
  const scope = masterScopes.get(info);
  if (!scope) return;
  const os = process.platform === 'win32' ? 'windows' : process.platform === 'darwin' ? 'mac' : 'linux';
  await runInScope(scope, () => body({ system: { os } }));
}
