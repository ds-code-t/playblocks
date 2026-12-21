// argv parsing for the playblocks command. Op names are resolved against the
// registry before flags are parsed, so boolean flags never swallow a value.
import { PbError, type Params } from '../registry/index.ts';

interface RawArgs {
  words: string[];
  flags: Map<string, string | true>;
}

/** The flags of the command line itself; which of them an operation may take over: `isGlobalFlag`. */
const GLOBAL_FLAGS = [
  'mode',
  'surface',
  'verbose',
  'pretty',
  'fields',
  'where',
  'limit',
  'next',
  'budget',
  'input',
  // Act as the person: an agent playing the person in a field trial (human-mode tools).
  'as',
  // The envelope as key=value lines (main.ts), for every op.
  'lines',
  // Print progress notes to stderr while a long operation runs.
  'progress',
];
/** Its switches: how the reply is printed. */
const GLOBAL_BOOL = new Set(['verbose', 'pretty', 'lines', 'progress']);

/**
 * Whether a flag is the command line's for an operation with these parameters. The switches always
 * are; one that takes a value is the operation's own wherever it has a parameter of that name
 * (`shots.get --as file`, `audit --mode snapshot`, `watch --limit 5`), as `ops <operation>` shows it.
 */
export function isGlobalFlag(key: string, params: Params = {}): boolean {
  return GLOBAL_FLAGS.includes(key) && (GLOBAL_BOOL.has(key) || !(key in params));
}

/** Split argv into leading words and flags. `params` tells which flags are boolean. */
export function parseArgs(argv: string[], params: Params = {}): RawArgs {
  const words: string[] = [];
  const flags = new Map<string, string | true>();
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--') {
      words.push(...argv.slice(i + 1));
      break;
    }
    if (a.startsWith('--')) {
      const eq = a.indexOf('=');
      const key = (eq > 0 ? a.slice(2, eq) : a.slice(2)).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
      if (eq > 0) {
        flags.set(key, a.slice(eq + 1));
        continue;
      }
      const isBool = GLOBAL_BOOL.has(key) || params[key]?.type === 'boolean';
      const nextArg = argv[i + 1];
      if (isBool && (nextArg === 'true' || nextArg === 'false')) {
        flags.set(key, nextArg);
        i++;
        continue;
      }
      // "--wait 3" would quietly make 3 part of the text and wait for the full default timeout.
      if (isBool && nextArg !== undefined && /^-?\d+(\.\d+)?$/.test(nextArg) && params[key])
        throw new PbError('E_INPUT', `--${a.slice(2)} is a switch and takes no value (got ${nextArg})`, {
          possibleCause:
            'timeout' in params ? 'a time limit may have been meant (--timeout <ms>)' : undefined,
        });
      if (isBool || nextArg === undefined || nextArg.startsWith('--')) flags.set(key, true);
      else {
        // A repeated list flag adds to the list: two --only flags give both.
        const prev = flags.get(key);
        const spec = params[key];
        if (spec?.type === 'strings' && typeof prev === 'string') {
          if (spec.items === 'sentences') {
            const list = prev.trim().startsWith('[') ? (JSON.parse(prev) as string[]) : [prev];
            flags.set(key, JSON.stringify([...list, nextArg]));
          } else flags.set(key, `${prev},${nextArg}`);
        } else flags.set(key, nextArg);
        i++;
      }
      continue;
    }
    words.push(a);
  }
  return { words, flags };
}

/** Longest op name formed by the leading words, e.g. ["config","show"] -> "config.show". */
export function matchOp(
  words: string[],
  has: (name: string) => boolean,
): { name: string; rest: string[] } | null {
  for (let n = Math.min(words.length, 4); n > 0; n--) {
    const name = words.slice(0, n).join('.');
    if (has(name)) return { name, rest: words.slice(n) };
  }
  return null;
}

/** Map positional words and flags onto op params. */
export function toInput(
  params: Params,
  rest: string[],
  flags: Map<string, string | true>,
  platform: string = process.platform,
): Record<string, unknown> {
  const input: Record<string, unknown> = {};
  const raw = isGlobalFlag('input', params) ? flags.get('input') : undefined;
  if (typeof raw === 'string') Object.assign(input, JSON.parse(raw));
  const positional = Object.entries(params)
    .filter(([, p]) => p.pos !== undefined)
    .sort((a, b) => a[1].pos! - b[1].pos!);
  // A positional given as a flag takes no word (`sandbox run --name fix a.spec.ts` keeps the file); the
  // words go to the positionals that are left, in order.
  const tail = Object.entries(params).find(([, p]) => p.rest && p.type === 'strings');
  const free = positional.filter(([k]) => !flags.has(k) && k !== tail?.[0]);
  if (tail) {
    // A list that takes the trailing words: each positional is one word, the rest go to the list, after
    // any given with the flag (--files and words are both kept).
    const words = rest.slice(free.length);
    for (let i = 0; i < Math.min(free.length, rest.length); i++) input[free[i][0]] = rest[i];
    const flag = flags.get(tail[0]);
    const listed =
      typeof flag === 'string'
        ? flag
            .split(',')
            .map((x) => x.trim())
            .filter(Boolean)
        : [];
    if (words.length || listed.length) input[tail[0]] = [...listed, ...words];
    for (const [k, v] of flags) if (k !== tail[0] && !isGlobalFlag(k, params)) input[k] = v;
    return input;
  }
  for (let i = 0; i < rest.length; i++) {
    const p = free[i];
    if (!p) {
      input[`arg${i}`] = rest[i]; // rejected by validation with a clear message
      continue;
    }
    // The last positional text param takes the remaining words.
    if (i === free.length - 1 && p[1].type === 'strings') {
      input[p[0]] = rest.slice(i);
      break;
    }
    if (i === free.length - 1 && p[1].type === 'string') {
      input[p[0]] = rest.slice(i).join(' ');
      break;
    }
    input[p[0]] = rest[i];
  }
  for (const [k, v] of flags) if (!isGlobalFlag(k, params)) input[k] = v;
  // Windows PowerShell reads an unquoted `--choices Yes,No` as an array and passes it on as one
  // argument "Yes No". On Windows a list flag with spaces and no comma is read as that list; end
  // a single item with a comma to keep its spaces (--choices "Not sure,").
  if (platform === 'win32')
    for (const [k, p] of Object.entries(params)) {
      const v = input[k];
      if (
        p.type === 'strings' &&
        p.items !== 'sentences' &&
        typeof v === 'string' &&
        !v.includes(',') &&
        /\s/.test(v.trim())
      )
        input[k] = v.trim().split(/\s+/);
    }
  return input;
}
