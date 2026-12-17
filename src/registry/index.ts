// Operation registry: every operation is defined once with its schema and tags.
// Surfaces (CLI, MCP, GUI, Library) are filters over the registry.
export {
  ERROR_CODES,
  type ErrorCode,
  type ErrorInfo,
  missingPlaywright,
  PbError,
  toErrorInfo,
} from './errors.ts';
export {
  type Availability,
  allows,
  applyWhere,
  defineOp,
  type Effect,
  type Envelope,
  type InvokeOptions,
  invoke,
  invokeActor,
  invokeSurface,
  isHumanOp,
  type Mode,
  type OpContext,
  type OpDef,
  type ProgressNote,
  type OpTags,
  pickFields,
  raceSignal,
  type ReadOptions,
  Registry,
  SURFACES,
  type Surface,
  surface,
  type Tier,
  tagString,
  type View,
} from './registry.ts';
export {
  DEF_KINDS,
  ENTRY_SECTIONS,
  LIST_SECTIONS,
  MAP_SECTIONS,
  type DefEntry,
  type DefKind,
  type DefinedAt,
  KIND_NAMES,
  kindId,
  opEntry,
  opExample,
  unexplained,
} from './definitions.ts';
export { lazyModule } from './lazy.ts';
export { asLines } from './lines.ts';
export { type Params, type ParamSpec, type ParamType, validate } from './schema.ts';
export { activeTrial, noteTrialCall, type TrialCall } from './trial.ts';
