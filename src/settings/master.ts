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
import { readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { stepCalls } from '../spec-steps/index.ts';
import {
  blockCall,
  getTestScope,
  getWorkerScope,
  readBlockFile,
  runInScope,
  Scope,
  sourceOf,
  useMasterScope,
  writeBlockFile,
} from '../data/index.ts';
import { importFile, PbError } from '../registry/index.ts';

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

/** The root profile's header (its settings and how it is made); {} without the file. */
export function readMaster(root: string): { header: Record<string, unknown> } {
  return { header: readBlockFile(masterPath(root), 'profile', MASTER_FILE)?.header ?? {} };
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
    // What its body saves stays here, for the test alone.
    s = new Scope('step', MASTER_NAME, getWorkerScope(), undefined, true);
    masterScopes.set(info, s);
  }
  return s;
});

const osName = () =>
  process.platform === 'win32' ? 'windows' : process.platform === 'darwin' ? 'mac' : 'linux';

/** Run the body of a profile's file, its second argument, in a scope; a file with none runs nothing. */
async function runBody(scope: Scope, file: string, rel: string): Promise<void> {
  const b = readBlockFile(file, 'profile', rel);
  if (!b || b.args < 2) return;
  const block = (await importFile(file, statSync(file).mtimeMs)) as ProfileBlock | undefined;
  // What is written there is not what the run was given: a body left out would leave out its guards.
  if (!block?.[PROFILE_BLOCK])
    throw new PbError('E_CONFIG', `${rel} has a body, and no profile came of running the file`, {
      possibleCause:
        "this may be because `profile` there is not PlayBlocks' own (import { profile } from 'playblocks')",
    });
  const { body } = block;
  if (body) await runInScope(scope, () => body({ system: { os: osName() } }));
}

/** The root profile's body, run inside the test's master block scope (before the test's steps). */
export async function runMasterBody(info: object, root = process.cwd()): Promise<void> {
  const { header } = readMaster(root);
  getTestScope(info as never);
  const scope = masterScopes.get(info);
  if (!scope) return;
  await runBody(scope, masterPath(root), MASTER_FILE);
  // The named profile the root profile switches on: its body runs in the master block too.
  if (typeof header.profile === 'string' && header.profile) {
    wantProfileBody(scope, header.profile);
    await runProfileBodies(scope, root);
  }
}

// ---------- a named profile's body ----------

/** The named profile each block switched on whose body has not run yet. */
const wanting = new WeakMap<Scope, string>();

/** A block switched a named profile on: its body (and each level's above it) runs before its next step. */
export function wantProfileBody(scope: Scope, name: string): void {
  wanting.set(scope, name);
}

/**
 * The bodies of the named profiles switched on around here and not run yet, outermost block first,
 * each level of a nested profile in turn (Pega, then Pega/Claims): where a profile is in force, its
 * standalone whenever lines reach.
 */
export async function runProfileBodies(scope: Scope, root = process.cwd()): Promise<void> {
  const due: [Scope, string][] = [];
  for (let s: Scope | undefined = scope; s; s = s.parent) {
    const n = wanting.get(s);
    if (n === undefined) continue;
    wanting.delete(s);
    due.unshift([s, n]);
  }
  for (const [s, n] of due) {
    const parts = n.split('/').filter(Boolean);
    for (let i = 1; i <= parts.length; i++) {
      const level = parts.slice(0, i).join('/');
      if (level.toLowerCase() === 'default') continue;
      await runBody(
        s,
        join(root, 'profiles', ...parts.slice(0, i), 'profile.ts'),
        `profiles/${level}/profile.ts`,
      );
    }
  }
}

/**
 * Add a whenever line to a profile's body (the root profile, default, unless named): a standalone
 * whenever line there reaches wherever the profile is in force. A file with no body gains one; the
 * rest of the file is kept as it is, and a line it has already is not added again.
 */
export function addWheneverLine(root: string, profile: string, line: string): string {
  const rel = `profiles/${profile}/profile.ts`;
  const file = join(root, 'profiles', ...profile.split('/'), 'profile.ts');
  if (!readBlockFile(file, 'profile', rel)) writeBlockFile(file, 'profile', {}, '', rel);
  const text = readFileSync(file, 'utf8');
  if (bodyLines(text, rel).some((l) => l.sentence === line)) return rel;
  const { args } = blockCall(text, rel, 'profile');
  const call = `await pb(${JSON.stringify(line)});`;
  const body = args[1] as { body?: { end?: number | null } } | undefined;
  let next: string;
  if (body?.body?.end != null) {
    // Before the body's closing brace.
    const at = body.body.end - 1;
    next = `${text.slice(0, at).replace(/\s*$/, '')}\n  ${call}\n${text.slice(at)}`;
  } else {
    const head = args[0] as { end?: number | null } | undefined;
    const at = head?.end ?? text.indexOf('profile(') + 'profile('.length;
    next = `${text.slice(0, at)}, async () => {\n  ${call}\n}${text.slice(at)}`;
  }
  // The body calls pb: the import names it.
  const imp = /import\s*\{([^}]*)\}\s*from\s*'playblocks';/.exec(next);
  const names = (imp?.[1] ?? '')
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean);
  if (!names.includes('pb')) {
    const list = `import { ${[...names, 'pb'].sort().join(', ')} } from 'playblocks';`;
    next = imp ? next.replace(imp[0], list) : `${list}\n${next}`;
  }
  writeFileSync(file, next);
  return rel;
}

/** The steps of a profile's body, each with where its call stands in the file. */
function bodyLines(text: string, shown: string): { sentence: string; start: number; end: number }[] {
  const body = blockCall(text, shown, 'profile').args[1] as
    | { start?: number | null; end?: number | null }
    | undefined;
  if (body?.start == null || body.end == null) return [];
  const { start } = body;
  return stepCalls(text.slice(start, body.end)).flatMap((c) =>
    c.how === 'step' && c.sentence !== undefined
      ? [{ sentence: c.sentence, start: start + c.start, end: start + c.end }]
      : [],
  );
}

/** Take a whenever line out of a profile's body, with the line of the file it stands on; undefined when it holds none. */
export function removeWheneverLine(root: string, profile: string, line: string): string | undefined {
  const rel = `profiles/${profile}/profile.ts`;
  const file = join(root, 'profiles', ...profile.split('/'), 'profile.ts');
  if (!readBlockFile(file, 'profile', rel)) return undefined;
  const text = readFileSync(file, 'utf8');
  const at = bodyLines(text, rel).find((l) => l.sentence === line);
  if (!at) return undefined;
  const from = text.lastIndexOf('\n', at.start) + 1;
  const past = at.end + (/^\s*;?[ \t]*/.exec(text.slice(at.end))?.[0].length ?? 0);
  // The whole line where the step is all there is on it.
  const alone =
    /^\s*(?:await\s+)?$/.test(text.slice(from, at.start)) && /^\r?(?:\n|$)/.test(text.slice(past));
  const next = alone
    ? text.slice(0, from) + text.slice(past).replace(/^\r?\n/, '')
    : text.slice(0, at.start).replace(/await\s+$/, '') + text.slice(past);
  writeFileSync(file, next);
  return rel;
}

/** The whenever lines a profile's body holds (its standalone rows), each as the grammar reads it. */
export function profileRows<T>(root: string, profile: string, read: (line: string) => T | undefined): T[] {
  const rel = `profiles/${profile}/profile.ts`;
  const file = join(root, 'profiles', ...profile.split('/'), 'profile.ts');
  if (!readBlockFile(file, 'profile', rel)) return [];
  return bodyLines(readFileSync(file, 'utf8'), rel).flatMap(({ sentence }) => {
    const row = read(sentence);
    return row ? [row] : [];
  });
}
