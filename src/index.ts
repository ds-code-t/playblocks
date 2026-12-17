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
  type FlowInput,
  type FlowOptions,
  type FlowParent,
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
export { type Category, registerCategory } from './describe/index.ts';
// What the grammar's words mean: comparison modifiers, comparison words, quantifiers and acting
// words, overridable by type, variant and profile. A project's own words go in its grammar.json.
export { defineDefinition, resetDefinition } from './lexicon/index.ts';
// Keys by system: a project's own shortcuts, made like the built-in ones (2026-12-04).
export { defineShortcut, type KeysBySystem, shortcutList } from './steps/index.ts';
// Profiles: the root profile (the master block, profiles/default/profile.ts), a named profile's
// file, and a block's own profile, all written profile(...).
export { type ProfileBlock, type ProfileBodyInput, profile } from './steps/index.ts';
// A settings block of its own: the profile builder's catalog map.
export { catalogMap, type SettingsBlock } from './data/index.ts';
// The ledger (2026-12-06): a light store tests read and write, shared across runs and machines.
export {
  type LedgerEntry,
  ledgerQuery as ledger,
  ledgerWrite as recordInLedger,
  recordIfFails,
  registerHealthCheck,
} from './steps/index.ts';
// The value maps of the run and of the current test (2026-12-04).
export { type ValueEntry, valueMap } from './steps/index.ts';
// The tracked map (2026-12-04): IDs and anything worth following, across the run.
export { type Tracked, type TrackRole, track, trackedValues } from './steps/index.ts';
// Locks and throttling (2026-12-04): one lock block, keyed by ordinary logic.
export { type LockOptions, lock } from './steps/index.ts';
export {
  actingAs,
  type ActorDef,
  always,
  defineActor,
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
  freezePage,
  frozenHtml,
  readFrozen,
  inBackground,
  waitFor,
  afterTest,
  throttle,
  screen,
  type ScreenOptions,
  type Settings,
  type SettingsPatch,
  settingsWithSources,
  defineFunction,
  defineStep,
  onFailure,
  onHardFailure,
  onPass,
  onSoftFailure,
  softly,
  walk,
  works,
  attempt,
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
  defineConstant,
  defineLive,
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
export { explainText, registerSelector, select, selector, setImageThreshold } from './select/index.ts';
export { entity, recordError, recordEvent } from './records/index.ts';
export { PbError } from './registry/index.ts';
