// Large saved values as plain files. A large
// value is a file on disk named by a fingerprint of its content, and what is kept in its place is a
// small reference to it. Binary values always go to a file; text and parsed data go to a file when
// they are larger than the limit (1 MB unless set). The files sit in the run's own folder, beside
// the run store, and are cleared with it when the next run starts. The same content is one file,
// however many names, tests or workers hold it.
//
// Every earlier entry of a name's save history goes to a file this way, and every value in the run
// store's file. The latest value of a name stays in memory, unless the heap safety valve (valve.ts)
// moves it when memory runs low; it is read back from its file when a step reads it.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { PbError } from '../registry/index.ts';
import { copyKept, fromJson, holdsElement, toJson } from './written.ts';

/** What is kept in place of a large value. */
interface LargeRef {
  /** The fingerprint of its content (SHA-256), which is also its file's name. */
  $large: string;
  bytes: number;
  kind: 'text' | 'json' | 'binary';
}

const LARGE_DEFAULT_BYTES = 1024 * 1024;
let limit: () => number | undefined = () => undefined;
/** The size over which text and parsed data go to a file (set from the settings; 1 MB unless set). */
export function useLargeLimit(fn: () => number | undefined): void {
  limit = fn;
}
function largeLimit(): number {
  const env = Number(process.env.PLAYBLOCKS_LARGE_VALUE_BYTES);
  return limit() ?? (Number.isFinite(env) && env > 0 ? env : LARGE_DEFAULT_BYTES);
}

let ownFolder: string | undefined;
/**
 * Live sessions are no run's: what they save to the run is held in a folder of their own, so no run
 * reads it or clears it, for as long as one is open. With none it goes, with every value in it.
 */
export function ownRunFolder(folder: string | undefined): void {
  if (ownFolder && ownFolder !== folder) rmSync(ownFolder, { recursive: true, force: true });
  ownFolder = folder;
}

/** Where what is saved to the run is: a folder of the results, cleared as a run starts and as it ends. */
export function runFolder(): string {
  const results = process.env.PLAYBLOCKS_RESULTS_DIR ?? join(process.cwd(), 'playblocks-results');
  return ownFolder ?? join(results, '.run-store');
}

/** Where the files are: beside the run store. */
export const largeDir = (): string => join(runFolder(), 'values');

export function isLargeRef(v: unknown): v is LargeRef {
  return (
    !!v &&
    typeof v === 'object' &&
    typeof (v as LargeRef).$large === 'string' &&
    typeof (v as LargeRef).bytes === 'number' &&
    Object.keys(v).length === 3
  );
}

const EXT = { text: 'txt', json: 'json', binary: 'bin' } as const;
const fileOf = (r: LargeRef) => join(largeDir(), `${r.$large}.${EXT[r.kind]}`);

function store(body: Buffer, kind: LargeRef['kind']): LargeRef {
  const ref: LargeRef = { $large: createHash('sha256').update(body).digest('hex'), bytes: body.length, kind };
  const file = fileOf(ref);
  // The same content is one file: written once, whoever saves it.
  if (!existsSync(file)) {
    mkdirSync(largeDir(), { recursive: true });
    const part = `${file}.${process.pid}.tmp`;
    writeFileSync(part, body);
    renameSync(part, file);
  }
  return ref;
}

/**
 * Any value that can be a file (text, plain data, bytes) as a reference to its file, whatever its
 * size; undefined for one that cannot (a class instance, a function, a number, an element, which is
 * found again only from memory).
 */
export function toDisk(v: unknown): LargeRef | undefined {
  if (isLargeRef(v)) return v;
  if (typeof v === 'string') return store(Buffer.from(v, 'utf8'), 'text');
  if (v instanceof Uint8Array) return store(Buffer.from(v.buffer, v.byteOffset, v.byteLength), 'binary');
  if (!v || typeof v !== 'object') return undefined;
  const proto = Object.getPrototypeOf(v);
  if (!Array.isArray(v) && proto !== Object.prototype && proto !== null) return undefined;
  if (holdsElement(v)) return undefined;
  try {
    const text = toJson(v);
    return text === undefined ? undefined : store(Buffer.from(text, 'utf8'), 'json');
  } catch {
    return undefined;
  }
}

/** The value, or a reference to its file when it is binary or larger than the limit. */
export function keepLarge(v: unknown): unknown {
  if (v === null || v === undefined || isLargeRef(v)) return v;
  if (typeof v === 'string') {
    // A character is at most four bytes, so a short text is never measured.
    if (v.length * 4 <= largeLimit()) return v;
    const body = Buffer.from(v, 'utf8');
    return body.length > largeLimit() ? store(body, 'text') : v;
  }
  if (v instanceof Uint8Array) return store(Buffer.from(v.buffer, v.byteOffset, v.byteLength), 'binary');
  if (typeof v !== 'object') return v;
  const proto = Object.getPrototypeOf(v);
  if (!Array.isArray(v) && proto !== Object.prototype && proto !== null) return v;
  if (holdsElement(v)) return v;
  let text: string | undefined;
  try {
    text = toJson(v);
  } catch {
    return v;
  }
  if (text === undefined || text.length * 4 <= largeLimit()) return v;
  const body = Buffer.from(text, 'utf8');
  return body.length > largeLimit() ? store(body, 'json') : v;
}

// The few opened last stay at hand, so a value read again and again is not read from disk each time.
const opened = new Map<string, unknown>();
const OPENED_MAX = 4;

/** The value a reference stands for (anything else is given back as it is). */
export function openLarge(v: unknown): unknown {
  if (!isLargeRef(v)) return v;
  if (opened.has(v.$large)) {
    const had = opened.get(v.$large);
    return v.kind === 'json' ? copyKept(had) : had;
  }
  const file = fileOf(v);
  if (!existsSync(file))
    throw new PbError('E_NOT_FOUND', `a large saved value is no longer on disk (${file})`, {
      possibleCause:
        "this may be because the run it was saved in is over: large values are kept as files in the run's folder and cleared when the next run starts",
    });
  const body = readFileSync(file);
  const value =
    v.kind === 'binary' ? body : v.kind === 'text' ? body.toString('utf8') : fromJson(body.toString('utf8'));
  opened.set(v.$large, value);
  if (opened.size > OPENED_MAX) opened.delete(opened.keys().next().value as string);
  return v.kind === 'json' ? copyKept(value) : value;
}

/** A list with its references opened; the same list when it holds none. */
export function openAll<T extends unknown[] | undefined>(list: T): T {
  return list?.some(isLargeRef) ? (list.map(openLarge) as T) : list;
}

/** For tests: forget what was opened last. */
export function resetLargeOpened(): void {
  opened.clear();
}
