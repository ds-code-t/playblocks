// The settings in force and where each came from: PlayBlocks' defaults (the table's), the master
// block, the launch block, then each block's own profile. What a setting is, is its row (table.ts).
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import type { TestInfo } from '@playwright/test';
import { setCallNetwork } from '../calls/index.ts';
import { callProxy, chooseCertificate, playwrightProxy } from '../config/index.ts';
import {
  AsyncDefinitionNeeded,
  currentScope,
  getTestScope,
  hookNow,
  onHeapRelief,
  readBlockFile,
  runInScope,
  type Scope,
  useHeapValve,
} from '../data/index.ts';
import { PACKS, readInclude } from '../element-types/index.ts';
import { editDistance, PbError, type Reach } from '../registry/index.ts';
import {
  effectiveSignals,
  type LiveTarget,
  recordEvent,
  useKeepDeep,
  useLiveTarget,
} from '../records/index.ts';
import { maskValue, refreshReserved, registerSource, settling, useMaskShort } from '../template/index.ts';
import {
  aboveTests,
  blockAround,
  blockSaid,
  blocksAnew,
  bodiesWait,
  bodyAt,
  bodyStands,
  LAUNCH_NAME,
  MASTER_FILE,
  MASTER_NAME,
  masterPath,
  type ProfileBlock,
  type ProfileBodyInput,
  profileBlock,
  readMaster,
  ROOT_LEVEL,
  runProfileBodies,
  useLaunchProfile,
  wantProfileBody,
  writeMasterHeader,
} from './master.ts';
import { holdsReference } from './kinds.ts';
import { namedLevels, profileFile, spelledProfile } from './profilefolder.ts';
import {
  checkSettings,
  decidesWords,
  fillSettings,
  inForceAt,
  joinSettings,
  nobody,
  overlaps,
  pieceOf,
  piecesOf,
  refusal,
  type Settings,
  SETTINGS_DEFAULTS,
  type SettingsPatch,
  settingFrom,
  settingKeys,
  settingVariables,
  settingWords,
  sets,
  timelineOf,
  unreadOnSession,
  unsetSays,
  valueAt,
  workbenchDefaults,
} from './table.ts';
import { HOOK_MOMENTS, type HookItem, type Hooks, type HooksPatch, type Triggers } from './whenever.ts';

/** What lines changed on a block: the settings, and by the piece the line that set each. */
interface Lines {
  patch: SettingsPatch;
  from: Record<string, string>;
}
const NO_LINES: Lines = { patch: {}, from: {} };

/** What is set in one place, never written into: a change makes it anew. */
interface Own {
  /** All of it: its own settings, with what lines changed of them. */
  all: SettingsPatch;
  /** What it set itself, with nothing a line changed. */
  block: SettingsPatch;
  lines: Lines;
  /** What gave each piece of its own settings, where a reference did (`level.steps`: `{{shop.level}}`). */
  by: Record<string, string>;
}
/** What a block sets, and what the bodies of the profiles in force from there set, by the level each is of. */
interface Marks extends Own {
  bodies: ReadonlyMap<string, { scope: Scope; its: Marks }>;
}
const NO_MARKS: Marks = { all: {}, block: {}, lines: NO_LINES, by: {}, bodies: new Map() };
const marksOf = (block: SettingsPatch, lines: Lines, by: Record<string, string>): Own => ({
  all: Object.keys(lines.from).length ? joinSettings(block, lines.patch, false) : block,
  block,
  lines,
  by,
});

/** What each block sets now. */
const marks = new WeakMap<Scope, Marks>();
/** What the blocks around a line set as it began, with what it set there itself since. */
const heldBy = new WeakMap<Scope, Map<Scope, Marks | undefined>>();
/** How many times what a block sets has changed, for what is asked too often to look at every layer. */
let changes = 0;
/** What says, compared with what it said before, that no block has set anything since. */
export const settingsStamp = (): number => changes;

/** The blocks a scope is in, itself first, each with what it sets as seen from there: a line goes by what it holds. */
function* blocksFrom(scope: Scope | undefined): Generator<[Scope, Marks | undefined]> {
  let held: Map<Scope, Marks | undefined> | undefined;
  for (let s = scope; s; s = blockAround(s)) {
    yield [s, held ? held.get(s) : marks.get(s)];
    held ??= heldBy.get(s);
  }
}

/** What a line, a flow or a run in the background holds from its beginning: given its scope, it is told of it there. */
export interface Held {
  (line: Scope): void;
  /** The bodies of the profiles around it run first, and it holds what they set; undefined where none is to run. */
  bodies(): Promise<void> | undefined;
}
/** What is held by those that wait for the bodies around them. */
const waiting = new Set<Map<Scope, Marks | undefined>>();

/**
 * A line begins here: what it gives is told of the scope the line gets in this one. To its end, and in all it
 * runs or leaves running, the blocks around it say what they say now: of what is set there meanwhile, only
 * what is set from inside the line reaches it. So of two lines at once each acts as its own user and waits as
 * long as its own settings say. What a profile around it says in its body is there first (`bodies`).
 */
export function holdSettings(around: Scope = currentScope()): Held {
  const now = new Map(blocksFrom(around));
  return Object.assign((line: Scope) => void heldBy.set(line, now), {
    bodies() {
      if (!bodiesWait(around)) return undefined;
      waiting.add(now);
      return runProfileBodies(around).finally(() => waiting.delete(now));
    },
  });
}

/**
 * A flow begins: what the blocks it is called in say then holds to its end, as for one a line runs, so one the
 * test's own code leaves running goes on by it.
 */
export async function holdForFlow(scope: Scope): Promise<void> {
  const around = blockAround(scope);
  if (!around) return;
  const hold = holdSettings(around);
  await hold.bodies();
  hold(scope);
}

/** Change what a block sets, from a place inside it: as it is now, and as the lines around that place hold it. */
function change(block: Scope, own: (had: Own) => Own, from: Scope = currentScope()): void {
  setMarks(block, (had) => ({ ...had, ...own(had) }), from);
}

function setMarks(block: Scope, how: (had: Marks) => Marks, from: Scope = currentScope()): void {
  const had = marks.get(block);
  const now = how(had ?? NO_MARKS);
  marks.set(block, now);
  for (let s: Scope | undefined = from; s && s !== block; s = blockAround(s)) {
    const held = heldBy.get(s);
    if (!held?.has(block)) continue;
    const its = held.get(block);
    held.set(block, its === had ? now : how(its ?? NO_MARKS));
  }
  changes++;
  const body = bodyAt(block);
  if (body) bodySets(block, body, now, from);
}

/** What the body of a profile sets is set where the profile is in force, and for those that wait there for it. */
function bodySets(
  scope: Scope,
  { block, level }: { block: Scope; level: string },
  its: Marks,
  from: Scope,
): void {
  const told = (had: Marks): Marks => ({ ...had, bodies: new Map(had.bodies).set(level, { scope, its }) });
  if (bodyStands(scope)) setMarks(block, told, from);
  for (const held of waiting) {
    const had = held.get(block);
    const { profile } = had?.all ?? {};
    // It may hold another profile than the one switched on there since, or before.
    if (!held.has(block) || (profile && !namedLevels(process.cwd(), profile).includes(level))) continue;
    held.set(block, told(had ?? NO_MARKS));
  }
}

/** What a block sets, as seen from a place inside it. */
function seenOn(block: Scope, from: Scope = currentScope()): Marks | undefined {
  for (const [s, its] of blocksFrom(from)) if (s === block) return its;
  return marks.get(block);
}

/**
 * The launch block: it always sits between the
 * master block and every test and is never saved to any file. Each run fills it from outside:
 * PLAYBLOCKS_ variables (`PLAYBLOCKS_TIMELINE=dense`, `PLAYBLOCKS_DIALOG_WAIT=5000`; maps such as
 * hooks or focus as JSON), then, in the Workbench, the person's own choices (passed to the run as
 * PLAYBLOCKS_LAUNCH, the Workbench layer). Each layer overrides the one before: the master block,
 * then the environment, then the Workbench. A value set or pinned on a test or step beats them all.
 */
export const LAUNCH_ENV = 'PLAYBLOCKS_LAUNCH';

/** A variable, and a run's own choices, give a value from outside already: they hold no reference. */
export const FROM_OUTSIDE = {
  refused: 'it is given from outside the run already, so write the value itself',
};

/** The environment's layer: each setting's PLAYBLOCKS_ variable, with the variable it came from. */
export function envLayer(env: NodeJS.ProcessEnv = process.env): {
  patch: SettingsPatch;
  from: Record<string, string>;
} {
  const patch: Record<string, unknown> = {};
  const from: Record<string, string> = {};
  if (env === process.env) warnUnknownEnv(env);
  // A setting's own variable first, then one part of it at a time
  // (PLAYBLOCKS_LEVEL_SOFT_FAILURE=isolated).
  for (const v of settingVariables()) {
    const raw = env[v.name];
    if (raw === undefined || raw === '') continue;
    const [top, part] = v.key.split('.') as [string, string?];
    // A part joins the setting's own variable (PLAYBLOCKS_TIMELINE=dense with PLAYBLOCKS_TIMELINE_DIAGNOSIS=light).
    patch[top] = part
      ? (
          joinSettings(
            { [top]: patch[top] } as SettingsPatch,
            { [top]: { [part]: v.read(raw) } } as SettingsPatch,
            false,
          ) as Record<string, unknown>
        )[top]
      : v.read(raw);
    from[v.key] = v.name;
  }
  for (const [key, name] of Object.entries(from))
    try {
      const top = key.split('.')[0]!;
      checkSettings({ [top]: patch[top] }, name, FROM_OUTSIDE);
    } catch (e) {
      throw new PbError('E_CONFIG', `${name}: ${(e as Error).message}`, {
        possibleCause: `${name} may hold a value of the wrong kind`,
      });
    }
  return { patch: patch as SettingsPatch, from };
}

// PLAYBLOCKS_ variables that are not settings (the rest are checked for typos).
const OTHER_ENV = new Set(
  (
    'BASE_URL LAUNCH_ID BREAKPOINTS CALLS_DIR CDP_BASE CHANNEL DATA_ROOT DEMO_PORT DESKTOP_DIR DESKTOP_WAIT_MS ' +
    'FROZEN FROZEN_DIR HEADED IN_HOST LARGE_VALUE_BYTES LAUNCH LIBRARY LIVE_TOKEN LOCK_DIR MCP_TOOLS NESTED_RUN NO_DESKTOP OVERLAY UIA_CACHE ' +
    'OVERRIDE PUBLISH_TO PUBLISH_TOKEN PERSON_IDLE_MS PROJECT PYTHON RERUN_OF RESULTS_DIR ROWS RUN_DATA RUN_FOLDER RUN_KEY RUN_KIND RUN_STARTED RUN_TESTS SANDBOX SCOPE ' +
    'SCREENS SUITE SUITE_MAP SUITE_STEP SURFACE SYSTEM TAGS TRIGGER UIA_FIXTURE WATCH ' +
    'RUN_PREPARED INITIATOR MACHINE QUIET_SUMMARY HEALTH_VERBOSE ENV ' +
    // Remote machines.
    'INITIATOR_NAME INITIATOR_FACTS MACHINE_LOCAL MACHINE_NAME MACHINE_PORT MACHINE_DIR MACHINES_STATE KNOWN_MACHINES RUN_ID RUN_MAP RUN_MAP_KEY RUN_MAP_FP RUN_MAP_RUN RELAY_KEY GITHUB_TOKEN VERSION_OVERRIDE'
  )
    .split(' ')
    .map((n) => `PLAYBLOCKS_${n}`),
);
const warnedEnv = new Set<string>();

/** The variables that are no setting, for the check that each one the program reads is known. */
export const otherVariables = (): string[] => [...OTHER_ENV];

/**
 * PLAYBLOCKS_ variables PlayBlocks does not know: a typo would otherwise be ignored without
 * a word. Each comes back with the closest known name, when one is close.
 */
export function unknownEnv(env: NodeJS.ProcessEnv = process.env): { name: string; didYouMean?: string }[] {
  const known = [...settingVariables().map((v) => v.name), ...OTHER_ENV];
  const out: { name: string; didYouMean?: string }[] = [];
  for (const name of Object.keys(env)) {
    if (!name.startsWith('PLAYBLOCKS_') || known.includes(name)) continue;
    if (/^PLAYBLOCKS_(SECRET|TEST)_/.test(name)) continue;
    const best = known.map((k) => ({ k, d: editDistance(name, k) })).sort((a, b) => a.d - b.d)[0];
    out.push({ name, ...(best && best.d <= 3 ? { didYouMean: best.k } : {}) });
  }
  return out;
}

/** Warn once per process about each unknown PLAYBLOCKS_ variable. */
function warnUnknownEnv(env: NodeJS.ProcessEnv = process.env): void {
  for (const u of unknownEnv(env)) {
    if (warnedEnv.has(u.name)) continue;
    warnedEnv.add(u.name);
    process.emitWarning(
      `${u.name} is not a PlayBlocks setting or variable, so it is ignored${u.didYouMean ? `; did you mean ${u.didYouMean}?` : ''}`,
      { code: 'PLAYBLOCKS_UNKNOWN_ENV' },
    );
  }
}

/** The Workbench's layer: the person's own choices for a Workbench run (PLAYBLOCKS_LAUNCH, JSON). */
function workbenchLayer(env: NodeJS.ProcessEnv = process.env): SettingsPatch {
  const raw = env[LAUNCH_ENV];
  // What the table's rows say of a Workbench run (the reporter counts its tests before the workers
  // start). They are defaults: your own choice (the timeline switch in the Run menu) wins.
  const base: SettingsPatch =
    env.PLAYBLOCKS_RUN_KIND === 'workbench'
      ? workbenchDefaults({
          tests: Number(env.PLAYBLOCKS_RUN_TESTS) || 1,
          sandbox: !!env.PLAYBLOCKS_SANDBOX,
        })
      : {};
  if (!raw) return base;
  try {
    return { ...base, ...checkSettings(JSON.parse(raw), 'the Workbench (your own choices)', FROM_OUTSIDE) };
  } catch (e) {
    throw new PbError('E_CONFIG', `${LAUNCH_ENV}: ${(e as Error).message}`);
  }
}

/** The named profile the launch switches on: it is one, the Workbench's, else the environment's. */
export const launchProfile = (env?: NodeJS.ProcessEnv): string | undefined =>
  workbenchLayer(env).profile ?? envLayer(env).patch.profile;
useLaunchProfile(launchProfile);

/** Keys of a profile's map that say how a named profile is made, not settings. */
export const PROFILE_PARTS = ['includes', 'ordered', 'winners', 'under', 'attributes', 'learned'];

/** A run-wide setting is set only on the root profile and the launch block beneath it, by its row. */
function refuseRunWide(p: Record<string, unknown>, where: string): void {
  for (const k of Object.keys(p)) {
    const no = settingKeys().includes(k) ? refusal(k, 'block') : undefined;
    if (no)
      throw new PbError('E_INPUT', `${where}: ${k} is run-wide: ${no}`, {
        possibleCause: 'this may be because a setting for the whole run is set on a block or a named profile',
      });
  }
}

/** A profile's map split: its settings, and how it is made. */
export function splitProfile(header: Record<string, unknown>): {
  settings: Record<string, unknown>;
  parts: Record<string, unknown>;
} {
  const settings: Record<string, unknown> = {};
  const parts: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(header)) (PROFILE_PARTS.includes(k) ? parts : settings)[k] = v;
  return { settings, parts };
}

/** A profile's words are definitions of their own; only a block's unnamed profile carries them inline. */
function refuseGrammar(p: Record<string, unknown>, where: string): void {
  if ('grammar' in p)
    throw new PbError(
      'E_INPUT',
      `${where}: a profile's words are files of its own (define('verb', 'archive', { … })), not in grammar:`,
    );
}

/**
 * The settings of the locale profiles a profile includes (`includes: ['builtin:au']`): what differs
 * in a country or a region, under the profile's own settings.
 */
function localeOf(header: Record<string, unknown>): SettingsPatch | undefined {
  const { parts } = splitProfile(header);
  const inc = Array.isArray(parts.includes) ? parts.includes : [];
  let out: Record<string, unknown> | undefined;
  for (const x of inc) {
    const name = readInclude(x)?.pack;
    const loc = name ? PACKS[name.toLowerCase()]?.locale : undefined;
    if (loc) out = { ...(out ?? {}), ...loc };
  }
  return out as SettingsPatch | undefined;
}

/** The root profile's settings, checked (the master block's header without how the profile is made). */
export function masterSettings(root = process.cwd()): SettingsPatch {
  const { settings } = splitProfile(readMaster(root).header);
  refuseGrammar(settings, MASTER_FILE);
  return checkSettings(settings, MASTER_FILE);
}

/** Write the root profile's settings (the Workbench's settings panel), keeping how it is made. */
export function writeMasterSettings(patch: SettingsPatch, root = process.cwd()): string {
  refuseGrammar(patch as Record<string, unknown>, MASTER_FILE);
  checkSettings(patch, MASTER_FILE);
  const { parts } = splitProfile(readMaster(root).header);
  return writeMasterHeader(root, { ...parts, ...(patch as Record<string, unknown>) });
}

/** The settings a scope sets itself (not inherited), with what a line, or the body of a profile there, set on it. */
export function ownSettings(scope: Scope): SettingsPatch | undefined {
  const its = seenOn(scope);
  return its && [...bodiesIn(its)].reduceRight((p, b) => joinSettings(b.all, p, false), its.all);
}

/** What the bodies of the profiles in force from a block set, each as a block inside the ones before it. */
function* bodiesIn(its: Marks): Generator<Marks> {
  for (const { its: body } of its.bodies.values()) {
    yield* bodiesIn(body);
    yield body;
  }
}

/** A block, as a failure names it. */
export const blockName = (sc: Scope): string =>
  bodyAt(sc)
    ? `the body of ${sc.name}`
    : aboveTests(sc)
      ? `the ${sc.name}`
      : sc.kind === 'run' || sc.kind === 'worker'
        ? 'a block outside every test'
        : `the ${sc.kind} "${sc.name}"`;

/**
 * Set settings on a scope (a test, a flow, a block or a step); they apply to everything inside it. A
 * value given by a reference is filled here, once, with the reach of a step in that place: what is
 * above is in force for it, the block's own new value not yet.
 */
export function setSettings(scope: Scope, patch: SettingsPatch, where = blockName(scope)): void {
  const own = checkSettings(patch, where);
  if (!holdsReference(own)) {
    putOnScope(scope, own);
    return;
  }
  const { patch: filled, by, problems } = runInScope(scope, () => fillSettings(own, where));
  if (problems.length) throw problems[0]!.error;
  putOnScope(scope, filled, by);
}

/**
 * The settings of a live session's own block, in place of those it had. A line's change since stands where
 * these do not set it again.
 */
export function replaceSettings(scope: Scope, patch: SettingsPatch, where: string): void {
  checkSettings(patch, where, FROM_OUTSIDE);
  refuseUnknownSignals(offIn(patch), scope, where);
  change(scope, ({ lines }) => withPatch(marksOf({}, lines, {}), patch));
}

/** Put whenever rows on a scope: its hooks and triggers (the rows of a whenever block), checked by the grammar. */
export function setRows(scope: Scope, rows: { hooks?: HooksPatch; triggers?: Triggers }): void {
  putOnScope(scope, rows as SettingsPatch);
}

/** Take named whenever rows off a scope again (rows that fuse into the next whenever block). */
export function takeRows(scope: Scope, names: string[]): void {
  if (marks.has(scope))
    change(scope, ({ block, lines, by }) => marksOf(withoutRows(block, names), lines, by));
}

function withoutRows(block: SettingsPatch, names: string[]): SettingsPatch {
  const next = { ...block } as SettingsPatch & { triggers?: Triggers };
  if (next.triggers)
    next.triggers = Object.fromEntries(Object.entries(next.triggers).filter(([n]) => !names.includes(n)));
  if (next.hooks)
    next.hooks = Object.fromEntries(
      Object.entries(next.hooks).map(([m, items]) => [
        m,
        Object.fromEntries(Object.entries(items ?? {}).filter(([n]) => !names.includes(n))),
      ]),
    ) as HooksPatch;
  return next;
}

/** What a patch sets, without the settings a pin above it holds. */
const unheld = (p: SettingsPatch, held: readonly string[]): SettingsPatch =>
  held.length ? Object.fromEntries(Object.entries(p).filter(([k]) => !held.includes(k))) : p;

const putOnScope = (scope: Scope, patch: SettingsPatch, by?: Record<string, string>): void =>
  change(scope, (had) => withPatch(had, patch, by));

function withPatch(
  { block: had, lines, by: gave }: Own,
  patch: SettingsPatch,
  by: Record<string, string> = {},
): Own {
  // A pin holds on its own block too, from the call that sets it.
  const held = (had as Settings).pin ?? [];
  const { hooks, ...rest } = unheld(patch, held);
  const given = { ...gave };
  for (const path of paths(rest))
    for (const g of Object.keys(given)) if (g === path || g.startsWith(`${path}.`)) delete given[g];
  for (const [path, text] of Object.entries(by)) if (path.split('.')[0]! in rest) given[path] = text;
  const merged = joinSettings({ ...(had as Settings) } as Settings, rest, false) as SettingsPatch;
  // Two patches on one scope: hooks patches combine by name, keeping "inherit: false".
  const hp: HooksPatch = { ...(had.hooks ?? {}) };
  for (const m of HOOK_MOMENTS) {
    const n = hooks?.[m];
    if (!n) continue;
    const into: Record<string, HookItem | 'off' | boolean> = n.inherit === false ? {} : { ...(hp[m] ?? {}) };
    for (const [name, it] of Object.entries(n)) {
      const had = into[name];
      into[name] = it && typeof it === 'object' && had && typeof had === 'object' ? { ...had, ...it } : it;
    }
    hp[m] = into;
  }
  if (Object.keys(hp).length) merged.hooks = hp;
  else delete merged.hooks;
  // What the block sets again is the block's from here on, a named profile it switches on being how it sets it.
  const again = Object.keys(lines.from).length
    ? blockLayers(rest, process.cwd()).flatMap((p) => paths(unheld(p, held)))
    : [];
  return marksOf(merged, withoutPieces(lines, again), given);
}

/** The pieces a patch sets, by their paths. */
const paths = (p: SettingsPatch): string[] =>
  Object.entries(p).flatMap(([k, v]) => piecesOf(k, v).map(([path]) => path));

/**
 * A block's own profile: an unnamed profile (a map of settings) or a named one switched on (its
 * name). Checked here: a block's unnamed profile holds settings only, and a named profile is switched
 * on by its name, never by a key.
 */
function blockProfile(p: string | Record<string, unknown>, where: string): SettingsPatch {
  if (typeof p === 'string') {
    if (!p.trim()) throw new PbError('E_INPUT', `${where}: a profile's name is not empty`);
    return { profile: p.trim() };
  }
  if (p === null || typeof p !== 'object' || Array.isArray(p))
    throw new PbError('E_INPUT', `${where}: a profile is a map of settings or a profile's name`);
  for (const k of Object.keys(p)) {
    if (k === 'profile')
      throw new PbError(
        'E_INPUT',
        `${where}: a named profile is switched on by its name: profile('${String(p.profile)}')`,
      );
    if (PROFILE_PARTS.includes(k))
      throw new PbError(
        'E_INPUT',
        `${where}: ${k} says how a named profile is made; it is written in that profile's file`,
        {
          possibleCause:
            'this may be because a part of a named profile (profiles/<name>/profile.ts) is set on a block',
        },
      );
  }
  refuseRunWide(p, where);
  // What a signal is is defined in a profile's file; a block only switches one off.
  for (const [n, d] of Object.entries((p.signals ?? {}) as Record<string, unknown>))
    if (d !== 'off')
      throw new PbError(
        'E_INPUT',
        `${where}: the signal "${n}" is defined in a profile (its profile.ts); a block only switches one off ('off')`,
      );
  return p as SettingsPatch;
}

const offIn = ({ signals }: SettingsPatch): string[] =>
  Object.entries(signals ?? {}).flatMap(([name, d]) => (d === 'off' ? [name] : []));

/** A block, or a line, switches off a signal there is where it stands: PlayBlocks' own, or a profile's in force. */
function refuseUnknownSignals(names: string[], scope: Scope, where: string): void {
  if (!names.length) return;
  const there = Object.keys({ ...effectiveSignals(), ...currentSettings(scope).signals });
  for (const name of names)
    if (!there.includes(name)) throw nobody('signal', name, `signals.${name}`, where, there);
}

/**
 * A profile's file, or the launch, switches off a signal there is as well: PlayBlocks' own, one it defines
 * itself, or one of a profile around it.
 */
function refuseStrayOff(layers: Iterable<Layer>): void {
  const there = new Set(Object.keys(effectiveSignals()));
  for (const { patch, from, file, launch } of layers)
    for (const [name, d] of Object.entries(patch?.signals ?? {}))
      if (d !== 'off') there.add(name);
      else if ((file || launch) && !there.has(name))
        throw nobody('signal', name, `signals.${name}`, file?.where ?? from, [...there]);
}

/** One setting as a block's start or a line changed it: what it was and is, a definition or a map as it is written. */
export interface SettingChange {
  key: string;
  was: unknown;
  now: unknown;
  /** Where the old value came from, and the new one. */
  wasFrom: string;
  nowFrom: string;
}

/** Every piece of the settings two joins say differently. */
function changed(before: Joined, after: Joined): SettingChange[] {
  if (before === after) return [];
  const pieces = (j: Joined): Map<string, unknown> =>
    new Map(settingKeys().flatMap((k) => piecesOf(k, inForceAt(j.settings, k))));
  const [was, now] = [pieces(before), pieces(after)];
  return [...new Set([...was.keys(), ...now.keys()])]
    .filter((key) => !isDeepStrictEqual(was.get(key), now.get(key)))
    .map((key) => ({
      key,
      was: was.get(key),
      now: now.get(key),
      wasFrom: before.sources[key] ?? 'default',
      nowFrom: after.sources[key] ?? 'default',
    }));
}

type ProfileListener = (scope: Scope, changes: SettingChange[], line?: 'set' | 'clear') => void;
const profileListeners: ProfileListener[] = [];

/**
 * Told each time a block's own profile is put on a scope, or a `line` changes a setting there, with what
 * changed (the watch follows the timeline in force).
 */
export function onBlockProfile(fn: ProfileListener): void {
  profileListeners.push(fn);
}

/** Put a block's own profile on a scope: everything inside it inherits it. */
function useProfile(scope: Scope, p: string | Record<string, unknown>): void {
  const where = blockName(scope);
  const before = joinedFor(scope);
  const own = blockProfile(p, where);
  refuseUnknownSignals(Object.keys(own.signals ?? {}), scope, where);
  setSettings(scope, own, where);
  if (own.profile !== undefined) refuseStrayOff(layersOf(chainOf(scope), process.cwd(), 'launch', []));
  if (typeof p === 'string') {
    // Its body (its standalone whenever lines) runs before the block's next step, and what the one before it
    // set in its body goes with that one.
    wantProfileBody(scope, p);
    const levels = namedLevels(process.cwd(), p);
    setMarks(scope, (had) => ({
      ...had,
      bodies: new Map([...had.bodies].filter(([level]) => levels.includes(level))),
    }));
    // Its own settings are filled here too, where it is switched on.
    filledOrStop(scope);
  }
  const what = changed(before, joinedFor(scope));
  for (const fn of profileListeners) fn(blockSaid(scope), what);
}

/**
 * What a block waits for as it begins, before anything in it runs: the code of what its profile defines, which
 * the steps module knows, as it knows whether there is one of the name the block switches on (`named`).
 */
let blockBegins: (named?: string) => Promise<void> = async () => {};
export function onBlockBegins(wait: typeof blockBegins): void {
  blockBegins = wait;
}

/**
 * A step, a group or a flow starts with a profile of its own: as `useProfile`, waiting for what a
 * reference needs worked out first (a definition worked out by async code, `{{$BROWSER.url}}`), for the
 * code of what the profile defines, and for the body of one that is named, so its guards are there for all
 * that is inside.
 */
export async function startProfile(scope: Scope, p: string | Record<string, unknown>): Promise<void> {
  const root = process.cwd();
  await waitedFor(
    typeof p === 'string' ? namedLevels(root, p).map((n) => headerOf(profileFile(root, n))) : p,
    () => useProfile(scope, p),
  );
  if (typeof p !== 'string') return;
  await runInScope(scope, () => blockBegins(p));
  await runProfileBodies(scope, root);
}

/**
 * Read a line as the step is that has a profile of its own: with the words that profile gives. Only what decides
 * which words it says is taken of it, in a place that is gone once the line is read; the step starts with all
 * of it (`startProfile`), which also says what is wrong with it.
 */
export function readWithProfile<T>(p: string | Record<string, unknown>, read: () => T): T {
  const words = Object.fromEntries(
    typeof p === 'string'
      ? [['profile', p.trim()]]
      : Object.entries(p ?? {}).filter(([k]) => k !== 'profile' && decidesWords(k)),
  ) as SettingsPatch;
  if (!Object.values(words).some(Boolean)) return read();
  const place = currentScope().child('step', 'a line as it is read');
  setSettings(place, words);
  return runInScope(place, read);
}

/** A test starts, in blocks as they were made: its settings are filled, then the bodies every test runs inside run. */
export async function startTest(info: TestInfo): Promise<void> {
  const scope = getTestScope(info)!;
  for (const block of blocksAnew(info)) setMarks(block, () => NO_MARKS);
  await startSettings(scope);
  await runProfileBodies(scope);
}

/** The settings of the root profile, and of the one it switches on, are filled for a test, and their code is there. */
export async function startSettings(scope: Scope): Promise<void> {
  const layers = [...layersOf(chainOf(scope), process.cwd(), 'launch', [])];
  refuseStrayOff(layers);
  await waitedFor(
    layers.map((l) => l.file?.header),
    () => filledOrStop(scope),
  );
  await runInScope(scope, () => blockBegins());
}

/** Fill what holds references, once what they read has been worked out. */
async function waitedFor(texts: unknown, fill: () => void): Promise<void> {
  if (!holdsReference(texts)) return fill();
  await refreshReserved(JSON.stringify(texts));
  await settling(fill);
}

/** The settings in force here are all filled, or the first that could not be says why. */
function filledOrStop(scope: Scope): void {
  const [first] = joinedFor(scope).problems;
  if (first) throw first.error;
}

/**
 * Refuse what would hold for the rest of a test where there is none: before the first test and after the last
 * (`beforeAll`, `afterAll`), and as a file is read (its top, right in a `describe`). There it would be the
 * first test's alone, or that of every test the worker runs from then on.
 */
export function refuseOutsideTest(what: string, instead: string): void {
  const { kind } = currentScope();
  const hook = kind === 'test' ? hookNow() : undefined;
  const reading = kind === 'worker' && process.env.TEST_WORKER_INDEX !== undefined;
  if (!reading && hook !== 'beforeAll' && hook !== 'afterAll') return;
  throw new PbError('E_STATE', `${what} ${hook ? `in ${hook}` : 'outside a test'} has no test to hold for`, {
    possibleCause: `this may be because it is meant for every test: ${instead}`,
  });
}

/**
 * One word for profiles, in both positions. In a test, a flow or the root profile's body it is the
 * block's own profile, for the rest of that block: `profile({ phrasePause: 200 })` an unnamed one,
 * `profile('Pega')` a named one switched on. As a profile file's default export it is the file's
 * profile: `export default profile({ dialogWait: 3000 }, async ({ system }) => { ... })`.
 */
export function profile(name: string): void;
export function profile(
  header: SettingsPatch | Record<string, unknown>,
  body?: (input: ProfileBodyInput) => unknown,
): ProfileBlock;
export function profile(
  p: string | Record<string, unknown>,
  body?: (input: ProfileBodyInput) => unknown,
): ProfileBlock | undefined {
  // A map with a body is the root profile's file; a named profile's file is read, never run. Any
  // other call is the current block's own profile.
  if (!body)
    try {
      refuseOutsideTest(
        typeof p === 'string' ? `profile('${p}')` : 'profile({ … })',
        "every test has it from the root profile, or from beforeEach (test.beforeEach(() => profile('Shop'))); the lines of one hook from a group (log('Set up', async () => { … }, { type: 'container', profile: 'Shop' }))",
      );
      useProfile(currentScope(), p);
    } catch (e) {
      if (!(e instanceof AsyncDefinitionNeeded)) throw e;
      throw new PbError('E_TEMPLATE', `a setting in ${blockName(currentScope())}: ${e.message}`, {
        possibleCause:
          'profile(…) does not wait: a setting may read what async code works out only on a step, a group or a flow, in its options ({ profile: { … } })',
      });
    }
  return typeof p === 'string' ? undefined : profileBlock(p, body);
}

/** The locale a named profile includes, as settings. */
function namedProfileLocale(root: string, name: string): SettingsPatch | undefined {
  const header = headerOf(profileFile(root, name));
  return header && localeOf(header);
}

/**
 * A named profile's own settings (its settings block, profiles/<name>/profile.ts, without how it
 * is made), checked: a named profile holds no run-wide setting and switches no other profile on.
 */
function namedProfileSettings(root: string, name: string): SettingsPatch {
  const { file, rel } = profileFile(root, name);
  const header = headerOf({ file, rel });
  if (!header) return {};
  const { settings } = splitProfile(header);
  if ('profile' in settings)
    throw new PbError(
      'E_INPUT',
      `${rel}: a named profile does not switch another one on; it nests inside it (profiles/<outer>/<inner>)`,
    );
  refuseRunWide(settings, rel);
  refuseGrammar(settings, rel);
  return checkSettings(settings, rel);
}

/** What one level of a named profile sets, its locale under its own settings. */
const levelPatches = (root: string, level: string): (SettingsPatch | undefined)[] => [
  namedProfileLocale(root, level),
  namedProfileSettings(root, level),
];

/**
 * What a block that sets `own` sets, layer by layer: each level of the named profile it switches on, but for
 * those on already around it (`on`, by the profiles' names), then its own settings.
 */
export function blockLayers(
  own: SettingsPatch | undefined,
  root: string,
  on: readonly (string | undefined)[] = [],
): SettingsPatch[] {
  if (!own) return [];
  const had = on.flatMap((n) => (n ? namedLevels(root, n) : []));
  const levels = typeof own.profile === 'string' ? namedLevels(root, own.profile) : [];
  return [...levels.filter((n) => !had.includes(n)).flatMap((n) => levelPatches(root, n)), own].filter(
    (p) => p !== undefined,
  );
}

/**
 * Refuse what a profile's file sets that no run under it takes: a key or a value no setting has, a signal
 * switched off that there is none of. `name`: a named profile; none: the root one.
 */
export function checkProfileFile(root: string, name?: string): void {
  const levels = name === undefined ? [] : namedLevels(root, name);
  const its = levels.at(-1);
  const where = its === undefined ? MASTER_FILE : profileFile(root, its).rel;
  const patch = its === undefined ? masterSettings(root) : namedProfileSettings(root, its);
  // What the profiles around it define is there too; what is wrong in them is theirs.
  const around = [
    readMaster(root),
    ...levels.slice(0, -1).map((n) => ({ header: headerOf(profileFile(root, n)) })),
  ];
  refuseStrayOff([
    ...(its === undefined ? [] : around).map(({ header }) => ({ patch: header as SettingsPatch, from: '' })),
    { patch, from: where, file: { header: patch, where } },
  ]);
}

/**
 * What nothing on a live session reads of the settings it is given, each with why: a setting by its key, those
 * of the named profile it switches on among them, and by its file a profile's body, which only a test runs.
 * `starts`: the session starts with them, so the root profile's body counts too.
 */
export function unreadBySession(
  given: SettingsPatch | undefined,
  root: string,
  starts = false,
): Record<string, string> | undefined {
  const levels = typeof given?.profile === 'string' ? namedLevels(root, given.profile) : [];
  const out: Record<string, string> = {};
  for (const { file, rel } of [
    ...(starts ? [{ file: join(root, MASTER_FILE), rel: MASTER_FILE }] : []),
    ...levels.map((n) => profileFile(root, n)),
  ])
    if ((readBlockFile(file, 'profile', rel)?.args ?? 0) > 1)
      out[rel] = 'its body runs in a test alone, so what it sets, saves and starts is not here';
  for (const layer of blockLayers(given, root))
    for (const [k, v] of Object.entries(layer))
      for (const [key] of piecesOf(k, v)) {
        const why = unreadOnSession(key);
        if (why) out[key] = why;
      }
  return Object.keys(out).length ? out : undefined;
}

/** What stands above every block of a test: what the project and the run set, where each came from, and their profiles. */
export type RunLayers = Pick<Joined, 'settings' | 'sources' | 'profiles'>;
export const runLayers = (root: string): RunLayers => heard(joinLayers(undefined, root));

/**
 * Where each value came from: default, the master block (its header, or its body), the
 * environment (the PLAYBLOCKS_ variable), the Workbench (your own choices), or the scope (test,
 * flow, block or step) that set it. A flow takes its caller's chain, unless it runs with its own settings.
 */
export function settingsWithSources(
  scope: Scope = currentScope(),
  _driver: 'browser' | 'windows' = 'browser',
): { settings: Settings; sources: Record<string, string> } {
  return joinedFor(scope);
}

function joinedFor(scope: Scope): Joined {
  const had = joined.get(scope);
  if (had && !filling.size && Date.now() < had.until && stands(had, scope)) return had;
  const j = joinLayers(scope);
  if (!filling.size) joined.set(scope, j);
  return heard(j);
}

const warnedSettings = new Set<string>();
/**
 * Outside every test (an agent, the Workbench, a run's own process) a reference in the root profile
 * may have nothing to read: the value above it holds, and it is said once. In a test it stops the test.
 */
function heard(j: Joined): Joined {
  if (process.env.TEST_WORKER_INDEX !== undefined) return j;
  for (const { error } of j.problems) {
    const said = `${(error as Error).message} here, outside every test, so the value above it holds`;
    if (!warnedSettings.has(said)) process.emitWarning(said, { code: 'PLAYBLOCKS_SETTING' });
    warnedSettings.add(said);
  }
  return j;
}

/**
 * One setting where a value left out would act wrongly in silence (the machine browsers run on): the
 * value in force, or the reason its reference could not be filled. `root`: the run's, outside any test.
 */
export function neededSetting<K extends keyof Settings>(key: K, root?: string): Settings[K] {
  const j = root === undefined ? joinLayers(currentScope()) : joinLayers(undefined, root);
  const problem = j.problems.find((p) => p.key === key);
  if (problem) throw problem.error;
  return j.settings[key];
}

/** A setting left at the value above it, since the reference that gives it cannot be filled. */
interface Problem {
  key: string;
  error: unknown;
}

/** The settings joined for a scope, and the layers they were joined from. */
interface Joined {
  settings: Settings;
  sources: Record<string, string>;
  problems: Problem[];
  /** The named profiles in force, each level by its name. */
  profiles: string[];
  /**
   * Until when it holds while no layer changes: a file filled outside every test is filled again after
   * a second, since what it read may have changed, and one filled in part, before its test starts, at once.
   */
  until: number;
  /** Every block from the scope out, with what each sets. */
  chain: Block[];
  root: string;
  /** The profiles' files read, each as its header was. */
  files: { file: string; rel: string; header?: Record<string, unknown>; name?: string }[];
  /** The environment's variables that say a setting. */
  env: (string | undefined)[];
}
const joined = new WeakMap<Scope, Joined>();

const headerOf = ({ file, rel }: { file: string; rel: string }) =>
  readBlockFile(file, 'profile', rel)?.header;

let layerVariables: string[] | undefined;
/** What each variable the environment's and the Workbench's layers read says now. */
const envNow = (): (string | undefined)[] =>
  (layerVariables ??= [
    ...settingVariables().map((v) => v.name),
    LAUNCH_ENV,
    'PLAYBLOCKS_RUN_KIND',
    'PLAYBLOCKS_RUN_TESTS',
    'PLAYBLOCKS_SANDBOX',
  ]).map((n) => process.env[n]);

/** Whether every layer is as it was when they were joined: no block, file or variable changed. */
function stands(j: Joined, scope: Scope): boolean {
  let i = 0;
  for (const [s, its] of blocksFrom(scope)) {
    if (j.chain[i]?.[0] !== s || j.chain[i]?.[1] !== its) return false;
    i++;
  }
  if (i !== j.chain.length || j.root !== process.cwd()) return false;
  // A file's header is the same object while the file is as it was (`readBlockFile`).
  if (j.files.some((f) => headerOf(f) !== f.header)) return false;
  // A named one that had no file may have a folder now, in another letter case than its name is written.
  if (j.files.some((f) => !f.header && f.name && spelledProfile(j.root, f.name) !== f.name)) return false;
  return envNow().every((v, k) => v === j.env[k]);
}

/** A block with what it sets. */
type Block = [Scope, Marks | undefined];

/** The blocks a scope is in, outermost first. */
const chainOf = (scope: Scope | undefined): Block[] => [...blocksFrom(scope)].reverse();

/** One layer of the settings in force. */
interface Layer {
  patch: SettingsPatch | undefined;
  from: string;
  /** What gave each piece of a block's own settings, where a reference did. */
  by?: Record<string, string>;
  /** What lines changed on the block, by the piece the line that set it. */
  lines?: Record<string, string>;
  /** The block that sets it; none: what is above every block. */
  block?: Scope;
  /** The environment's: the variable each setting, or part of one, came from. */
  vars?: Record<string, string>;
  /** A profile's file, whose references are filled where it is switched on (`at`; none: outside every test). */
  file?: { header: object; where: string; at?: Scope };
  /** The launch's choice, for this run alone: its variables, the Workbench's settings, the profile either switches on. */
  launch?: true;
}

/** The profiles' files being filled now: a setting read meanwhile sees what is above them. */
const filling = new Set<object>();
/** A profile's file as it was filled, once for each block it is in force from (a test, for the root profile). */
const filledFiles = new WeakMap<Scope, WeakMap<object, ReturnType<typeof fillSettings>>>();

/** A profile's settings with their references filled, in the reach of the block it is in force from. */
function fillFile(patch: SettingsPatch, file: NonNullable<Layer['file']>, reach: Scope, root: string) {
  const had = file.at && filledFiles.get(file.at)?.get(file.header);
  if (had) return had;
  filling.add(file.header);
  try {
    const filled = runInScope(reach, () => fillSettings(patch, file.where, root));
    // What could not be filled is tried again: the test may start only later.
    if (file.at && !filled.problems.length) {
      const at = filledFiles.get(file.at) ?? new WeakMap();
      filledFiles.set(file.at, at.set(file.header, filled));
      changes++;
    }
    return filled;
  } finally {
    filling.delete(file.header);
  }
}

/**
 * Every layer of the settings, outermost first: PlayBlocks' defaults, the root profile (its locale
 * under it), the launch block (the environment, then the Workbench), then each block's own. A named
 * profile comes in where it is switched on, each level once, under what the block that switched it on
 * sets itself. `start`: before the launch block applies. `blocksAlone`: without what lines changed. `env`:
 * the variables of the run.
 */
function* layersOf(
  chain: Block[],
  root: string,
  moment: 'start' | 'launch',
  names: string[],
  blocksAlone = false,
  env = process.env,
): Generator<Layer> {
  // The run, the worker and the master block's body come before the launch block; the test and
  // its steps after it.
  const isBefore = ([sc]: Block) => sc.kind === 'run' || sc.kind === 'worker' || sc.name === MASTER_NAME;
  const isLaunch = ([sc]: Block) => sc.name === LAUNCH_NAME;
  const before = chain.filter(isBefore);
  const launch = chain.filter(isLaunch);
  const after = chain.filter((b) => !isBefore(b) && !isLaunch(b));
  // The root profile is filled for each test: its master block's scope, or its own.
  const [test] =
    chain.find(([sc]) => sc.name === MASTER_NAME) ?? chain.find(([sc]) => sc.kind === 'test') ?? [];
  const set = (its: Marks | undefined) => (blocksAlone ? its?.block : its?.all);
  /** What the body of a profile sets: a block inside the profile's header, and inside the block it is in force from. */
  function* body(its: Marks | undefined, level: string, from: string, at?: Scope, block?: Scope) {
    const own = its?.bodies.get(level)?.its;
    if (!own) return;
    yield* named(set(own)?.profile, at, block, own);
    yield { patch: set(own), from, by: own.by, lines: blocksAlone ? undefined : own.lines.from, block };
  }
  function* named(profile: string | undefined, at = test, block?: Scope, its?: Marks): Generator<Layer> {
    if (typeof profile !== 'string') return;
    for (const n of namedLevels(root, profile)) {
      if (names.includes(n)) continue;
      names.push(n);
      const f = profileFile(root, n);
      yield { patch: namedProfileLocale(root, n), from: `the locale of profile ${n}`, block };
      const header = headerOf(f);
      if (header)
        yield {
          patch: namedProfileSettings(root, n),
          from: `profile ${n}`,
          file: { header, where: f.rel, at },
          block,
        };
      yield* body(its, n, `profile ${n}`, at, block);
    }
  }
  const { header } = readMaster(root);
  const master = masterSettings(root);
  const around = chain.find(([sc]) => sc.name === MASTER_NAME)?.[1];
  yield* named(master.profile, test, undefined, around);
  yield { patch: localeOf(header), from: "the master block's locale" };
  yield { patch: master, from: 'master', file: { header, where: MASTER_FILE, at: test } };
  yield* body(around, ROOT_LEVEL, 'master', test);
  function* blocks(some: Block[]): Generator<Layer> {
    for (const [sc, its] of some) {
      const patch = set(its);
      yield* named(patch?.profile, sc, sc, its);
      const level = bodyAt(sc)?.level;
      const from =
        sc.name === MASTER_NAME || level === ROOT_LEVEL
          ? 'master'
          : sc.name === LAUNCH_NAME || level
            ? sc.name
            : `${sc.kind} "${sc.name}"`;
      const lines = blocksAlone ? undefined : its?.lines.from;
      yield { patch, from, by: its?.by, lines, block: sc };
    }
  }
  yield* blocks(before);
  if (moment === 'start') return;
  const { patch: byEnv, from: vars } = envLayer(env);
  // The bodies of the master block stand around the launch block and not in it: the profile the launch
  // switches on is not in force there, so their lines are read by the words of the root profile's.
  const outside = !launch.length && before.some(([sc]) => sc.name === MASTER_NAME);
  const given = (p: SettingsPatch): SettingsPatch => (outside ? { ...p, profile: undefined } : p);
  if (!outside)
    for (const layer of named(launchProfile(env), test, undefined, launch[0]?.[1]))
      yield { ...layer, launch: true };
  yield* blocks(launch);
  yield { patch: given(byEnv), from: 'environment', vars, launch: true };
  yield { patch: given(workbenchLayer(env)), from: 'Workbench', launch: true };
  yield* blocks(after);
}

/** The settings' layers joined, for a block or (no scope) for the run as a whole, outside any test. */
function joinLayers(
  scope: Scope | undefined,
  root = process.cwd(),
  moment: 'start' | 'launch' = 'launch',
  blocksAlone = false,
): Joined {
  const chain = chainOf(scope);
  const from: Pick<Joined, 'chain' | 'root' | 'env'> = {
    chain: [...chain].reverse(),
    root,
    env: envNow(),
  };
  const sources: Record<string, string> = {};
  // A setting says the last layer that set any of it, and each piece set by itself (a part, an
  // entry, a row: as the table's row joins) says its own, with the reference that gave it.
  const note = (
    p: SettingsPatch | undefined,
    from: string,
    { by = {}, lines = {} }: Pick<Layer, 'by' | 'lines'> = {},
  ) => {
    for (const [k, v] of Object.entries(p ?? {})) {
      if (v === undefined) continue;
      const pieces = piecesOf(k, v).map(([path]) => path);
      sources[k] = pieces.map((path) => lines[path]).find(Boolean) ?? from;
      for (const path of pieces) {
        // A piece set whole again ('off' over a map) leaves nothing of the ones inside it.
        for (const old of Object.keys(sources)) if (old.startsWith(`${path}.`)) delete sources[old];
        sources[path] = lines[path] ?? (by[path] ? `${from} (${by[path]})` : from);
      }
    }
  };
  note(SETTINGS_DEFAULTS as SettingsPatch, 'default');
  let s = joinSettings(structuredClone(SETTINGS_DEFAULTS), undefined);
  const problems: Problem[] = [];
  const names: string[] = [];
  let until = Number.POSITIVE_INFINITY;
  for (const layer of layersOf(chain, root, moment, names, blocksAlone)) {
    let { patch, by } = layer;
    if (!patch) continue;
    if (layer.file && holdsReference(patch)) {
      // While a file is filled, what is in force is what is above it.
      if (filling.has(layer.file.header)) break;
      const { at } = layer.file;
      const filled = fillFile(
        patch,
        layer.file,
        // The root profile is filled in the reach of the test, which hangs from the master block.
        at?.name === MASTER_NAME
          ? (chain.find(([sc]) => sc.kind === 'test')?.[0] ?? at)
          : (at ?? scope ?? currentScope()),
        root,
      );
      ({ patch, by } = filled);
      if (!at) until = Math.min(until, Date.now() + 1000);
      else if (filled.problems.length) until = 0;
      problems.push(...filled.problems);
    }
    // A setting pinned above keeps its value and where it came from.
    const own = unheld(patch, s.pin);
    s = joinSettings(s, own);
    if (!layer.vars) note(own, layer.from, { by, lines: layer.lines });
    // A setting's own variable, then those of its parts.
    for (const [k, name] of Object.entries(layer.vars ?? {})) {
      const [top, part] = k.split('.') as [keyof SettingsPatch, string?];
      if (!(top in own)) continue;
      if (part) sources[k] = sources[top] = `environment (${name})`;
      else note({ [top]: own[top] }, `environment (${name})`);
    }
  }
  const files = [
    { file: masterPath(root), rel: MASTER_FILE },
    ...names.map((name) => ({ ...profileFile(root, name), name })),
  ].map((f) => ({ ...f, header: headerOf(f) }));
  // Shared by every read until a layer changes: nothing writes into it.
  return {
    settings: Object.freeze(s),
    sources: Object.freeze(sources),
    problems,
    profiles: names,
    until,
    ...from,
    files,
  };
}

/** What one layer gives a setting: its value, the reference that gave it, or that only a test can work it out. */
interface LaunchLayer {
  layer: string;
  value: unknown;
  by?: string;
  atStart?: true;
}
interface LaunchRow extends Omit<LaunchLayer, 'layer'> {
  key: string;
  from: string;
  layers: LaunchLayer[];
  launch?: true;
}

/**
 * The launch block as rows (the Workbench shows it between the master block and the tests): each
 * setting's final value before any test changes it (each piece of one that is set piece by piece),
 * the layer it came from, every layer's own value in order (the overridden ones are those before the
 * last), and whether it is the launch's choice, for this run alone. One given by a reference has the value
 * that gives now, and the reference (`by`); where only a test can fill it, it is the reference itself, worked
 * out as a test starts (`atStart`).
 */
export function launchRows(root = process.cwd(), env: NodeJS.ProcessEnv = process.env): LaunchRow[] {
  const rows = new Map<string, (LaunchLayer & Pick<LaunchRow, 'launch'>)[]>();
  let pin: readonly string[] = [];
  const add = ({ patch = {}, from, file, launch }: Layer): void => {
    const filled = file && holdsReference(patch) ? fillFile(patch, file, currentScope(), root) : undefined;
    const late = new Set(filled?.problems.map((p) => p.key));
    const given = (path: string): string =>
      filled?.by[path] ??
      Object.keys(filled?.by ?? {})
        .filter((x) => x.startsWith(`${path}.`))
        .map((x) => filled!.by[x])
        .join(', ');
    // What a layer above pins is held, whatever this one says.
    const own = unheld(patch, pin);
    pin = [...pin, ...[own.pin ?? []].flat()];
    for (const [k, v] of Object.entries(own)) {
      const now = filled && !late.has(k) ? filled.patch[k as keyof SettingsPatch] : v;
      for (const [key, value] of now === undefined ? [] : piecesOf(k, now)) {
        const by = late.has(k) ? '' : given(key);
        const row = {
          layer: from,
          value: by ? maskValue(value) : value,
          ...(by ? { by } : late.has(k) && holdsReference(value) ? { atStart: true as const } : {}),
        };
        rows.set(key, [...(rows.get(key) ?? []), { ...row, ...(launch ? { launch } : {}) }]);
      }
    }
  };
  add({ patch: SETTINGS_DEFAULTS as SettingsPatch, from: 'default' });
  for (const layer of layersOf([], root, 'launch', [], false, env)) add(layer);
  return [...rows].map(([key, has]) => {
    const { layer: from, ...last } = has.at(-1)!;
    return { key, from, ...last, layers: has.map(({ launch: _, ...layer }) => layer) };
  });
}

/** The profiles' files a run so launched goes by whose body runs as each test starts, which may set more than their rows say. */
export function launchBodies(root = process.cwd(), env: NodeJS.ProcessEnv = process.env): string[] {
  const names: string[] = [];
  for (const _ of layersOf([], root, 'launch', names, false, env));
  const files = [{ file: masterPath(root), rel: MASTER_FILE }, ...names.map((n) => profileFile(root, n))];
  return files.filter((f) => (readBlockFile(f.file, 'profile', f.rel)?.args ?? 0) > 1).map((f) => f.rel);
}

/**
 * The whenever rows in force, with the switches applied: a row named 'off' is gone, a default that is
 * off by default is in force only when switched on.
 */
export function rowsInForce(s: Settings): { hooks: Hooks; triggers: Triggers } {
  const on = (name: string, item: unknown): boolean => {
    if (item === 'off' || !item || typeof item !== 'object') return false;
    const sw = s.whenever?.[name];
    return sw === 'off' ? false : (item as { off?: true }).off ? sw === 'on' : true;
  };
  const hooks = Object.fromEntries(
    Object.entries(s.hooks ?? {}).map(([m, items]) => [
      m,
      Object.fromEntries(Object.entries(items ?? {}).filter(([n, it]) => on(n, it))),
    ]),
  ) as Hooks;
  const triggers = Object.fromEntries(
    Object.entries(s.triggers ?? {}).filter(([n, it]) => on(n, it)),
  ) as Triggers;
  return { hooks, triggers };
}

/** The settings in force here. */
export function currentSettings(scope?: Scope, driver?: 'browser' | 'windows'): Settings {
  return settingsWithSources(scope, driver).settings;
}

/** The settings of a block by what blocks say alone, whatever a line changed since: what a test started with. */
export const settingsByBlocks = (scope: Scope): Settings =>
  joinLayers(scope, process.cwd(), 'launch', true).settings;

// ---------- a setting changed by a line ----------

/** What a line did to a setting: what it was and is, and how far the change reaches. */
export interface LineChange extends SettingChange {
  /** The block it holds to the end of. */
  block: Scope;
  /** Nothing changed: a pin holds it, by the layer that says so, or no line had set it. */
  held?: string;
}

/** What lines changed on a block, without the pieces that are set again. */
function withoutPieces(lines: Lines, keys: string[]): Lines {
  const from = Object.fromEntries(
    Object.entries(lines.from).filter(([path]) => !keys.some((k) => overlaps(path, k))),
  );
  if (Object.keys(from).length === Object.keys(lines.from).length) return lines;
  const kept = Object.entries(lines.patch)
    .flatMap(([k, v]) => piecesOf(k, v))
    .filter(([path]) => path in from);
  return {
    from,
    patch: kept.reduce<SettingsPatch>((p, [path, v]) => joinSettings(p, nested(path, v), false), {}),
  };
}

/** One piece of the settings, as a block writes it (`reveal.scroll` and true: `{ reveal: { scroll: true } }`). */
const nested = (path: string, value: unknown): SettingsPatch =>
  path.split('.').reduceRight<unknown>((v, name) => ({ [name]: v }), value) as SettingsPatch;

/**
 * The block a line changes a setting on: the nearest around it that sets this one itself, since its value
 * would hide a change made further out; when none does, the test, or the flow or the background run the line is
 * in, which reaches its caller only on purpose. Undefined where no test has begun.
 */
function blockOfLine(scope: Scope, key: string): Scope | undefined {
  const setters = new Set<Scope>();
  for (const { block, patch } of layersOf(chainOf(scope), process.cwd(), 'launch', []))
    if (block && sets(patch, key)) setters.add(block);
  for (let s: Scope | undefined = scope; s; s = s.parent) {
    // Only a flow and a background run say where their settings come from; what a body sets is its profile's.
    if (setters.has(s) || s.kind === 'test' || s.settingsParent || aboveTests(s) || bodyAt(s)) return s;
    if (s.kind !== 'step') return undefined;
  }
  return undefined;
}

/** The layer that pins a setting, as a line's log says it. */
function pinnedBy(scope: Scope, key: string): string | undefined {
  const top = key.split('.')[0]!;
  for (const { patch, block, from, vars } of layersOf(chainOf(scope), process.cwd(), 'launch', [])) {
    const { pin } = (patch ?? {}) as { pin?: string | string[] };
    if (![pin ?? []].flat().includes(top)) continue;
    if (block) return from.startsWith('profile') ? from : blockName(block);
    if (vars) return `the launch block (${vars.pin})`;
    return from === 'Workbench' ? 'the launch block' : from === 'master' ? `the ${MASTER_NAME}` : from;
  }
  return undefined;
}

/** Change what lines set on the block a line reaches, and say what came of it. */
function byALine(
  scope: Scope,
  key: string,
  line: 'set' | 'clear',
  next: (lines: Lines, piece: string) => Lines | string,
): LineChange {
  const no = refusal(key, 'line');
  if (no) throw new PbError('E_INPUT', `a line does not set "${key}": ${no}`);
  const block = blockOfLine(scope, key);
  const hook = block?.kind === 'test' ? hookNow() : undefined;
  if (hook === 'beforeAll' || hook === 'afterAll')
    throw new PbError('E_STATE', `a line in ${hook} has no test to change a setting for`, {
      possibleCause:
        'this may be because it is meant for every test: a setting for them all goes on the root profile, and a beforeEach line belongs to its test',
    });
  if (!block)
    throw new PbError('E_STATE', `there is no test here to set "${key}" for`, {
      possibleCause:
        'this may be because the line runs before the first test: a beforeEach line belongs to its test',
    });
  const piece = pieceOf(key);
  const now = (): [unknown, string] => {
    const j = joinedFor(scope);
    return [inForceAt(j.settings, piece), j.sources[piece] ?? 'default'];
  };
  const [was, wasFrom] = now();
  const pin = pinnedBy(scope, key);
  const done = pin ? `it is pinned by ${pin}` : next(seenOn(block, scope)?.lines ?? NO_LINES, piece);
  if (typeof done !== 'string')
    change(
      block,
      (had) => {
        const lines = next(had.lines, piece);
        return typeof lines === 'string' ? had : marksOf(had.block, lines, had.by);
      },
      scope,
    );
  const [value, nowFrom] = now();
  const said = blockSaid(block);
  const what = { key, was, wasFrom, now: value, nowFrom };
  if (typeof done === 'string') return { ...what, block: said, held: done };
  for (const fn of profileListeners) fn(said, [what], line);
  return { ...what, block: said };
}

/**
 * Set a setting from a line on (`set the "waitTime" setting to 10 seconds`), to the end of the block it
 * reaches. `given` is the value, read as the kind the setting takes; `written` as the line says it;
 * `from` names the line. A pin above holds: nothing changes, and it says so.
 */
export function setByLine(
  key: string,
  { given, written, from }: { given: unknown; written: string; from: string },
  scope: Scope = currentScope(),
): LineChange {
  return byALine(scope, key, 'set', (lines, piece) => {
    const patch = settingFrom(piece, given, written, from);
    refuseUnknownSignals(Object.keys(patch.signals ?? {}), scope, from);
    const kept = withoutPieces(lines, [piece]);
    return { patch: joinSettings(kept.patch, patch, false), from: { ...kept.from, [piece]: from } };
  });
}

/** Take off what a line set (`clear the "waitTime" setting`): the value is again what the blocks give. */
export function clearByLine(key: string, scope: Scope = currentScope()): LineChange {
  return byALine(scope, key, 'clear', (lines, piece) => {
    const kept = withoutPieces(lines, [piece]);
    return kept === lines ? 'no line set it here' : kept;
  });
}

// The short-value rule follows the settings where the masking happens. It is asked for every text, so
// it is read again only when a block has set something since.
const shortSeen = new WeakMap<Scope, { at: number; on: boolean }>();
useMaskShort(() => {
  const scope = currentScope();
  const had = shortSeen.get(scope);
  if (had?.at === changes) return had.on;
  let on = false;
  try {
    on = currentSettings(scope).maskShortValues;
  } catch {}
  // While a profile is filled, what is in force is only what is above it.
  if (!filling.size) shortSeen.set(scope, { at: changes, on });
  return on;
});

/**
 * The triggers in force here and the scope each was last defined on (for its reach). A trigger
 * defined on the master block, the launch block or a default has no scope: it reaches everything.
 */
export function triggersInForce(scope: Scope = currentScope()): {
  triggers: Triggers;
  definedAt: Record<string, Scope | undefined>;
} {
  const definedAt: Record<string, Scope | undefined> = {};
  for (const [sc, its] of chainOf(scope))
    for (const { all } of its ? [...bodiesIn(its), its] : [])
      for (const n of Object.keys(all.triggers ?? {})) definedAt[n] = aboveTests(sc) ? undefined : sc;
  return { triggers: rowsInForce(currentSettings(scope)).triggers, definedAt };
}

/** The moments the level is set for: the parts of the setting level. */
type LevelPart = keyof Settings['level'];

/**
 * The level in force for a moment here, and where it was set: the one reading of the setting level.
 * What may run there is decided by `mayRun` with it.
 */
export function reachOf(part: LevelPart, scope: Scope = currentScope()): Reach {
  return reachIn(joinedFor(scope), part);
}

/** The same for the run as a whole, outside any test (agents and the Workbench). */
export function runReachOf(part: LevelPart, root = process.cwd()): Reach {
  return reachIn(heard(joinLayers(undefined, root)), part);
}

const reachIn = ({ settings, sources }: Joined, part: LevelPart): Reach => ({
  level: settings.level[part],
  part,
  from: sources[`level.${part}`] ?? 'default',
});

// A setting in force, read by a reference: {{settings: waitTime}}, {{settings: visibility.opacity}}.
registerSource(
  'settings',
  {
    about:
      'A setting in force where the line stands, nearest block first; a part by its path (visibility.opacity). A setting nothing sets has no value: $default gives one.',
    example: '{{settings: waitTime}}',
    steady: true,
    unset: unsetSays,
    part: (key) => settingWords()[key],
  },
  (key) => valueAt(currentSettings(), key),
);

// Service calls use the network map's chosen entries: the proxy, and a named certificate trusted on
// top of the machine's own ("system": nothing added).
setCallNetwork(() => {
  const st = currentSettings().network;
  const proxy = playwrightProxy(st);
  const c = chooseCertificate(st);
  const caFile = st.certificates[c.name] === 'system' ? undefined : c.file;
  // The "system" entry answers per address (the Windows panel, an automatic proxy script).
  const proxyFor = st.proxies[st.proxy] === 'system' ? (url: string) => callProxy(st, url) : undefined;
  return proxy || caFile || proxyFor
    ? { ...(proxy ? { proxy } : {}), ...(caFile ? { caFile } : {}), ...(proxyFor ? { proxyFor } : {}) }
    : undefined;
});

/**
 * The settings for the run as a whole, outside any test (health checks, the launch name, the
 * ledger, publishing): the root profile's header, then (from the launch moment on) the
 * environment's PLAYBLOCKS_ variables and the Workbench's layer. The root profile's body is code
 * that runs inside each test, so it is not read here.
 */
export function runSettings(root = process.cwd(), moment: 'start' | 'launch' = 'launch'): Settings {
  return heard(joinLayers(undefined, root, moment)).settings;
}

/** The run's name: the setting, else the project's folder name. */
export function launchNameOf(root = process.cwd(), s: Settings = runSettings(root)): string {
  return s.launchName ?? (root.split(/[\\/]/).filter(Boolean).pop() || 'run');
}

// The heap safety valve reads its threshold from the settings in force, and the run log notes each relief.
useHeapValve(() => {
  try {
    return currentSettings().heapValve;
  } catch {
    return undefined;
  }
});
onHeapRelief((moved, use) =>
  recordEvent({
    type: 'log',
    level: 'warn',
    msg: `memory ${Math.round(use * 100)}% full: ${moved.length} saved value${moved.length === 1 ? '' : 's'} moved to disk (${moved.map((m) => `${m.key}, ${Math.round(m.bytes / 1024)} KB`).join('; ')})`,
  }),
);

// A deep entry is kept where the timeline of its block keeps them always.
useKeepDeep(() => timelineOf(currentSettings()).keepDeep === 'always');

// Live reporting reads the setting of the block in force, at most once a second while no block sets
// anything.
const liveSeen = new WeakMap<Scope, { at: number; changes: number; to: LiveTarget | undefined }>();
useLiveTarget(() => {
  const scope = currentScope();
  const had = liveSeen.get(scope);
  if (had && had.changes === changes && Date.now() - had.at < 1000) return had.to;
  const v = currentSettings(scope).liveReport;
  const to = v === 'off' || !v ? undefined : typeof v === 'string' ? { url: v } : v;
  if (!filling.size) liveSeen.set(scope, { at: Date.now(), changes, to });
  return to;
});
