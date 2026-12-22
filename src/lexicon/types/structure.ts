// What a value is made of, not how it is written: true or false, and keys, values and lists, which
// JSON, YAML and XML are three ways of writing. The readers of YAML and XML are the steps module's
// (`useStructures`): this module holds no parser of its own.
import { refused, type ValueTypeDef } from '../valuetypes.ts';

/** How one format is read from text, and written from keys, values and lists. */
interface Format {
  read: (text: string) => unknown;
  write: (value: unknown) => string;
}

const NONE: Format = {
  read: () => {
    throw new Error('nothing here reads it');
  },
  write: () => {
    throw new Error('nothing here writes it');
  },
};
let formats: { yaml: Format; xml: Format } = { yaml: NONE, xml: NONE };

/** Who reads and writes YAML and XML (the steps module, with the libraries PlayBlocks uses). */
export function useStructures(f: { yaml: Format; xml: Format }): void {
  formats = f;
}

const isPlain = (v: object) =>
  Array.isArray(v) || [Object.prototype, null].includes(Object.getPrototypeOf(v));

/** With the keys of every map in one order, since their order means nothing; a list keeps its own. */
const keysInOrder = (v: unknown): unknown =>
  Array.isArray(v)
    ? v.map(keysInOrder)
    : v !== null && typeof v === 'object' && isPlain(v)
      ? Object.fromEntries(
          Object.entries(v)
            .sort(([a], [b]) => (a < b ? -1 : 1))
            .map(([k, x]) => [k, keysInOrder(x)]),
        )
      : v;

const YES = /^(?:true|yes|on)$/i;

/** Read text as a format: keys, values and lists, never a lone word (which every format takes). */
const read = (of: (t: string) => unknown) => (_g: unknown, t: string) => {
  let v: unknown;
  try {
    v = of(t);
  } catch (e) {
    return refused((e as Error).message.split('\n')[0].replace(/:$/, ''));
  }
  return v !== null && typeof v === 'object' ? v : refused('it holds no keys and no list');
};

const written = (name: 'json' | 'yaml' | 'xml', said: string, of: (t: string) => unknown): ValueTypeDef => ({
  name,
  of: 'structure',
  about: `Keys, values and lists written as ${said}: read as ${name}, the value is what the text holds, not the text.`,
  writings: [name === 'json' ? /\s*[[{][\s\S]*[\]}]\s*/ : name === 'xml' ? /\s*<[\s\S]*>\s*/ : /[\s\S]+/],
  read: read(of),
  write: name === 'json' ? (v) => JSON.stringify(v) : (v) => formats[name].write(v).trimEnd(),
  ...(name === 'json'
    ? { reads: { '{"total": 40}': '{"total":40}' }, refuses: { 'total: 40': 'structure' } }
    : name === 'yaml'
      ? { reads: { 'total: 40': 'total: 40' }, refuses: { '40': 'yaml' } }
      : {
          reads: { '<order><id>7</id></order>': '<order><id>7</id></order>' },
          refuses: { 'total: 40': 'structure' },
        }),
});

export const STRUCTURES: ValueTypeDef[] = [
  {
    name: 'boolean',
    about: 'True or false; written true, yes or on, or false, no or off, in any case.',
    writings: [/\b(?:true|false|yes|no|on|off)\b/i],
    read: (_g, t) => YES.test(t),
    takes: (v) => (typeof v === 'boolean' ? v : undefined),
    reads: { true: 'true', Yes: 'true', off: 'false' },
    refuses: { '1': 'boolean', maybe: 'boolean' },
    generate: () => String(Math.random() < 0.5),
  },
  {
    name: 'structure',
    tags: ['sized'],
    about:
      'Keys, values and lists, as a data file or a service gives them. JSON, YAML and XML are three ways of writing one; a text is read as JSON unless it is said which. The order of the keys does not count when two are compared, the order of a list does.',
    writings: [/\s*[[{][\s\S]*[\]}]\s*/],
    read: read((t) => JSON.parse(t)),
    takes: (v) => (v !== null && typeof v === 'object' && isPlain(v) ? v : undefined),
    compared: (p) => JSON.stringify(keysInOrder(p)),
    members: {
      count: {
        kind: 'integer',
        about: 'how many items a list holds, or keys a map',
        example: `ensure "[1, 2]" structure's count is 2`,
        from: (p) => (Array.isArray(p) ? p : Object.keys(p as object)).length,
      },
    },
    reads: { '{"total": 40}': '{"total":40}', '[1, 2]': '[1,2]' },
    refuses: { 'total: 40': 'structure' },
  },
  written('json', 'JSON', (t) => JSON.parse(t)),
  written('yaml', 'YAML', (t) => formats.yaml.read(t)),
  written('xml', 'XML', (t) => formats.xml.read(t)),
];
