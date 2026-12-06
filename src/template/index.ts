// Templating: {{path}}, source prefixes, nesting, filters, defaults, and masking.
export { type Expr, formatExpr, LAYERS, type Layer, parseExpr } from './expr.ts';
export { checkTemplate, ops } from './ops.ts';
export { hasNoValue, hasValue, isExpression, nameForQuery, pathToQuery, toQuery, truthy } from './reading.ts';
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
  type Source,
  t,
} from './resolve.ts';
export {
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
