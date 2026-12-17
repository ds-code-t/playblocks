// Templating: {{path}}, source prefixes, nesting, filters, defaults, and masking.
export { type Expr, formatExpr, LAYERS, type Layer, parseExpr } from './expr.ts';
export { checkTemplate, ops } from './ops.ts';
export {
  FALSE_WORDS,
  hasNoValue,
  hasValue,
  isExpression,
  nameForQuery,
  pathToQuery,
  toQuery,
  truthText,
  truthy,
} from './reading.ts';
export { prepareReferences, rewriteOperators, unpaired } from './exprpre.ts';
export {
  dropMaskStore,
  keepMasksOf,
  maskStoreSize,
  asMask,
  asRaw,
  defineTag,
  displayTagged,
  forUse,
  hasTagged,
  isMaskKey,
  onTemplateNote,
  sealMasks,
  type TagDefinition,
  type TaggedSpan,
  tagNames,
  taggedSpans,
  unmask,
  unwrapRaw,
  wrapTag,
} from './tagged.ts';
export { type Filter, hasRefs, type Part, parseFilter, scan, splitPipes } from './parse.ts';
export {
  addSecret,
  dropMasks,
  type MaskEntry,
  maskMap,
  screenMasks,
  useMaskShort,
  MASK,
  maskDeep,
  FUNCTION_HELP,
  maskText,
  onResolve,
  registerFunction,
  type ResolveEvent,
  onSecret,
  type ResolveOptions,
  readSecret,
  registerSecretProvider,
  registerName,
  registerSource,
  resolve,
  takeHoles,
  resolveData,
  resolveDeep,
  resolveRaw,
  resolveAsync,
  type FillEvent,
  onFill,
  setResolveDepthLimit,
  type Source,
  t,
} from './resolve.ts';
export {
  COMPILED_MAX,
  compiledCount,
  compileQuery,
  queryFunctionNames,
  queryName,
  querySyntaxError,
  type QueryFunction,
  registerQueryFunction,
  rootNames,
  runQuery,
} from './query.ts';
export { durationMs, formatTime, timeOf } from './times.ts';
export {
  defineBuiltIn,
  defineConstant,
  defineLive,
  freezeSystem,
  refreshReserved,
  reservedIn,
  reservedNames,
  reservedValues,
  resetReserved,
  staleReserved,
  systemFacts,
} from './reserved.ts';
export {
  asKey,
  convertDataType,
  DATA_VALUE_TYPES,
  type DataValueType,
  isDataValueType,
  carriedType,
  isKey,
  KeyName,
} from './valuetypes.ts';
export {
  type FormPart,
  fillForm,
  fillTemplateForms,
  fillWildcards,
  lazyValue,
  type LazyValue,
  registerSlotCategory,
  type TemplateForm,
  templateForms,
} from './forms.ts';
/** The reading of a reference (what the Workbench's pills show), the one the page loads too. */
export * as reference from './reference.ts';
export { SOURCES } from './reference.ts';
