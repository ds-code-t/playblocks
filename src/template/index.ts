// Templating: {{path}}, source prefixes, nesting, filters, defaults, and masking.
export { checkTemplate, namesOf, onCommandReads, ops, unreadReferences } from './ops.ts';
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
  lookFor,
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
  onDefinedRead,
  settling,
  onFill,
  setResolveDepthLimit,
  t,
} from './resolve.ts';
export {
  askedOnce,
  cutForms,
  decoded,
  holdsValue,
  LEAST_CUT,
  mapTold,
  MASK,
  maskCut,
  readsAs,
  withoutValue,
} from './masking.ts';
export {
  cutWords,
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
  forgetTyped,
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
export { type ReadBack, readings, readThrough, spacesAsOne } from './written.ts';
export { compileQuery, queryFunctionNames, rootNames, runQuery, setProjectFunctions } from './query.ts';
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
