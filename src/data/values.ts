// Tables and long text (Dan, 2026-12-02 night, locked).
//
// A table: rows of cells, the header along the top (the first row names the columns) or down the
// side (the first column names the fields, and each other column is one record). A blank cell
// means nothing at all: no key is written for it, not even null. In code a blank is a hole or
// undefined; null and '' are the special values, so they always look different from a blank.
//
// Long text (the doc-string equivalent) is literal by default: exactly as typed, nothing escaped,
// no {{ }} references. Its settings, out of the way: references, escapes, line endings, Unicode
// normalization, and an encoding for where the text leaves PlayBlocks (a file, a request body).
import iconv from 'iconv-lite';
import { PbError } from '../registry/index.ts';
import { catalogEntry } from './catalog.ts';
import { currentScope, registerKeyedTable } from './context.ts';
import type { Scope } from './scope.ts';

export interface TableOptions {
  /** Where the names are: along the top (default) or down the side. */
  header?: 'top' | 'side';
  /**
   * A standalone table with a key (Dan, 2026-12-03, locked): readable by key or path from any
   * step ({{buyers}}, {{buyers[1].name}}). A duplicate key is a hard error.
   */
  key?: string;
  /**
   * Rows switched off (Dan, 2026-12-03, locked: disable anything): their numbers, counted from 1
   * over the data rows. They stay in the table, marked `$skip: true`; row tests and repeats skip
   * them, and reports show them as skipped.
   */
  off?: number[];
}

/** Rows to run, from PLAYBLOCKS_ROWS ("1 2 5 7-11", commas too), counted from 1; undefined: all. */
export function rowsToRun(spec = process.env.PLAYBLOCKS_ROWS): Set<number> | undefined {
  if (!spec?.trim()) return undefined;
  const out = new Set<number>();
  for (const part of spec.split(/[\s,]+/).filter(Boolean)) {
    const m = /^(\d+)(?:-(\d+))?$/.exec(part);
    if (!m)
      throw new PbError('E_INPUT', `rows to run: "${part}" is not a row number or range`, {
        possibleCause:
          'the rows may be written in another form (numbers and ranges separated by spaces: "1 2 5 7-11")',
      });
    const a = Number(m[1]);
    const b = m[2] ? Number(m[2]) : a;
    for (let n = Math.min(a, b); n <= Math.max(a, b); n++) out.add(n);
  }
  return out;
}

/** A table as a list of records; blank cells are left out. */
export function table(rows: unknown[][], opts: TableOptions = {}): Record<string, unknown>[] {
  if (!Array.isArray(rows) || rows.some((r) => !Array.isArray(r)))
    throw new PbError('E_INPUT', 'a table is a list of rows, each a list of cells');
  const grid = opts.header === 'side' ? flip(rows) : rows;
  const [head = [], ...body] = grid;
  const names = Array.from(head, (h, i) => {
    if (h === undefined || h === null || String(h).trim() === '')
      throw new PbError('E_INPUT', `the table's column ${i + 1} has no name`, {
        possibleCause: 'this may be because the header has an empty cell',
      });
    return String(h);
  });
  if (new Set(names).size !== names.length)
    throw new PbError('E_INPUT', `the table names a column twice: ${names.join(', ')}`);
  const records = body.map((r) => {
    const out: Record<string, unknown> = {};
    names.forEach((n, i) => {
      // Array.from reads holes as undefined: a blank cell.
      const v = Array.from(r)[i];
      if (v !== undefined) out[n] = v;
    });
    return out;
  });
  for (const n of opts.off ?? []) if (records[n - 1]) records[n - 1].$skip = true;
  if (opts.key) registerKeyedTable(opts.key, records, (k) => !!catalogEntry(k));
  return records;
}

/**
 * A block's table (Dan, 2026-12-03, locked): its values go into the block's own map, so every
 * step inside can use them. Each column reads the first row ({{name}}); {{row}} is that row and
 * {{rows}} the whole table.
 */
export function useTable(rows: Record<string, unknown>[], scope: Scope = currentScope()): void {
  if (!Array.isArray(rows)) throw new PbError('E_INPUT', 'a block table is a list of rows (table([...]))');
  useRow(rows[0] ?? {}, scope);
  scope.set('rows', rows);
}

/** One row's values into a scope: each column by name, and {{row}}. */
export function useRow(row: Record<string, unknown>, scope: Scope = currentScope()): void {
  for (const [k, v] of Object.entries(row)) if (/^[A-Za-z_][\w-]*$/.test(k)) scope.set(k, v);
  scope.set('row', row);
}

/** Columns become rows (a table with its names down the side). */
function flip(rows: unknown[][]): unknown[][] {
  const width = Math.max(0, ...rows.map((r) => r.length));
  return Array.from({ length: width }, (_, c) => rows.map((r) => Array.from(r)[c]));
}

export interface LongTextOptions {
  /** Resolve {{ }} references in it (off by default: the text is literal). */
  references?: boolean | ((text: string) => string);
  /** Read backslash escapes: \n, \t, \\, \uXXXX (off by default). */
  escapes?: boolean;
  /** lf (default: as typed) or crlf. */
  lineEndings?: 'lf' | 'crlf';
  /** Unicode normalization: the same é can be stored two ways. */
  normalize?: 'NFC' | 'NFD' | 'NFKC' | 'NFKD';
  /**
   * Bytes for where the text leaves PlayBlocks: utf-8 (default), utf-16le, utf-16be, latin1, or
   * any code page iconv-lite knows (windows-1252, shift_jis, euc-kr, gb18030, iso-8859-15, ...).
   * A character the code page has no byte for is an error, never a silent "?".
   */
  encoding?: string;
}

/** Long text as typed, with its settings applied. With an encoding it is bytes (a Buffer). */
export function longText(text: string, opts?: LongTextOptions): string;
export function longText(
  text: string,
  opts: LongTextOptions & { encoding: NonNullable<LongTextOptions['encoding']> },
): Buffer;
export function longText(text: string, opts: LongTextOptions = {}): string | Buffer {
  let t = String(text);
  if (opts.escapes) t = readEscapes(t);
  if (typeof opts.references === 'function') t = opts.references(t);
  else if (opts.references)
    throw new PbError('E_INPUT', 'references in long text are resolved by the template module', {
      possibleCause:
        "this may be because longText was imported from the data module, which has no resolver (the one from 'playblocks' passes it)",
    });
  if (opts.lineEndings) t = t.replace(/\r\n?/g, '\n');
  if (opts.lineEndings === 'crlf') t = t.replace(/\n/g, '\r\n');
  if (opts.normalize) t = t.normalize(opts.normalize);
  if (!opts.encoding || opts.encoding === 'utf-8') return opts.encoding ? Buffer.from(t, 'utf8') : t;
  if (opts.encoding === 'utf-16le') return Buffer.from(t, 'utf16le');
  if (opts.encoding === 'utf-16be') return Buffer.from(t, 'utf16le').swap16();
  if (opts.encoding === 'latin1') {
    const bad = [...t].find((c) => c.codePointAt(0)! > 0xff);
    if (bad)
      throw new PbError('E_INPUT', `"${bad}" has no latin1 byte`, {
        possibleCause:
          'this may be because latin1 has no byte for that character (utf-8 and utf-16 have one for every character)',
      });
    return Buffer.from(t, 'latin1');
  }
  return codePage(t, opts.encoding);
}

/** Text as bytes in a code page (iconv-lite), refusing characters it cannot hold. */
export function codePage(t: string, encoding: string): Buffer {
  if (!iconv.encodingExists(encoding))
    throw new PbError('E_INPUT', `unknown encoding "${encoding}"`, {
      possibleCause:
        'the encoding name may be misspelt (known: utf-8, utf-16le, utf-16be, latin1, and code pages such as windows-1252 or shift_jis)',
    });
  const bytes = iconv.encode(t, encoding);
  // A character with no byte in the code page comes back as "?": find it and say so.
  const back = iconv.decode(bytes, encoding);
  if (back !== t) {
    const chars = [...t];
    const again = [...back];
    const bad = chars.find((c, i) => c !== again[i] && c !== '?');
    if (bad)
      throw new PbError('E_INPUT', `"${bad}" has no byte in ${encoding}`, {
        possibleCause:
          'this may be because latin1 has no byte for that character (utf-8 and utf-16 have one for every character)',
      });
  }
  return bytes;
}

function readEscapes(t: string): string {
  return t.replace(/\\(u\{[0-9a-fA-F]+\}|u[0-9a-fA-F]{4}|[nrt\\"'0])/g, (_m, e: string) => {
    if (e.startsWith('u{')) return String.fromCodePoint(Number.parseInt(e.slice(2, -1), 16));
    if (e.startsWith('u')) return String.fromCharCode(Number.parseInt(e.slice(1), 16));
    return ({ n: '\n', r: '\r', t: '\t', '0': '\0' } as Record<string, string>)[e] ?? e;
  });
}
