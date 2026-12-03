// Templating: {{path}}, source prefixes, nesting, filters, defaults, and masking.
export { type Expr, formatExpr, LAYERS, type Layer, parseExpr } from './expr.ts';
export { checkTemplate, ops } from './ops.ts';
export { type Filter, hasRefs, type Part, parseFilter, scan, splitPipes } from './parse.ts';
export {
  addSecret,
  MASK,
  maskDeep,
  FUNCTION_HELP,
  FUNCTIONS,
  maskText,
  onResolve,
  registerFunction,
  type ResolveEvent,
  onSecret,
  type ResolveOptions,
  registerSecretProvider,
  registerSource,
  resolve,
  splitTopPipes,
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
