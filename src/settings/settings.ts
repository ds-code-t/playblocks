// The settings in force and where each came from: PlayBlocks' defaults (the table's), the master
// block, the launch block, then each block's own profile. What a setting is, is its row (table.ts).
import { join } from 'node:path';
import { setCallNetwork } from '../calls/index.ts';
import { callProxy, chooseCertificate, playwrightProxy } from '../config/index.ts';
import { currentScope, onHeapRelief, readBlockFile, type Scope, useHeapValve } from '../data/index.ts';
import { PACKS, readInclude } from '../element-types/index.ts';
import { editDistance, PbError, type Reach } from '../registry/index.ts';
import { type LiveTarget, recordEvent, useLiveTarget } from '../records/index.ts';
import { useMaskShort } from '../template/index.ts';
import {
  MASTER_FILE,
  MASTER_NAME,
  masterPath,
  type ProfileBlock,
  type ProfileBodyInput,
  profileBlock,
  readMaster,
  wantProfileBody,
  writeMasterHeader,
} from './master.ts';
import {
  checkSettings,
  joinSettings,
  piecesOf,
  runWide,
  type Settings,
  SETTINGS_DEFAULTS,
  type SettingsPatch,
  settingVariables,
  workbenchDefaults,
} from './table.ts';
import { HOOK_MOMENTS, type HookItem, type Hooks, type HooksPatch, type Triggers } from './whenever.ts';

const marks = new WeakMap<Scope, SettingsPatch>();

/**
 * The launch block: it always sits between the
 * master block and every test and is never saved to any file. Each run fills it from outside:
 * PLAYBLOCKS_ variables (`PLAYBLOCKS_TIMELINE=dense`, `PLAYBLOCKS_DIALOG_WAIT=5000`; maps such as
 * hooks or focus as JSON), then, in the Workbench, the person's own choices (passed to the run as
 * PLAYBLOCKS_LAUNCH, the Workbench layer). Each layer overrides the one before: the master block,
 * then the environment, then the Workbench. A value set or pinned on a test or step beats them all.
 */
export const LAUNCH_ENV = 'PLAYBLOCKS_LAUNCH';

/** The environment's layer: each setting's PLAYBLOCKS_ variable, with the variable it came from. */
export function envLayer(env: NodeJS.ProcessEnv = process.env): {
  patch: SettingsPatch;
  from: Record<string, string>;
} {
  const patch: Record<string, unknown> = {};
  const from: Record<string, string> = {};
  if (env === process.env) warnUnknownEnv(env);
  // A setting's own variable first, then one part of it at a time
  // (PLAYBLOCKS_INTRUSIVENESS_STEPS=isolated for a run on a live site).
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
      checkSettings({ [top]: patch[top] }, name);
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
    'BASE_URL LAUNCH_ID BLOCKS_DIR BREAKPOINTS CALLS_DIR CDP_BASE CHANNEL DATA_ROOT DEMO_PORT DESKTOP_DIR DESKTOP_WAIT_MS ' +
    'FROZEN FROZEN_DIR HEADED IN_HOST LARGE_VALUE_BYTES LAUNCH LIBRARY LIVE_TOKEN LOCK_DIR MCP_TOOLS NESTED_RUN NO_DESKTOP OVERLAY UIA_CACHE ' +
    'OVERRIDE PUBLISH_TO PUBLISH_TOKEN PERSON_IDLE_MS PROJECT PYTHON RERUN_OF RESULTS_DIR ROWS RUN_DATA RUN_KEY RUN_KIND RUN_STARTED RUN_TESTS SANDBOX SCOPE ' +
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
    return { ...base, ...checkSettings(JSON.parse(raw), 'the Workbench (your own choices)') };
  } catch (e) {
    throw new PbError('E_CONFIG', `${LAUNCH_ENV}: ${(e as Error).message}`);
  }
}

/** Keys of a profile's map that say how a named profile is made, not settings. */
export const PROFILE_PARTS = [
  'includes',
  'ordered',
  'winners',
  'under',
  'entries',
  'attributes',
  'learned',
  'verbs',
  'shortcuts',
  'programs',
  'icons',
  'causes',
  'services',
  'secretFields',
];

// Run-wide settings (the table's rows say which): the whole run has one value, so they are set only
// on the root profile (profiles/default/profile.ts) and the launch block beneath it.
function refuseRunWide(p: Record<string, unknown>, where: string): void {
  for (const k of Object.keys(p))
    if (runWide().includes(k))
      throw new PbError(
        'E_INPUT',
        `${where}: ${k} is run-wide: it is set on the root profile (${MASTER_FILE}) or the launch block`,
        {
          possibleCause:
            'this may be because a setting for the whole run is set on a block or a named profile',
        },
      );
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

/** A profile file's words live in its grammar.json; only a block's unnamed profile carries them inline. */
function refuseGrammar(p: Record<string, unknown>, where: string, file: string): void {
  if ('grammar' in p)
    throw new PbError('E_INPUT', `${where}: a profile file's words live in ${file}, not in grammar:`);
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
  refuseGrammar(settings, MASTER_FILE, 'grammar.json at the project root');
  return checkSettings(settings, MASTER_FILE);
}

/** Write the root profile's settings (the Workbench's settings panel), keeping how it is made. */
export function writeMasterSettings(patch: SettingsPatch, root = process.cwd()): string {
  refuseGrammar(patch as Record<string, unknown>, MASTER_FILE, 'grammar.json at the project root');
  checkSettings(patch, MASTER_FILE);
  const { parts } = splitProfile(readMaster(root).header);
  return writeMasterHeader(root, { ...parts, ...(patch as Record<string, unknown>) });
}

/** The settings a scope set itself (not inherited). */
export function ownSettings(scope: Scope): SettingsPatch | undefined {
  return marks.get(scope);
}

/** Set settings on a scope (a test, a flow, a block or a step); they apply to everything inside it. */
export function setSettings(scope: Scope, patch: SettingsPatch): void {
  putOnScope(scope, checkSettings(patch, 'a step'));
}

/** Put whenever rows on a scope: its hooks and triggers (the rows of a whenever block), checked by the grammar. */
export function setRows(scope: Scope, rows: { hooks?: HooksPatch; triggers?: Triggers }): void {
  putOnScope(scope, rows as SettingsPatch);
}

/** Take named whenever rows off a scope again (rows that fuse into the next whenever block). */
export function takeRows(scope: Scope, names: string[]): void {
  const had = marks.get(scope);
  if (!had) return;
  const next = { ...had } as SettingsPatch & { triggers?: Triggers };
  if (next.triggers)
    next.triggers = Object.fromEntries(Object.entries(next.triggers).filter(([n]) => !names.includes(n)));
  if (next.hooks)
    next.hooks = Object.fromEntries(
      Object.entries(next.hooks).map(([m, items]) => [
        m,
        Object.fromEntries(Object.entries(items ?? {}).filter(([n]) => !names.includes(n))),
      ]),
    ) as HooksPatch;
  marks.set(scope, next);
}

function putOnScope(scope: Scope, patch: SettingsPatch): void {
  const had = marks.get(scope);
  const { hooks, ...rest } = patch;
  const merged = joinSettings({ ...(had as Settings) } as Settings, rest, false) as SettingsPatch;
  // Two patches on one scope: hooks patches combine by name, keeping "inherit: false".
  const hp: HooksPatch = { ...(had?.hooks ?? {}) };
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
  marks.set(scope, merged);
}

/**
 * A block's own profile: an unnamed profile (a map of settings) or a named one switched on (its
 * name). Checked here: a block's unnamed profile holds settings only, and a named profile is switched
 * on by its name, never by a key.
 */
function blockProfile(p: string | Record<string, unknown>, where = 'a step'): SettingsPatch {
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
  return checkSettings(p, where);
}

const profileListeners: ((scope: Scope) => void)[] = [];

/** Told each time a block's own profile is put on a scope (the watch follows the timeline in force). */
export function onBlockProfile(fn: (scope: Scope) => void): void {
  profileListeners.push(fn);
}

/** Put a block's own profile on a scope: everything inside it inherits it. */
export function useProfile(scope: Scope, p: string | Record<string, unknown>, where = 'a step'): void {
  setSettings(scope, blockProfile(p, where));
  for (const fn of profileListeners) fn(scope);
  // A named profile's body (its standalone whenever lines) runs in this block before its next step.
  if (typeof p === 'string') wantProfileBody(scope, p.trim());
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
  if (typeof p === 'string') {
    useProfile(currentScope(), p);
    return undefined;
  }
  // A map with a body is the root profile's file; a named profile's file is read, never run. Any
  // other call is the current block's own profile.
  if (!body) useProfile(currentScope(), p);
  return profileBlock(p as Record<string, unknown>, body);
}

/** The levels of a named profile, outermost first: Pega/Claims is Pega, then Pega/Claims. */
const namedLevels = (name: string): string[] => {
  const parts = name.split(/[/]/).filter(Boolean);
  return parts.map((_, i) => parts.slice(0, i + 1).join('/')).filter((n) => n.toLowerCase() !== 'default');
};

/** The file a named profile's settings block is in. */
const profileFile = (root: string, name: string): string =>
  join(root, 'profiles', ...name.split('/'), 'profile.ts');

/** The locale a named profile includes, as settings. */
function namedProfileLocale(root: string, name: string): SettingsPatch | undefined {
  const header = headerOf(profileFile(root, name), `profiles/${name}/profile.ts`);
  return header && localeOf(header);
}

/**
 * A named profile's own settings (its settings block, profiles/<name>/profile.ts, without how it
 * is made), checked: a named profile holds no run-wide setting and switches no other profile on.
 */
function namedProfileSettings(root: string, name: string): SettingsPatch {
  const rel = `profiles/${name}/profile.ts`;
  const header = headerOf(profileFile(root, name), rel);
  if (!header) return {};
  const { settings } = splitProfile(header);
  if ('profile' in settings)
    throw new PbError(
      'E_INPUT',
      `${rel}: a named profile does not switch another one on; it nests inside it (profiles/<outer>/<inner>)`,
    );
  refuseRunWide(settings, rel);
  refuseGrammar(settings, rel, `profiles/${name}/grammar.json`);
  return checkSettings(settings, rel);
}

/**
 * Where each value came from: default, the master block (its header, or its body), the
 * environment (the PLAYBLOCKS_ variable), the Workbench (your own choices), or the scope (test,
 * flow, block or step) that set it. A flow run with "bring my settings" takes its caller's chain.
 */
export function settingsWithSources(
  scope: Scope = currentScope(),
  _driver: 'browser' | 'windows' = 'browser',
): { settings: Settings; sources: Record<string, string> } {
  let j = joined.get(scope);
  if (!j || !stands(j, scope)) joined.set(scope, (j = joinLayers(scope)));
  return j;
}

/** The settings joined for a scope, and the layers they were joined from. */
interface Joined {
  settings: Settings;
  sources: Record<string, string>;
  /** Every block from the scope out, and what each set itself. */
  chain: Scope[];
  own: (SettingsPatch | undefined)[];
  root: string;
  /** The profiles' files read, each as its header was. */
  files: { file: string; rel: string; header?: Record<string, unknown> }[];
  /** The environment's variables that say a setting. */
  env: (string | undefined)[];
}
const joined = new WeakMap<Scope, Joined>();

const headerOf = (file: string, rel: string) => readBlockFile(file, 'profile', rel)?.header;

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
  for (let s: Scope | undefined = scope; s; s = s.settingsParent ?? s.parent, i++)
    if (j.chain[i] !== s || j.own[i] !== marks.get(s)) return false;
  if (i !== j.chain.length || j.root !== process.cwd()) return false;
  // A file's header is the same object while the file is as it was (`readBlockFile`).
  if (j.files.some((f) => headerOf(f.file, f.rel) !== f.header)) return false;
  return envNow().every((v, k) => v === j.env[k]);
}

/** The settings' layers joined, outermost first. */
function joinLayers(scope: Scope): Joined {
  const chain: Scope[] = [];
  for (let s: Scope | undefined = scope; s; s = s.settingsParent ?? s.parent) chain.unshift(s);
  const from: Pick<Joined, 'chain' | 'own' | 'root' | 'env'> = {
    chain: [...chain].reverse(),
    own: [...chain].reverse().map((s) => marks.get(s)),
    root: process.cwd(),
    env: envNow(),
  };
  const sources: Record<string, string> = {};
  // A setting says the last layer that set any of it, and each piece set by itself (a part, an
  // entry, a row: as the table's row joins) says its own.
  const note = (p: SettingsPatch | undefined, from: string) => {
    for (const [k, v] of Object.entries(p ?? {})) {
      if (v === undefined) continue;
      for (const [path] of piecesOf(k, v)) {
        // A piece set whole again ('off' over a map) leaves nothing of the ones inside it.
        for (const old of Object.keys(sources)) if (old.startsWith(`${path}.`)) delete sources[old];
        sources[path] = from;
      }
      sources[k] = from;
    }
  };
  note(SETTINGS_DEFAULTS as SettingsPatch, 'default');
  let s = joinSettings(structuredClone(SETTINGS_DEFAULTS), undefined);
  // One layer joined: a setting pinned above keeps its value and where it came from.
  const take = (p: SettingsPatch | undefined, from: string) => {
    const held = s.pin;
    s = joinSettings(s, p);
    if (p)
      note(Object.fromEntries(Object.entries(p).filter(([k]) => !held.includes(k))) as SettingsPatch, from);
  };
  // A named profile switched on brings its own settings in at that point, each level once, under
  // what the block that switched it on sets itself.
  const root = process.cwd();
  const applied = new Set<string>();
  const withNamed = (p: SettingsPatch | undefined) => {
    if (typeof p?.profile !== 'string') return;
    for (const n of namedLevels(p.profile)) {
      if (applied.has(n)) continue;
      applied.add(n);
      const loc = namedProfileLocale(root, n);
      take(loc, `the locale of profile ${n}`);
      const own = namedProfileSettings(root, n);
      take(own, `profile ${n}`);
    }
  };
  const header = masterSettings();
  withNamed(header);
  // The locale profile the master block includes comes in under its own settings.
  const masterLocale = localeOf(readMaster(root).header);
  take(masterLocale, "the master block's locale");
  take(header, 'master');
  // The run, the worker and the master block's body come before the launch block; the test and
  // its steps after it.
  const before = chain.filter((sc) => sc.kind === 'run' || sc.kind === 'worker' || sc.name === MASTER_NAME);
  const after = chain.filter((sc) => !before.includes(sc));
  const fromScope = (sc: Scope) => (sc.name === MASTER_NAME ? 'master' : `${sc.kind} "${sc.name}"`);
  for (const sc of before) {
    const p = marks.get(sc);
    withNamed(p);
    take(p, fromScope(sc));
  }
  const env = envLayer();
  withNamed(env.patch);
  const held = s.pin;
  s = joinSettings(s, env.patch);
  // A setting's own variable, then those of its parts.
  for (const [k, name] of Object.entries(env.from)) {
    const [top, part] = k.split('.') as [keyof SettingsPatch, string?];
    if (held.includes(top)) continue;
    const from = `environment (${name})`;
    if (part) sources[k] = sources[top] = from;
    else note({ [top]: env.patch[top] }, from);
  }
  const wb = workbenchLayer();
  take(wb, 'Workbench');
  for (const sc of after) {
    const p = marks.get(sc);
    withNamed(p);
    take(p, fromScope(sc));
  }
  const files = [
    { file: masterPath(root), rel: MASTER_FILE },
    ...[...applied].map((n) => ({ file: profileFile(root, n), rel: `profiles/${n}/profile.ts` })),
  ].map((f) => ({ ...f, header: headerOf(f.file, f.rel) }));
  // Shared by every read until a layer changes: nothing writes into it.
  return { settings: Object.freeze(s), sources: Object.freeze(sources), ...from, files };
}

/**
 * The launch block as rows (the Workbench shows it between the master block and the tests): each
 * setting's final value before any test changes it (each piece of one that is set piece by piece),
 * the layer it came from, and every layer's own value in order (the overridden ones are those before
 * the last).
 */
export function launchRows(
  root = process.cwd(),
  env: NodeJS.ProcessEnv = process.env,
): {
  key: string;
  value: unknown;
  from: string;
  layers: { layer: string; value: unknown }[];
}[] {
  const flat = (p: SettingsPatch): Record<string, unknown> =>
    Object.fromEntries(Object.entries(p).flatMap(([k, v]) => piecesOf(k, v)));
  const layers: [string, Record<string, unknown>][] = [
    ['default', flat(SETTINGS_DEFAULTS as SettingsPatch)],
    ['master', flat(masterSettings(root))],
    ['environment', flat(envLayer(env).patch)],
    ['Workbench', flat(workbenchLayer(env))],
  ];
  const keys = [...new Set(layers.flatMap(([, p]) => Object.keys(p)))];
  return keys.map((key) => {
    const has = layers.filter(([, p]) => key in p).map(([layer, p]) => ({ layer, value: p[key] }));
    const last = has.at(-1)!;
    return { key, value: last.value, from: last.layer, layers: has };
  });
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

// The short-value rule follows the settings where the masking happens (cached per scope).
const shortByScope = new WeakMap<Scope, boolean>();
useMaskShort(() => {
  const sc = currentScope();
  let v = shortByScope.get(sc);
  if (v === undefined) {
    try {
      v = currentSettings(sc).maskShortValues;
    } catch {
      v = false;
    }
    shortByScope.set(sc, v);
  }
  return v;
});

/**
 * The triggers in force here and the scope each was last defined on (for its reach). A trigger
 * defined on the master block, the launch block or a default has no scope: it reaches everything.
 */
export function triggersInForce(scope: Scope = currentScope()): {
  triggers: Triggers;
  definedAt: Record<string, Scope | undefined>;
} {
  const chain: Scope[] = [];
  for (let s: Scope | undefined = scope; s; s = s.settingsParent ?? s.parent) chain.unshift(s);
  const definedAt: Record<string, Scope | undefined> = {};
  for (const sc of chain)
    for (const n of Object.keys(marks.get(sc)?.triggers ?? {}))
      definedAt[n] = sc.name === MASTER_NAME ? undefined : sc;
  return { triggers: rowsInForce(currentSettings(scope)).triggers, definedAt };
}

/** The moments the level is set for: the parts of the setting intrusiveness. */
type LevelPart = 'steps' | 'hardFailure' | 'softFailure' | 'agents';

/**
 * The level in force for a moment here, and where it was set: the one reading of the setting
 * intrusiveness. What may run there is decided by `mayRun` with it.
 */
export function reachOf(part: LevelPart, scope?: Scope): Reach {
  const { settings, sources } = settingsWithSources(scope);
  return { level: settings.intrusiveness[part], part, from: sources[`intrusiveness.${part}`] ?? 'default' };
}

/** The same for the run as a whole, outside any test (agents and the Workbench). */
export function runReachOf(part: LevelPart, root = process.cwd()): Reach {
  const s = runSettings(root);
  const env = envLayer().from;
  const name = env[`intrusiveness.${part}`] ?? env.intrusiveness;
  const from = workbenchLayer().intrusiveness?.[part]
    ? 'Workbench'
    : name
      ? `environment (${name})`
      : masterSettings(root).intrusiveness?.[part]
        ? 'master'
        : 'default';
  return { level: s.intrusiveness[part], part, from };
}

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
 * ledger, publishing): the master block's header, then (from the launch moment on) the
 * environment's PLAYBLOCKS_ variables and the Workbench's layer. The master block's body is code
 * that runs inside each test, so it is not read here.
 */
export function runSettings(root = process.cwd(), moment: 'start' | 'launch' = 'launch'): Settings {
  let s = joinSettings(SETTINGS_DEFAULTS, masterSettings(root));
  if (moment === 'launch') s = joinSettings(joinSettings(s, envLayer().patch), workbenchLayer());
  return s;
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

// Live reporting reads the setting of the block in force, at most once a second per block.
const liveSeen = new WeakMap<Scope, { at: number; to: LiveTarget | undefined }>();
useLiveTarget(() => {
  const scope = currentScope();
  const had = liveSeen.get(scope);
  if (had && Date.now() - had.at < 1000) return had.to;
  const v = currentSettings(scope).liveReport;
  const to = v === 'off' || !v ? undefined : typeof v === 'string' ? { url: v } : v;
  liveSeen.set(scope, { at: Date.now(), to });
  return to;
});
