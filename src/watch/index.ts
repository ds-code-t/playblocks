// Watching the browser: one event stream per page for agents and run records.
export {
  BODY_CAP,
  BODY_CAP_DENSE,
  codeOf,
  diagnose,
  frameBytes,
  type NetBody,
  type OpenDialog,
  redactText,
  setWatchMasker,
  Watch,
  type WatchInput,
  type WatchKind,
  type WatchOptions,
  type WatchQuery,
  type WatchRow,
} from './watch.ts';
export { counterDelta, readSample, type StepCounters, watchTimeline } from './counters.ts';
export {
  DIGEST_KINDS,
  type DigestKind,
  diffDigest,
  digestNames,
  digestStorageState,
  EMPTY_DIGEST,
  hashText,
  type NamedHash,
  SHOWN_KINDS,
  STORED_KINDS,
  type StateDigest,
  type StorageStateLike,
} from './state.ts';
