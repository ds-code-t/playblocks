// The ledger: a light, global,
// persistent store that tests may read and write. The dashboard stays a passive record no test
// reads; the ledger is what a test asks ("has the account service failed in the last hour?").
//
// - It is one more map (`map.ts`): a name, and its entries, one for each save. It is always named, by a save
//   (`to the ledger`) and by a reference (`{{ledger: account service}}`), and is in no other look-up.
// - Entries are text only. Each records its time, the initiator with its user, the machine, local
//   or remote, and the run, test and flow it came from (a flow by its folder path).
// - It only adds: an entry is never changed, replaced or let go by a test.
// - Writing is mostly "if this flow fails, record it", recorded once where the failure happens,
//   never again at each level it bubbles through.
// - Crash-safe: entries go to a local file as they happen (`open/<launch>.jsonl`); at the run's
//   end that file becomes the run's one new file (`runs/<launch>.jsonl`). A run that dies is
//   closed by the next run on that machine, marked interrupted (runrecover.ts of the steps module).
//   What no run holds (a line on a live session, a test under a config of Playwright's own) is in
//   `open/local.jsonl`, which the next run closes.
// - A closed file is never written again, and its name is its own on every machine, so publishing
//   copies one over another only where they are the same.
// - It holds no secret: what an entry says is masked as it is written, so the run's file, and what
//   publishing copies from it, never had one in clear text; a value that is a secret is refused.
// - Shared through the dashboard's own publishing path: publishing adds the run files to the
//   target's `ledger/` and brings the target's files back into `shared/`, so every machine reads
//   all of them. Live sharing within a run is the run's map.
import { randomBytes } from 'node:crypto';
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { hostname, userInfo } from 'node:os';
import { join } from 'node:path';
import { dateOf, durationMs, plainOf, standsFor, textOf, whyNot, writtenAs } from '../lexicon/index.ts';
import { masked, PbError } from '../registry/index.ts';
import { flowAround } from './context.ts';
import { type Entry, ValueMap } from './map.ts';
import { parsePath, pathName } from './path.ts';
import { type SaveOptions, saveValue } from './save.ts';
import { Scope } from './scope.ts';

export const LEDGER_DIR = '.playblocks/ledger';

export interface LedgerEntry {
  /** Its own on every machine: <launch>/<process>-<n>. */
  id: string;
  key: string;
  /** What it says: masked, and cut at 2,000 characters, saying so. */
  text: string;
  /** ISO time. */
  at: string;
  initiator: { host: string; user: string };
  machine: { name: string; remote: boolean };
  launch?: string;
  launchName?: string;
  test?: string;
  /** The flow it came from, by its folder path. */
  flow?: string;
  /** The run died before its end; a later run closed it. */
  interrupted?: boolean;
}

interface LedgerQuery {
  key?: string;
  /** Only entries since so long ago ("1h", "30m", "2 days") or since a date or time ("2026-12-10"). */
  since?: string;
  /** Text inside the entry (any case). */
  text?: string;
  initiator?: string;
  machine?: string;
  launchName?: string;
  limit?: number;
}

const dirOf = (root: string) => join(root, LEDGER_DIR);

function user(): string {
  if (process.env.GITHUB_ACTOR) return process.env.GITHUB_ACTOR;
  try {
    return userInfo().username;
  } catch {
    return process.env.USER ?? process.env.USERNAME ?? 'unknown';
  }
}

/** When `since` was: so long before now (`30m`, `2 days`), or the time it is. */
function sinceOf(text: string, now: number): number {
  if (writtenAs(text).includes('duration')) return now - Math.abs(durationMs(text));
  const why = whyNot(text, 'date');
  if (why)
    throw new PbError('E_INPUT', `since: ${why.message}`, {
      possibleCause:
        'it may be written another way: how long ago it was (30m, 2 days), or a date that reads one way only (year, month, day)',
    });
  return dateOf(plainOf(text, 'date')).getTime();
}

/** A word nobody else has: processes of two machines, or of two containers, have one number. */
const own = (): string => randomBytes(6).toString('hex');
/** This process, as its entries are numbered. */
const WRITER = own();
let seq = 0;

/** What stands for the launch where no run holds an entry. */
const NO_RUN = 'local';

/** The longest text an entry keeps. */
const LONGEST = 2000;

/** Whether a masked text says nothing but that a secret stood there. */
const allMasked = (text: string): boolean => /\*{6}/.test(text) && !/[^\s*]/.test(text);

/** What a value is in the ledger: its text, masked first, so a cut leaves no part of a secret, and a cut said. */
function kept(value: unknown): string {
  const is = standsFor(value);
  if (is === undefined || is === null)
    throw new PbError('E_INPUT', 'the ledger keeps what a value says, and this one is nothing');
  const t = masked(textOf(value));
  if (allMasked(t))
    throw new PbError('E_INPUT', 'the ledger keeps no secret, and this value is one', {
      possibleCause:
        'this may be because what happened was meant: a text that holds a secret is kept with the secret masked',
    });
  if (t.length <= LONGEST) return t;
  const n = (x: number) => x.toLocaleString('en-US');
  return `${t.slice(0, LONGEST)}… (cut: ${n(LONGEST)} of ${n(t.length)} characters)`;
}

/** The name an entry stands under, as every machine reads it. */
function nameKept(name: string): string {
  const key = masked(name.trim());
  if (!key) throw new PbError('E_INPUT', 'a ledger entry needs a name');
  if (allMasked(key))
    throw new PbError('E_INPUT', 'the name of a ledger entry is a secret, which it never keeps');
  return key;
}

/** Write an entry now (to this run's open file, so a crash loses nothing). */
function write(
  key: string,
  text: string,
  where: { at: string; test?: string; flow?: string; root?: string },
): LedgerEntry {
  const root = where.root ?? process.cwd();
  told(root);
  const launch = process.env.PLAYBLOCKS_LAUNCH_ID ?? NO_RUN;
  const e: LedgerEntry = {
    id: `${launch}/${WRITER}-${++seq}`,
    key,
    text,
    at: where.at,
    initiator: { host: process.env.PLAYBLOCKS_INITIATOR ?? hostname(), user: user() },
    machine: { name: process.env.PLAYBLOCKS_MACHINE ?? hostname(), remote: !!process.env.PLAYBLOCKS_MACHINE },
    launch,
    ...(process.env.PLAYBLOCKS_LAUNCH_NAME ? { launchName: masked(process.env.PLAYBLOCKS_LAUNCH_NAME) } : {}),
    ...(where.test ? { test: masked(where.test) } : {}),
    ...(where.flow ? { flow: masked(where.flow) } : {}),
  };
  const open = join(dirOf(root), 'open');
  mkdirSync(open, { recursive: true });
  appendFileSync(join(open, `${launch}.jsonl`), `${JSON.stringify(e)}\n`);
  return e;
}

/** Add an entry by itself, no step's save: what is said of a flow that failed. */
export const addToLedger = (
  name: string,
  text: string,
  where: { test?: string; flow?: string; root?: string } = {},
): LedgerEntry => write(nameKept(name), kept(text), { at: new Date().toISOString(), ...where });

/** What one save adds to the ledger: an entry is written as it is kept, and there is nothing yet to change. */
class Added extends ValueMap {
  readonly #root?: string;
  constructor(root?: string) {
    super('ledger');
    this.#root = root;
  }
  override takes(values: unknown[]): unknown[] {
    return values.map(kept);
  }
  override keep(name: string, entries: Entry[]): void {
    const { value, at, test } = entries.at(-1)!;
    const flow = flowAround()?.name;
    write(nameKept(name), value as string, {
      at,
      ...(test ? { test } : {}),
      ...(flow ? { flow } : {}),
      ...(this.#root ? { root: this.#root } : {}),
    });
    super.keep(name, entries);
  }
}

/** The name a save to the ledger is under: a plain one, since an entry is whole and no part of one is changed. */
export function ledgerName(path: string): string {
  const [name, ...part] = parsePath(path.trim());
  if (!part.length) return String(name);
  throw new PbError(
    'E_INPUT',
    `"${path.trim()}" is a path, and the ledger keeps whole entries, each under a name`,
    {
      possibleCause: `this may be because the name has a dot or a bracket in it: it stands in backticks (\`${path.trim()}\`)`,
    },
  );
}

/** Save to the ledger, by the same rules as any other save: a list is an entry for each item. */
export function saveToLedger(path: string, value: unknown, opts: SaveOptions = {}, root?: string): unknown[] {
  const name = ledgerName(path);
  return saveValue(
    new Scope('ledger', 'the ledger', undefined, new Added(root)),
    pathName(name),
    value,
    opts,
  );
}

/** What each file held as it was last read: a run's file is read once it is another. */
const files = new Map<string, { stamp: string; entries: LedgerEntry[] }>();

function readOnce(file: string): LedgerEntry[] {
  const s = statSync(file, { throwIfNoEntry: false });
  if (!s) return [];
  const stamp = `${s.mtimeMs} ${s.size}`;
  const had = files.get(file);
  if (had?.stamp === stamp) return had.entries;
  const entries = readJsonl(file);
  files.set(file, { stamp, entries });
  return entries;
}

function readJsonl(file: string): LedgerEntry[] {
  try {
    return readFileSync(file, 'utf8')
      .split('\n')
      .filter((l) => l.trim())
      .flatMap((l) => {
        try {
          return [JSON.parse(l) as LedgerEntry];
        } catch {
          return [];
        }
      });
  } catch {
    return [];
  }
}

/** The entries in one of the ledger's folders, a file after the other. */
function entriesIn(root: string, part: 'open' | 'runs' | 'shared'): LedgerEntry[] {
  const d = join(dirOf(root), part);
  return (existsSync(d) ? readdirSync(d) : [])
    .filter((f) => f.endsWith('.jsonl'))
    .sort()
    .flatMap((f) => readOnce(join(d, f)));
}

/** Every entry this machine knows: its runs, the run going on, and what publishing brought back. */
function ledgerAll(root = process.cwd()): LedgerEntry[] {
  // The open files first: one that is closed meanwhile is among the runs' then.
  const open = entriesIn(root, 'open');
  const known = new Map<string, LedgerEntry>();
  for (const e of [...entriesIn(root, 'runs'), ...open, ...entriesIn(root, 'shared')])
    if (!known.has(e.id)) known.set(e.id, e);
  return [...known.values()].sort((a, b) => a.at.localeCompare(b.at));
}

/** The ledger as one more map: each name with its entries, the oldest first. */
export function ledgerMap(root = process.cwd()): ValueMap {
  told(root);
  const under = new Map<string, Entry[]>();
  for (const e of ledgerAll(root)) {
    const entry: Entry = { value: e.text, at: e.at, from: e.flow ?? '', attrs: [] };
    if (e.test) entry.test = e.test;
    const had = under.get(e.key);
    if (had) had.push(entry);
    else under.set(e.key, [entry]);
  }
  const map = new ValueMap('ledger');
  for (const [name, entries] of under) map.keep(name, entries);
  return map;
}

// Using the ledger is one of the moments that clean up what runs left, which the records module does.
let used: (root: string) => void = () => {};
export function onLedgerUse(fn: (root: string) => void): void {
  used = fn;
}
function told(root: string): void {
  try {
    used(root);
  } catch {
    // never stops the ledger
  }
}

/** Ask the ledger. Newest first. */
export function ledgerQuery(q: LedgerQuery = {}, root = process.cwd(), now = Date.now()): LedgerEntry[] {
  told(root);
  const since = q.since ? sinceOf(q.since, now) : undefined;
  // What is asked for is masked as what was written is, so an entry that held a secret is found.
  const key = q.key && masked(q.key.trim());
  const t = q.text && masked(q.text).toLowerCase();
  return ledgerAll(root)
    .filter(
      (e) =>
        (!key || e.key === key) &&
        (since === undefined || Date.parse(e.at) >= since) &&
        (!t || e.text.toLowerCase().includes(t)) &&
        (!q.initiator || e.initiator.host === q.initiator || e.initiator.user === q.initiator) &&
        (!q.machine || e.machine.name === q.machine) &&
        (!q.launchName || e.launchName === masked(q.launchName)),
    )
    .reverse()
    .slice(0, q.limit ?? 100);
}

/** The files a run's entries stand in: a secret that is told late is masked in them as the run ends. */
export const ledgerFiles = (launch: string, root = process.cwd()): string[] =>
  ['open', 'runs'].flatMap((part) => {
    const d = join(dirOf(root), part);
    return (existsSync(d) ? readdirSync(d) : [])
      .filter((f) => f.startsWith(`${launch}.`))
      .map((f) => join(d, f));
  });

/**
 * The run's open file becomes its one new file (the run's end, or a later run after a crash); with no run
 * named, what none holds becomes a file. One with no run's name, or whose name is taken, has a name of its own.
 */
export function closeLedgerFile(root: string, launch = NO_RUN, interrupted = false): string | undefined {
  const open = join(dirOf(root), 'open', `${launch}.jsonl`);
  if (!existsSync(open)) return undefined;
  const runs = join(dirOf(root), 'runs');
  mkdirSync(runs, { recursive: true });
  const its = join(runs, `${launch}.jsonl`);
  const dest = launch === NO_RUN || existsSync(its) ? join(runs, `${launch}.${own()}.jsonl`) : its;
  if (interrupted) {
    const lines = readJsonl(open).map((e) => JSON.stringify({ ...e, interrupted: true }));
    writeFileSync(open, lines.length ? `${lines.join('\n')}\n` : '');
  }
  try {
    renameSync(open, dest);
  } catch (e) {
    // Two runs that start at once both find it, and one of them has closed it.
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
    throw e;
  }
  return dest;
}
