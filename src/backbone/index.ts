// The grammar backbone: a
// template language, a proof that every line has at most one reading, and a lookup of every word,
// form and template. Standalone: nothing in the running project reads it, and it reads nothing of
// the running project. Built so that the core redesign can be put on top of it.
export {
  type Compiled,
  compile,
  type Filling,
  type FormRow,
  hashDefinitions,
  LEXEMES,
  type Problem,
} from './compile.ts';
export { DEFINITIONS, KIND_LABELS, KINDS, MARKS, TEMPLATES, WORDS } from './definitions.ts';
export {
  build,
  ENGINE_VERSION,
  type Engine,
  endAt,
  lex,
  type Reading,
  type ReadingNode,
  type ReadResult,
  read,
  show,
} from './engine.ts';
export { EXAMPLES, type Example, REFUSED } from './examples.ts';
export type { Definitions, KindDef, RoleDef, TagDef, TemplateDef, Use, WordDef } from './language.ts';
export { tagLibrary, wordsOffMenus, wordsTagged } from './tags.ts';
export {
  type Loaded,
  loadProject,
  PROJECT_PARTS,
  type ProjectDefinitions,
  type ProjectProof,
  proofFileOf,
  proveProject,
  readProject,
  withProject,
} from './project.ts';
export { type Answer, type Hit, indexOf, lookup } from './lookup.ts';
export {
  type LinePieces,
  lineText,
  type PhraseKind,
  type PhrasePiece,
  type Piece,
  piecesOf,
  type QueryPiece,
  readPieces,
  textOf,
} from './pieces.ts';
export { buildTables, type Conflict, parse, type Production, type Tables } from './lr.ts';
export { ops } from './ops.ts';
export {
  checkExamples,
  countsOf,
  engineFor,
  hashOf,
  PROOF_FILE,
  type ProofResult,
  prove,
  readStored,
  type StoredProof,
} from './prove.ts';
export { type LineScope, type OpenerScope, type StepScope, scopes, type Under } from './scope.ts';
