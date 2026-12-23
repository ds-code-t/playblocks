// The grammar backbone: a
// template language, a proof that every line has at most one reading, and a lookup of every word,
// form and template. Standalone: nothing in the running project reads it, and it reads nothing of
// the running project. Built so that the core redesign can be put on top of it.
export type { Compiled, Problem } from './compile.ts';
export {
  DEFINITIONS,
  KIND_LABELS,
  KINDS,
  kindsOf,
  memberWords,
  TEMPLATES,
  typeWord,
  WORDS,
} from './definitions.ts';
export {
  type CustomStep,
  customKey,
  customRead,
  customSlots,
  customStepsWritten,
  customStepWords,
  customTakes,
  customText,
} from './customstep.ts';
export {
  build,
  type Engine,
  endAt,
  filledIn,
  lex,
  plainFill,
  QUOTES,
  type Reading,
  type ReadingNode,
  read,
  readThing,
  show,
  unknownNames,
  wordSlots,
  wordsThatRead,
} from './engine.ts';
export { kindsThatRead } from './readsas.ts';
export { actsOn, type Asked, lacks, misfits, type SaidOf, saidOf, type Unmeant } from './fits.ts';
export { EXAMPLES, REFUSED } from './examples.ts';
export type { Definitions, TagDef, TemplateDef, WordDef } from './language.ts';
export { tagLibrary, wordsOffMenus, wordsTagged } from './tags.ts';
export {
  loadProject,
  PROJECT_PARTS,
  type ProjectDefinitions,
  projectProblem,
  proveProject,
  type TakenOut,
  withProject,
} from './project.ts';
export { lookup } from './lookup.ts';
export { ABOUT, EXAMPLE, TEMPLATE_PARTS, WORD_KIND_PARTS, WORD_PARTS } from './parts.ts';
export { newStepWords } from './newstep.ts';
export { phraseStarts, phraseText, readPieces } from './pieces.ts';
export { buildTables, parse } from './lr.ts';
export { onProjectGrammar, ops } from './ops.ts';
export { checkExamples, engineFor, hashOf, KEPT_GRAMMARS, prove, readStored } from './prove.ts';
export { quotedIn, slotsAlone } from './quoted.ts';
export { scopes } from './scope.ts';
export {
  kindNames,
  kindsWritten,
  SLOT_KINDS,
  type SlotTakes,
  slotTakes,
  slotWritten,
  takes,
  wordsFor,
} from './slots.ts';
export { timeOfClaim } from './times.ts';
export { readingEnd, type Source, writeNode, writeReading } from './write.ts';
