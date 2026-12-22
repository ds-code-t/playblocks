// The grammar's kinds of words as kinds of definition: what a word is made of is the same for each,
// but for a verb's way and for what a word means, which only some kinds say. A kind of words a project
// adds is made here too, so its words are defined exactly as the shipped ones are.
import { DEFINITIONS, type Definitions, KIND_LABELS, type WordDef } from '../backbone/index.ts';
import type { KindDef, KindPart } from '../registry/index.ts';

type WordKind = Definitions['kinds'][number];

/**
 * Parts tied to the type of the definition they describe: a part names a key of that type, and a
 * key of the type with no part does not compile.
 */
export const partsOf =
  <T>() =>
  <const P extends readonly (KindPart & { key: keyof T & string })[]>(
    ...parts: P &
      ([Exclude<keyof T & string, P[number]['key']>] extends [never]
        ? unknown
        : { missing: Exclude<keyof T & string, P[number]['key']> })
  ): KindPart[] => [...(parts as readonly KindPart[])];

export const ABOUT = { key: 'about', label: 'What it means', kind: 'text', first: true } as const;
export const EXAMPLE = { key: 'example', label: 'An example line', kind: 'text', first: true } as const;

const WORD_PARTS = partsOf<Omit<WordDef, 'key' | 'kind' | 'has' | 'held'>>()(
  { ...ABOUT, about: 'What the word means, in a sentence or two.' },
  { ...EXAMPLE, about: 'A line that uses it.' },
  {
    key: 'forms',
    label: 'Its forms',
    kind: 'map',
    about: 'Forms given by hand, by role; the rest are made from the key.',
    example: { past: 'archived' },
  },
  {
    key: 'aliases',
    label: 'Other spellings',
    kind: 'list',
    about: 'Other spellings of a form with the same meaning; tags say where each fits.',
    example: [{ text: 'file away', role: 'base' }],
  },
  {
    key: 'uses',
    label: 'The templates it fills',
    kind: 'list',
    about: 'The templates the word fills, each with what it narrows there.',
  },
  {
    key: 'variantOf',
    label: 'A variant of',
    kind: 'text',
    about: 'A parent word: this one inherits its uses and may only narrow them.',
    example: 'click',
  },
  {
    key: 'appliesTo',
    label: 'An adverb applies to',
    kind: 'map',
    about:
      'An adverb: what it applies to (an action, a comparison, a relation), each with what it means there.',
  },
  { key: 'fixed', label: 'Fixed because', kind: 'text', about: 'Why a project may not redefine it.' },
  {
    key: 'tags',
    label: 'Its tags',
    kind: 'list',
    about:
      'Its tags, from the tag library in force: the first is its group. A word that needs a tag is refused where it is missing.',
    example: ['outcome', 'quiet'],
  },
  {
    key: 'needs',
    label: 'It needs the tag',
    kind: 'text',
    about:
      'The tag that what the word is said of must carry: a verb, the thing it acts on; a state, the thing or value it is claimed of; a comparing word, what stands on its left.',
    example: 'draggable',
  },
  {
    key: 'opposite',
    label: 'A state is the opposite of',
    kind: 'text',
    about: 'A state: the state that says the reverse.',
    example: 'unchecked',
  },
  {
    key: 'ends',
    label: 'A verb ends in the state',
    kind: 'text',
    about: 'A verb that brings a thing to a state: the state it ends in.',
    example: 'expanded',
  },
  {
    key: 'gives',
    label: 'A verb gives back',
    kind: 'map',
    about: 'A verb: what its step gives back, as a shape in words and, for a record, its fields.',
    example: { shape: 'the element', fields: ['name', 'role'] },
  },
  {
    key: 'way',
    label: 'The steps it runs',
    kind: 'text',
    first: true,
    about:
      "A verb of the project's own: the steps it runs, one line or several, `it` what it acts on and `{{value}}` a value it is given.",
    example: 'click the "More" Button in it, then click the "Archive" Menuitem',
  },
  {
    key: 'supplies',
    label: 'An adverb gives the tag',
    kind: 'text',
    about: 'An adverb: the tag it gives what it compares.',
  },
);

/** The kind of meaning each kind of word has, where a definition may give its word one. */
export const MEANING_OF: Record<string, 'modifier' | 'coupling' | 'quantifier' | 'mode' | 'state'> = {
  adverb: 'modifier',
  claimverb: 'coupling',
  order: 'coupling',
  relation: 'coupling',
  quantifier: 'quantifier',
  mode: 'mode',
  state: 'state',
};

const MEANS: Record<(typeof MEANING_OF)[string], Pick<KindPart, 'about' | 'example'>> = {
  modifier: {
    about:
      'How it compares: `like` another adverb, or `compare`, code given both sides as text, the comparing word and the plain test.',
    example: { like: 'loosely' },
  },
  coupling: {
    about:
      'What it asks of two values: `compare`, code given both sides. `holds` (text, number, regex, element) keeps it to what stands on its right.',
  },
  quantifier: {
    about:
      'How the members tally: `like` another how-many word, `atLeast` and `atMost`, or `check` and `act`, code given how many passed of how many, and the items an action takes.',
    example: { atLeast: 2 },
  },
  mode: {
    about: "What the failure of its step does to the test: `ifItFails` is 'stop', 'soft' or 'ignore'.",
    example: { ifItFails: 'soft' },
  },
  state: {
    about: 'How it shows: `shows`, a selector or a query an element in it matches, or `like` another state.',
    example: { shows: '.archived' },
  },
};

/** The word PlayBlocks ships under a key, as the parts of its definition. */
function shippedWord(kind: string, key: string): Record<string, unknown> | undefined {
  const w = DEFINITIONS.words.find((x) => x.kind === kind && x.key.toLowerCase() === key.toLowerCase());
  if (!w) return undefined;
  const { key: _k, kind: _kind, ...parts } = w;
  return parts;
}

/** A kind of the grammar's words as a kind of definition. */
export function wordKind(k: WordKind): KindDef {
  const named = KIND_LABELS[k.id];
  const meaning = MEANING_OF[k.id];
  return {
    id: k.id,
    label: named?.label ?? k.id,
    ...(named?.said ? { said: named.said } : {}),
    about: k.about,
    ...(k.example ? { example: k.example } : {}),
    ...(named?.group !== '' && k.layer !== 'structure' ? { group: named?.group ?? 'More' } : {}),
    ...(named ? { colour: named.colour } : {}),
    step: 'word',
    layer: k.layer,
    parts: [
      ...WORD_PARTS.filter((p) => p.key !== 'way' || k.id === 'verb'),
      ...(meaning
        ? [
            {
              key: 'meaning',
              label: 'It means',
              kind: 'code' as const,
              beside: true as const,
              ...MEANS[meaning],
              about: `${MEANS[meaning].about} \`type\` or \`variant\` keeps it to what the word is said of; a list gives several. Given alone, it leaves the word as it is.`,
            },
          ]
        : []),
    ],
    page: 'grammar-backbone.md',
    names: ['forms', 'aliases'],
    shipped: (key) => shippedWord(k.id, key),
    ...(k.id === 'verb' ? { check: verbProblem } : {}),
  };
}

/** A verb of the project's own says what it does; one of PlayBlocks' is done another way by a verb way. */
function verbProblem(key: string, parts: Record<string, unknown> | 'off'): string | undefined {
  if (parts === 'off') return undefined;
  const ours = shippedWord('verb', key);
  if (ours && parts.way !== undefined)
    return `\`${key}\` is PlayBlocks' own verb: another way of doing it is a verb way (define('verb way', '${key}', { way: … }))`;
  return !ours && parts.way === undefined && parts.above === undefined
    ? `the verb \`${key}\` says nothing of what it does: its \`way\` is the steps it runs, \`it\` what it acts on`
    : undefined;
}
