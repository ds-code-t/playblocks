// Data scoping: values shared per run, worker, test, or step.
export {
  EndSignal,
  enclosingBlocks,
  setSoftHooks,
  type Failure,
  softError,
  currentScope,
  type Flow,
  type FlowInput,
  type FlowOptions,
  type FlowParent,
  flow,
  flowNamed,
  flowNames,
  flowsIn,
  allFlows,
  parentMap,
  flowParent,
  onFlowFail,
  onFlowStart,
  getTestScope,
  getWorkerScope,
  runInScope,
  useMasterScope,
  useStepRunner,
  RUN_DATA_ENV,
  resetScopes,
  isOwnCode,
  runningStep,
  stepRefs,
  tellsTitles,
  onStepMeta,
  onScopeEnd,
  type StepOptions,
  step,
  withScope,
} from './context.ts';
export { type DataFixtures, expect, test } from './fixture.ts';
export { syncPost } from './syncpost.ts';
export { type DataHandle, data, runData } from './handle.ts';
export { isMissing, parsePath, pathHead, selectPath, walk } from './path.ts';
export { maskError, onSave, Scope, useTextMask, useSaveSeal, type ValueMeta } from './scope.ts';
export { yaml } from './yaml.ts';
export {
  catalog,
  catalogEntry,
  catalogKeys,
  entryValue,
  fileValue,
  IGNORED,
  resetCatalog,
} from './catalog.ts';
export { renameKeyAt, renameOwnKey } from './ownkey.ts';
export {
  finishedStep,
  finishedSteps,
  finishStep,
  onStepRecord,
  overrideValues,
  resetLayers,
  setOverride,
} from './layers.ts';
export {
  dataFile,
  dataRoot,
  KIND_FOLDERS,
  registerFileShape,
  resetTree,
  strictRoot,
  treeNames,
  treeValue,
  canonicalTreeNames,
  checkTreeNames,
  selectTreePath,
  treeNameClashes,
  treeNameKey,
} from './tree.ts';
export {
  onSecretValue,
  onSkip,
  saveValue,
  linkedEntries,
  writeMatches,
} from './save.ts';
export {
  noteStoredSecrets,
  readRunStore,
  runStoreFile,
  saveToRun,
  updateRunStore,
  useStoredSecrets,
} from './runstore.ts';
export {
  type LongTextOptions,
  longText,
  type TableOptions,
  rowsToRun,
  table,
  useRow,
  useTable,
} from './values.ts';
export {
  adaptDelta,
  applyChanges,
  changesOf,
  type Delta,
  type DeltaChange,
  deltaStatus,
  isDelta,
  makeDelta,
  originalAt,
} from './delta.ts';
export { patchText, readTree, type TextChange, type TextFormat } from './patchtext.ts';
// Settings blocks saved as TypeScript block files: a catalog map, and the files profiles read.
export {
  blockCall,
  catalogMap,
  readBlockFile,
  type SettingsBlock,
  type DefinitionText,
  importsOf,
  plainValue,
  readDefinitionFile,
  sourceOf,
  writeBlockFile,
  writeDefinitionFile,
  codeGiven,
  unexportedDefinition,
} from './blockfile.ts';
// Definitions with their own caching, and a step's own definitions (`given` lines in a spec).
export {
  AsyncDefinitionNeeded,
  beginDefinitionAttempt,
  cache,
  endDefinitionAttempt,
  type DefinitionContext,
  type DefinitionFn,
  defineValue,
  generate,
  globalDefinition,
  onGives,
  markLoop,
  onDefinitionUse,
  scopeDefinition,
  setLoopPass,
  settleDefinition,
  holdDefinitions,
  undefineValue,
  useDefinition,
  defines,
} from './definitions.ts';
// Named and saved elements, and values as they leave the process.
export { type ElementHeld, NamedElement, thingKept } from './element.ts';
export {
  cameAs,
  copyKept,
  fromJson,
  isWrittenValue,
  toJson,
  writeKept,
  type WrittenValue,
} from './written.ts';
export {
  findNamed,
  nameElement,
  namedElement,
  onNamedFallback,
  useNamedFallback,
} from './named.ts';
export { openAll, ownRunFolder } from './large.ts';
export {
  HEAP_VALVE_DEFAULT,
  heapUse,
  onHeapRelief,
  relieveHeap,
  resetHeapValve,
  useHeapValve,
} from './valve.ts';
