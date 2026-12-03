// PlayBlocks package entry: the Library surface that tests import.
export {
  type CallDefinition,
  type CallRequest,
  type CallResponse,
  call,
  defineCall,
  registerAdapter,
} from './calls/index.ts';
export { defineConfig } from './config/index.ts';
export {
  type DataHandle,
  type Flow,
  type FlowInput,
  type FlowOptions,
  type FlowParent,
  flow,
  data,
  type LongTextOptions,
  type TableOptions,
  table,
  runData,
  Scope,
  type StepOptions,
  step,
  yaml,
} from './data/index.ts';
export { type Category, registerCategory } from './describe/index.ts';
export {
  actingAs,
  type ActorDef,
  always,
  defineActor,
  eachRow,
  longText,
  type IfItFails,
  log,
  type LogOptions,
  type RepeatOptions,
  repeat,
  defineFunction,
  defineStep,
  onFailure,
  onHardFailure,
  onPass,
  onSoftFailure,
  softly,
  walk,
  works,
  expect,
  locatePicture,
  locateQuery,
  type PbOptions,
  pb,
  type StepContext,
  type StepMode,
  test,
  usePage,
} from './steps/index.ts';
export {
  hasNoValue,
  hasValue,
  maskText,
  truthy as isTrue,
  registerSecretProvider,
  registerSource,
  resolve,
  resolveDeep,
  t,
} from './template/index.ts';
export { explainText, registerSelector, select, setImageThreshold } from './select/index.ts';
export { entity, recordError, recordEvent } from './records/index.ts';
export { PbError } from './registry/index.ts';
