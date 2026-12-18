// The parts of a value type (principle 25: the one description of what a value type definition is
// made of). A file may hold the first list; the second is what only code can say, by name, so the
// editor lists it read only with where it is written. The loader and the editor read these tables.

export interface ValuePart {
  id: string;
  label: string;
  kind: 'text' | 'list' | 'csv' | 'number' | 'map-number';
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
    id: 'pattern',
    about: 'the regex a value is found by',
    label: 'found in text by the pattern',
    kind: 'text',
    key: 'pattern',
    on: 'value',
  },
  {
    id: 'flags',
    about: 'regex flags (i: any case)',
    label: 'the pattern’s flags',
    kind: 'text',
    key: 'flags',
    on: 'value',
  },
  {
    id: 'mustMatch',
    about: 'a check: a regex the whole value must also match',
    label: 'and the whole value must match',
    kind: 'text',
    key: 'mustMatch',
    on: 'value',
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
    id: 'example',
    about: 'values it must recognise (with no generator, it makes one up from these)',
    label: 'an example',
    kind: 'list',
    key: 'examples',
    on: 'value',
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

/** A value type's parts written only in code, each by its key with its name in words. */
export const VALUE_CODE_PARTS: Readonly<Record<string, string>> = {
  check: 'its check',
  read: 'reading',
  write: 'writing',
  diff: 'comparing',
  distance: 'distance',
  tolerance: 'tolerance',
  near: '"about"',
  step: 'precision',
  unit: 'bare-number unit',
  units: 'units',
  generate: 'making one up',
  parts: 'its parts',
};
