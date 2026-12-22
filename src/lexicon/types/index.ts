// The value types PlayBlocks ships, by family, and the ways of handing a value on that a step may
// write in a type's place. Reading this file puts them in force.
import { shipValueTypes, type ValueTypeDef } from '../valuetypes.ts';
import { ADDRESSES } from './address.ts';
import { COLORS } from './color.ts';
import { DATES } from './dates.ts';
import { MEASURES } from './measures.ts';
import { MONEYS } from './money.ts';
import { NUMBERS } from './number.ts';
import { STRUCTURES } from './structure.ts';
import { PATTERNS, TEXTS } from './text.ts';

const ROOT: ValueTypeDef = {
  name: 'data',
  tags: ['sized'],
  about:
    'The root of the value types: a value exactly as it is written or stored, and what a query reads from stored data. Every other value type is a kind of it, so a place that takes data takes any value. Its own tags are what a written value carries when no type is named (it has a length); a type under it reads the writing as something else and takes only its own tags.',
};

/** Not kinds of value: what is handed on keeps its type, carried by the template module's tagged values. */
const HANDED: ValueTypeDef[] = [
  [
    'value',
    'What a thing holds now, as a person sees it: what is typed or chosen, ticked or not, how far along, else the text on it. Of a value it is the value itself.',
  ],
  ['raw', 'A value exactly as it came: nothing inside it is ever filled in.'],
  ['mask', 'A value masked: it never shows in logs, records or pictures.'],
  ['resolve', 'A raw value with what is inside it filled in.'],
  ['unmask', 'A masked value as it is, where it is used.'],
].map(([name, about]) => ({ name, about, hands: true, tags: ['view'] }));

shipValueTypes([
  ROOT,
  ...NUMBERS,
  ...DATES,
  ...MEASURES,
  ...MONEYS,
  ...COLORS,
  ...TEXTS,
  ...ADDRESSES,
  ...PATTERNS,
  ...STRUCTURES,
  ...HANDED,
]);
