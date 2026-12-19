// Operation registry: every operation is defined once with its schema and tags.
// Surfaces (CLI, MCP, GUI, Library) are filters over the registry.
export { ERROR_CODES, missingPlaywright, PbError, toErrorInfo } from './errors.ts';
export {
  defineOp,
  type Envelope,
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
} from './registry.ts';
export {
  DEF_KINDS,
  ENTRY_SECTIONS,
  LIST_SECTIONS,
  MAP_SECTIONS,
  type DefEntry,
  type DefinedAt,
  KIND_NAMES,
  kindId,
  opEntry,
  unexplained,
} from './definitions.ts';
export { lazyModule } from './lazy.ts';
export { asLines } from './lines.ts';
export { type Params, type ParamSpec, validate } from './schema.ts';
export { noteTrialCall, type TrialCall } from './trial.ts';
