// Profiles as folders on disk: profiles/<Name>/ is a profile when it holds a settings block, an
// ordinary block (AGENTS.md principle 18), profiles/<Name>/profile.ts:
//
//   export default profile({
//     includes: ['Pega', 'builtin:pega', { builtIn: 'salesforce', version: '0.4.0' }], // by reference
//     ordered: true,             // the includes list's order sets priority (else a clash fails)
//     winners: { Field: 'Pega' }, // or a winner for one type
//   });
//
// What a profile defines is in the other files of its folder, one definition to a file
// (`profilefiles.ts`). The profile in force is the inherited setting `profile` (master block or any block
// below). The order: PlayBlocks' default profile, the project's default profile (profiles/default/), a
// loaded profile (built-in ones too), nested profiles. Putting one in force hands every definition of its
// chain to the module that uses it; a definition that is wrong stops a run here, and a tool is given it
// with why. An unsettled clash between includes fails the step with a message naming both definitions;
// the Workbench shows it red on the profile's settings block. A copy (`profile.include --copy`) writes the
// included folder's types into the profile, each saying where it came from (principle 20).
import { existsSync, mkdirSync, rmSync } from 'node:fs';
import { join, relative } from 'node:path';
import {
  activeBranch,
  type Category,
  clashMessage,
  includeName,
  needFound,
  onActiveBranch,
  onTypesRead,
  PACKS,
  readInclude,
  registerCategory,
  setProfileIconNames,
  setProfileRemoved,
  setProfileTypes,
  titled,
  typeOf,
  unregisterCategory,
} from '../element-types/index.ts';
import {
  type KeysBySystem,
  type SecretFieldDef,
  setProfileSecretFields,
  setProfileShortcuts,
} from '../driver/index.ts';
import { setProfileServices } from '../calls/index.ts';
import { setNamedSelectors } from '../select/index.ts';
import { type Override, setOverrides } from '../snapshot/index.ts';
import { onCommandReads, onDefinedRead, setProjectFunctions } from '../template/index.ts';
import { givenGrammar, typesReadOf, valueTypesRefused, withNamedProfile } from './core.ts';
import { writeDefinitions } from './definitionstore.ts';
import { functionsOf } from './functions.ts';
import { checkType } from './tags.ts';
import {
  chainTo,
  copiedFrom,
  type DefinitionLayer,
  type HeldDefinition,
  heldOf,
  layersOf,
  needProfile,
  PROFILE_FILE,
  profileDir,
  profileSettings,
  PROFILES_DIR,
  profilesChanged,
  profilesStamp,
  type RefusedDefinition,
  ROOT_PROFILE,
  showProfile,
  stopsARun,
} from './profilefiles.ts';
import { recordEvent, tagTest } from '../records/index.ts';
import { currentScope, currentTestInfo, readBlockFile, type Scope, writeBlockFile } from '../data/index.ts';
import { checkSettings, currentSettings, settingsStamp, splitProfile } from '../settings/index.ts';
import { kinds, PbError } from '../registry/index.ts';
import { toPosix } from '../paths/index.ts';

const PROFILE_INTRO =
  "// A profile's settings block: its settings, what it includes and how clashes are settled, and which\n// attributes to trust. What it defines is in the other files of its folder, one definition to a file.\n";

let inForce: { sig: string; name: string; refused: RefusedDefinition[] } | undefined;
/** The profile in force's pinned built-in profiles made against another version. */
let versionNotes: string[] = [];
const PIN_NOTE = /pins the built-in profile "([^"]+)" to (\S+);/;

/**
 * A pinned built-in profile of another version is a warning, never a failure, and every test that
 * runs under it is tagged with the mismatch (its record's tags, the dashboard, what agents read); a
 * later failure lists it as a possible cause. Once per test, however many steps put the profile in
 * force.
 */
function tagMismatches(): void {
  for (const n of versionNotes) {
    const m = PIN_NOTE.exec(n);
    if (!m) continue;
    tagTest(
      'profile-version',
      n.replace(/ \(the upgrade check lists what changed\)$/, ''),
      `@profile-version:${m[1]}@${m[2]}`,
    );
  }
}

/** The mismatches of the profile in force, as their notes. */
export function profileVersionNotes(): string[] {
  return [...versionNotes];
}
/** Types the project's default profile registered (so a change can take them back). */
let fromDefault: string[] = [];

/** The definitions of the profiles in force, by kind, the innermost of each name. */
let inForceNow: { cwd: string; chain: string[] } | undefined;

/**
 * What the profiles in force define of a kind, each name once, by the innermost profile that gives it,
 * with its parts worked out; one with no parts is switched off.
 */
export function profileDefinitions(kind: string): HeldDefinition[] {
  profileHere();
  return inForceNow ? heldOf(inForceNow.cwd, inForceNow.chain, kind) : [];
}

/** The chain of profiles to load: the root profile, then each level of the one named. */
export function profileChain(name: string | undefined, cwd = process.cwd()): string[] {
  const chain = chainTo(cwd, name).filter((n) => n !== ROOT_PROFILE || profileDir(cwd, n));
  // A project profile sits under a node of the built-in profile tree: `under:
  // 'desktop'` on its settings block puts it in force only where the step runs on that branch.
  return chain.filter((n) => {
    let under: unknown;
    try {
      under = profileSettings(cwd, n).under;
    } catch {
      return true;
    }
    return typeof under !== 'string' || onActiveBranch(under);
  });
}

/**
 * Put the profile named by the `profile` setting in force (or none), after the project's default
 * profile (`profiles/default/`, always loaded first; its types are the project's own top-level
 * ones). A nested profile ("Pega/Claims") loads each level in turn, each narrowing the one above.
 * An unsettled clash fails here, naming both definitions; a pinned built-in profile made against
 * another version is a note in the run log.
 */
export function ensureProfile(name: string | undefined, cwd = process.cwd()): string | undefined {
  const shown = putInForce(name, cwd);
  const [first] = inForce?.refused ?? [];
  if (first) throw first.error;
  return shown;
}

/** Where in a test the profile in force was last asked for. */
let askedAt: { scope: Scope; settings: number; inForce: typeof inForce } | undefined;
const inWorker = process.env.TEST_WORKER_INDEX !== undefined;
/** A profile is being put in force, or a tool has one of its own there: what is read meanwhile takes that one. */
let settled = 0;

/**
 * In a test, the profile of the block this stands in, put in force before something of it is read. The
 * definitions in force are one set for the whole process, so a flow of another profile leaves its own there,
 * and a block that runs beside this one puts its own there at any wait of either. So whoever reads some asks
 * first: a type looked up, a template that names a function or a user, a definition by its kind, a phrase.
 */
export function profileHere(): void {
  if (!inWorker || settled) return;
  const scope = currentScope();
  const settings = settingsStamp();
  if (askedAt?.scope === scope && askedAt.settings === settings && askedAt.inForce === inForce) return;
  if (!currentTestInfo()) return;
  putInForce(profileSetting(), process.cwd());
  askedAt = { scope, settings, inForce };
}
onDefinedRead(profileHere);
onTypesRead(profileHere);

/** The same with every definition that loads: those refused are kept with the profile (`inForce.refused`). */
function putInForce(name: string | undefined, cwd: string): string | undefined {
  settled++;
  try {
    return handInForce(name, cwd);
  } finally {
    settled--;
  }
}

function handInForce(name: string | undefined, cwd: string): string | undefined {
  const want = (name ?? '').trim();
  const chain = profileChain(want, cwd);
  // Whatever it defines, what a type of the project's says is known from here on.
  typesReadOf(cwd);
  if (!chain.length) {
    if (inForce) {
      setProfileTypes([]);
      setProfileRemoved([]);
      setTrustInForce({ trust: [], distrust: [] });
      for (const t of fromDefault) unregisterCategory(t);
      fromDefault = [];
      inForceNow = undefined;
      handOver([]);
      inForce = undefined;
      versionNotes = [];
    }
    return undefined;
  }
  inForceNow = { cwd, chain };
  // The definitions are worked out over one another each time one changed, or its condition did.
  const layers = layersOf(cwd, chain);
  handOver(layers);
  const sig = `${cwd}|${chain.join('>')}|${profilesStamp(cwd)}|${activeBranch().join('>')}`;
  if (inForce?.sig === sig && layers === typesFor) {
    tagMismatches();
    return inForce.name;
  }
  const notes = chain.flatMap((n) => {
    const r = showProfile(cwd, n);
    if (r.clashes.length) {
      const m = clashMessage(r.clashes[0]);
      const more = r.clashes.length > 1 ? ` (and ${r.clashes.length - 1} more)` : '';
      throw new PbError('E_INPUT', `${m.msg}${more}`, { possibleCause: m.cause });
    }
    return n === ROOT_PROFILE ? [] : r.notes;
  });
  const refused = stopsARun(layers);
  const types = foldTypes(layers);
  // A type holds a type's parts, and carries tags and says how states show, of the grammar in force
  // under its chain.
  const holds = (t: TypeEntry): boolean => {
    const error = wrongWith(layers, t, () => checkType(t.name, t.def, t.held.own.file, cwd, chain));
    if (error) refused.push({ own: t.held.own, error });
    return !error;
  };
  for (const t of fromDefault) unregisterCategory(t);
  fromDefault = [];
  // The project's own first: a type of a profile inside may be built on one of them.
  setProfileTypes([]);
  setProfileRemoved([]);
  for (const t of types.own.filter(holds))
    try {
      registerCategory(t.name, t.def as never);
      fromDefault.push(t.name);
    } catch (e) {
      if (!(e instanceof PbError)) throw e;
      refused.push({ own: t.held.own, error: inFile(t, e) });
    }
  for (const note of notes) recordEvent({ type: 'log', level: 'warn', msg: note });
  versionNotes = notes.filter((n) => PIN_NOTE.test(n));
  tagMismatches();
  let inside = types.profile.filter(holds);
  try {
    setProfileTypes(inside);
  } catch (e) {
    // One of them is wrong beside the others: each is put with those before it, and told by itself.
    if (!(e instanceof PbError)) throw e;
    const good: TypeEntry[] = [];
    for (const t of inside)
      try {
        setProfileTypes([...good, t]);
        good.push(t);
      } catch (why) {
        refused.push({ own: t.held.own, error: inFile(t, why as PbError) });
      }
    setProfileTypes((inside = good));
  }
  setProfileRemoved(types.off);
  // With all of them there: one that a reference of leads nowhere would stop every look at the types.
  for (let lost = true; lost; ) {
    lost = false;
    for (const t of [...types.own.filter((x) => fromDefault.includes(x.name)), ...inside])
      try {
        needFound(t.name);
      } catch (e) {
        if (!(e instanceof PbError)) throw e;
        refused.push({ own: t.held.own, error: inFile(t, e) });
        lost = true;
        if (inside.includes(t)) setProfileTypes((inside = inside.filter((x) => x !== t)));
        else {
          unregisterCategory(t.name);
          fromDefault = fromDefault.filter((n) => n !== t.name);
        }
        // What rests on it is asked again without it.
        break;
      }
  }
  refused.push(...valueTypesRefused(cwd, chain));
  const last = chain.filter((n) => n !== ROOT_PROFILE).at(-1);
  setTrustInForce(last ? profileTrust(cwd, last) : { trust: [], distrust: [] });
  const shown = last ? (showProfile(cwd, last).name ?? last) : ROOT_PROFILE;
  inForce = { sig, name: shown, refused };
  typesFor = layers;
  const ways = profileDefinitions('verb way').filter((h) => h.parts);
  tellOnce(
    `profile "${chain.join(' > ')}" in force: ${inside.length + fromDefault.length} element types${ways.length ? `, verbs ${ways.map((h) => h.key).join(', ')}` : ''}`,
  );
  return want ? shown : undefined;
}

const toldIn = new WeakMap<object, Set<string>>();
/** What a profile brings is told once in a test, however often blocks of others run beside or between its steps. */
function tellOnce(msg: string): void {
  const test = currentTestInfo();
  const told = (test && toldIn.get(test)) ?? new Set();
  if (told.has(msg)) return;
  if (test) toldIn.set(test, told.add(msg));
  recordEvent({ type: 'log', level: 'info', msg });
}

const checked = new WeakMap<
  DefinitionLayer[],
  { given: unknown; found: Map<HeldDefinition, PbError | undefined> }
>();
/**
 * What is wrong with a type of these layers, asked once while they stand: blocks of two profiles that take
 * turns put each in force again and again.
 */
function wrongWith(layers: DefinitionLayer[], { held }: TypeEntry, check: () => void): PbError | undefined {
  const given = givenGrammar();
  let its = checked.get(layers);
  if (!its || its.given !== given) checked.set(layers, (its = { given, found: new Map() }));
  const { found: had } = its;
  if (!had.has(held)) {
    let error: PbError | undefined;
    try {
      check();
    } catch (e) {
      if (!(e instanceof PbError)) throw e;
      error = e;
    }
    had.set(held, error);
  }
  return had.get(held);
}

/** The layers whose element types are in force. */
let typesFor: DefinitionLayer[] | undefined;

const inFile = (t: TypeEntry, e: PbError): PbError =>
  new PbError('E_CONFIG', `${t.held.own.file}: ${e.message}`, {
    ...(e.possibleCause ? { possibleCause: e.possibleCause } : {}),
    ...(e.candidates ? { candidates: e.candidates } : {}),
  });

interface TypeEntry {
  name: string;
  def: Partial<Category>;
  /** Where it comes from, as the run log says it. */
  from: string;
  held: HeldDefinition;
}

/** The element types a chain puts in force: the project's own, those of the profiles inside, and the ones switched off. */
function foldTypes(layers: DefinitionLayer[]): { own: TypeEntry[]; profile: TypeEntry[]; off: string[] } {
  const own = new Map<string, TypeEntry>();
  const profile = new Map<string, TypeEntry>();
  const off = new Set<string>();
  for (const l of layers)
    for (const h of [...l.included, ...l.held]) {
      if (h.kind !== 'type') continue;
      const k = h.key.toLowerCase();
      if (!h.parts) {
        own.delete(k);
        profile.delete(k);
        off.add(k);
        continue;
      }
      off.delete(k);
      const root = l.profile === ROOT_PROFILE;
      const from = root ? 'default' : `profile:${[l.profile, ...(h.through ?? [])].join(' > ')}`;
      (root ? own : profile).set(k, { name: h.key, def: typeOf(h.parts), from, held: h });
    }
  return { own: [...own.values()], profile: [...profile.values()], off: [...off] };
}

let handedFor: unknown;
/** Hand the definitions in force to the modules that use them, each kind to its own. */
function handOver(layers: DefinitionLayer[]): void {
  if (layers === handedFor) return;
  handedFor = layers;
  const parts = <T>(kind: string) =>
    profileDefinitions(kind).map((h): [string, T | undefined] => [h.key, h.parts as T | undefined]);
  setProfileShortcuts(parts<KeysBySystem>('shortcut'));
  setProfileIconNames(parts<{ names: string[] }>('icon').map(([m, p]) => [m, p?.names]));
  setProfileSecretFields(parts<SecretFieldDef>('secret field'));
  // A service's health check is its address and calls; a service defined only by its fields has none.
  setProfileServices(
    Object.fromEntries(
      parts<{ address?: string; calls?: string[] }>('service').filter(([, p]) => p?.address || p?.calls),
    ) as never,
  );
  setNamedSelectors(
    Object.fromEntries(
      parts<{ query: string; threshold?: number }>('named selector').flatMap(([n, p]) => (p ? [[n, p]] : [])),
    ),
  );
  setOverrides(
    profileDefinitions('tree correction').flatMap((h) =>
      h.parts ? [{ ...(h.parts as Override), file: h.own.file }] : [],
    ),
  );
  setProjectFunctions(functionsOf(profileDefinitions('template function')));
}

/**
 * What `look` gives with a profile in force as a run under it has it, told which of its definitions
 * are refused; the one in force before is put back. A profile that does not load fails here, with its own
 * reason.
 */
export function underProfile<T>(
  cwd: string,
  name: string | undefined,
  look: (refused: RefusedDefinition[]) => T,
): T {
  const before = inForce?.name;
  settled++;
  try {
    putInForce(name, cwd);
    return look(inForce?.refused ?? []);
  } finally {
    settled--;
    putInForce(before === ROOT_PROFILE ? '' : before, cwd);
  }
}

/** Read steps as a step does that a named profile is switched on for: its element types and its words in force. */
export const readUnder = <T>(cwd: string, name: string | undefined, read: () => T): T =>
  name === undefined ? read() : underProfile(cwd, name, () => withNamedProfile(name, read));

/**
 * Put the project's definitions in force for a tool: the profile named, or the one the settings name.
 * Every definition that loads is there, and those refused are given back, each with its reason.
 */
export function loadDefinitions(
  cwd: string,
  name: string | undefined = profileSetting(),
): RefusedDefinition[] {
  putInForce(name, cwd);
  return inForce?.refused ?? [];
}

// A command that reads a template knows the project's functions and users, as a line of a test does.
onCommandReads((cwd) => void loadDefinitions(cwd));

/** The same as a run loads them: one that is refused stops it. */
export const needDefinitions = (cwd: string): void => void ensureProfile(profileSetting(), cwd);

function profileSetting(): string | undefined {
  try {
    return currentSettings().profile as string | undefined;
  } catch {
    return undefined;
  }
}

/** Write the profile's settings block back, keeping everything else on it. */
function writeSettings(cwd: string, name: string, s: Record<string, unknown>): string {
  const dir = profileDir(cwd, name) ?? join(cwd, PROFILES_DIR, name);
  mkdirSync(dir, { recursive: true });
  const f = join(dir, PROFILE_FILE);
  writeBlockFile(f, 'profile', s, PROFILE_INTRO, toPosix(relative(cwd, f)));
  profilesChanged();
  return toPosix(relative(cwd, f));
}

/**
 * Write the settings on a profile's settings block: the whole map of settings, as for the master
 * block; how the profile is made (includes, ordered, winners) is kept.
 */
export function writeProfileSettings(
  cwd: string,
  name: string,
  settings: Record<string, unknown>,
): { file: string; settings: Record<string, unknown> } {
  needProfile(cwd, name);
  const was = profileSettings(cwd, name);
  checkSettings(splitProfile(settings).settings, `profiles/${name}/${PROFILE_FILE}`);
  const kept = Object.fromEntries(
    Object.entries(was).filter(([k]) => ['includes', 'ordered', 'winners'].includes(k)),
  );
  const s = { ...kept, ...settings };
  return { file: writeSettings(cwd, name, s), settings: s };
}

/** Make a profile where there is none: its folder, with a settings block that sets nothing yet; the folder. */
export function makeProfile(cwd: string, name: string): string {
  if (!profileDir(cwd, name)) writeSettings(cwd, name, {});
  return profileDir(cwd, name)!;
}

/** Settle a clash on the profile's settings block: a winner for one type, or the includes' order. */
export function settleProfile(
  cwd: string,
  name: string,
  how: { type?: string; winner?: string; ordered?: boolean },
): { file: string; settings: Record<string, unknown> } {
  needProfile(cwd, name);
  const s = profileSettings(cwd, name);
  if (how.ordered !== undefined) s.ordered = how.ordered;
  if (how.type) {
    const w = { ...((s.winners as Record<string, string>) ?? {}) };
    if (how.winner) w[how.type] = how.winner;
    else delete w[how.type];
    if (Object.keys(w).length) s.winners = w;
    else delete s.winners;
  }
  return { file: writeSettings(cwd, name, s), settings: s };
}

/**
 * Include a folder or a shipped pack in a profile: by reference (a line on the settings block), or
 * as a copy (its types written into the profile, a file each, saying where they came from).
 */
export function includeInProfile(
  cwd: string,
  name: string,
  from: string,
  opts: { copy?: boolean; version?: string } = {},
): { file?: string; files?: string[]; copied?: number } {
  const ref = readInclude(from);
  if (!ref) throw new PbError('E_INPUT', `cannot read the include "${from}"`);
  if (opts.version) ref.version = opts.version;
  if (ref.pack && !PACKS[ref.pack.toLowerCase()])
    throw new PbError('E_NOT_FOUND', `no built-in profile "${ref.pack}"`, { candidates: Object.keys(PACKS) });
  if (ref.profile) needProfile(cwd, ref.profile);
  makeProfile(cwd, name);
  if (opts.copy) {
    const types = ref.pack
      ? Object.entries(PACKS[ref.pack.toLowerCase()].types ?? {})
      : showProfile(cwd, ref.profile!).types.map((t) => [t.name, t.def] as const);
    const kind = kinds().find((k) => k.id === 'type')!;
    const files = writeDefinitions(
      cwd,
      name,
      (types as [string, Category][]).map(([key, { pack: _p, ...def }]) => ({
        kind,
        key: key === key.toLowerCase() ? titled(key) : key,
        parts: { ...def, copied: copiedFrom(includeName(ref)) },
      })),
    );
    return { files, copied: files.length };
  }
  const s = profileSettings(cwd, name);
  const list = Array.isArray(s.includes) ? [...s.includes] : [];
  const n = includeName(ref);
  if (
    !list.some((x) => {
      const r = readInclude(x);
      return r && includeName(r).toLowerCase() === n.toLowerCase();
    })
  )
    list.push(
      ref.version ? (ref.pack ? { pack: ref.pack, version: ref.version } : { profile: ref.profile }) : n,
    );
  s.includes = list;
  return { file: writeSettings(cwd, name, s) };
}

// ---- The locale: a locale profile the profile includes, or none ----

/** The locale profiles PlayBlocks ships (us, ca, uk, au, eu). */
const LOCALES = Object.keys(PACKS).filter((k) => PACKS[k].locale);

/**
 * A profile's locale: the locale profile it includes, or none. Given a locale, it is set: written
 * first among the includes (none takes it out). Nothing is guessed from the machine.
 */
export function profileLocale(
  cwd: string,
  name: string,
  locale?: string,
): { profile: string; locale: string; choices: { name: string; label: string }[]; file?: string } {
  const choices = [
    { name: 'none', label: 'None' },
    ...LOCALES.map((k) => ({ name: k, label: PACKS[k].label ?? k })),
  ];
  const s = profileSettings(cwd, name);
  const list = Array.isArray(s.includes) ? [...s.includes] : [];
  const isLocale = (x: unknown) => {
    const p = readInclude(x)?.pack?.toLowerCase();
    return !!p && LOCALES.includes(p);
  };
  const now = readInclude(list.find(isLocale))?.pack?.toLowerCase() ?? 'none';
  if (locale === undefined) return { profile: name, locale: now, choices };
  const want = locale.trim().toLowerCase();
  if (want !== 'none' && !LOCALES.includes(want))
    throw new PbError('E_INPUT', `no locale "${locale}"`, { candidates: ['none', ...LOCALES] });
  const rest = list.filter((x) => !isLocale(x));
  s.includes = want === 'none' ? rest : [`builtin:${want}`, ...rest];
  if (!(s.includes as unknown[]).length) delete s.includes;
  return { profile: name, locale: want, choices, file: writeSettings(cwd, name, s) };
}

// ---- Trust in attributes: an ordinary setting on the profile's block ----

/** Which attributes the app's profile trusts or distrusts ("ids change on every build"). */
interface ProfileTrust {
  trust: string[];
  distrust: string[];
}

/** The `attributes:` setting of a profile's block, as written. */
export function profileTrust(cwd: string, name: string): ProfileTrust {
  const a = (profileSettings(cwd, name).attributes ?? {}) as { trust?: unknown; distrust?: unknown };
  const list = (v: unknown, k: string): string[] => {
    if (v === undefined) return [];
    if (!Array.isArray(v) || !v.every((x) => typeof x === 'string'))
      throw new PbError(
        'E_INPUT',
        `profiles/${name}/${PROFILE_FILE}: attributes.${k} is a list of attribute names`,
        {
          possibleCause:
            'the attribute lists may be written in another form (attributes:\n  trust: [data-testid]\n  distrust: [id])',
        },
      );
    return v as string[];
  };
  return { trust: list(a.trust, 'trust'), distrust: list(a.distrust, 'distrust') };
}

let trustNow: ProfileTrust = { trust: [], distrust: [] };

/** The attributes an identity may rest on: the usual ones and the profile's trusted, less its distrusted. */
export function trustedKeys(base: string[]): string[] {
  const out = [...new Set([...trustNow.trust, ...base])];
  return out.filter((k) => !trustNow.distrust.includes(k));
}

/** Set by ensureProfile (kept here so the trust lists follow the profile in force). */
function setTrustInForce(t: ProfileTrust): void {
  trustNow = t;
}

/** What profile.learn finds (the snapshot module's StructureFindings, as plain data). */
export interface LearnedLike {
  environments: string[];
  attributes: { key: string; verdict: string; why: string }[];
  groups: unknown[];
  sections: unknown[];
}

/**
 * Write what was learned into the profile's block: the evidence under `learned:`, and each attribute
 * not yet placed by the person into `attributes.trust` (verdict strong) or `attributes.distrust`.
 * An attribute already in either list stays where the person put it.
 */
export function writeLearned(
  cwd: string,
  app: string,
  f: LearnedLike,
): { file: string; settings: Record<string, unknown> } {
  const name = profileDir(cwd, app)?.split(/[\\/]/).pop() ?? app;
  const s = profileSettings(cwd, name);
  const t = profileTrust(cwd, name);
  const placed = new Set([...t.trust, ...t.distrust]);
  for (const a of f.attributes) {
    if (placed.has(a.key)) continue;
    (a.verdict === 'strong' ? t.trust : t.distrust).push(a.key);
  }
  s.attributes = { trust: t.trust, distrust: t.distrust };
  s.learned = f;
  return { file: writeSettings(cwd, name, s), settings: s };
}

/**
 * An identity fallback: found again by text, labels or position, not by a trusted
 * attribute. An info line in the run log; with the evaluation setting `profileEvaluation` on
 * (vetting a new profile), a warning starting "identity review:" that the dashboard lists.
 */
export function identityFallback(what: string, how = 'text, labels and position'): void {
  let review = false;
  try {
    review = currentSettings().profileEvaluation;
  } catch {
    // outside a run
  }
  recordEvent({
    type: 'log',
    level: review ? 'warn' : 'info',
    msg: `${review ? 'identity review: ' : ''}identity fallback: ${what} found again by ${how}, no trusted attribute`,
  });
}

/**
 * A step leaning on an attribute the profile marks untrustworthy (an attribute check, a page query
 * naming it): a warning in the run log.
 */
export function warnIfDistrusted(what: string): void {
  for (const k of trustNow.distrust) {
    const re = new RegExp(`(^|[^\\w-])${k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^\\w-]|$)`);
    if (re.test(what))
      recordEvent({
        type: 'log',
        level: 'warn',
        msg: `leans on "${k}", which the profile marks untrustworthy: ${what}`,
      });
  }
}

/** The profile builder's catalog map, a block: profiles/<App>/catalog-map.ts. */
const CATALOG_MAP_FILE = 'catalog-map.ts';
/** A profile's catalog map file, or undefined. */
export function catalogMapFile(cwd: string, name: string): string | undefined {
  const dir = profileDir(cwd, name) ?? join(cwd, PROFILES_DIR, name);
  return existsSync(join(dir, CATALOG_MAP_FILE)) ? join(dir, CATALOG_MAP_FILE) : undefined;
}

/** A profile's catalog map as written, or undefined. */
export function readCatalogMap(cwd: string, name: string): Record<string, unknown> | undefined {
  const f = catalogMapFile(cwd, name);
  if (!f) return undefined;
  return readBlockFile(f, 'catalogMap', toPosix(relative(cwd, f)))?.header;
}

/** Write a profile's catalog map block; returns the file. */
export function writeCatalogMap(cwd: string, name: string, map: Record<string, unknown>): string {
  const f = join(makeProfile(cwd, name), CATALOG_MAP_FILE);
  if (existsSync(f)) rmSync(f);
  writeBlockFile(
    f,
    'catalogMap',
    map,
    `// The catalog mapped onto ${name} (profile.map; rerun with --again after an upgrade). A block.\n`,
    toPosix(relative(cwd, f)),
  );
  return f;
}
