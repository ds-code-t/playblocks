// Where a data file's text says a key: the one the file goes by (a top-level `$key`) and any key
// inside it, found by reading the text as what it is (YAML, which JSON is too), so a comment beside
// it, quotes, or a file on one line make no difference. A key is renamed in its place: the rest of
// the text stays as it was written.
import type * as Yaml from 'yaml';
import { lazyModule } from '../registry/index.ts';

const yaml = lazyModule<typeof Yaml>('yaml');

type Path = readonly string[];

/** The pair of a map in a file's text that a path of keys (and places in lists) leads to; undefined when there is none. */
function pairAt(text: string, path: Path): Yaml.Pair<unknown, unknown> | undefined {
  let at: unknown = yaml.parseDocument(text).contents;
  let pair: Yaml.Pair<unknown, unknown> | undefined;
  for (const key of path) {
    pair = yaml.isMap(at)
      ? at.items.find((p) => String(yaml.isScalar(p.key) ? p.key.value : p.key) === key)
      : undefined;
    at = yaml.isSeq(at) ? at.items[Number(key)] : pair?.value;
  }
  return pair;
}

/** The key a data file says is its own; undefined when it goes by its name. */
export function ownKey(text: string): string | undefined {
  // Only a file that holds the word is read whole, and only a top-level one names the file.
  if (!text.includes('$key')) return undefined;
  const v = pairAt(text, ['$key'])?.value;
  return yaml.isScalar(v) && typeof v.value === 'string' ? v.value : undefined;
}

/** The text with one word of it, a key or the key a file says is its own, written another way; its quotes stay. */
function rewritten(text: string, word: unknown, to: string): string | undefined {
  const range = yaml.isScalar(word) ? word.range : undefined;
  if (!range) return undefined;
  const quote = /^["']/.exec(text.slice(range[0]))?.[0] ?? '';
  return `${text.slice(0, range[0])}${quote}${to}${quote}${text.slice(range[1])}`;
}

/** A data file's text with the key it says is its own renamed; undefined when it says none. */
export const renameOwnKey = (text: string, to: string): string | undefined =>
  rewritten(text, pairAt(text, ['$key'])?.value, to);

/** A data file's text with the key at a path in it renamed; undefined when nothing is there. */
export const renameKeyAt = (text: string, path: Path, to: string): string | undefined =>
  rewritten(text, pairAt(text, path)?.key, to);
