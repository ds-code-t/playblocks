// Data scoping: values shared per run, worker, test, or step.
export {
  beginHere,
  EndSignal,
  enclosingBlocks,
  flowAround,
  flowScopes,
  useSoftEnd,
  hearSofts,
  unheard,
  tellSoft,
  tellHard,
  endedAs,
  forgiveSofts,
  type Failure,
  softError,
  asHere,
  asItStands,
  currentScope,
  currentTestInfo,
  failedLate,
  cleaningUp,
  endScope,
  hasEnded,
  hookNow,
  refuseLeftOver,
  stillAround,
  testAround,
  parentMap,
  getTestScope,
  getWorkerScope,
  runInScope,
  useMasterScope,
  useStepRunner,
  RUN_DATA_ENV,
  resetScopes,
  isOwnCode,
  onStepRun,
  runningStep,
  stepRefs,
  tellsTitles,
  onStepMeta,
  onScopeEnd,
  type StepOptions,
  step,
  placeThrown,
  stepsFailed,
  withScope,
  gather,
  partOfLine,
  mapNamed,
  runNames,
  runOf,
  runWithNoKey,
  tellRun,
} from './context.ts';
export {
  allFlows,
  fileKey,
  type Flow,
  type FlowCall,
  type FlowInput,
  type FlowOptions,
  flow,
  flowNamed,
  flowNames,
  flowsIn,
  onFlowCall,
  onFlowFail,
  onFlowStart,
} from './flow.ts';
export {
  declarationWrongs,
  type Inputs,
  type InputSets,
  matching,
  namedIn,
  noSet,
  onInput,
  onWrittenInput,
  wrongNames,
} from './inputs.ts';
export { beginRun, onStepRecord, putBack, rootOf, type Run, runAround, runAs } from './keyed.ts';
export { filledNow, inLedger, lookUp, useFill, whenSaved } from './lookup.ts';
export {
  addToLedger,
  closeLedgerFile,
  LEDGER_DIR,
  type LedgerEntry,
  ledgerFiles,
  ledgerName,
  ledgerQuery,
  onLedgerUse,
  saveToLedger,
} from './ledger.ts';
export { keyedOf, recordOf, returned, ValueMap, type WrittenMap } from './map.ts';
export { changeValue, savePlain, setValue } from './place.ts';
export { type DataFixtures, expect, test } from './fixture.ts';
export { syncPost } from './syncpost.ts';
export { type DataHandle, data, runData } from './handle.ts';
export { isMissing, parsePath, pathHead, pathName, selectPath, walk } from './path.ts';
export {
  letGo,
  maskError,
  onForget,
  onSave,
  type Saved,
  Scope,
  useSaveSeal,
} from './scope.ts';
export { yaml } from './yaml.ts';
export {
  catalog,
  catalogEntry,
  catalogKeys,
  entryValue,
  IGNORED,
  resetCatalog,
} from './catalog.ts';
export { renameKeyAt, renameOwnKey } from './ownkey.ts';
export { overrideNames, resetLayers, setOverride } from './layers.ts';
export {
  dataFile,
  dataRoot,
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
  writeMatches,
} from './save.ts';
export {
  followRunMap,
  runMap,
  runMapChanged,
  runMapToSend,
  runStoreFile,
  saveToRun,
  updateRunMap,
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
  type CodeFrom,
  plainValue,
  readDefinitionFile,
  sourceOf,
  writeBlockFile,
  writeDefinitionFile,
  codeGiven,
  filesLost,
  unexportedDefinition,
} from './blockfile.ts';
// Definitions with their own caching, and a step's own definitions (`given` lines in a spec).
export {
  AsyncDefinitionNeeded,
  attemptRead,
  cache,
  type Definition,
  type DefinitionContext,
  type DefinitionFn,
  defineValue,
  generate,
  globalDefinition,
  onGives,
  onDefinitionUse,
  namesGiven,
  scopeDefinition,
  settleDefinition,
  definitionsWait,
  inPhrases,
  phraseBegins,
  useCall,
  isNeverAsked,
  loopIn,
  type DefinitionUsed,
  withDefinitionsReady,
  undefine,
  undefineValue,
  useDefinition,
  workedOut,
  defines,
} from './definitions.ts';
// Named and saved elements, and values as they leave the process.
export { type ElementHeld, NamedElement, thingKept } from './element.ts';
export {
  cameAs,
  copyKept,
  fromJson,
  holdsElement,
  isWrittenValue,
  toJson,
  writeKept,
  type WrittenValue,
} from './written.ts';
export {
  asTheyStand,
  findNamed,
  keptTogether,
  nameElement,
  namedElement,
  onNamedFallback,
  useNamedFallback,
} from './named.ts';
export { isLargeRef } from './large.ts';
export {
  alive,
  beginRunFolder,
  endRunFolder,
  folderOfProcess,
  ownRunFolder,
  runFolder,
} from './runfolder.ts';
export {
  HEAP_VALVE_DEFAULT,
  heapUse,
  onHeapRelief,
  relieveHeap,
  resetHeapValve,
  useHeapValve,
} from './valve.ts';
