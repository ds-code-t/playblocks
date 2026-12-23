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
import { AsyncLocalStorage } from 'node:async_hooks';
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
  }
  return s.launch;
});

const osName = () =>
  process.platform === 'win32' ? 'windows' : process.platform === 'darwin' ? 'mac' : 'linux';

/** How a body is run in a scope: the step library keeps the lines waiting there and the body's own apart. */
let bodyRunner: (scope: Scope, body: () => Promise<void>) => Promise<void> = (_, body) => body();
export function useBodyRunner(run: typeof bodyRunner): void {
  bodyRunner = run;
}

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
  if (body)
    await bodyRunner(scope, () =>
      runInScope(scope, async () => void (await body({ system: { os: osName() } }))),
    );
}

/**
 * The bodies every test runs inside, before its steps: the root profile's in the test's master block, with
 * the one of the named profile it switches on, then, in the launch block, the one of the named profile the
 * launch switches on (`launched`).
 */
export async function runMasterBody(info: object, launched?: string, root = process.cwd()): Promise<void> {
  getTestScope(info as never);
  const blocks = above.get(info);
  if (!blocks) return;
  await runBody(blocks.master, masterPath(root), MASTER_FILE);
  const { profile } = readMaster(root).header;
  if (typeof profile === 'string') await runLevels(blocks.master, profile, root);
  if (launched) wantProfileBody(blocks.launch, launched);
  await runProfileBodies(blocks.launch, root);
}

// ---------- a named profile's body ----------

/** The named profile each block switched on whose body has not run yet. */
const wanting = new WeakMap<Scope, string>();
/** The levels of a named profile whose bodies a block has run. */
const ran = new WeakMap<Scope, Set<string>>();
/** A block's bodies while they run: a line beside them waits for them. */
const running = new WeakMap<Scope, Promise<void>>();
/** The blocks whose bodies the lines here are of: they do not wait for themselves. */
const inBody = new AsyncLocalStorage<Scope[]>();

/** A block switched a named profile on: its body (and each level's above it) runs before its next step. */
export function wantProfileBody(scope: Scope, name: string): void {
  wanting.set(scope, name);
}

/** A flow is in its caller's blocks for its settings, unless it runs with its own. */
export const blockAround = (scope: Scope): Scope | undefined => scope.settingsParent ?? scope.parent;

/** The blocks a scope takes its settings from, itself first. */
function blocksOf(scope: Scope): Scope[] {
  const out: Scope[] = [];
  for (let s: Scope | undefined = scope; s; s = blockAround(s)) out.push(s);
  return out;
}

/** The body of each level of a named profile in turn (Pega, then Pega/Claims), but for one that is in force here already. */
async function runLevels(scope: Scope, name: string, root: string): Promise<void> {
  const levels = namedLevels(root, name);
  // What the block switched on before and does not now counts no more, as with its settings.
  ran.set(scope, new Set([...(ran.get(scope) ?? [])].filter((n) => levels.includes(n))));
  for (const level of levels) {
    if (blocksOf(scope).some((s) => ran.get(s)?.has(level))) continue;
    ran.get(scope)!.add(level);
    const { file, rel } = profileFile(root, level);
    await runBody(scope, file, rel);
  }
}

/**
 * The bodies of the named profiles switched on around here and not run yet, outermost block first: where
 * a profile's settings are in force, so are its standalone whenever lines. The blocks are the ones the
 * settings come from, so a flow has the bodies of the blocks it is called in.
 */
export async function runProfileBodies(scope: Scope, root = process.cwd()): Promise<void> {
  const mine = inBody.getStore() ?? [];
  for (const s of blocksOf(scope).reverse()) {
    if (mine.includes(s)) continue;
    const name = wanting.get(s);
    if (name !== undefined) {
      wanting.delete(s);
      const run = inBody.run([...mine, s], () => runLevels(s, name, root));
      running.set(
        s,
        run.finally(() => running.delete(s)),
      );
    }
    await running.get(s);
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
