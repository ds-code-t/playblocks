// Data scoping: values shared per run, worker, test, or step.
export {
  type Component,
  component,
  currentScope,
  getRunScope,
  getTestScope,
  getWorkerScope,
  RUN_DATA_ENV,
  resetScopes,
  type StepOptions,
  step,
  withScope,
} from './context.ts';
export { type DataFixtures, expect, test } from './fixture.ts';
export { type DataHandle, data, runData } from './handle.ts';
export { isMissing, type PathPart, parsePath, walk } from './path.ts';
export { Scope, type ScopeKind } from './scope.ts';
export { yaml } from './yaml.ts';
export {
  catalog,
  catalogEntry,
  catalogKeys,
  type Entry,
  type EntryKind,
  entryValue,
  fileValue,
  ignoreInCatalog,
  resetCatalog,
} from './catalog.ts';
export {
  filesValue,
  finishedStep,
  finishedSteps,
  finishStep,
  OVERRIDE_ENV,
  overrideValues,
  resetLayers,
  setOverride,
} from './layers.ts';
