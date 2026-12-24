// Operation registry: every operation is defined once with its schema and tags.
// Surfaces (CLI, MCP, GUI, Library) are filters over the registry.
export { takesAn, withArticle } from './article.ts';
export { editDistance, nearBy } from './distance.ts';
export {
  ERROR_CODES,
  type LeftOverBecame,
  leftOverSaid,
  missingPlaywright,
  PbError,
  saysLeftOver,
  toErrorInfo,
} from './errors.ts';
export {
  defineOp,
  inHost,
  type Envelope,
  gateLevels,
  type InvokeOptions,
  invoke,
  invokeActor,
  invokeSurface,
  isHumanOp,
  type OpContext,
  type OpDef,
  type ProgressNote,
  type OpTags,
  raceSignal,
  Registry,
  SURFACES,
  type Surface,
  surface,
  tagString,
  tellAs,
} from './registry.ts';
export {
  checkDefinition,
  type CodeText,
  codeText,
  type CustomStepKit,
  type Definition,
  type DefEntry,
  type DefinedAt,
  define,
  defineKind,
  moreOfKind,
  holdsCode,
  isCode,
  type KindDef,
  type KindEntry,
  type KindKeeping,
  type KindPart,
  type KindWrite,
  kindId,
  kinds,
  nameKey,
  opEntry,
  partProblems,
  partsOf,
  partsOfKind,
  servedKind,
  SHARED_PARTS,
  unexplained,
  type Written,
} from './definitions.ts';
export { OP_GROUPS } from './groups.ts';
export { GUIDE_LAYERS, type GuideLayer } from './layers.ts';
export {
  definitionsInForce,
  ofProfiles,
  onProfileRead,
  type ProfileDefinition,
  putDefinitions,
} from './inforce.ts';
export { LastUsed } from './lastused.ts';
export { defaultOf, importFile, later, lazyModule, requireFile, writtenSince } from './lazy.ts';
export {
  highest,
  type Impact,
  LEVELS,
  type Level,
  mayRun,
  type Reach,
  reaches,
  TAG_AXES,
  type Where,
} from './tags.ts';
export { asLines } from './lines.ts';
export { type Params, type ParamSpec, validate } from './schema.ts';
export {
  betweenWords,
  cutBy,
  KEPT_LETTERS,
  keptBegun,
  keptShort,
  lettersIn,
  LONGEST_KEPT,
  masked,
  saidTo,
  toldShort,
  useTextMask,
  valueReplied,
  valueSaid,
  valueShort,
} from './short.ts';
export { noteTrialCall, type TrialCall } from './trial.ts';
