// The one look-up of a name, which everything that reads one asks: a reference in a template, `data.get`
// and the value panel. A name is looked for in the override layer; in the maps around the step, the
// nearest first, out to the test's; in the worker's and the run's, among the project's definitions, and in
// the data files. The first that has it answers, and an index picks among that map's entries alone. The
// ledger is none of these: it is asked only where it is named (`{{ledger: service}}`, `data.ledger`).
import { masked } from '../registry/index.ts';
import { currentScope } from './context.ts';
import { catalogKeys, fileValue } from './catalog.ts';
import {
  definitionNames,
  globalDefinition,
  onlyAsked,
  scopeDefinition,
  useDefinition,
} from './definitions.ts';
import { overrideNames, overrideValue } from './layers.ts';
import { ledgerMap } from './ledger.ts';
import { returned, ValueMap } from './map.ts';
import { isMissing, MISSING, parsePath, type PathPart, walk } from './path.ts';
import { runMap } from './runstore.ts';
import { type Scope, type ScopeKind, useLookUp } from './scope.ts';
import { canonicalTreeNames, strictRoot, treeNameKey, treeNames, treeValue } from './tree.ts';
import { copyKept } from './written.ts';

/** Where a name was found, as a reference pins it: `{{test: total}}`. */
type Layer = 'override' | 'step' | 'test' | 'run' | 'data' | 'ledger';

/** What a name is. */
interface NameFound {
  /** Its value: the latest saved. A step's own map, where the name is its key. */
  value: unknown;
  /** Everything saved under it in the map that answered, oldest first; none for what is not saved. */
  entries?: unknown[];
  /** Who wrote each entry, where the name is kept per writer. */
  writers?: string[];
  /** The first of the entries its last save kept together, where that kept several. */
  together?: number;
  layer: Layer;
}

interface LookIn {
  /** The layers to look in, in this order; without them, every one. */
  layers?: readonly string[];
  /** The project whose data files are read. */
  cwd?: string;
}

const saved = (map: ValueMap, name: string, layer: Layer, shared = false): NameFound | undefined => {
  if (!map.has(name)) return undefined;
  const value = map.read(name);
  const writers = map.writers(name);
  const together = map.together(name);
  const own = shared ? copyKept : <T>(v: T): T => v;
  return {
    value: own(value),
    ...(value instanceof ValueMap ? {} : { entries: own(map.all(name)) }),
    ...(writers ? { writers } : {}),
    ...(together === undefined ? {} : { together }),
    layer,
  };
};

const layerOf = (kind: ScopeKind): Layer => (kind === 'step' || kind === 'test' ? kind : 'run');

/** A name in the maps around a scope, the nearest first; of one layer alone, where it is given. */
function around(name: string, from: Scope, only?: string): NameFound | undefined {
  for (let s: Scope | undefined = from; s; s = s.parent) {
    const layer = layerOf(s.kind);
    if (only && layer !== only) continue;
    const found = saved(s.map, name, layer);
    if (found) return found;
    // A step's own definition: worked out now, as its own logic decides.
    const def = scopeDefinition(s, name);
    if (def) return { value: useDefinition(def, from).value, layer };
  }
  return undefined;
}

/** The map that a saved name is read from, where nothing nearer defines it; `layers`: those it is looked up in alone. */
export function mapHolding(name: string, from: Scope, layers?: readonly string[]): ValueMap | undefined {
  for (let s: Scope | undefined = from; s; s = s.parent) {
    if (layers && !layers.includes(layerOf(s.kind))) continue;
    if (s.map.has(name)) return s.map;
    if (scopeDefinition(s, name)) return undefined;
  }
  return (!layers || layers.includes('run')) && runMap().has(name) ? runMap() : undefined;
}

/** What the ledger holds under a name. It never fills a template in an entry: that is what another run said. */
export const inLedger = (name: string): NameFound | undefined => saved(ledgerMap(), masked(name), 'ledger');

/** What a path gives in the ledger: the latest entry under a name, or by an index (`service[0]`) another one. */
export function readLedger(path: string): unknown {
  const [name, ...rest] = parsePath(path);
  const found = inLedger(String(name));
  const v = found && walk(typeof rest[0] === 'number' ? found.entries : found.value, rest);
  return isMissing(v) ? undefined : v;
}

/** When a name was saved last. */
interface WhenSaved {
  at: string;
  /** What it holds; none where it was let go since. A step's own map, where the name is its key. */
  holds?: { value: unknown };
  /** It is a part of what was saved then (`order.status`), and nothing keeps when that part was. */
  part?: true;
}

/**
 * When what a path names was saved last, in the maps a reference to it would read, or in the ledger; undefined
 * for what nobody saved: a definition, a data file and an override are none's save.
 */
export function whenSaved(
  path: string,
  {
    layers,
    ledger,
    from = currentScope(),
  }: { layers?: readonly string[]; ledger?: boolean; from?: Scope } = {},
): WhenSaved | undefined {
  const [head, ...rest] = parsePath(path).map(String);
  let name = ledger ? masked(head) : head;
  let map = ledger ? ledgerMap() : (mapHolding(name, from, layers) ?? mapLeft(name, from, layers));
  while (rest.length) {
    const inside: unknown = map?.latest(name)?.value;
    if (!(inside instanceof ValueMap)) break;
    [map, name] = [inside, rest.shift()!];
  }
  const at = map?.latest(name)?.at ?? map?.gone.get(name);
  if (!map || !at) return undefined;
  const part = rest.length ? { part: true as const } : {};
  if (!map.has(name)) return { at, ...part };
  const value = walk(map.read(name), rest);
  return isMissing(value) ? undefined : { at, holds: { value }, ...part };
}

/** The map a name was let go in, where nothing has it now. */
function mapLeft(name: string, from: Scope, layers?: readonly string[]): ValueMap | undefined {
  for (let s: Scope | undefined = from; s; s = s.parent) {
    if (layers && !layers.includes(layerOf(s.kind))) continue;
    if (s.map.gone.has(name)) return s.map;
    if (scopeDefinition(s, name)) return undefined;
  }
  return !layers || layers.includes('run') ? runMap() : undefined;
}

/** What the run holds past its scopes: what is saved to it by any test, then the project's definitions. */
function ofRun(name: string, from: Scope): NameFound | undefined {
  const found = saved(runMap(), name, 'run', true);
  if (found) return found;
  const def = globalDefinition(name);
  return def && { value: useDefinition(def, from).value, layer: 'run' };
}

/** The data files: the data tree, and (only when the project has no data/ folder) every data file by its name. */
function ofFiles(name: string, cwd = process.cwd()): NameFound | undefined {
  const v = treeValue(name, cwd) ?? (strictRoot(cwd) ? undefined : fileValue(name, cwd));
  return v === undefined ? undefined : { value: copyKept(v), layer: 'data' };
}

function ofOverride(name: string): NameFound | undefined {
  const o = overrideValue(name);
  return o.found ? { value: o.value, layer: 'override' } : undefined;
}

/** Look a name up from where a scope stands. Undefined when nothing has it. */
export function lookUp(name: string, from: Scope = currentScope(), o: LookIn = {}): NameFound | undefined {
  if (!o.layers) return ofOverride(name) ?? around(name, from) ?? ofRun(name, from) ?? ofFiles(name, o.cwd);
  for (const layer of o.layers) {
    const found =
      layer === 'override'
        ? ofOverride(name)
        : layer === 'data'
          ? ofFiles(name, o.cwd)
          : (around(name, from, layer) ?? (layer === 'run' ? ofRun(name, from) : undefined));
    if (found) return found;
  }
  return undefined;
}

/**
 * What a path is a part of: the name it starts from, or, where that is a group that keeps names of its own
 * (`pay.rows`), the name there; with what is left of the path past it.
 */
export function lookUpAlong(path: string, from?: Scope, o?: LookIn): { found?: NameFound; rest: PathPart[] } {
  const [head, ...rest] = parsePath(path);
  let found = lookUp(String(head), from, o);
  while (found?.value instanceof ValueMap && typeof rest[0] === 'string' && found.value.has(rest[0]))
    found = saved(found.value, String(rest.shift()), found.layer);
  return { found, rest };
}

// What is read may hold a template: the template module hands in what fills it, which data cannot import. In
// what was `saved`, `{{it}}` is what it was for the line that saved it, and never the reader's own.
let fill: (value: unknown, where: string, saved: boolean) => unknown = (v) => v;
export function useFill(fn: typeof fill): void {
  fill = fn;
}
/** Data with each template in it filled now, as what is saved is where it is read; `where` names it. */
export const filledNow = (value: unknown, where: string): unknown => fill(value, where, false);

/**
 * What a path leads to in what a name is, `kept` by a save or not: an index right after a name saved more than
 * once gives an entry of it.
 */
function follow(
  value: unknown,
  entries: unknown[] | undefined,
  path: PathPart[],
  where: string,
  kept: boolean,
): unknown {
  const [next, ...rest] = path;
  if (typeof next === 'number' && entries && entries.length > 1)
    return walk(entries, [next]) === MISSING
      ? MISSING
      : follow(entries.at(next), undefined, rest, where, kept);
  if (!(value instanceof ValueMap)) {
    const v = walk(value, path);
    return isMissing(v) ? v : fill(v, where, kept);
  }
  if (next === undefined) return returned(value, (v, at) => fill(v, `${where}.${at}`, true));
  // One map is a list of one, as any one value is.
  if (typeof next === 'number')
    return next === 0 || next === -1 ? follow(value, undefined, rest, where, true) : MISSING;
  const name = String(next);
  if (!value.has(name)) return MISSING;
  const v = value.read(name);
  return follow(v instanceof ValueMap ? v : copyKept(v), value.all(name), rest, where, true);
}

/** The names of a path as the data tree spells them, as far as it leads through names. */
function spelled(path: PathPart[]): PathPart[] {
  const end = path.findIndex((p) => typeof p === 'number');
  const names = (end < 0 ? path : path.slice(0, end)).map(String);
  return [...canonicalTreeNames(names), ...path.slice(names.length)];
}

function readFrom(path: string, from: Scope): unknown {
  const parts = parsePath(path);
  const found = lookUp(String(parts[0]), from);
  if (!found) return MISSING;
  const [, ...rest] = found.layer === 'data' ? spelled(parts) : parts;
  return found.layer === 'override'
    ? walk(found.value, rest)
    : follow(found.value, found.entries, rest, path, !!found.entries);
}

/** The names of all that is saved and seen from a scope, the outermost first: the run's, those around it, the overrides. */
function savedNames(from: Scope): string[] {
  const maps = [runMap()];
  for (let s: Scope | undefined = from; s; s = s.parent) maps.splice(1, 0, s.map);
  return [...new Set([...maps.flatMap((m) => m.names()), ...overrideNames()])];
}

/** Every name the look-up knows from a scope. Nothing is read, and no definition is worked out. */
export function namesSeen(from: Scope = currentScope(), cwd = process.cwd()): string[] {
  const strict = strictRoot(cwd);
  const files = strict ? [] : catalogKeys(cwd).filter((e) => e.kind === 'data');
  // With no data folder the tree is the whole project: of that, what holds a data file.
  const hold = new Set(files.map((e) => treeNameKey(e.file.split('/')[0])));
  const names = [
    ...savedNames(from),
    ...definitionNames(from),
    ...treeNames(cwd).filter((n) => strict || hold.has(treeNameKey(n))),
    ...files.map((e) => e.key),
  ];
  return [...new Set(names)].filter((k) => !k.startsWith('$'));
}

useLookUp({
  names: savedNames,
  get(path, from) {
    const v = readFrom(path, from);
    return isMissing(v) ? undefined : v;
  },
  has: (path, from) => onlyAsked(() => !isMissing(readFrom(path, from))),
});
