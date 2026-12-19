// Watching the browser: one event stream per page for agents and run records.
export {
  BODY_CAP_DENSE,
  codeOf,
  diagnose,
  redactText,
  setWatchMasker,
  Watch,
  type WatchInput,
  type WatchRow,
} from './watch.ts';
export { counterDelta, readSample, type StepCounters, watchTimeline } from './counters.ts';
export { IsolatedWorld, type WorldAt } from './world.ts';
export {
  diffDigest,
  digestNames,
  digestStorageState,
  EMPTY_DIGEST,
  hashText,
  type NamedHash,
  STORED_KINDS,
  type StateDigest,
} from './state.ts';
