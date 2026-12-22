import { existsSync, readFileSync } from 'node:fs';
import { TIME_FUNCTIONS } from './times.ts';
import { test as base } from '@playwright/test';
import {
  applyChanges,
  catalog,
  changesOf,
  currentScope,
  getTestScope,
  openAll,
  isDelta,
  onSecretValue,
  canonicalTreeNames,
  copyKept,
  dataFile,
  isWrittenValue,
  linkedEntries,
  entryValue,
  fileValue,
  finishedStep,
  isMissing,
  overrideValues,
  parsePath,
  readRunStore,
  type Scope,
  strictRoot,
  treeValue,
  type WrittenValue,
  writeKept,
  AsyncDefinitionNeeded,
  beginDefinitionAttempt,
  endDefinitionAttempt,
  settleDefinition,
  globalDefinition,
  scopeDefinition,
  useDefinition,
  useSaveSeal,
  walk,
  useStoredSecrets,
  fromJson,
} from '../data/index.ts';
import {
  isOf,
  Kept,
  KeptThing,
  localeNow,
  readAsOf,
  readValue,
  standsFor,
  textOf,
  valueTypeDef,
  valueTypeNames,
  writtenAlike,
} from '../lexicon/index.ts';
import { local as localPath } from '../paths/index.ts';
import { PbError } from '../registry/index.ts';
import { prepareReferences, rewriteOperators } from './exprpre.ts';
import { type Begun, holdsValue, MASK, maskAll, type Masked } from './masking.ts';

import {
  displayTagged,
  keepMasksOf,
  sealMasks,
  templateNote,
  unwrapRaw,
  useMaskAdd,
  useMaskDrop,
  useMaskOwner,
} from './tagged.ts';
import { JSONATA_FUNCTIONS, readAsType, type Takes, typeOfFunction } from './typedops.ts';
import {
  compileQuery,
  queryFunctionNames,
  queryName,
  registerQueryFunction,
  rootNames,
  runQuery,
} from './query.ts';
import { hasValue, isExpression, sourceName, toQuery, truthy } from './reading.ts';
import { addSource, HISTORY_PICKS, LAYERS, type Layer, readHead, SOURCES, scan } from './reference.ts';

export interface ResolveOptions {
  /** Values looked up before the data scopes. */
  values?: Record<string, unknown>;
  /** Object for `config:` references. Default: the running test's config and project `use`. */
  config?: Record<string, unknown>;
  /** Base folder for `file:` references. */
  cwd?: string;
  /** Mask secret and masked values, for logs and records. */
  display?: boolean;
  /** Applied to each inserted value in text (an XML body escapes <, & and quotes). */
  escape?: (text: string) => string;
}

/** A source returns the value for a key, or undefined when it has none. */
type Source = (key: string, opts: ResolveOptions) => unknown;
/** What a source is, and a reference that reads from it. */
interface SourceSaid {
  about: string;
  example: string;
  /**
   * What a reference to a key with no value fails with; none: it is unfilled, as any reference is. An
   * expression may still give a value for that case ($default).
   */
  unset?: (key: string) => string;
  /** The part of its value a key alone stands for ({{settings: level}} is level.steps), where there is one. */
  part?: (key: string) => string | undefined;
}

const sources = new Map<string, Source>();
/** What each source says of itself. */
const sourcesSaid = new Map<string, SourceSaid>();
const secretProviders: ((name: string) => string | undefined)[] = [];

/** Names answered before any layer ({{it}}: the phrase just before); undefined means none now. */
const providedNames = new Map<string, () => unknown>();
export function registerName(name: string, fn: () => unknown): void {
  providedNames.set(name, fn);
}

/** Add a source, read as {{prefix: key}}, with what it is and a reference that reads from it. */
export function registerSource(prefix: string, said: SourceSaid, fn: Source): void {
  if (!/^[a-z][a-z0-9-]*$/.test(prefix)) throw new PbError('E_INPUT', `bad source prefix "${prefix}"`);
  sources.set(prefix, fn);
  sourcesSaid.set(prefix, said);
  // The reference reader (and through it the pills) knows it as a source.
  addSource(prefix);
}

export function registerSecretProvider(fn: (name: string) => string | undefined): void {
  secretProviders.push(fn);
}

const secretListeners: ((values: string[]) => void)[] = [];

/** Be told about new secret values, those that came at once together (run records use this to mask across processes). */
export function onSecret(fn: (values: string[]) => void): void {
  secretListeners.push(fn);
}

/**
 * The mask map (decided): every value that gets the mark
 * (a value saved under a secret key, $mask(...), a secret: reference, a PLAYBLOCKS_SECRET_ variable)
 * goes in under its own fixed, generated id and stays there. A value's life follows the key's
 * scope: one saved for a test is dropped when that test ends, one for the run stays. Each entry
 * says whether it is also blanked in screenshots and whether it is masked in any case.
 */
interface MaskEntry {
  id: string;
  value: string;
  /** Blanked on the page for the instant of each screenshot (on by default). */
  screens: boolean;
  /** Masked whatever its case ("Hunter2" and "HUNTER2"). */
  anyCase: boolean;
  /** The test it belongs to; none: the whole run. */
  owner?: object;
  /** How it begins is masked too, from so many letters on, while this test runs (`maskBeginnings`). */
  begun?: { least: number; owner?: object };
  /** The same value as a page writes it (`maskAs`), each masked by itself. */
  written?: Set<string>;
  /** Which masks there were (`maskStamp`) once pictures were searched for it. */
  hiddenAt?: number;
}

const masks = new Map<string, MaskEntry>();
let maskSeq = 0;
let maskTimes = 0;

/** Another number each time what is masked changes: what was masked before it is masked again. */
export const maskStamp = (): number => maskTimes;

let warnedShort = false;
let maskShort: () => boolean = () => false;

/** Whether values shorter than 3 characters are masked in free text (the maskShortValues setting). */
export function useMaskShort(fn: () => boolean): void {
  maskShort = fn;
}

interface MaskOptions {
  /** Masked only by a [~mask: …~] tag: unmasking takes it out of the map again. */
  fromTag?: boolean;
  /** False: only its text is masked, until something of the test uses it as a secret. */
  screens?: boolean;
  anyCase?: boolean;
  owner?: object;
}

/** Put a value in the mask map (lists and maps are walked down: each single value goes in). */
export function addSecret(value: unknown, o: MaskOptions = {}): void {
  const added: string[] = [];
  const walk = (v: unknown): void => {
    if (v instanceof Kept) {
      // How it is written, and how it came.
      walk(standsFor(v));
      walk(readAsOf(v)?.original);
    } else if (v && typeof v === 'object') Object.values(v).forEach(walk);
    else if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') {
      const text = String(v).trim();
      if (addText(text, o) && text.length >= 3) added.push(text);
    }
  };
  walk(value);
  if (added.length) for (const fn of secretListeners) fn(added);
}

/** One value, new or not: white space at its ends (a line break `echo` writes after it) is no part of the secret. */
function addText(value: string, o: MaskOptions): boolean {
  if (!value) return false;
  if (value.length < 3 && !warnedShort && !maskShort()) {
    // Say so once instead of staying silent.
    warnedShort = true;
    process.emitWarning(
      'a secret shorter than 3 characters is masked where it is used as a secret, but not inside free text (logs, page text) unless the maskShortValues setting is on',
      { code: 'PLAYBLOCKS_SHORT_SECRET' },
    );
  }
  const had = masks.get(value);
  if (had && !o.fromTag) tagMasked.delete(value);
  if (had) {
    // Once masked for the run, it stays masked for the run.
    if (!o.owner) had.owner = undefined;
    if (o.anyCase && !had.anyCase) {
      had.anyCase = true;
      maskTimes++;
    }
    if (o.screens !== false && !had.screens) {
      had.screens = true;
      had.hiddenAt = ++maskTimes;
    }
    return false;
  }
  if (!o.fromTag) tagMasked.delete(value);
  else tagMasked.add(value);
  maskTimes++;
  masks.set(value, {
    id: `m${++maskSeq}`,
    value,
    screens: o.screens !== false,
    ...(o.screens !== false ? { hiddenAt: maskTimes } : {}),
    anyCase: !!o.anyCase,
    ...(o.owner ? { owner: o.owner } : {}),
  });
  return true;
}

/**
 * What a line itself says is a secret, a value written in it and masked there
 * (`{{$mask("hunter2")}}`, `[~mask: hunter2~]`): known before the line runs, so nothing that tells the
 * line (its title, its log) shows it.
 */
export function maskWritten(line: string): void {
  sealMasks(line);
  for (const p of scan(line))
    if (p.kind === 'ref')
      for (const m of p.raw.matchAll(
        /\$mask\(\s*(?:"((?:\\.|[^"\\])*)"|'((?:\\.|[^'\\])*)'|(-?\d+(?:\.\d+)?))\s*\)/g,
      ))
        addSecret((m[1] ?? m[2] ?? m[3]).replace(/\\(["'\\])/g, '$1'));
}

useSaveSeal((v, inTest) => {
  const sealed = sealMasks(v);
  // Saved for the worker or the run: the masked texts inside it stay for the run, and so do the
  // secrets that are a text or a number of it.
  if (!inTest) {
    const said = writeKept(sealed);
    keepMasksOf(said);
    keepSecretsIn(said);
  }
  return sealed;
});
function keepSecretsIn(v: unknown): void {
  if (v && typeof v === 'object') for (const x of Object.values(v)) keepSecretsIn(x);
  const m = typeof v === 'string' || typeof v === 'number' ? masks.get(String(v).trim()) : undefined;
  if (m) m.owner = undefined;
}

/** Values in the map only because a mask tag hid them. */
const tagMasked = new Set<string>();
// A PLAYBLOCKS_SECRET_ variable is a secret from the start, in every process of a run: a project's own
// code may read it and say it (in an error, a log line) before any step does.
for (const [k, v] of Object.entries(process.env))
  if (k.startsWith('PLAYBLOCKS_SECRET_')) addSecret(v, { screens: false });
useMaskAdd((v) => addSecret(v, { fromTag: true }));
// A masked text belongs to the test running when it was masked.
useMaskOwner(() => getTestScope());
useMaskDrop((v) => {
  if (tagMasked.delete(v.trim()) && masks.delete(v.trim())) maskTimes++;
});

type BeginListener = (value: string, least: number, beginnings: string[]) => void;
const beginListeners: BeginListener[] = [];

/** Be told of a value once how it begins is masked too: from how many letters on, and each beginning. */
export function onBeginnings(fn: BeginListener): void {
  beginListeners.push(fn);
}

/** The most letters of a beginning told on: a page shows no more of a long token in a line. */
const TOLD_LETTERS = 200;

/**
 * A page repeats a masked value as it is typed: how it begins is masked too, from `least` letters on,
 * wherever the value is and while the test runs.
 */
export function maskBeginnings(value: string, least: number, owner?: object): void {
  const m = masks.get(value);
  if (!m) return;
  const had = m.begun?.least ?? Infinity;
  if (least >= had || least >= value.length) return;
  m.begun = { least, ...(owner ? { owner } : {}) };
  maskTimes++;
  for (const w of m.written ?? []) maskBeginnings(w, least, owner);
  const told = Array.from({ length: Math.min(value.length, TOLD_LETTERS) - least }, (_, i) =>
    value.slice(0, least + i),
  );
  for (const fn of beginListeners) fn(value, least, told);
}

/**
 * A page writes a masked value its own way (in capitals, in groups of four): that text is the same
 * secret, masked where it stands for as long as the test runs, and how it begins as the value's does.
 */
export function maskAs(value: string, written: string, owner?: object): void {
  const as = written.trim();
  addSecret(as, owner ? { owner } : {});
  const m = masks.get(value);
  if (!m || as === value) return;
  (m.written ??= new Set()).add(as);
  if (m.begun) maskBeginnings(as, m.begun.least, m.begun.owner);
}

/** The mask map without its values: id, length, and the two attributes. */
export function maskMap(): {
  id: string;
  length: number;
  screens: boolean;
  anyCase: boolean;
  run: boolean;
}[] {
  return [...masks.values()].map((m) => ({
    id: m.id,
    length: m.value.length,
    screens: m.screens,
    anyCase: m.anyCase,
    run: !m.owner,
  }));
}

/**
 * The values to blank on the page for a screenshot (only inside this process; never logged); of those
 * known only `since` a stamp, what a picture taken then may show in clear.
 */
export function screenMasks(since = -1): { value: string; anyCase: boolean }[] {
  const short = maskShort();
  return (
    [...masks.values()]
      .filter((m) => m.screens && (short || m.value.length >= 3) && (m.hiddenAt ?? 0) > since)
      // A text with a longer beginning, or the whole, holds the shortest one masked.
      .map((m) => ({ value: m.begun ? m.value.slice(0, m.begun.least) : m.value, anyCase: m.anyCase }))
  );
}

/** A test ended: its own masked values leave the map (a run's stay). */
export function dropMasks(owner: object): void {
  maskTimes++;
  for (const [v, m] of masks)
    if (m.owner === owner) masks.delete(v);
    else if (m.begun?.owner === owner) m.begun = undefined;
}

// A value saved under a secret key is masked from then on, for as long
// as the key's scope lives.
onSecretValue((v: unknown, owner?: object) => addSecret(v, owner ? { owner } : {}));

// A value saved to the run may be read in another worker, which has to know what of it is a secret.
useStoredSecrets(
  (value) => {
    const texts: string[] = [];
    const walk = (v: unknown): void => {
      if (v && typeof v === 'object') Object.values(v).forEach(walk);
      else if (v !== null && v !== undefined) texts.push(String(v));
    };
    walk(value);
    return maskedValues()
      .filter((m) => texts.some((t) => holdsValue(t, m)))
      .map((m) => m.value);
  },
  (value) => addSecret(value),
);

/** What is masked in free text, made once until that changes: every line that is told asks it, of hundreds of values. */
interface MaskedNow {
  at: number;
  short: boolean;
  /** Each value, the longest first. */
  whole: readonly Masked[];
  /** Those whose beginnings are masked too, each from so many of its letters on. */
  begun: readonly Begun[];
  /** The values alone. */
  values: ReadonlySet<string>;
}
let made: MaskedNow | undefined;
function maskedNow(): MaskedNow {
  const short = maskShort();
  if (made?.at !== maskTimes || made.short !== short) {
    const all = [...masks.values()];
    const whole = all
      .filter((m) => short || m.value.length >= 3)
      .sort((a, b) => b.value.length - a.value.length);
    made = {
      at: maskTimes,
      short,
      whole,
      begun: all.flatMap(({ value, anyCase, begun }) =>
        begun ? [{ value, anyCase, least: begun.least }] : [],
      ),
      values: new Set(whole.map((m) => m.value)),
    };
  }
  return made;
}

/** Every value masked in free text now, the longest first. */
export const maskedValues = (): readonly Masked[] => maskedNow().whole;

/** The values whose beginnings are masked too, each from so many of its letters on. */
export const maskedBeginnings = (): readonly Begun[] => maskedNow().begun;

/** Replace every masked value in text with ******, and nothing else: a tag in it stays as it is written. */
export const maskKnown = (text: string): string => maskAll(text, maskedValues(), maskedBeginnings());

/** The same for a text of PlayBlocks' own: a tagged span shows as its tag says, raw as written, mask only its key or dots. */
export function maskText(text: string): string {
  return text === MASK ? text : maskKnown(displayTagged(text));
}

/**
 * A JSON text with each text in it masked on its own, and its numbers as they are: over the whole of it,
 * a secret of a few digits is in many a time and a size, and one with a quote in it takes along the
 * quote that ends a text.
 */
export function maskJson(json: string): string {
  if (maskKnown(json) === json) return json;
  return json.replace(/"(?:[^"\\]|\\.)*"/g, (text) => {
    if (maskKnown(text) === text) return text;
    try {
      return JSON.stringify(maskKnown(JSON.parse(text) as string));
    } catch {
      return `"${MASK}"`;
    }
  });
}

/** The same for what a browser tells of its texts as drawn: a style may draw a value in other letters (capitals). */
export function maskDrawn(text: string): string {
  const drawn = <T extends { anyCase: boolean }>(m: T) => ({ ...m, anyCase: true });
  return maskAll(displayTagged(text), maskedValues().map(drawn), maskedBeginnings().map(drawn));
}

/** Mask secrets anywhere inside a JSON-like value. */
export function maskDeep<T>(value: T): T {
  if (typeof value === 'string') return maskText(value) as T;
  if (Array.isArray(value)) return value.map(maskDeep) as T;
  // What is told of a kept value is what it stands for.
  if (value instanceof Kept) return maskDeep(standsFor(value)) as T;
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, maskDeep(v)])) as T;
  }
  return value;
}

/** The number each masked value is, if any, read once while what is masked and the locale stay. */
let numbers: { of?: MaskedNow; mark?: string; read: Map<string, unknown>; all: Set<unknown> } = {
  read: new Map(),
  all: new Set(),
};

/**
 * The numbers a masked text is, however it is written (`7305918.50` is 7305918.5). Of more digits than
 * a number holds, the one nearest it: a reply that gives it as a number gives that one.
 */
function secretNumbers(): Set<unknown> {
  const of = maskedNow();
  const mark = localeNow().decimalMark;
  if (numbers.of === of && numbers.mark === mark) return numbers.all;
  const had = numbers.mark === mark ? numbers.read : undefined;
  const read = new Map<string, unknown>();
  for (const { value } of of.whole) {
    if (had?.has(value)) read.set(value, had.get(value));
    else {
      const r = readValue(value, 'number');
      read.set(value, r.ok ? r.plain : /^\d+$/.test(value) ? Number(value) : undefined);
    }
  }
  numbers = { of, mark, read, all: new Set([...read.values()].filter((n) => n !== undefined)) };
  return numbers.all;
}

/** The same for a value a test holds, whose numbers may be secrets too (`{{$mask(48151623)}}`): each a whole one. */
export function maskValue<T>(value: T): T {
  // A reply read from a secret holds hundreds: a text that is one as a whole is told by asking once.
  const whole = maskedNow().values;
  const numbers = secretNumbers();
  const walk = (v: unknown): unknown => {
    if (typeof v === 'number') return numbers.has(v) ? MASK : v;
    if (Array.isArray(v)) return v.map(walk);
    if (v instanceof Kept) return walk(standsFor(v));
    if (v && typeof v === 'object')
      return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)]));
    return typeof v === 'string' ? (whole.has(v) ? MASK : maskText(v)) : v;
  };
  return (whole.size ? walk(value) : maskDeep(value)) as T;
}

function testConfig(): Record<string, unknown> {
  try {
    const info = base.info();
    return { ...info.config, project: info.project, use: info.project.use };
  } catch {
    return {};
  }
}

function pathValue(root: unknown, path: string): unknown {
  if (!path) return root;
  const v = walk(root, parsePath(path));
  return isMissing(v) ? undefined : v;
}

// Built-in sources.
registerSource(
  'env',
  { about: 'An environment variable of the run.', example: '{{env: HOME}}' },
  (key) => process.env[key],
);
const SUITE = {
  about: 'In an ordered suite, the suite map: each test with its status, and the counts.',
  example: '{{suite: tests.Login.status}}',
};
registerSource('suite', SUITE, (key, o) => {
  const file = process.env.PLAYBLOCKS_SUITE_MAP;
  if (!file || !existsSync(file))
    throw new PbError('E_STATE', `{{suite: ${key}}} is only for tests run by an ordered suite`, {
      possibleCause:
        'this may be because the test was not run through its suite, so there is no suite map (suite.run <name> runs it with one)',
    });
  // A path into the map, or an expression over it ({{suite: (failed > 2)}}).
  return resolve(`{{(__m.${key.trim()})}}`, {
    ...o,
    values: { __m: fromJson(readFileSync(file, 'utf8')) },
  });
});
registerSource(
  'config',
  { about: "The running test's config and its project's use options.", example: '{{config: use.baseURL}}' },
  (key, o) => pathValue(o.config ?? testConfig(), key),
);
const FILE = {
  about: 'A file by its path from the data root, read strictly; a path after # reaches into it.',
  example: '{{file: apps/crm.yaml#prod.url}}',
};
registerSource('file', FILE, (key, o) => {
  const [file, path = ''] = key.split('#');
  const cwd = o.cwd ?? process.cwd();
  if (!strictRoot(cwd)) {
    // Without a data/ folder the data root is the project (any text file reads as text). The path is
    // checked as any written path is (the shared path utility).
    const full = localPath(file, cwd);
    if (!existsSync(full)) return undefined;
    if (!/\.(ya?ml|json|[cm]?[jt]s)$/i.test(file)) return pathValue(readFileSync(full, 'utf8'), path);
  }
  return pathValue(resolveData(dataFile(file, cwd), o, file), path);
});
const KEY = {
  about: 'A key a file declares for itself with $key, found anywhere in the project.',
  example: '{{key: createOrder}}',
};
registerSource('key', KEY, (key, o) => {
  const cwd = o.cwd ?? process.cwd();
  const parts = parsePath(key);
  const head = String(parts[0]);
  const e = [...catalog(cwd).values()].find((x) => x.key === head && x.kind === 'data');
  if (!e) return undefined;
  const rest = key.slice(head.length).replace(/^\./, '');
  return pathValue(resolveData(copyKept(entryValue(e, cwd)), o, head), rest);
});

/** References being resolved right now, to find loops (a -> b -> a). */
const resolving: string[] = [];

/**
 * Data files store references, not values: a template in a data file resolves
 * when the data is used, recursively, and a loop is an error naming it. In a data file anything in
 * quotes is text, a template too; `{ "$type": "number", "$original": "{{order.total}}" }` is a value of
 * that type, and `data` as the type keeps what the reference gives as it is.
 */
function resolveData(v: unknown, o: ResolveOptions = {}, where = 'data'): unknown {
  if (typeof v === 'string') {
    if (!v.includes('{{')) return v;
    const r = resolve(v, o);
    return r === null || r === undefined ? r : textOf(r);
  }
  if (Array.isArray(v))
    return writtenAlike(
      v.map((x) => resolveData(x, o, where)),
      v,
    );
  if (isWrittenValue(v)) return typedData(v, o, where);
  // Only plain data is walked: a kept value or another class instance stays itself.
  if (!v || typeof v !== 'object' || !isPlain(v)) return v;
  return writtenAlike(
    Object.fromEntries(Object.entries(v).map(([k, x]) => [k, resolveData(x, o, `${where}.${k}`)])),
    v,
  );
}

/** A value a data file writes with its type: what its reference gives, or its text, read as that. */
function typedData(
  { $type: type, $original: original }: WrittenValue,
  o: ResolveOptions,
  where: string,
): unknown {
  if (!valueTypeDef(type))
    throw new PbError('E_TEMPLATE', `"${type}" is no value type (${where})`, {
      candidates: valueTypeNames(),
    });
  const from =
    typeof original === 'string' && original.includes('{{')
      ? resolve(original, o)
      : resolveData(original, o, where);
  if (from === null || from === undefined) return from;
  try {
    return readAsType(from, type);
  } catch (e) {
    if (!(e instanceof PbError)) throw e;
    throw new PbError('E_TEMPLATE', `${e.message} (${where})`, { possibleCause: e.possibleCause });
  }
}

/** The files layer: the data tree, and (only when the project has no data/ folder) file names. */
function filesLayer(head: string, cwd: string): unknown {
  const t = treeValue(head, cwd);
  if (t !== undefined) return t;
  return strictRoot(cwd) ? undefined : fileValue(head, cwd);
}
/**
 * A secret by name, as `secret:name` reads it: registered providers first, then
 * PLAYBLOCKS_SECRET_<NAME> (camelCase as SNAKE_CASE), then the environment variable `name`.
 */
export function readSecret(key: string): string | undefined {
  for (const p of secretProviders) {
    const v = p(key);
    if (v !== undefined) return v;
  }
  const snake = key.replace(/([a-z0-9])([A-Z])/g, '$1_$2').replace(/[^A-Za-z0-9]/g, '_');
  const envName = `PLAYBLOCKS_SECRET_${snake.toUpperCase()}`;
  return process.env[envName] ?? process.env[key];
}
registerSource(
  'secret',
  {
    about: 'A secret by name, from a secret provider or the environment; masked in logs and records.',
    example: '{{secret: apiToken}}',
  },
  (key) => readSecret(key),
);

/** Every source, with what it is and a reference that reads from it. */
export function sourceEntries(): { key: string; about: string; example: string }[] {
  return [...sourcesSaid].map(([key, { about, example }]) => ({ key: `${key}:`, about, example }));
}

interface Resolved {
  value: unknown;
  secret: boolean;
  /** Nothing was found (a null value is a value). */
  missing?: boolean;
}

/** What a reference found: its value, its entries (history), and the layer that answered. */
interface Found {
  value: unknown;
  entries?: unknown[];
  layer: string;
  secret?: boolean;
  /** False for worker and run values: an index goes into the value, not the history. */
  indexable?: boolean;
  /** An ordered linked map's entry keys, aligned with entries. */
  keys?: string[];
}

interface ResolveEvent {
  /** The reference as written (inside {{ }}). */
  ref: string;
  /** Layer or source that answered each key read by it. */
  layers: string[];
  value: unknown;
  secret: boolean;
  /** The root values the reference read, each with the layer that answered (the resolution trace). */
  inputs?: { name: string; value: unknown; layer: string }[];
  /** Its place in the order references resolved in, within one top-level resolve (from 1). */
  order?: number;
  /** How many references were being resolved around it (0: a top-level one). */
  depth?: number;
  /** An expression before and after its preparation (sealed operands, splices, && || ??). */
  expression?: { before: string; after: string };
  /** Nothing was found (as opposed to a value that is empty). */
  missing?: boolean;
}

const resolveListeners: ((e: ResolveEvent) => void)[] = [];

/** Be told about every resolved reference (run records keep them with their step). */
export function onResolve(fn: (e: ResolveEvent) => void): void {
  resolveListeners.push(fn);
}

const MISSING = Symbol('missing');

/** A name to look up: in every layer, in the layers it names, or in the one source it reads from. */
interface Lookup {
  layers?: string[];
  source?: string;
  key: string;
  path: (string | number)[];
}

/** Look a name up through the layers, or only the layers it names. */
function lookupRef(e: Lookup, o: ResolveOptions, raw = false): Found | typeof MISSING {
  const key = e.key;
  if (e.source) {
    const fn = sources.get(e.source);
    if (!fn && SOURCES.has(e.source))
      throw new PbError(
        'E_TEMPLATE',
        `{{${e.source}: …}} is read where a step runs, not in a value on its own`,
        {
          possibleCause: `this may be because {{${e.source}: …}} stands outside a step's own value (a step fills it before its phrase runs)`,
        },
      );
    if (!fn)
      throw new PbError('E_TEMPLATE', `unknown source or layer "${e.source}:"`, {
        candidates: [...sources.keys(), ...LAYERS].map((x) => `${x}:`),
      });
    const v = fn(key, o);
    return v === undefined ? MISSING : { value: v, layer: e.source, secret: e.source === 'secret' };
  }
  const head = key;
  const rest = e.path;
  const provided = !e.layers ? providedNames.get(head) : undefined;
  if (provided) {
    const v = provided();
    if (v !== undefined) {
      const w = walkPath(v, rest, [v]);
      return w === MISSING ? MISSING : { value: w, layer: head, indexable: false };
    }
  }
  // Values passed in by the caller come first (request bodies, step data).
  if (!e.layers && o.values && head in o.values) {
    const v = walkPath(o.values[head], rest, [o.values[head]]);
    return v === MISSING ? MISSING : { value: v, layer: 'values' };
  }
  const scope = currentScope();
  const want = (e.layers ?? LAYERS) as readonly Layer[];
  for (const layer of want) {
    let base: unknown = MISSING;
    let entries: unknown[] | undefined;
    let keys: string[] | undefined;
    let indexable = true;
    if (layer === 'override') {
      const ov = overrideValues();
      if (head in ov) base = ov[head];
    } else if (layer === 'steps') {
      const f = finishedStep(head);
      // A named step on its own gives what it returned ($RETURN); a path reaches what it saved.
      if (f) base = copyKept(!rest.length && !raw && '$RETURN' in f ? f.$RETURN : f);
    } else if (layer === 'data') {
      const f = filesLayer(head, o.cwd ?? process.cwd());
      if (f !== undefined) base = copyKept(f);
    } else {
      const kinds = layer === 'step' ? ['step'] : layer === 'test' ? ['test'] : ['worker', 'run'];
      for (let s: Scope | undefined = scope; s; s = s.parent) {
        // A where block's definition: worked out now, as its own logic decides.
        const def = kinds.includes(s.kind) && !s.values.has(head) ? scopeDefinition(s, head) : undefined;
        if (def) {
          base = useDefinition(def, scope).value;
          indexable = false;
          break;
        }
        if (kinds.includes(s.kind) && s.values.has(head)) {
          base = s.read(head);
          // History is per test: worker and run values are shared by many tests, so their
          // indexes go into the value, never into saves made by other tests.
          entries = openAll(s.history.get(head));
          keys = s.linked.get(head);
          indexable = s.kind === 'step' || s.kind === 'test';
          break;
        }
      }
      // The run store: saved "to the run" by any test in any worker.
      if (base === MISSING && layer === 'run') {
        const d = readRunStore();
        if (Object.hasOwn(d.values, head)) {
          base = copyKept(d.values[head]);
          entries = copyKept(openAll(d.history[head]));
          keys = d.linked?.[head];
        }
      }
      // The project's own definitions (defineValue; a profile's definition block) answer after
      // everything saved, before the data files.
      if (base === MISSING && layer === 'run') {
        const g = globalDefinition(head);
        if (g) {
          base = useDefinition(g, scope).value;
          indexable = false;
        }
      }
    }
    if (base === MISSING) continue;
    let v = walkPath(base, rest, indexable ? (entries ?? [base]) : [base], entries ?? [base]);
    // Everything resolves by default: a value saved during the run that holds a reference resolves
    // it when it is read, as a data file's values do. Only the part that is used resolves (so a
    // file may refer to its own other values without looping); the parts still missing stay as
    // written, and are noted.
    if (layer !== 'override' && v !== MISSING && !raw) v = resolveData(v, o, [head, ...rest].join('.'));
    return v === MISSING
      ? MISSING
      : {
          value: v,
          entries: rest.length ? undefined : (entries ?? [base]),
          layer,
          indexable,
          ...(keys && !rest.length ? { keys } : {}),
        };
  }
  return MISSING;
}

/**
 * Walk a path. The first index after a key reaches its saved entries when the key was saved
 * more than once ({{orderId[0]}}, {{orderId[-1]}}); [] gives every entry. Otherwise indexes go
 * into the value ({{rows[1]}}).
 */
function walkPath(
  base: unknown,
  path: (string | number)[],
  entries: unknown[],
  all: unknown[] = entries,
): unknown {
  let v = base;
  let i = 0;
  if (path[0] === '[]') {
    v = all;
    i = 1;
  } else if (typeof path[0] === 'number' && entries.length > 1) {
    const n = path[0] < 0 ? entries.length + path[0] : path[0];
    if (n < 0 || n >= entries.length) return MISSING;
    v = entries[n];
    i = 1;
  }
  return walkOrMissing(v, path.slice(i));
}

function walkOrMissing(base: unknown, path: (string | number)[]): unknown {
  if (base === undefined) return MISSING;
  const parts = path.map((p) => (typeof p === 'number' ? p : String(p)));
  let v: unknown = base;
  for (const p of parts) {
    if (v === null || v === undefined) return MISSING;
    if (typeof p === 'number' && Array.isArray(v)) v = v[p < 0 ? v.length + p : p];
    else v = (v as Record<string, unknown>)[p];
  }
  if (v === undefined || isMissing(v)) return MISSING;
  return v;
}

const empty = (given: unknown): boolean => {
  const v = standsFor(given);
  return v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length);
};
const isNum = (v: unknown): boolean => v !== undefined && v !== null && isOf(v, 'number');

interface Val {
  value: unknown;
  entries?: unknown[];
  secret: boolean;
  missing?: string;
  layers: string[];
}

/**
 * PlayBlocks' own $ functions. They cover what JSONata
 * lacks; everything else is JSONata's own ($uppercase, $trim, $string, $number, $count, ...).
 * The history picks read the saved history of the name they are given, not only its latest value.
 */
export const FUNCTION_HELP: Record<string, string> = {
  default: '$default(x, "Guest"): the second value when x is missing or null.',
  ifEmpty: '$ifEmpty(x, "none"): the second value when x is blank (empty text, only spaces, an empty list).',
  required: '$required(x): fail the step when x is missing or null.',
  all: '$all(name): every saved value of the name, oldest first (its history).',
  first: '$first(name): the first saved value (or the first item of a list).',
  last: '$last(name): the last saved value (what a plain read gives).',
  at: '$at(name, 0): the saved value at a position (0 is the first, -1 the last).',
  lastNonEmpty: '$lastNonEmpty(name): the last saved value that is not empty.',
  firstNonEmpty: '$firstNonEmpty(name), or $firstNonEmpty(a, b, "x"): the first value that is not empty.',
  firstNumber: '$firstNumber(name), or $firstNumber(a, b, 7): the first one that is a number.',
  firstNonNull: '$firstNonNull(a, b, "x"): the first value that is not null.',
  firstNonBlank: '$firstNonBlank(a, b, "x"): the first value that is not null or blank text.',
  mask: '$mask(x): x, masked in logs and records from now on.',
  truthy:
    '$truthy(x): true or false by the condition rule (trimmed, matching quotes and brackets peeled off, lowercased: empty, "0", or exactly one of false, no, null, nil, undefined, none, off, nan is false; so are null, [] and {}).',
  hasValue: '$hasValue(x): true unless x is missing, null or blank text (0 and false are values).',
  hasNoValue: '$hasNoValue(x): true when x is missing, null or blank text.',
  jsonText: '$jsonText(x): x as one string of JSON text, for a field that needs an object sent as text.',
  asWritten:
    '$asWritten(x): true or false as plain JavaScript reads it (only false, 0, "", null and NaN are false).',
  count: "$count(name): how many values are saved under the name (JSONata's $count of a list).",
  linked:
    '$linked(name): an ordered linked map as one object (who wrote each entry -> its value, oldest first); $linked(name, "key"): one entry. {{name}} is the last, $all(name) all of them.',
  regex: '$regex(text): stored text as a regular expression, for $match, $contains, $replace.',
  number:
    '$number("1,234.50"): x read as the value type `number` reads it: the whole of it is one, or the step stops saying why.',
  boolean:
    '$boolean("Yes"): x read as the value type `boolean` reads it: true, yes and on, or false, no and off.',
  as: '$as(x, "zip-code"): x read as a value type, which keeps its type, its original and its members. Each type is a function by its own name too, its words written as one: $date(x), $money(x), $zipCode(x); $as reaches one whose name another function has ($as(x, "length")).',
  key: '$key(object, "Name"): the value under a key whatever its letter case (two keys differing only by case are an error).',
};

const blank = (given: unknown): boolean => empty(given) || !hasValue(given);
/** Missing or null: a kept element that holds no value (a picture with no words) too. */
const gone = (x: unknown): boolean => standsFor(x) === undefined || standsFor(x) === null;
const asList = (v: unknown): unknown[] => (Array.isArray(v) ? [...v] : v === undefined ? [] : [v]);

{
  const fns: Record<string, (...a: unknown[]) => unknown> = {
    default: (x, d) => (gone(x) ? d : x),
    ifEmpty: (x, d) => (blank(x) ? d : x),
    required: (x, what) => {
      if (gone(x))
        throw new PbError('E_TEMPLATE', `nothing found for ${what ? `"${what}"` : 'a required value'}`, {
          possibleCause:
            'this may be because nothing saved the value before it was read, and it has no default ($default)',
        });
      return x;
    },
    all: (l) => asList(l),
    // An ordered linked map by key: $linked(name) is the whole map, $linked(name, "key") one entry.
    linked: (m, k) => (k === undefined ? m : (m as Record<string, unknown> | undefined)?.[String(k)]),
    first: (l) => asList(l)[0],
    last: (l) => asList(l).at(-1),
    at: (l, n) => asList(l).at(Number(n)),
    lastNonEmpty: (l) => [...asList(l)].reverse().find((x) => !empty(x)),
    firstNonEmpty: (...args) => (args.length === 1 ? asList(args[0]) : args).find((x) => !empty(x)),
    firstNumber: (...args) => (args.length === 1 ? asList(args[0]) : args).find(isNum),
    firstNonNull: (...args) => args.find((x) => !gone(x)) ?? null,
    firstNonBlank: (...args) => args.find((x) => !blank(x)) ?? null,
    mask: (x) => {
      addSecret(x);
      return x;
    },
    truthy: (x) => truthy(x),
    hasValue: (x) => hasValue(x),
    hasNoValue: (x) => !hasValue(x),
    asWritten: (x) => Boolean(standsFor(x)),
    jsonText: (x) => JSON.stringify(x === undefined ? null : x),
  };
  for (const [name, fn] of Object.entries(fns)) registerQueryFunction(name, { fn });
  // Dates and times.
  for (const [name, [fn, help]] of Object.entries(TIME_FUNCTIONS)) {
    registerQueryFunction(name, { fn, takes: 'typed' });
    FUNCTION_HELP[name] = help;
  }
}

/**
 * Every function with a help line, as an entry: a help line is the call, then what it gives
 * (`$default(x, "Guest"): the second value …`).
 */
export function functionEntries(): { key: string; about: string; example: string }[] {
  return Object.entries(FUNCTION_HELP).map(([name, help]) => {
    const at = help.indexOf('): ');
    const gives = at < 0 ? help : help.slice(at + 3);
    return {
      key: `$${name}`,
      about: `${gives[0].toUpperCase()}${gives.slice(1)}`,
      example: at < 0 ? '' : help.slice(0, at + 1),
    };
  });
}

/**
 * Add a function for templates, used as $name(...): registerFunction('slug', (a) => ...). It is given
 * what a value stands for (a date its text), but where it says that it takes one as it is kept.
 */
export function registerFunction(
  fname: string,
  fn: (...values: unknown[]) => unknown,
  takes: Takes = 'plain',
): void {
  registerQueryFunction(fname, { fn, takes });
}

/** What a source gives for the name after it (`env:HOME`). */
function readSource(source: string, rest: string, o: ResolveOptions): Val {
  const said = sourcesSaid.get(source);
  const name = sourceName(source, rest);
  const part = said?.part?.(name);
  const key = part ? `${name}.${part}` : name;
  const f = lookupRef({ source, key, path: [] }, o);
  if (f === MISSING) {
    const unset = said?.unset?.(key);
    if (unset) throw new PbError('E_TEMPLATE', `{{${source}: ${key}}}: ${unset}`);
    return { value: undefined, missing: `${source}:${key}`, secret: false, layers: [] };
  }
  if (f.secret) addSecret(f.value);
  return { value: f.value, entries: f.entries, secret: !!f.secret, layers: [f.layer] };
}

/** Text with its quoted parts blanked out (so characters inside strings are not read as syntax). */
const unquoted = (src: string) =>
  src.replace(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`[^`]*`/g, (m) => '_'.repeat(m.length));

/**
 * Nested references resolve first ({{users[{{i}}].name}}, {{users.{{who}}.email}}). Their value is
 * put in as a value, never as syntax: a name in a path is backticked, a number stays a number,
 * text inside quotes is escaped. So an odd value cannot change what the outer reference means.
 */
function substituteNested(raw: string, o: ResolveOptions): string {
  if (!raw.includes('{{')) return raw;
  let out = '';
  let quote = '';
  for (const p of scan(raw)) {
    refuseOdd(p);
    if (p.kind === 'text') {
      for (let i = 0; i < p.text.length; i++) {
        const c = p.text[i];
        if (quote) {
          if (c === '\\') i++;
          else if (c === quote) quote = '';
        } else if (c === '"' || c === "'") quote = c;
      }
      out += p.text;
      continue;
    }
    const v = resolveRef(p.raw, { ...o, display: false }).value;
    if (quote) out += textOf(v).replace(/[\\"']/g, '\\$&');
    else if (typeof v === 'number' || /\[\s*$/.test(out))
      out += typeof v === 'number' ? String(v) : JSON.stringify(v);
    else out += queryName(textOf(v));
  }
  return out;
}

/** An expression over a source, each key that stands for one part of its value written with that part. */
function partsWritten(text: string, part: SourceSaid['part']): string {
  if (!part) return text;
  const at = rootNames(text).flatMap((r) => {
    const p = part(r.name);
    return p ? r.alone.map((end) => [end, p] as const) : [];
  });
  return at
    .sort((a, b) => b[0] - a[0])
    .reduce((t, [end, p]) => `${t.slice(0, end)}.${p}${t.slice(end)}`, text);
}

/** Evaluate a JSONata expression, its root names looked up through the layers. */
function evaluateQuery(src: string, o: ResolveOptions, layers?: string[], source?: string): Val {
  let text = src;
  // Reserved record fields ($RETURN, $status, $error, $parent, $children) are names, not JSONata
  // variables: createOrder.$status reads the field.
  text = text.replace(/\.\$(RETURN|status|runs|error|parent|children|key)\b(?!\s*\()/g, '.`$$$1`');
  // A history pick given a name alone reads that name's saved history: $all(orderId).
  const histories = new Map<string, string>();
  const linkedAliases = new Set<string>();
  text = text.replace(
    new RegExp(`\\$(${HISTORY_PICKS.join('|')})\\(\\s*(\`[^\`]+\`|[A-Za-z_]\\w*)\\s*(?=[,)])`, 'g'),
    (_m, fn: string, name: string) => {
      const plain = name.replace(/^`|`$/g, '');
      const alias = `__pbHistory${histories.size}`;
      histories.set(alias, plain);
      if (fn === 'linked') linkedAliases.add(alias);
      return `$${fn}(${alias}`;
    },
  );
  // $required(x) names what was missing in its message.
  text = withRequiredNames(text);
  // Lazy: a root name is looked up only when JSONata reaches it, through a proxy
  // over the names the expression starts from, so a branch never reached is never looked up.
  if (source) text = partsWritten(text, sourcesSaid.get(source)?.part);
  const roots = new Map(rootNames(text).map((r) => [r.name, r.indexed] as const));
  const used: string[] = [];
  const inputs: { name: string; value: unknown; layer: string }[] = [];
  let secret = false;
  const looked = new Map<string, unknown>();
  const lookName = (name: string): unknown => {
    const alias = histories.get(name);
    const f = lookupRef(
      {
        key: alias ?? name,
        path: [],
        ...(layers ? { layers } : {}),
        ...(source ? { source } : {}),
      },
      o,
      true,
    );
    if (f === MISSING) return undefined;
    used.push(f.layer);
    if (f.secret) secret = true;
    let v: unknown;
    if (alias !== undefined) {
      v = linkedAliases.has(name)
        ? linkedEntries(
            f.keys ?? (f.entries ?? [f.value]).map((_, i) => String(i + 1)),
            f.entries ?? [f.value],
          )
        : f.entries && f.layer !== 'data'
          ? f.entries
          : f.value;
      inputs.push({ name: `${alias} (history)`, value: v, layer: f.layer });
    } else {
      // An index right after a name reaches its saved entries (history is per test: a worker or
      // run value shared by many tests is indexed into the value itself).
      // name[] is every saved entry, wherever the name was saved.
      const everything = new RegExp(
        `(^|[^\\w.\`$])${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\[\\s*\\]`,
      ).test(text);
      v =
        roots.get(name) && f.entries && (everything || (f.indexable !== false && f.entries.length > 1))
          ? f.entries
          : f.value;
      inputs.push({ name, value: v, layer: f.layer });
    }
    // Everything resolves: templates held in the value resolve when JSONata reads them.
    // Values handed in by the caller (request bodies, step data) and overrides are taken as they are.
    return f.layer === 'values' || f.layer === 'override' ? v : lazyStored(v, o, alias ?? name);
  };
  const input = new Proxy({} as Record<string, unknown>, {
    get(_t, k) {
      if (typeof k !== 'string' || !(roots.has(k) || histories.has(k))) return undefined;
      if (!looked.has(k)) looked.set(k, lookName(k));
      return looked.get(k);
    },
    has(_t, k) {
      return typeof k === 'string' && (roots.has(k) || histories.has(k));
    },
  });
  let v = materialize(runQuery(text, input));
  // The number a secret is, read out of it (`$number(pin)`), is one in a text too.
  if (typeof v === 'number' && masks.size && secretNumbers().has(v)) {
    const owner = getTestScope();
    addSecret(v, owner ? { owner } : {});
  }
  // A named step on its own gives what it returned ($RETURN); a path reaches its record.
  const alone = /^`?([^`]+)`?$/.exec(text.trim())?.[1];
  if (
    alone &&
    inputs.some((x) => x.name === alone && x.layer === 'steps') &&
    v &&
    typeof v === 'object' &&
    '$RETURN' in v
  )
    v = (v as { $RETURN: unknown }).$RETURN;
  lastInputs = inputs;
  return v === undefined
    ? { value: undefined, missing: src, secret, layers: used }
    : { value: v, secret, layers: used };
}

const LAZY = Symbol('lazy');

/** A plain object (not a class instance such as a named element). */
const isPlain = (v: object): boolean => {
  const p = Object.getPrototypeOf(v);
  return p === Object.prototype || p === null;
};

/** True when a value holds a template somewhere (a string with a reference, or a value written with its type). */
function holdsTemplate(v: unknown, depth = 0): boolean {
  if (depth > 64) return false;
  if (typeof v === 'string') return v.includes('{{') && hasRefsSafe(v);
  if (Array.isArray(v)) return v.some((x) => holdsTemplate(x, depth + 1));
  if (isWrittenValue(v)) return true;
  if (v && typeof v === 'object' && isPlain(v))
    return Object.values(v).some((x) => holdsTemplate(x, depth + 1));
  return false;
}

function hasRefsSafe(v: string): boolean {
  try {
    return scan(v).some((p) => p.kind === 'ref');
  } catch {
    return false;
  }
}

/**
 * A stored value whose templates resolve only where they are read: a string
 * resolves now, a list or object is wrapped so each string inside resolves when it is reached.
 */
function lazyStored(v: unknown, o: ResolveOptions, where: string): unknown {
  if (!holdsTemplate(v)) return v;
  if (typeof v === 'string' || isWrittenValue(v)) return resolveData(v, o, where);
  if (!v || typeof v !== 'object') return v;
  return new Proxy(v as object, {
    get(t, k, r) {
      if (k === LAZY) return t;
      const x = Reflect.get(t, k, r);
      if (typeof k !== 'string') return x;
      return lazyStored(x, o, `${where}.${k}`);
    },
  });
}

/** A query's result as plain values: lazy parts read through (they resolve now) and copied. */
function materialize(v: unknown, depth = 0): unknown {
  if (!v || typeof v !== 'object' || depth > 200) return v;
  const lazy = (v as Record<symbol, unknown>)[LAZY];
  if (!lazy && !containsLazy(v, 0)) return v;
  const made = Array.isArray(v)
    ? v.map((x) => materialize(x, depth + 1))
    : Object.fromEntries(
        Object.keys(v).map((k) => [k, materialize((v as Record<string, unknown>)[k], depth + 1)]),
      );
  return writtenAlike<unknown>(made, v);
}

function containsLazy(v: unknown, depth: number): boolean {
  if (!v || typeof v !== 'object' || depth > 64) return false;
  if ((v as Record<symbol, unknown>)[LAZY]) return true;
  return Object.values(v).some((x) => containsLazy(x, depth + 1));
}

/** The root values the last query read, for the resolution trace. */
let lastInputs: { name: string; value: unknown; layer: string }[] = [];

/** $required(x) -> $required(x, "x"), so the error says what was missing. */
function withRequiredNames(text: string): string {
  let out = '';
  let i = 0;
  for (;;) {
    const at = text.indexOf('$required(', i);
    if (at < 0) return out + text.slice(i);
    const open = at + '$required'.length;
    let depth = 0;
    let q = '';
    let end = -1;
    for (let j = open; j < text.length; j++) {
      const c = text[j];
      if (q) {
        if (c === '\\' && q !== '`') j++;
        else if (c === q) q = '';
        continue;
      }
      if (c === '"' || c === "'" || c === '`') q = c;
      else if (c === '(') depth++;
      else if (c === ')' && !--depth) {
        end = j;
        break;
      }
    }
    if (end < 0) return out + text.slice(i);
    const arg = text.slice(open + 1, end);
    out +=
      text.slice(i, open + 1) + (arg.includes(',') ? arg : `${arg}, ${JSON.stringify(arg.trim())}`) + ')';
    i = end + 1;
  }
}

/**
 * What is wrong with a reference, without running it (the check command and the Workbench's red
 * pill): bad syntax, an unknown function, or a bare hyphenated name that exists as a name (JSONata
 * reads order-items as order minus items; the name needs backticks).
 */
/** What is said of a list before a colon that names something other than layers. */
const badHead = (inner: string, known: string): string =>
  `in {{${inner}}}: expected ${known} before the colon`;

/** Why a reference cannot be read, found without running it; undefined when it can. */
export function unreadable(raw: string): string | undefined {
  if (raw.includes('{{')) return undefined; // nested: checked when the inner value is known
  // The familiar operators (&&, ||, ??) are read as their JSONata forms, as when it runs.
  let head = raw.trim();
  try {
    head = rewriteOperators(head);
  } catch (e) {
    return (e as Error).message;
  }
  try {
    const h = readHead(head);
    if (h.bad) return badHead(raw, h.bad);
    if (h.source === 'page') {
      if (h.rest) compileQuery(h.rest);
    } else if (h.source === 'step') {
      // A sentence: the grammar checks it when the step runs.
    } else if (h.layers) compileQuery(toQuery(h.rest));
    else if (h.source && /^[($]/.test(h.rest)) compileQuery(h.rest);
    else if (h.source) sourceName(h.source, h.rest);
    else compileQuery(toQuery(head));
  } catch (e) {
    return (e as Error).message;
  }
  return undefined;
}

/**
 * What is wrong with a reference, without running it. `known` adds the project's own functions
 * (read from its source by the Workbench, which never runs it).
 */
export function templateProblem(raw: string, known: string[] = []): string | undefined {
  const problem = unreadable(raw);
  if (problem || raw.includes('{{')) return problem;
  const head = rewriteOperators(raw.trim());
  // A function nobody defined: an error now, not when the step runs.
  const ours = new Set([...queryFunctionNames(), ...known]);
  for (const m of unquoted(head).matchAll(/\$([A-Za-z_]\w*)\s*\(/g))
    if (!JSONATA_FUNCTIONS.has(m[1]) && !ours.has(m[1]) && !typeOfFunction(m[1]))
      return `unknown function "${m[1]}" ($${m[1]}(...)): not JSONata's, PlayBlocks' or the project's, and no value type`;
  return undefined;
}

/** How deep a chain of references may go before it is an error (a backstop against loops). */
let depthLimit = 50;
/** Set the depth limit of reference chains (default 50). */
export function setResolveDepthLimit(n: number): void {
  if (!Number.isInteger(n) || n < 1) throw new PbError('E_INPUT', `bad depth limit ${n}`);
  depthLimit = n;
}

/** The order references resolve in, within one top-level resolve (the trace). */
let order: string[] = [];

/** Options of the resolve in progress, for $__pbref (a sealed operand resolves with them). */
const optsStack: ResolveOptions[] = [];

function resolveRef(raw: string, o: ResolveOptions): Resolved {
  // A cycle is a hard error the moment a reference repeats in the chain, naming the cycle.
  if (resolving.includes(raw))
    throw new PbError(
      'E_TEMPLATE',
      `reference loop: ${[...resolving.slice(resolving.indexOf(raw)), raw].map((x) => `{{${x}}}`).join(' -> ')}`,
      {
        possibleCause: 'this may be because one of these values refers back to itself',
      },
    );
  if (resolving.length >= depthLimit)
    throw new PbError(
      'E_TEMPLATE',
      `reference chain deeper than ${depthLimit}: ${resolving
        .slice(0, 3)
        .map((x) => `{{${x}}}`)
        .join(' -> ')} -> ... -> {{${raw}}}`,
      {
        possibleCause:
          'this may be because values keep referring to new values without end (a chain that grows without repeating)',
      },
    );
  resolving.push(raw);
  optsStack.push(o);
  order.push(raw);
  try {
    return resolveRefInner(raw, o);
  } finally {
    resolving.pop();
    optsStack.pop();
  }
}

// A sealed operand ('{{x}}' inside an expression): resolved only when JSONata reaches it.
// Reached and missing, it has no value (false by the truthiness rule), with a note, not an error.
registerQueryFunction('__pbref', {
  fn: (raw: unknown) => {
    const o = optsStack.at(-1) ?? {};
    const r = resolveRef(String(raw), { ...o, display: false });
    if (r.missing) {
      templateNote('unresolved', `'{{${String(raw)}}}' has no value`, { ref: String(raw) });
      return undefined;
    }
    return r.value;
  },
});

// A string of an expression with references among its words ("Order {{id}}"): filled when JSONata
// reaches it, as any text is. A reference that finds nothing stays as written and is noted, so it is
// told where the text leaves PlayBlocks; a string that is nothing but that reference has no value.
registerQueryFunction('__pbtext', {
  fn: (...parts: unknown[]) => {
    const o = { ...(optsStack.at(-1) ?? {}), display: false };
    let text = '';
    for (const [i, p] of parts.entries()) {
      const raw = String(p);
      if (i % 2 === 0) {
        text += raw;
        continue;
      }
      const r = found(raw, o);
      if (!r.missing) text += textOf(r.value);
      else if (parts.length === 3 && !parts[0] && !parts[2]) {
        templateNote('unresolved', `"{{${raw}}}" has no value`, { ref: raw });
        return undefined;
      } else {
        text += `{{${raw}}}`;
        holes.push(`{{${raw.trim()}}}`);
      }
    }
    return text;
  },
});

/**
 * The global map's one path selector inside templates: the names below a top-level
 * name of the data tree are matched as the tree matches names (no extension, letter case, spaces
 * and punctuation ignored), so {{users.Alice Smith.role}} reads users/alice-smith.yaml. Only the
 * leading plain names are touched; names inside a file and anything after a filter stay as written.
 */
function treeSpelling(inner: string, o: ResolveOptions): string {
  if (isExpression(inner)) return inner;
  const m = /^[^.[\]()`${]+(?:\.[^.[\]()`${]+)+/.exec(inner);
  if (!m) return inner;
  const names = m[0].split('.').map((n) => n.trim());
  if (/[|=<>&!?;,"'*+/~:^]/.test(m[0])) return inner;
  let canon: string[];
  try {
    canon = canonicalTreeNames(names, o.cwd ?? process.cwd());
  } catch {
    return inner;
  }
  // The head keeps its spelling (saved values are read by it first); deeper names follow the tree.
  const out = [names[0], ...canon.slice(1)];
  if (out.every((n, i) => n === names[i])) return inner;
  return out.map((n) => (/[^\w]/.test(n) ? `\`${n}\`` : n)).join('.') + inner.slice(m[0].length);
}

/** Expressions prepared before JSONata parses them, for the trace: [before, after]. */
let prepared: [string, string] | undefined;

/**
 * A reference's text ready to read. An expression (after any prefix, it starts with (or $ or a
 * quote) has its nested references prepared (sealed '{{x}}' operands, bare splices, strings
 * filled) and its familiar operators rewritten (&&, ||, ??); a path has its nested references put
 * in as names (the strict path rule).
 */
function prepareRef(raw: string, o: ResolveOptions): string {
  prepared = undefined;
  const t = raw.trim();
  const h = readHead(t);
  const body = h.layers || h.source ? h.rest : t;
  const head = h.layers ? `${h.layers.join(',')}:` : h.source ? `${h.source}:` : '';
  if (!isExpression(body)) return substituteNested(raw, o).trim();
  const refs = prepareReferences(body, {
    bare: (r) => textOf(resolveRef(r, { ...o, display: false }).value),
    inString: (r, q) =>
      textOf(resolveRef(r, { ...o, display: false }).value).replace(/[\\"'`]/g, (c) =>
        c === q || c === '\\' ? `\\${c}` : c,
      ),
  });
  const out = rewriteOperators(refs);
  if (out !== body) prepared = [body, out];
  return head + out;
}

/**
 * Read one reference: prefixes first (a source such as env:, secret:, file:, key:, or a list of
 * layers), then by the reading rule (a literal, an expression, or a path; see reading.ts).
 * Nothing found is null.
 */
function resolveRefInner(raw: string, o: ResolveOptions): Resolved {
  const inner = prepareRef(raw, o);
  lastInputs = [];
  let v: Val;
  const h = readHead(inner);
  if (h.bad) throw new PbError('E_TEMPLATE', badHead(inner, h.bad));
  v = h.layers
    ? evaluateQuery(toQuery(h.rest), o, h.layers)
    : // A source with an expression after it reads every name from that source:
      // {{key:$default(appSettings.nickname, "Guest")}}.
      h.source && /^[($]/.test(h.rest)
      ? evaluateQuery(h.rest, o, undefined, h.source)
      : h.source
        ? readSource(h.source, h.rest, o)
        : evaluateQuery(toQuery(treeSpelling(inner, o)), o);
  // {{order}} alone gives a kept element's value, and nothing where it has none; its parts by path.
  const is = v.value instanceof KeptThing ? standsFor(v.value) : v.value;
  if (is === undefined) v.missing ??= inner;
  const value = v.missing !== undefined ? null : is;
  const inputs = lastInputs;
  const prep = prepared;
  prepared = undefined;
  for (const l of resolveListeners)
    l({
      ref: inner,
      layers: v.layers,
      value,
      secret: v.secret,
      order: order.length,
      depth: resolving.length,
      ...(inputs.length ? { inputs } : {}),
      ...(prep ? { expression: { before: prep[0], after: prep[1] } } : {}),
      ...(v.missing !== undefined ? { missing: true } : {}),
    });
  return { value, secret: v.secret, ...(v.missing !== undefined ? { missing: true } : {}) };
}

/**
 * Unfilled templates: a missing reference inside text stays as written, one that is the whole
 * template gives null, and each is noted here, from the parse, never by scanning the result for
 * braces, so double braces that arrive inside a value (JSON, Angular, Handlebars, page text) are
 * never mistaken for templates. Steps read the list right after resolving, where the value leaves
 * PlayBlocks.
 */
let holes: string[] = [];
let holeDepth = 0;

/** The unfilled templates of the last top-level resolve (and clears the list). */
export function takeHoles(): string[] {
  const h = holes;
  holes = [];
  return h;
}

/** A reference with a tab, a line break or a non-breaking space inside is refused, with one message. */
function refuseOdd(p: ReturnType<typeof scan>[number]): void {
  if (p.kind === 'ref' && p.problem) throw new PbError('E_TEMPLATE', `in {{${p.raw}}}: ${p.problem}`);
}

/** How many references inside others have found nothing, so the one around them can tell. */
let lost = 0;

/**
 * A template's reference, resolved: it found nothing also when all it came to is a stored value that
 * is itself one reference finding nothing (`greeting: "{{name}}"` in a data file, no name saved).
 */
function found(raw: string, o: ResolveOptions): Resolved {
  const before = lost;
  const r = resolveRef(raw, o);
  const missing = r.missing || (r.value === null && lost > before);
  if (missing && resolving.length) lost++;
  return missing ? { ...r, missing } : r;
}

function resolveTemplate(src: string, o: ResolveOptions): unknown {
  const parts = scan(src);
  for (const p of parts) refuseOdd(p);
  if (parts.length === 1 && parts[0].kind === 'ref') {
    const r = found(parts[0].raw, o);
    // Inside another reference (a data file's value) it is the outer one that says what is unfilled.
    if (r.missing && !resolving.length) holes.push(`{{${parts[0].raw.trim()}}}`);
    return o.display && r.secret ? MASK : r.value;
  }
  let out = '';
  for (const p of parts) {
    if (p.kind === 'text') out += p.text;
    else {
      const r = found(p.raw, o);
      if (r.missing) {
        // Stays as written, to be filled later (a later resolve of the saved text fills it).
        out += `{{${p.raw}}}`;
        holes.push(`{{${p.raw.trim()}}}`);
        continue;
      }
      const t = o.display && r.secret ? MASK : textOf(r.value);
      out += o.escape ? o.escape(t) : t;
    }
  }
  return out;
}

/**
 * Resolve a template. A template that is exactly one reference keeps the value's
 * type; otherwise the result is text. Non-strings pass through unchanged.
 */
export function resolve<T = unknown>(template: unknown, opts: ResolveOptions = {}): T {
  if (typeof template !== 'string') return template as T;
  const top = holeDepth === 0;
  if (top) {
    holes = [];
    order = [];
  }
  holeDepth++;
  try {
    // A masked span ([~mask: secret~]) keeps only its key from here on.
    let v = sealMasks(resolveTemplate(template, opts));
    // A delta written as the value ({{({"$delta": "users.ada", "changes": [...]})}}): the original
    // as it is now, with the changes laid on top.
    if (isDelta(v)) v = resolveDeep(v, opts);
    if (top && order.length && fillListeners.length) {
      const e: FillEvent = {
        before: maskText(template),
        after: maskValue(v),
        order: [...order],
        ...(holes.length ? { unfilled: [...new Set(holes)] } : {}),
      };
      for (const fn of fillListeners) fn(e);
    }
    return (opts.display && typeof v === 'string' ? maskText(v) : v) as T;
  } finally {
    holeDepth--;
  }
}

/**
 * Resolve one reference (the text inside the braces) and say whether anything was found at all: a
 * null that exists is a value, nothing found is missing (empty on purpose versus missing).
 */
export function resolveReference(
  raw: string,
  opts: ResolveOptions = {},
): { value: unknown; missing: boolean } {
  const top = holeDepth === 0;
  if (top) {
    holes = [];
    order = [];
  }
  holeDepth++;
  try {
    const r = found(raw.trim(), opts);
    return { value: sealMasks(r.missing ? undefined : r.value), missing: !!r.missing };
  } finally {
    holeDepth--;
  }
}

/** Tell the fill listeners about a text filled outside resolve() (the template forms of a step). */
export function emitFill(e: FillEvent): void {
  for (const fn of fillListeners) fn(e);
}

/** A template before and after filling, with the order its references resolved in. */
interface FillEvent {
  before: string;
  after: unknown;
  order: string[];
  unfilled?: string[];
}

/**
 * Do what reads templates apart from the resolve in progress, if there is one: a setting filled while
 * a line is resolved is no part of that line's chain of references, its unfilled ones or its trace.
 */
export function apart<T>(fn: () => T): T {
  const had = { resolving: resolving.splice(0), opts: optsStack.splice(0), order, holes, holeDepth, lost };
  [order, holes, holeDepth, lost] = [[], [], 0, 0];
  try {
    return fn();
  } finally {
    resolving.splice(0, resolving.length, ...had.resolving);
    optsStack.splice(0, optsStack.length, ...had.opts);
    ({ order, holes, holeDepth, lost } = had);
  }
}

const fillListeners: ((e: FillEvent) => void)[] = [];
/** Be told about every top-level template filled (the run log's before and after). */
export function onFill(fn: (e: FillEvent) => void): void {
  fillListeners.push(fn);
}

/** Resolve every string inside objects and arrays (for request bodies and step data). */
export function resolveDeep<T>(value: T, opts: ResolveOptions = {}): T {
  // One list of unfilled templates for the whole value (a request body, step data).
  if (holeDepth === 0) holes = [];
  holeDepth++;
  try {
    return resolveDeepInner(value, opts);
  } finally {
    holeDepth--;
  }
}

function resolveDeepInner<T>(value: T, opts: ResolveOptions): T {
  if (typeof value === 'string') return resolve(value, opts) as T;
  // A delta on a reference: the original as it is now, with the changes laid on top.
  if (isDelta(value)) {
    const original = resolve(`{{${value.$delta}}}`, opts);
    const { value: changed, missing } = applyChanges(original, changesOf(value));
    if (missing.length)
      throw new PbError('E_INPUT', `${value.$delta} needs ${missing.join(', ')} (required by its changes)`);
    return resolveDeep(changed, opts) as T;
  }
  if (Array.isArray(value)) return writtenAlike(value.map((v) => resolveDeep(v, opts)) as T, value);
  if (value && typeof value === 'object' && !(value instanceof Kept))
    return writtenAlike(
      Object.fromEntries(Object.entries(value).map(([k, v]) => [k, resolveDeep(v, opts)])) as T,
      value,
    );
  return value;
}

/** Short tag-function form: t`Hello {{customer.name}}` */
export function t(strings: TemplateStringsArray, ...vals: unknown[]): string {
  return String(resolve(String.raw({ raw: strings }, ...vals)));
}

/**
 * The `resolve` block, raw's reverse: every raw wrapper comes off and what was
 * inside resolves now. Objects and lists are walked.
 */
export function resolveRaw<T>(value: T, opts: ResolveOptions = {}): T {
  return resolveDeep(unwrapRaw(value), opts);
}

/**
 * Resolve a template that may read async definitions (a where block's subflow). Lazy as
 * always: when the resolution reaches an async definition, that one is worked out and the template
 * is read again, every definition value already made handed back as it was (nothing runs twice).
 */
export async function resolveAsync<T = unknown>(template: unknown, opts: ResolveOptions = {}): Promise<T> {
  return settling(() => resolve<T>(template, opts));
}

/** Do what reads templates, again each time an async definition it reached has been worked out. */
export async function settling<T>(read: () => T): Promise<T> {
  for (let i = 0; i < 100; i++) {
    const log = beginDefinitionAttempt();
    let retry = false;
    try {
      return read();
    } catch (e) {
      if (!(e instanceof AsyncDefinitionNeeded)) throw e;
      retry = true;
      endDefinitionAttempt(log, true);
      await settleDefinition(e.definition);
    } finally {
      if (!retry) endDefinitionAttempt(log, false);
    }
  }
  throw new PbError('E_TEMPLATE', 'too many async definitions in one template');
}
