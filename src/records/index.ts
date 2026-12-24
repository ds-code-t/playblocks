// Run records: worker-side events and the Playwright reporter that writes records.
import { dirname, join } from 'node:path';

export {
  currentStepPath,
  dropUnread,
  entity,
  eventsAfter,
  onCutSecrets,
  onHeldSecrets,
  onSecretValues,
  onTextRows,
  recordError,
  recordEvent,
  shortHash,
  type TextRow,
  useKeepDeep,
  type When,
  whenNow,
} from './events.ts';
export { type LiveTarget, liveTargetNow, useLiveTarget } from './live.ts';
export {
  clearLooseFlags,
  type Flag,
  flagStep,
  flagsNow,
  tagTest,
  type UnresolvedMode,
  unfilledDetail,
  unresolvedMode,
} from './flags.ts';
export { git } from './git.ts';
export { toldRecord } from './masked.ts';
export type { RunRecord } from './model.ts';
export {
  branchFrom,
  history,
  type Library,
  launchDiff,
  libraryFile,
  openLibrary,
  restore,
} from './library.ts';
export { RESULTS_DIR } from './model.ts';
export { diverge, scriptVersion, type DiffStep } from './diverge.ts';
export { harOf, otelOf, perfettoOf, type HarRow } from './export.ts';
export { pinLaunch, pruneOnce, pruneRecords } from './prune.ts';
export { cleanUp, localResults, readCleanUp } from './cleanup.ts';
export { runPointer } from './paths.ts';
export { saidBy } from './saidby.ts';
export { readScreen, type Said, saidOn, type ScreenWords } from './screen.ts';
export {
  brief,
  findLaunch,
  listLaunches,
  listRecords,
  pointersOf,
  callsNow,
  inRun,
  ptrOf,
  recordDir,
  resultsDir,
  RUN_REF,
  runOf,
} from './store.ts';
export { classifyError, default as PlayBlocksReporter, newLaunchId, slug } from './reporter.ts';
export { type ZipEntry, zip } from './zip.ts';

/** Absolute path of the reporter module, for Playwright's `reporter` option. */
export const REPORTER_PATH = join(dirname(import.meta.filename), `reporter${import.meta.filename.slice(-3)}`);
export { type Entry, entryLine, liveEntries } from './entries.ts';
export {
  ENTRY_GROUPS,
  entryRows,
  failedStep,
  momentAt,
  momentsOf,
  pictureOfStep,
  signalRows,
  STEP_PICTURE,
  RUNNERS_PICTURE,
} from './moments.ts';
export {
  compareGrids,
  cropPic,
  decodePicture,
  firstOfTab,
  gridOf,
  hamming,
  pct,
  paletteCloseness,
  regionDiff,
  repeats,
  sha12,
  VISUAL_DEFAULTS,
  type VisualSettings,
} from './shots.ts';
export {
  DEFAULT_SIGNALS,
  NETWORK_SAYS,
  effectiveSignals,
  type Hit,
  lookedForAt,
  ownMatchProblem,
  placesOf,
  scanLog,
  scanOwn,
  scanPictures,
  scanText,
  type SignalDef,
  SIGNAL_SCAN_DEFAULTS,
  type SignalScan,
  whereProblem,
} from './signals.ts';
export { SIGN_NAMES, signsIn } from './signs.ts';
export { type HistoryRun, openHistory, readLog } from './logindex.ts';
export { shotFile, spans } from './evidence.ts';
export { type PictureIn, type PictureMode, type PictureOut, PicturePolicy } from './rppictures.ts';
export { streamFiles } from './streamback.ts';
