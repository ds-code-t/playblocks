// What the grammar's definitions are made of: a word, a kind of words and a template, each part with
// what it holds and what it is. The one description of them: the kinds of the registry
// (`src/steps/wordkinds.ts`, `kinds.ts`) are made of these, so the editor's form, `defs.add` and `check`
// read them, and so does the check of the grammar a block gives (`projectProblem`).
import { type KindPart, partsOf } from '../registry/index.ts';
import type { KindDef, TemplateDef, WordDef } from './language.ts';

export const ABOUT = { key: 'about', label: 'What it means', kind: 'text', first: true } as const;
export const EXAMPLE = {
  key: 'example',
  label: 'An example line',
  kind: 'text',
  first: true,
  reads: 'line',
} as const;

/** What a word is made of, whatever its kind; its key and its kind are its name. */
export const WORD_PARTS: KindPart[] = partsOf<Omit<WordDef, 'key' | 'kind' | 'has' | 'held'>>()(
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
    or: 'map',
    keys: ['thing', 'value'],
    about:
      'The tag that what the word is said of must carry: a verb, the thing it acts on; a state, the thing or value it is claimed of; a comparing word, what stands on its left. Where the need goes by what the word holds on its right, a map: `thing`, the tag where it holds a thing, and `value`, the tag (or a list, any one of them) where it holds a value.',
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
    keys: ['shape', 'fields'],
    about: 'A verb: what its step gives back, as a shape in words and, for a record, its fields.',
    example: { shape: 'the element', fields: ['name', 'role'] },
  },
  {
    key: 'way',
    label: 'The steps it runs',
    kind: 'text',
    steps: true,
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

/** What a kind of words is made of, beside its name. */
export const WORD_KIND_PARTS: KindPart[] = partsOf<Omit<KindDef, 'id'>>()(
  {
    key: 'layer',
    label: 'Its layer',
    kind: 'choice',
    values: ['structure', 'grammar', 'vocabulary'],
    required: true,
    first: true,
    about: 'Where its words stand: the structure of a line, its grammar, or the open vocabulary.',
  },
  { ...ABOUT, label: 'What its words do', about: 'What its words do.' },
  { ...EXAMPLE, about: 'A line that uses one of its words.' },
  {
    key: 'roles',
    label: 'Its roles',
    kind: 'list',
    required: true,
    about: 'The forms its words have, each with how it is made from the key.',
  },
  {
    key: 'stem',
    label: 'Its stem',
    kind: 'choice',
    values: ['key', 'unS'],
    about: 'How the stem is found from the key: unS takes the s off its first word.',
  },
  {
    key: 'complete',
    label: 'Each word must make',
    kind: 'list',
    about: 'What each of its words must be able to make through the templates it fills.',
  },
);

/** What a template makes that no other does, beside the definition the grammar has of it. */
interface Within {
  within?: string | string[];
}

/** What a template is made of, beside its name. */
export const TEMPLATE_PARTS: KindPart[] = partsOf<Omit<TemplateDef, 'id'> & Within>()(
  {
    key: 'pattern',
    label: 'Its pattern',
    kind: 'text',
    required: true,
    first: true,
    about: 'The parts in order: quoted words, slots and the kinds whose words fill it.',
  },
  {
    key: 'makes',
    label: 'It makes',
    kind: 'text',
    required: true,
    first: true,
    about: 'What the template builds. Several templates may build the same thing.',
    example: 'Step',
  },
  { ...ABOUT, label: 'What it builds', about: 'What it builds, in a sentence.' },
  // A part of a line is read by no parser alone, so it is not asked whether it reads.
  {
    ...EXAMPLE,
    label: 'An example',
    about: 'A line it reads, or the part of a line it makes.',
    reads: undefined,
  },
  {
    key: 'family',
    label: 'Its family',
    kind: 'text',
    about:
      'Templates of one family are one pairing in several positions: a word fills them all, bound alike.',
  },
  {
    key: 'boundTo',
    label: 'Filled by the kind',
    kind: 'text',
    about: 'The kind whose words fill its parts.',
  },
  {
    key: 'choices',
    label: 'What a slot narrows to',
    kind: 'map',
    about: 'For each slot: what a word may narrow it to. The first is the widest.',
  },
  {
    key: 'partner',
    label: 'Comes after',
    kind: 'list',
    about: 'Must come after one of these earlier on its line, or on the line before.',
  },
  {
    key: 'miss',
    label: 'When its partner is missing',
    kind: 'text',
    about: 'What to say when its partner, or the link it is like, is missing.',
  },
  {
    key: 'list',
    label: 'A list joined by',
    kind: 'map',
    about: "A list of the pattern's one slot: the class of its joiners, and the comma before the joiner.",
  },
  {
    key: 'shapes',
    label: 'Its shapes',
    kind: 'list',
    about:
      'The shapes the template stands in: each @ in what it makes and its pattern is one of them in turn.',
  },
  {
    key: 'seq',
    label: 'A run of its parts',
    kind: 'flag',
    about: 'Written as its own recursion: the reading is the run of its parts.',
  },
  {
    key: 'pass',
    label: 'Passes its part on',
    kind: 'flag',
    about: 'Builds nothing of its own: the reading is that of its one part.',
  },
  {
    key: 'inline',
    label: 'Its parts go to its holder',
    kind: 'flag',
    about: 'Its parts belong to the template that holds it.',
  },
  {
    key: 'opens',
    label: 'A noun',
    kind: 'flag',
    about: 'A noun: what comes after it in a run may describe it.',
  },
  { key: 'run', label: 'Holds a run', kind: 'flag', about: 'Holds a run: a head and the links after it.' },
  {
    key: 'implied',
    label: 'The noun meant',
    kind: 'map',
    about: 'For a run with no head written: the noun that is meant.',
  },
  {
    key: 'attach',
    label: 'A link describes',
    kind: 'choice',
    values: ['nearest', 'first', 'like'],
    about: 'For a link in a run, which noun it describes.',
  },
  {
    key: 'like',
    label: 'Like the links',
    kind: 'list',
    about: 'The links whose noun a link of the like kind describes.',
  },
  {
    key: 'adverbOn',
    label: 'Its adverb says how to do',
    kind: 'choice',
    values: ['action', 'comparison', 'relation'],
    about: 'What an adverb in this template says how to do.',
  },
  {
    key: 'within',
    label: 'What it makes is a',
    kind: 'any',
    about:
      'For a thing only this template makes: what it is a narrower kind of, so a slot for that takes it.',
    example: 'Value',
  },
);
