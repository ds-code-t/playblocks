// What PlayBlocks itself points with, told from the words of a page by its form: a secret of a few
// digits is in many a ref, a time and a run's name, and a pointer that lost a part leads nowhere.
import { REF_FORM } from './snapshot.ts';

/** What a path in the project is written with. */
const PATH = '[\\w@./\\\\-]';
/** Where a word starts: the letter of a line break written as `\n` is none of it. */
const START = '(?:(?<=\\\\[nrtfv])|(?<!\\\\)\\b)';
const POINTERS = new RegExp(
  [
    // A place in the project's code, and a step's key: asked first, and once for each path, from its start.
    `(?<!${PATH})${PATH}+\\.[cm]?[jt]sx?:\\d+(?::[0-9a-f]{12}\\b|:\\d+\\b)?`,
    // An element, its fingerprint, a box, a page, a row of the watch, a file of a session.
    `${START}${REF_FORM.source}\\b`,
    '\\b(?:fp|frame|img|blob|body):[0-9a-f]{12}\\b',
    '\\[-?\\d+(?:,-?\\d+){3}\\]',
    '\\bsnap:s\\d+-\\d+\\b',
    '\\bwatch:\\d+\\b',
    '\\.playblocks[\\\\/][\\w.\\\\/-]+',
    // A launch and a run of it, a run's short name, a test, a file of the record, a moment.
    '\\b\\d{8}-\\d{6}-[0-9a-f]{4}\\b(?:/[\\w.-]+-r\\d+\\b)?',
    `${START}r[0-9a-f]{4}(?:\\.\\d+)?\\b(?:/e\\d+\\b)?`,
    '\\b[0-9a-f]{20}-[0-9a-f]{20}\\b',
    '\\b(?:shots|frames|assets)/[0-9a-f]{12}[\\w.]*',
    '\\battachments/\\d+-[\\w.-]+',
    '\\b\\d{4}-\\d\\d-\\d\\dT\\d\\d:\\d\\d:\\d\\d(?:\\.\\d+)?Z',
  ].join('|'),
  'g',
);
/** What stands in a pointer's place while the words around it change: a letter no page is written in. */
const HELD = '\uE0F5';
/** The longest secret that may be in a pointer by chance; one with more letters is what the text says. */
const BY_CHANCE = 6;

/** A text with its secrets masked (`mask`) and PlayBlocks' own pointers as they were. */
export function withPointers(text: string, mask: (text: string) => string): string {
  const masked = mask(text);
  if (masked === text) return text;
  const held: string[] = [];
  const rest = text.replace(POINTERS, (pointer) => {
    const without = mask(pointer);
    const gone = without.split(/\*+/).length - 1;
    const left = without.replace(/\*/g, '').length;
    if (!left || pointer.length - left > gone * BY_CHANCE) return pointer;
    held.push(pointer);
    return HELD;
  });
  if (!held.length) return masked;
  let i = 0;
  return mask(rest).replaceAll(HELD, () => held[i++] ?? '');
}
