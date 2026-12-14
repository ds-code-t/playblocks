// Moving older steps to the grammar (the grammar core, 2026-12-13). A line in an older wording is
// read by the older reader, and its plan is written back by the grammar's writer; the result must
// read in the grammar, or the line is listed with the reason. A line the grammar already reads is
// left as it is.
import { readFileSync, writeFileSync } from 'node:fs';
import { PbError } from '../registry/index.ts';
import { bindLine } from './bind.ts';
import { stepEngine } from './core.ts';
import { parseLegacy } from './grammar.ts';
import { writeLine } from './write.ts';

export type Migrated =
  | { line: string; status: 'reads' }
  | { line: string; status: 'moved'; now: string; same: boolean }
  | { line: string; status: 'left'; why: string };

/** One line: as it is when the grammar reads it, else in the grammar's wording, else why not. */
export function migrateLine(line: string): Migrated {
  const engine = stepEngine();
  try {
    const plan = bindLine(line, engine);
    // A line both readers read, but each its own way (`'…'` was ignore-case, now a slot), is in the
    // older wording: it is moved when the grammar's wording keeps the older meaning exactly.
    const moved = olderMeaning(line, plan.actions);
    return moved ?? { line, status: 'reads' };
  } catch {}
  let now: string;
  try {
    const plan = parseLegacy(line);
    now = writeLine(plan.actions);
    // The colon at the end, and a mode word in front, belong to the line, not to its actions.
    if (plan.colon && !now.endsWith(':')) now += ':';
    if (plan.ifItFails && !/^(verify|try)\s/.test(now))
      now = `${plan.ifItFails === 'soft' ? 'verify' : 'try'} ${now.replace(/^ensure /, '')}`;
  } catch (e) {
    return { line, status: 'left', why: (e as Error).message };
  }
  let same: boolean;
  try {
    const old = parseLegacy(line).actions;
    same = norm(bindLine(now, engine).actions) === norm(old);
  } catch (e) {
    return { line, status: 'left', why: `written as "${now}", which does not read: ${(e as Error).message}` };
  }
  return { line, status: 'moved', now, same };
}

const QUOTE_MODE = /"(compare|mode)":"(ignore-case|exact|letters)"/;
const safeLegacy = (line: string): unknown => {
  try {
    return parseLegacy(line).actions;
  } catch {
    return undefined;
  }
};

function olderMeaning(line: string, actions: unknown): Migrated | undefined {
  try {
    const old = parseLegacy(line);
    // Only the older quote styles: elsewhere a line the grammar reads keeps the grammar's reading.
    if (norm(old.actions) === norm(actions) || !QUOTE_MODE.test(JSON.stringify(old.actions)))
      return undefined;
    let now = writeLine(old.actions);
    if (old.colon && !now.endsWith(':')) now += ':';
    if (old.ifItFails) return undefined;
    if (now === line) return undefined;
    const same = norm(bindLine(now, stepEngine()).actions) === norm(old.actions);
    // An older quote style (`'x'` any case, `` `x` `` exact) is moved to its adverb, which the
    // lexicon runs: the same comparison by another road, so the plans differ.
    return { line, status: 'moved', now, same };
  } catch (e) {
    // Letters only (`~x~`) has no wording: listed. Anything else the grammar reads stays its reading
    // (a single-quoted path or shape is a typed value, not a name ignoring case).
    if (/"(compare|mode)":"letters"/.test(JSON.stringify(safeLegacy(line))))
      return { line, status: 'left', why: (e as Error).message };
    return undefined;
  }
}

/** A plan as JSON with its keys sorted and the typed text left out, to compare two readings. */
function norm(x: unknown): string {
  const walk = (v: unknown): unknown =>
    Array.isArray(v)
      ? v.map(walk)
      : v && typeof v === 'object'
        ? Object.fromEntries(
            Object.entries(v)
              .filter(([k, w]) => w !== undefined && k !== 'text' && k !== 'raw' && k !== 'spelling')
              .sort(([a], [b]) => a.localeCompare(b))
              .map(([k, w]) => [k, walk(w)]),
          )
        : v;
  return JSON.stringify(walk(x));
}

// The quote is the second group, as each place puts its head in the first.
const Q = String.raw`(['"\x60])((?:\\.|(?!\2)[^\\])*?)\2`;
/** Where a step is written in a file: pb('…'), a step row, a sentence field, a list item. */
const PLACES = [
  // pb( as a statement or an expression of its own, not inside a string a test compares with.
  new RegExp(String.raw`((?<![\x60'"])(?<![\x60'"]await )\bpb\(\s*)${Q}`, 'g'),
  new RegExp(String.raw`(runOnDriver\(\s*\w+\s*,\s*)${Q}`, 'g'),
  new RegExp(String.raw`('step',\s*)${Q}`, 'g'),
  new RegExp(String.raw`(\bsentence:\s*)${Q}`, 'g'),
  new RegExp(String.raw`(\bstep:\s*)${Q}`, 'g'),
];

const unescapeQuoted = (s: string, q: string): string =>
  s.replace(new RegExp(String.raw`\\([${q}\\])`, 'g'), '$1');
const escapeQuoted = (s: string, q: string): string =>
  s.replace(/\\/g, '\\\\').replace(new RegExp(q, 'g'), `\\${q}`);

export interface FileMigration {
  file: string;
  /** Moved lines; `same` says the grammar reads the new wording as the older reader read the old one. */
  moved: { line: string; now: string; same: boolean }[];
  left: { line: string; why: string }[];
  /** The file's text after the moves. */
  text: string;
}

/** Every step written in a file, moved where it can be; nothing is written unless asked. */
export function migrateText(text: string, file = ''): FileMigration {
  const moved: FileMigration['moved'] = [];
  const left: FileMigration['left'] = [];
  let out = text;
  for (const re of PLACES)
    out = out.replace(re, (all, head: string, q: string, body: string) => {
      // A step written with escapes may sit inside another string (a file a test writes): its
      // escaping cannot be told from here, so it is listed to be moved by hand.
      if (body.includes('\\')) {
        const m = migrateLine(unescapeQuoted(body, q));
        if (m.status !== 'reads') left.push({ line: body, why: 'written with escapes: move it by hand' });
        return all;
      }
      const line = unescapeQuoted(body, q);
      // Templates written with ${…} in a JavaScript string are not steps of their own.
      if (q === '`' && body.includes('${')) return all;
      const m = migrateLine(line);
      if (m.status === 'moved') {
        moved.push({ line, now: m.now, same: m.same });
        const quote = m.now.includes(q) && q !== '`' ? (m.now.includes("'") ? '`' : "'") : q;
        return `${head}${quote}${escapeQuoted(m.now, quote)}${quote}`;
      }
      if (m.status === 'left') left.push({ line, why: m.why });
      return all;
    });
  return { file, moved, left, text: out };
}

/** Move the steps of a file; `write` keeps the result. */
export function migrateFile(file: string, write = false): FileMigration {
  let text: string;
  try {
    text = readFileSync(file, 'utf8');
  } catch (e) {
    throw new PbError('E_IO', `cannot read ${file}`, { cause: e });
  }
  const r = migrateText(text, file);
  if (write && r.moved.length) writeFileSync(file, r.text);
  return r;
}
