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
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { stepCalls } from '../spec-steps/index.ts';
import {
  blockCall,
  cleaningUp,
  endScope,
  getWorkerScope,
  letGo,
  readBlockFile,
  runInScope,
  Scope,
  sourceOf,
  useMasterScope,
  writeBlockFile,
} from '../data/index.ts';
import { importFile, PbError } from '../registry/index.ts';
import { namedLevels, profileFile, spelledProfile } from './profilefolder.ts';

/** The root profile's settings block: the project's default profile. */
export const MASTER_FILE = 'profiles/default/profile.ts';
/** The name the master block's scope carries (and the source a setting from its body shows). */
export const MASTER_NAME = 'master block';
/** The same for the launch block, where the body of a profile the launch switches on runs. */
export const LAUNCH_NAME = 'launch block';
/** Whether a scope is one of the two every test runs inside. */
export const aboveTests = (s: Scope): boolean => s.name === MASTER_NAME || s.name === LAUNCH_NAME;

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

const above = new WeakMap<object, { master: Scope; launch: Scope }>();

/** The named profile the launch switches on, as the settings' layers have it (`launchProfile`). */
let launched: () => string | undefined = () => undefined;
export function useLaunchProfile(fn: typeof launched): void {
  launched = fn;
}

/**
 * Each test's master block and launch block scopes: the parents of the test's own, under the worker's.
 * What a body sets there (settings, hooks, saved values) every step of the test inherits, as from any
 * parent, and what the launch block's sets stands over the master block's.
 */
useMasterScope((info) => {
  let s = above.get(info);
  if (!s) {
    // What their bodies save stays there, for the test alone.
    const master = new Scope('step', MASTER_NAME, getWorkerScope(), undefined, true);
    s = { master, launch: new Scope('step', LAUNCH_NAME, master, undefined, true) };
    above.set(info, s);
    wantBodies(s);
  }
  return s.launch;
});

/** The bodies every test runs inside: the root profile's and that of the named one it switches on, then the launch's. */
function wantBodies({ master, launch }: { master: Scope; launch: Scope }): void {
  wanting.set(master, async (root) => {
    const { profile } = readMaster(root).header;
    if (typeof profile === 'string') await runLevels(master, profile, root);
    await runBody(master, ROOT_LEVEL, { file: masterPath(root), rel: MASTER_FILE }, root);
  });
  wanting.set(launch, async (root) => {
    const name = launched();
    if (name) await runLevels(launch, name, root);
  });
}

/**
 * The two blocks around a test as it starts, as they were made: the lines of a `beforeAll` have run in those of
 * the first test, by the bodies of both, and each test runs them for itself.
 */
export function blocksAnew(info: object): Scope[] {
  const s = above.get(info);
  if (!s) return [];
  for (const block of [s.master, s.launch]) {
    bodies.delete(block);
    failed.delete(block);
    for (const name of block.map.names()) letGo(block.map, name);
  }
  wantBodies(s);
  return [s.master, s.launch];
}

const osName = () =>
  process.platform === 'win32' ? 'windows' : process.platform === 'darwin' ? 'mac' : 'linux';

// ---------- the bodies of the profiles ----------

/** The level the root profile's own body is of, among those of the named profiles. */
export const ROOT_LEVEL = 'default';

/**
 * A body runs in a block of its own, inside the one its profile is in force for: what it sets, its whenever
 * lines and the profiles it switches on are that block's, so they are in force where the profile is, and go
 * with it. What it saves is saved where it stands.
 */
const bodyOf = new WeakMap<Scope, { block: Scope; level: string }>();
/** The bodies that have run, or run now, in each block: by the level of the profile each is of. */
const bodies = new WeakMap<Scope, Map<string, Scope>>();
/** What a block is to run before its next line: the bodies of the profile it switched on last. */
const wanting = new WeakMap<Scope, (root: string) => Promise<void>>();
/** The named profile a block switched on last. */
const latest = new WeakMap<Scope, string>();
/** A block's bodies while they run, one after the other: a line beside them waits for them. */
const running = new WeakMap<Scope, Promise<void>>();
/** Why a block's bodies did not run to their end. */
const failed = new WeakMap<Scope, unknown>();

/** The block and the level of the profile a scope is the body of; undefined for any other. */
export const bodyAt = (scope: Scope): { block: Scope; level: string } | undefined => bodyOf.get(scope);

/** Whether a scope is the body that its block has now of its level: not where the block has switched to another profile. */
export function bodyStands(scope: Scope): boolean {
  const at = bodyOf.get(scope);
  return !!at && bodies.get(at.block)?.get(at.level) === scope;
}

/** The block that what a scope sets is said to be set in: for a profile's body the one the profile is in force for. */
export function blockSaid(scope: Scope): Scope {
  const at = bodyOf.get(scope);
  return at ? blockSaid(at.block) : scope;
}

/** Run the body of a profile's file, its second argument; a file with none runs nothing. */
async function runBody(
  block: Scope,
  level: string,
  { file, rel }: { file: string; rel: string },
  root: string,
): Promise<void> {
  const mine = bodies.get(block) ?? new Map<string, Scope>();
  const scope = new Scope('step', `profile ${level}`, block, block.map, false);
  bodyOf.set(scope, { block, level });
  bodies.set(block, mine.set(level, scope));
  const b = readBlockFile(file, 'profile', rel);
  if (!b || b.args < 2) return;
  const made = (await importFile(file)) as ProfileBlock | undefined;
  // What is written there is not what the run was given: a body left out would leave out its guards.
  if (!made?.[PROFILE_BLOCK])
    throw new PbError('E_CONFIG', `${rel} has a body, and no profile came of running the file`, {
      possibleCause:
        "this may be because `profile` there is not PlayBlocks' own (import { profile } from 'playblocks')",
    });
  const { body } = made;
  if (!body) return;
  try {
    await runInScope(scope, async () => void (await body({ system: { os: osName() } })));
    // One it switched on at its end is part of it.
    await runProfileBodies(scope, root);
  } finally {
    endScope(scope);
  }
}

/** A flow is in its caller's blocks for its settings, unless it runs with its own. */
export const blockAround = (scope: Scope): Scope | undefined => scope.settingsParent ?? scope.parent;

/** The blocks a scope takes its settings from, itself first. */
function blocksOf(scope: Scope): Scope[] {
  const out: Scope[] = [];
  for (let s: Scope | undefined = scope; s; s = blockAround(s)) out.push(s);
  return out;
}

/** Whether the body of a level has run in a block, or in the body of a profile there. */
const hasRun = (block: Scope, level: string): boolean =>
  [...(bodies.get(block) ?? [])].some(([of, scope]) => of === level || hasRun(scope, level));

/** The body of each level of a named profile in turn (Pega, then Pega/Claims), but for one that is in force here already. */
async function runLevels(block: Scope, name: string, root: string): Promise<void> {
  for (const level of namedLevels(root, name)) {
    // The block has switched to another one meanwhile.
    if ((latest.get(block) ?? name) !== name) return;
    if (blocksOf(block).some((s) => hasRun(s, level))) continue;
    await runBody(block, level, profileFile(root, level), root);
  }
}

/**
 * A block switched a named profile on: its body (and each level's above it) runs before its next step. The
 * name takes the place of the one before it, whose body goes with it.
 */
export function wantProfileBody(block: Scope, name: string, root = process.cwd()): void {
  const levels = namedLevels(root, name);
  const had = latest.get(block);
  if (had !== undefined && namedLevels(root, had).join() === levels.join()) return;
  for (const level of [...(bodies.get(block)?.keys() ?? [])])
    if (!levels.includes(level)) bodies.get(block)!.delete(level);
  latest.set(block, name);
  failed.delete(block);
  wanting.set(block, (at) => runLevels(block, name, at));
}

/** Begin what a block is to run, once what it runs already has ended. */
function begin(block: Scope, run: (root: string) => Promise<void>, root: string): void {
  wanting.delete(block);
  const before = running.get(block);
  const now = (async () => {
    // A body that failed is told to the lines that waited for it.
    if (before) await before.catch(() => undefined);
    await run(root);
  })();
  running.set(block, now);
  const over = (): void => {
    if (running.get(block) === now) running.delete(block);
  };
  now.then(over, (e: unknown) => {
    // Not of a profile the block has switched away from.
    if (running.get(block) === now) failed.set(block, e);
    over();
  });
}

/** Whether a body around here is still to run, runs now, or failed. */
export const bodiesWait = (scope: Scope): boolean =>
  blocksOf(scope).some((s) => wanting.has(s) || running.has(s) || failed.has(s));

/**
 * The bodies of the profiles switched on around here and not run yet, outermost block first: where a
 * profile's settings are in force, so are its standalone whenever lines. The blocks are the ones the
 * settings come from, so a flow has the bodies of the blocks it is called in. Where one failed its guards
 * are not there, so nothing runs in its block but what cleans up, and each line says why.
 */
export async function runProfileBodies(scope: Scope, root = process.cwd()): Promise<void> {
  const around = blocksOf(scope);
  // A line of a body does not wait for the body it is in.
  const mine = new Set(around.map((s) => bodyOf.get(s)?.block));
  for (const s of around.reverse()) {
    if (mine.has(s)) continue;
    // A body may switch another profile on, and so may what stands beside it: till none is wanted.
    for (;;) {
      const wants = wanting.get(s);
      if (wants) begin(s, wants, root);
      const now = running.get(s);
      if (!now) break;
      await now.catch(() => undefined);
    }
    if (failed.has(s) && !cleaningUp()) throw failed.get(s);
  }
}

/**
 * Add a whenever line to a profile's body (the root profile, default, unless named): a standalone
 * whenever line there reaches wherever the profile is in force. A file with no body gains one; the
 * rest of the file is kept as it is, and a line it has already is not added again.
 */
export function addWheneverLine(root: string, profile: string, line: string): string {
  const { file, rel } = profileFile(root, spelledProfile(root, profile));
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
  const { file, rel } = profileFile(root, spelledProfile(root, profile));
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
  const { file, rel } = profileFile(root, spelledProfile(root, profile));
  if (!readBlockFile(file, 'profile', rel)) return [];
  return bodyLines(readFileSync(file, 'utf8'), rel).flatMap(({ sentence }) => {
    const row = read(sentence);
    return row ? [row] : [];
  });
}
