// Templating: {{path}}, source prefixes, nesting, filters, defaults, and masking.
export { checkTemplate, namesOf, onCommandReads, ops, slipsIn, unreadReferences } from './ops.ts';
export { hasNoValue, hasValue, isExpression, truthy } from './reading.ts';
export { rewriteOperators } from './exprpre.ts';
export {
  dropMaskStore,
  asMask,
  asRaw,
  displayTagged,
  forUse,
  onTemplateNote,
  taggedSpans,
  unmask,
  unwrapped,
  wrapTag,
} from './tagged.ts';
export {
  hasReference,
  isReference,
  mapReferences,
  onlyReference,
  opensReference,
  quotedWords,
  referenceEnd,
  referenceRoots,
  references,
  scan,
} from './reference.ts';
export {
  addSecret,
  apart,
  dropMasks,
  maskBeginnings,
  maskedValues,
  maskJson,
  maskKnown,
  maskMap,
  maskStamp,
  maskValue,
  maskWritten,
  screenMasks,
  useMaskShort,
  maskDeep,
  maskDrawn,
  FUNCTION_HELP,
  functionEntries,
  sourceEntries,
  isSteady,
  maskText,
  onResolve,
  registerFunction,
  onBeginnings,
  onSecret,
  keptUnder,
  keepsSaved,
  lookFor,
  namesFilled,
  whyNeverSaved,
  isThing,
  partsOf,
  type ResolveOptions,
  readSecret,
  registerSecretProvider,
  registerName,
  registerSource,
  resolve,
  takeHoles,
  resolveDeep,
  resolveRaw,
  resolveAsync,
  settling,
  stopsAt,
  onFill,
  setResolveDepthLimit,
  t,
} from './resolve.ts';
export { alphabet, ALPHABETS } from './alphabets.ts';
export { apartAt, bareIn } from './apart.ts';
export { edgesOf } from './edges.ts';
export { packedIn } from './packed.ts';
export {
  askedOnce,
  bareOf,
  type Begun,
  cutForms,
  decoded,
  type Hidden,
  holdsValue,
  knownApart,
  LEAST_CUT,
  mapTold,
  MASK,
  maskAll,
  maskCut,
  mayTouch,
  readsAs,
  withoutValue,
} from './masking.ts';
export {
  cutWords,
  fieldsAcross,
  fieldsTogether,
  maskedStretches,
  maskPieces,
  withoutTogether,
  withoutWords,
  WORD,
} from './pieces.ts';
export {
  begins,
  fieldsHold,
  followAgain,
  followKnown,
  forgetTyped,
  hearAgain,
  pageSays,
  halfTyped,
  maskName,
  maskSaid,
  maskTyping,
  repeated,
  secretTyped,
  typed,
  withoutBeginnings,
  withoutTyped,
} from './typed.ts';
export {
  asSeen,
  type ReadBack,
  readings,
  readThrough,
  spacesAsOne,
  spacesLeftOut,
  textsIn,
} from './written.ts';
export { compileQuery, queryFunctionNames, rootNames, runQuery, useProjectFunctions } from './query.ts';
export {
  builtInReserved,
  defineBuiltIn,
  defineConstant,
  defineLive,
  definePartsBuiltIn,
  freezeSystem,
  type Parts,
  refreshReserved,
  reservedWhy,
  staleReserved,
} from './reserved.ts';
export {
  asKey,
  convertDataType,
  carriedType,
  isKey,
  KeyName,
} from './valuetypes.ts';
export { fillWildcards, lazyValue } from './forms.ts';
/** The reading of a reference (what the Workbench's pills show), the one the page loads too. */
export * as reference from './reference.ts';
export { SOURCES } from './reference.ts';
