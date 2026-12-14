// A step sentence is read by the grammar, then matched by the hash in the step key.
// Nothing here compares the sentence as text.
import { DEFINITIONS, engineFor, type Engine, read, type Reading, show } from '../backbone/index.ts';
import { type Entry, shortHash } from '../records/index.ts';
import { PbError } from '../registry/index.ts';

let shipped: Engine | undefined;

function engine(): Engine {
  return (shipped ??= engineFor(DEFINITIONS));
}

/**
 * Hashes of one sentence the grammar accepts. The first is the backbone's shown wording.
 * The second, when it differs, is the hash of the written line, which is what a saved step
 * key stores. A line the grammar does not read has no hash.
 */
export function sentenceHashes(line: string): string[] {
  const r = read(engine(), line);
  if (!r.ok)
    throw new PbError('E_INPUT', `that is not a step the grammar reads (${r.message})`, {
      possibleCause:
        'the sentence may be missing a word the grammar expects (grammar.read shows where it stops)',
    });
  const shown = shortHash(show(r.reading));
  const written = shortHash(line.trim().replace(/\s+/g, ' '));
  return shown === written ? [shown] : [shown, written];
}

/** Step indexes (1-based) whose key ends in one of the sentence's hashes. */
export function stepIndexes(entries: Pick<Entry, 'k' | 'key' | 'st'>[], line: string): Set<number> {
  const hashes = new Set(sentenceHashes(line));
  const out = new Set<number>();
  for (const e of entries) {
    if (e.k !== 'step' || e.st === undefined || !e.key) continue;
    const hash = e.key.split(':').pop();
    if (hash && hashes.has(hash)) out.add(e.st);
  }
  return out;
}

/** Named slices of a log. The tokens are entry kinds and sources, not a text search. */
const CATEGORIES: Record<string, string[]> = {
  error: ['error', 'pageerror'],
  network: ['net'],
  console: ['console'],
  signal: ['signal'],
  call: ['call'],
  pw: ['pw'],
};

export function categoryTokens(name: string): string[] {
  const hit = CATEGORIES[name];
  if (!hit)
    throw new PbError('E_INPUT', `no category "${name}"`, {
      candidates: Object.keys(CATEGORIES),
      possibleCause: 'the category may be one of error, network, console, signal, call or pw',
    });
  return hit;
}

export function entryInCategory(e: { k: string; src?: string }, tokens: string[]): boolean {
  return tokens.includes(e.k) || (!!e.src && tokens.includes(e.src));
}

/** The element a step sentence names, taken from the reading, not from the words as text. */
export function thingOf(node: Reading): { name?: string; type?: string } | undefined {
  if (!node || typeof node !== 'object' || Array.isArray(node)) return;
  if (typeof node.is === 'string' && node.is.endsWith('thing')) {
    const name = typeof node.name === 'string' ? node.name.replace(/^"|"$/g, '') : undefined;
    const type = typeof node.type === 'string' ? node.type : undefined;
    if (name || type) return { name, type };
  }
  for (const v of Object.values(node)) {
    if (Array.isArray(v)) {
      for (const c of v) {
        const hit = thingOf(c as Reading);
        if (hit) return hit;
      }
    } else if (v && typeof v === 'object') {
      const hit = thingOf(v as Reading);
      if (hit) return hit;
    }
  }
  return;
}

/** The element the sentence names, or nothing when the line does not read or names no element. */
export function elementOf(line: string): { name?: string; type?: string } | undefined {
  const r = read(engine(), line);
  if (!r.ok) return;
  return thingOf(r.reading);
}

/** The element description `find` already reads, rebuilt from the sentence's reading. */
export function descriptionOf(line: string): string {
  const r = read(engine(), line);
  if (!r.ok)
    throw new PbError('E_INPUT', `that is not a step the grammar reads (${r.message})`, {
      possibleCause: 'the view may need a whole step, such as click the "Save" Button',
    });
  const thing = thingOf(r.reading);
  if (!thing?.type && !thing?.name)
    throw new PbError('E_INPUT', 'that step names no element', {
      possibleCause: 'the sentence may be a step with no element, such as a navigation',
    });
  const name = thing.name ? `${JSON.stringify(thing.name)} ` : '';
  return `the ${name}${thing.type ?? 'Element'}`;
}
