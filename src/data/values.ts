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
import { PbError } from '../registry/index.ts';

export interface TableOptions {
  /** Where the names are: along the top (default) or down the side. */
  header?: 'top' | 'side';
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
        fix: 'every column needs a name in the header',
      });
    return String(h);
  });
  if (new Set(names).size !== names.length)
    throw new PbError('E_INPUT', `the table names a column twice: ${names.join(', ')}`);
  return body.map((r) => {
    const out: Record<string, unknown> = {};
    names.forEach((n, i) => {
      // Array.from reads holes as undefined: a blank cell.
      const v = Array.from(r)[i];
      if (v !== undefined) out[n] = v;
    });
    return out;
  });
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
   * Bytes for where the text leaves PlayBlocks. utf-8 (default), utf-16le, utf-16be and latin1
   * are built in; other code pages (Windows-1252, Shift-JIS) need a converter, not added yet.
   */
  encoding?: 'utf-8' | 'utf-16le' | 'utf-16be' | 'latin1';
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
      fix: "import { longText } from 'playblocks' (it passes the resolver), or pass references: resolve",
    });
  if (opts.lineEndings) t = t.replace(/\r\n?/g, '\n');
  if (opts.lineEndings === 'crlf') t = t.replace(/\n/g, '\r\n');
  if (opts.normalize) t = t.normalize(opts.normalize);
  if (!opts.encoding || opts.encoding === 'utf-8') return opts.encoding ? Buffer.from(t, 'utf8') : t;
  if (opts.encoding === 'utf-16le') return Buffer.from(t, 'utf16le');
  if (opts.encoding === 'utf-16be') return Buffer.from(t, 'utf16le').swap16();
  if (opts.encoding === 'latin1') {
    const bad = [...t].find((c) => c.codePointAt(0)! > 0xff);
    if (bad) throw new PbError('E_INPUT', `"${bad}" has no latin1 byte`, { fix: 'use utf-8 or utf-16' });
    return Buffer.from(t, 'latin1');
  }
  throw new PbError('E_INPUT', `unknown encoding "${opts.encoding}"`, {
    fix: 'utf-8, utf-16le, utf-16be or latin1',
  });
}

function readEscapes(t: string): string {
  return t.replace(/\\(u\{[0-9a-fA-F]+\}|u[0-9a-fA-F]{4}|[nrt\\"'0])/g, (_m, e: string) => {
    if (e.startsWith('u{')) return String.fromCodePoint(Number.parseInt(e.slice(2, -1), 16));
    if (e.startsWith('u')) return String.fromCharCode(Number.parseInt(e.slice(1), 16));
    return ({ n: '\n', r: '\r', t: '\t', '0': '\0' } as Record<string, string>)[e] ?? e;
  });
}
