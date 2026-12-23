// A line that runs a flow, a test or a service call, put together from its parts in the grammar's own
// words. Text alone, so that a page writes the line as its run block stands (served at
// lib/steps/runtext.js); the words, and what the parts of a line are, the grammar says (`runline.ts`).

/** What a line that runs one thing says, each part as the line writes it. */
export interface RunParts {
  /** Its verb: `run`, `run flow`, `run test`, `call`. */
  word: string;
  /** What it runs: `"Checkout"`, `{{flow}}`. */
  name: string;
  /** A whole map it hands over (`"{{buyer}}"`). */
  map?: string;
  /** Each input it sets by name (`"size"`), and what to (`"Large"`, `the "Ada" Row`). */
  inputs: { name: string; value: string }[];
  /** How the run goes, in the grammar's words (`in isolation`). */
  options: string[];
  /** The named set of values it takes: `"admin"`. */
  profile?: string;
  /** The key that what it saves is read by: `"checkout"`. */
  as?: string;
}

/** The words that stand before and after a part. */
type Around = readonly [before: string, after: string];

/** How a verb's line writes each part it takes; a part that is not here has no place in its line. */
export interface RunWords {
  /** What it runs. */
  runs: 'flow' | 'test' | 'call';
  name: Around;
  map: Around;
  /** Around a name and what it is set to, and between two of them. */
  inputs: { before: string; set: string; and: string };
  /** Each option it takes, as it stands after what goes before it. */
  options: Record<string, string>;
  profile?: Around;
  as: Around;
}

/** The line its parts make: what is handed over, how the run goes, then the set and the key, which end it. */
export function runText(words: RunWords, p: RunParts): string {
  const put = ([before, after]: Around, x: string | undefined): string => (x ? before + x + after : '');
  const { before, set, and } = words.inputs;
  return [
    put(words.name, p.name),
    put(words.map, p.map),
    ...(p.inputs.length ? [before, p.inputs.map((i) => i.name + set + i.value).join(and)] : []),
    ...p.options.map((o) => words.options[o] ?? ''),
    words.profile ? put(words.profile, p.profile) : '',
    put(words.as, p.as),
  ].join('');
}
