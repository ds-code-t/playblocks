// The grammar's kinds of words as kinds of definition: what a word is made of is the same for each,
// but for a verb's way and for what a word means, which only some kinds say. A kind of words a project
// adds is made here too, so its words are defined exactly as the shipped ones are.
import { DEFINITIONS, type Definitions, KIND_LABELS, WORD_PARTS } from '../backbone/index.ts';
import type { KindDef, KindPart } from '../registry/index.ts';

type WordKind = Definitions['kinds'][number];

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

const MEANS: Record<(typeof MEANING_OF)[string], Pick<KindPart, 'about' | 'example' | 'runs'>> = {
  modifier: {
    about:
      'How it compares: `like` another adverb, or `compare`, code given both sides as text, the comparing word and the plain test.',
    example: { like: 'loosely' },
    runs: ['compare'],
  },
  coupling: {
    about:
      'What it asks of two values: `compare`, code given both sides. `holds` (text, number, regex, element) keeps it to what stands on its right.',
    runs: ['compare'],
  },
  quantifier: {
    about:
      'How the members tally: `like` another how-many word, `atLeast` and `atMost`, or `check` and `act`, code given how many passed of how many, and the items an action takes.',
    example: { atLeast: 2 },
    runs: ['check', 'act'],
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
