// The words the code reads today, from the lists it keeps as data: the lexicon's word table and the
// older sentence reader's verbs and comparison words. Compared with the inventory by check.ts.
import {
  COUNT_WORDS,
  couplingWords,
  modifierNames,
  POSITION_WORDS,
  QUANTIFIERS,
  STRUCTURE_WORDS,
  stateWords,
  valueTypeWords,
} from '../lexicon/index.ts';
import { CHECK_STATES, OPS, VERBS } from '../steps/index.ts';
import type { CodeWords } from './check.ts';

export function codeWords(): CodeWords[] {
  const coupling = couplingWords().flatMap((c) => [c.filter, ...c.claim]);
  return [
    { source: 'the older reader’s verbs (src/steps/grammar.ts VERBS)', words: VERBS.flatMap((v) => v.words) },
    { source: 'the older reader’s comparison words (OPS)', words: OPS.flatMap((o) => o.words) },
    { source: 'the older reader’s states (CHECK_STATES)', words: [...CHECK_STATES] },
    { source: 'the lexicon’s relation and comparison words', words: coupling },
    { source: 'the lexicon’s states', words: stateWords() },
    { source: 'the lexicon’s value types', words: valueTypeWords() },
    { source: 'the lexicon’s how-many words', words: [...QUANTIFIERS, ...COUNT_WORDS] },
    { source: 'the lexicon’s position words', words: [...POSITION_WORDS] },
    { source: 'the lexicon’s structure words', words: [...STRUCTURE_WORDS] },
    { source: 'the lexicon’s comparison modifiers', words: modifierNames() },
  ];
}
