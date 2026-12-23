// The parts of a value type (principle 25: the one description of what a value type definition is
// made of). A file may hold the first list; the second is what only code can say, by name, so the
// editor lists it read only with where it is written. The loader and the editor read these tables.

interface ValuePart {
  id: string;
  label: string;
  kind: 'text' | 'list' | 'csv' | 'number' | 'map-number' | 'map-text' | 'map-member';
  key: string;
  on: 'value';
  after?: string;
  /** Its own words in the Add a part menu, when the label alone does not say it. */
  menu?: string;
  /** What it is, in full: the help of the operation that saves a value type, and the block's tooltip. */
  about: string;
  /** A list the editor picks its words from (the tag library in force). */
  pick?: 'tags';
}

export const VALUE_PARTS: ValuePart[] = [
  {
    id: 'about',
    about: 'one line on what it is',
    label: 'what it is',
    kind: 'text',
    key: 'about',
    on: 'value',
  },
  {
    id: 'of',
    about: 'the value type it is a variant of',
    label: 'a variant of the value type',
    kind: 'text',
    key: 'of',
    on: 'value',
  },
  {
    id: 'writing',
    about:
      'a way it is written: a regex of the whole value, its named groups its members; between slashes it carries flags (/ord-\\d+/i)',
    label: 'written as',
    kind: 'list',
    key: 'writings',
    on: 'value',
  },
  {
    id: 'member',
    about: 'its members: { name: the kind of value it is }, each a named group of a writing',
    label: 'its',
    kind: 'map-member',
    key: 'members',
    on: 'value',
    menu: 'a member: a part of the value, by name',
  },
  {
    id: 'tags',
    about:
      'its tags, from the tag library in force: what can be done with its values (a variant keeps the tags of the type it is a variant of and may add more)',
    label: 'its tags are',
    kind: 'csv',
    pick: 'tags',
    key: 'tags',
    on: 'value',
  },
  {
    id: 'plural',
    about:
      'what several of it are called in a step (`the last 2 case-ids in …`); with none, a step names one',
    label: 'more than one is called',
    kind: 'text',
    key: 'plural',
    on: 'value',
  },
  {
    id: 'reads',
    about:
      'writings it reads: { writing: what it becomes }, each checked when the type is loaded or saved (with no generator, it makes one up from these)',
    label: 'it reads',
    kind: 'map-text',
    key: 'reads',
    after: 'as',
    on: 'value',
    menu: 'an example it reads, and what it becomes',
  },
  {
    id: 'refuses',
    about:
      'writings it refuses: { writing: the type that says no, it or one it is a variant of }, each checked when the type is loaded or saved',
    label: 'it refuses',
    kind: 'map-text',
    key: 'refuses',
    after: 'at',
    on: 'value',
    menu: 'an example it refuses, and the type that says no',
  },
  {
    id: 'currency',
    about: 'for a spelling of money with a sign: the currency code the sign stands for (USD, CAD …)',
    label: 'its sign stands for the currency',
    kind: 'text',
    key: 'currency',
    on: 'value',
    menu: 'the currency its sign stands for',
  },
  {
    id: 'tolerance',
    about: 'how far apart two values may be and still be equal, on the plain scale',
    label: 'two values within',
    kind: 'number',
    key: 'tolerance',
    after: 'of each other are equal',
    on: 'value',
  },
  {
    id: 'step',
    about: 'the precision it compares at, on the plain scale',
    label: 'it compares at a precision of',
    kind: 'number',
    key: 'step',
    on: 'value',
  },
  {
    id: 'nearFraction',
    about: 'what "about" allows: a share of the value',
    label: '"about" allows a share of',
    kind: 'number',
    key: 'near.fraction',
    after: 'of the value',
    on: 'value',
  },
  {
    id: 'nearBy',
    about: 'what "about" allows: at least this much',
    label: '"about" allows at least',
    kind: 'number',
    key: 'near.by',
    on: 'value',
  },
  {
    id: 'unit',
    about: 'the unit a bare number of it is in (one of its units)',
    label: 'a bare number of it is in',
    kind: 'text',
    key: 'unit',
    on: 'value',
  },
  {
    id: 'units',
    about: 'its units: { word: size on the plain scale }',
    label: 'one',
    kind: 'map-number',
    key: 'units',
    after: 'is',
    on: 'value',
    menu: 'a unit: its word and its size on the plain scale',
  },
];

/** A value type's parts that are code (a function, or a map of them), each with its name in words and what it is given. */
export const VALUE_CODE_PARTS: readonly { key: string; label: string; about: string }[] = [
  {
    key: 'read',
    label: 'reading',
    about:
      'its plain form from the writing it matched: `({ groups by name }, text) => …`; nothing where this writing is none of it',
  },
  {
    key: 'takes',
    label: 'reading what is no text',
    about: 'its plain form from a value that is no text (a number, a Date, a list): `(value) => …`',
  },
  {
    key: 'narrows',
    label: 'what a variant leaves out',
    about: 'a variant: why a value of the type it is a variant of is none of it, or nothing: `(plain) => …`',
  },
  { key: 'write', label: 'writing', about: 'its plain form as text: `(plain) => …`' },
  {
    key: 'compared',
    label: 'what two are told the same by',
    about: 'what two values are compared by, when it is not the plain form: `(plain) => …`',
  },
  {
    key: 'adds',
    label: 'adding to it',
    about:
      'what `plus` and `minus` take, by kind of value: `{ duration: (plain, amount, sign) => … }`, each giving the new plain form',
  },
  {
    key: 'diff',
    label: 'comparing',
    about: 'how far one value is above another; nothing when they have no order: `(a, b) => …`',
  },
  { key: 'distance', label: 'distance', about: 'how different two values are: `(a, b) => …`' },
  { key: 'generate', label: 'making one up', about: 'a value of it, made up for test data: `() => …`' },
];
