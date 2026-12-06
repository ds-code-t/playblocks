// Run records: worker-side events and the Playwright reporter that writes records.
import { dirname, join } from 'node:path';

export {
  currentStepPath,
  type ErrorScope,
  EVENTS_DIR,
  entity,
  eventsFile,
  hashSecret,
  onSecretValue,
  log,
  type PbEvent,
  recordError,
  recordEvent,
  type StampedEvent,
  shortHash,
  stepId,
} from './events.ts';
export { type GitInfo, git, gitInfo } from './git.ts';
export type { EntityRecord, EntityUse, ErrorRecord, LaunchRecord, RunRecord, StepRecord } from './model.ts';
export {
  addRun,
  blob,
  branchFiles,
  branchFrom,
  commitOnBranch,
  filesAt,
  history,
  INLINE_LIMIT,
  type Library,
  launchDiff,
  libraryFile,
  openLibrary,
  projectFiles,
  restore,
  snapshotLaunch,
} from './library.ts';
export { RESULTS_DIR } from './model.ts';
export {
  KEEP_RUNS_DAYS,
  KEEP_RUNS_SIZE,
  type PruneOptions,
  parseSize,
  pinLaunch,
  pruneOnce,
  pruneRecords,
} from './prune.ts';
export { posixLaunch, posixRecord, titlePathFileIndex, toPosix } from './paths.ts';
export {
  classifyError,
  default as PlayBlocksReporter,
  initiatorOf,
  newLaunchId,
  type ReporterOptions,
  slug,
} from './reporter.ts';
export { type ZipEntry, zip } from './zip.ts';

/** Absolute path of the reporter module, for Playwright's `reporter` option. */
export const REPORTER_PATH = join(dirname(import.meta.filename), `reporter${import.meta.filename.slice(-3)}`);
