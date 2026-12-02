// Templating: {{path}}, source prefixes, nesting, filters, defaults, and masking.
export { ops } from './ops.ts';
export { type Filter, hasRefs, type Part, parseFilter, scan, splitPipes } from './parse.ts';
export {
  addSecret,
  MASK,
  maskDeep,
  maskText,
  onSecret,
  type ResolveOptions,
  registerSecretProvider,
  registerSource,
  resolve,
  resolveDeep,
  type Source,
  t,
} from './resolve.ts';
