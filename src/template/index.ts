// Templating: {{path}}, source prefixes, nesting, filters, defaults, and masking.
export { formatExpr, parseExpr } from './expr.ts';
export { checkTemplate, ops } from './ops.ts';
export { hasNoValue, hasValue, nameForQuery, truthy } from './reading.ts';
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
  wrapTag,
} from './tagged.ts';
export {
  hasReference,
  isReference,
  mapReferences,
  onlyReference,
  opensReference,
  referenceEnd,
  referenceRoots,
  references,
  scan,
} from './reference.ts';
export {
  addSecret,
  dropMasks,
  maskBeginnings,
  maskedValues,
  maskMap,
  maskValue,
  maskWritten,
  screenMasks,
  useMaskShort,
  maskDeep,
  FUNCTION_HELP,
  functionEntries,
  sourceEntries,
  maskText,
  onResolve,
  registerFunction,
  onBeginnings,
  onSecret,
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
  onFill,
  setResolveDepthLimit,
  t,
} from './resolve.ts';
export { MASK, withoutValue } from './masking.ts';
export { begins, secretTyped, typed, withoutBeginnings, withoutTyped } from './typed.ts';
export { compileQuery, queryFunctionNames, rootNames, runQuery } from './query.ts';
export { durationMs } from './times.ts';
export {
  builtInReserved,
  defineBuiltIn,
  defineConstant,
  defineLive,
  freezeSystem,
  refreshReserved,
  staleReserved,
} from './reserved.ts';
export {
  asKey,
  convertDataType,
  carriedType,
  isDataValueType,
  isKey,
  KeyName,
} from './valuetypes.ts';
export { fillTemplateForms, fillWildcards, lazyValue, registerSlotCategory, templateForms } from './forms.ts';
/** The reading of a reference (what the Workbench's pills show), the one the page loads too. */
export * as reference from './reference.ts';
export { SOURCES } from './reference.ts';
