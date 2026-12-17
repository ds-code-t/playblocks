// The parts of a value type (principle 25: the one description of what a value type definition is
// made of). A file may hold the first list; the second is what only code can say, by name, so the
// editor lists it read only with where it is written. The loader and the editor read these tables.

export interface ValuePart {
  id: string;
  label: string;
  kind: 'text' | 'list' | 'number' | 'map-number';
  key: string;
  on: 'value';
  after?: string;
  /** Its own words in the Add a part menu, when the label alone does not say it. */
  menu?: string;
}

export const VALUE_PARTS: ValuePart[] = [
  { id: 'about', label: 'what it is', kind: 'text', key: 'about', on: 'value' },
  { id: 'of', label: 'a variant of the value type', kind: 'text', key: 'of', on: 'value' },
  { id: 'pattern', label: 'found in text by the pattern', kind: 'text', key: 'pattern', on: 'value' },
  { id: 'flags', label: 'the pattern’s flags', kind: 'text', key: 'flags', on: 'value' },
  { id: 'mustMatch', label: 'and the whole value must match', kind: 'text', key: 'mustMatch', on: 'value' },
  { id: 'example', label: 'an example', kind: 'list', key: 'examples', on: 'value' },
  {
    id: 'readsAs',
    label: 'its match reads as its parent’s writing',
    kind: 'text',
    key: 'readsAs',
    on: 'value',
    menu: 'how it reads as the type it is a variant of ("$2 $1")',
  },
  {
    id: 'tolerance',
    label: 'two values within',
    kind: 'number',
    key: 'tolerance',
    after: 'of each other are equal',
    on: 'value',
  },
  { id: 'step', label: 'it compares at a precision of', kind: 'number', key: 'step', on: 'value' },
  {
    id: 'nearFraction',
    label: '"about" allows a share of',
    kind: 'number',
    key: 'near.fraction',
    after: 'of the value',
    on: 'value',
  },
  { id: 'nearBy', label: '"about" allows at least', kind: 'number', key: 'near.by', on: 'value' },
  { id: 'unit', label: 'a bare number of it is in', kind: 'text', key: 'unit', on: 'value' },
  {
    id: 'units',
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
