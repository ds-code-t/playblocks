// What a read holds in memory only. The step that read the page reads all of it: every value in
// full (a password's too) and the text as drawn. The kept frame is the snapshot's markup, masked and
// cut as it is written; what is held here goes nowhere else: no file, no reply, no record. A copy
// of a snapshot file made to be written (JSON, a spread) leaves it behind.
import type { SnapshotFile } from './model.ts';

/** By ref: what the markup masked or cut, and the text a person reads, with the page's case and spacing. */
export interface HeldRead {
  /** A value the markup masked (a secret field's) or cut (past 500 characters), in full. */
  values: Map<string, string>;
  /** The attributes the markup cut (`ATTR.short`), in full, and those it does not keep of what it leaves out (`leftName`). */
  attributes?: Map<string, ReadonlyMap<string, string>>;
  /**
   * The text drawn inside the element, as a person reads it, with a mark (`apartMark`) where something in it says
   * words that are no part of its document.
   */
  drawn: Map<string, string>;
  /**
   * That text of each element round these, less the words right in them: asked once, by the snapshot made of the
   * read, which says what nobody sees (cut away by a style, off the page); and that of each of these that is
   * `shown`, without the words right in it. It holds on to the whole read till then.
   */
  less?: (away: ReadonlySet<string>, shown: ReadonlySet<string>) => Iterable<[ref: string, text: string]>;
}

const held = new WeakMap<SnapshotFile, HeldRead>();

/** Hold a read's in-memory part beside the file it belongs to. */
export function holdRead(file: SnapshotFile, read: HeldRead | undefined): SnapshotFile {
  if (read) held.set(file, read);
  return file;
}

/** The read held beside this file, when it came straight from a read in this process. */
export function heldRead(file: SnapshotFile): HeldRead | undefined {
  return held.get(file);
}

/** Holds the place of the words of a frame's page, or of a canvas, in what stands round it: they are read apart from it. */
export const apartMark = (ref: string): string => `\u0002${ref}\u0002`;

/** A text or a markup with what stands apart in it put in its place. */
export const withApart = (text: string, words: (ref: string) => string): string =>
  text.includes('\u0002') ? text.replace(/\u0002([^\u0002]+)\u0002/g, (_m, ref: string) => words(ref)) : text;
