// PlayBlocks package entry: the Library surface that tests import.
export {
  type CallDefinition,
  type CallRequest,
  type CallResponse,
  call,
  checkServices,
  defineCall,
  registerAdapter,
} from './calls/index.ts';
export { defineConfig } from './config/index.ts';
export {
  type DataHandle,
  type Flow,
  type FlowCall,
  type FlowInput,
  type FlowOptions,
  type Inputs,
  flow,
  parentMap,
  data,
  type LongTextOptions,
  type TableOptions,
  table,
  runData,
  Scope,
  type StepOptions,
  step,
  yaml,
  // Named values worked out by a definition, cached as each one says (once per pass of a loop, per
  // step, per test, for a time), and the ready-made makers (a GUID, a number, a date …).
  cache,
  type DefinitionFn,
  defineValue,
  generate,
} from './data/index.ts';
// Keys by system: a project's own shortcuts, made like the built-in ones.
export { type KeysBySystem, shortcutList } from './steps/index.ts';
// Profiles: the root profile (the master block, profiles/default/profile.ts), a named profile's
// file, and a block's own profile, all written profile(...).
export {
  type ProfileBlock,
  type ProfileBodyInput,
  profile,
  type Settings,
  type SettingsPatch,
  settingsWithSources,
} from './settings/index.ts';
// A settings block of its own: the profile builder's catalog map.
export { catalogMap, type SettingsBlock } from './data/index.ts';
// The ledger: a light store shared across runs and machines, written by a save (`data.ledger.set`, or `to the
// ledger` in a step), and asked across its names.
export { type LedgerEntry, ledgerQuery as ledger } from './data/index.ts';
export { recordIfFails, registerHealthCheck } from './steps/index.ts';
// The values there are where a step stands: around it, in the test, in the run.
export { type ValuePlace, valueMap } from './steps/index.ts';
// The tracked map: IDs and anything worth following, across the run.
export { type Tracked, type TrackRole, track, trackedValues } from './steps/index.ts';
// Locks and throttling: one lock block, keyed by ordinary logic.
export { type LockOptions, lock } from './steps/index.ts';
export {
  always,
  eachRow,
  longText,
  type IfItFails,
  ensure,
  log,
  verify,
  type LogOptions,
  type RepeatOptions,
  repeat,
  parked,
  flowTests,
  checkPage,
  checkClip,
  serviceSettings,
  inBackground,
  waitFor,
  afterTest,
  throttle,
  screen,
  type ScreenOptions,
  onFailure,
  onHardFailure,
  onPass,
  onSoftFailure,
  softly,
  walk,
  works,
  attempt,
  expect,
  type PbOptions,
  pb,
  type StepMode,
  test,
  usePage,
} from './steps/index.ts';
export {
  defineConstant,
  defineLive,
  hasNoValue,
  hasValue,
  maskText,
  truthy as isTrue,
  registerSecretProvider,
  registerSource,
  resolve,
  resolveAsync,
  resolveDeep,
  t,
} from './template/index.ts';
export { explainText, select, selector } from './select/index.ts';
export { entity, recordError, recordEvent } from './records/index.ts';
// A definition of the project's own, one to a file in a profile's folder: an element type, a word, a
// shortcut, a service … `refused` is what the code of a value type says when a value is none of it.
export { type Definition, define, PbError } from './registry/index.ts';
export { refused } from './lexicon/index.ts';
