// Data scoping: values shared per run, worker, test, or step.
export {
  EndSignal,
  enclosingBlocks,
  setSoftHooks,
  currentScope,
  type Flow,
  type FlowInput,
  type FlowOptions,
  type FlowParent,
  flow,
  flowNamed,
  flowNames,
  allFlows,
  parentMap,
  flowPage,
  flowParent,
  onFlowStart,
  getRunScope,
  getTestScope,
  getWorkerScope,
  RUN_DATA_ENV,
  resetScopes,
  onStepMeta,
  onScopeEnd,
  type StepMeta,
  type StepOptions,
  step,
  withScope,
} from './context.ts';
export { type DataFixtures, expect, test } from './fixture.ts';
export { type DataHandle, data, runData } from './handle.ts';
export { isMissing, type PathPart, parsePath, walk } from './path.ts';
export { onSave, Scope, type ScopeKind } from './scope.ts';
export { yaml } from './yaml.ts';
export {
  catalog,
  catalogEntry,
  catalogKeys,
  type Entry,
  type EntryKind,
  entryValue,
  fileValue,
  IGNORED,
  ignoreInCatalog,
  resetCatalog,
} from './catalog.ts';
export {
  filesValue,
  finishedStep,
  finishedSteps,
  finishStep,
  onStepRecord,
  OVERRIDE_ENV,
  overrideValues,
  resetLayers,
  setOverride,
} from './layers.ts';
export {
  DATA_ROOT_ENV,
  dataFile,
  dataRoot,
  KIND_FOLDERS,
  readDataFile,
  registerFileShape,
  resetTree,
  setDataRoot,
  strictRoot,
  treeEntry,
  treeNames,
  treeValue,
} from './tree.ts';
export {
  fitsRule,
  type Mark,
  markName,
  marksOf,
  onSecretValue,
  onSkip,
  type Rule,
  type SaveHow,
  type SaveOptions,
  saveValue,
  type WhenFull,
  writeMatches,
} from './save.ts';
export { type RunStoreData, readRunStore, runStoreFile, saveToRun, updateRunStore } from './runstore.ts';
export {
  codePage,
  type LongTextOptions,
  longText,
  type TableOptions,
  rowsToRun,
  table,
  useRow,
  useTable,
} from './values.ts';
