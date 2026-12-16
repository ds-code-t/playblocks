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
export {
  flushLive,
  type LiveEntry,
  type LiveTarget,
  liveTargetNow,
  sendLive,
  useLiveTarget,
} from './live.ts';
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
  align,
  diverge,
  durationApart,
  scriptVersion,
  stepPlace,
  type DiffStep,
  type Divergence,
} from './diverge.ts';
export {
  harOf,
  otelOf,
  perfettoOf,
  redactHeaders,
  type HarRow,
  type OtelLog,
  type OtelStep,
  type TraceEntry,
} from './export.ts';
export {
  KEEP_RUNS_DAYS,
  KEEP_RUNS_SIZE,
  type PruneOptions,
  parseSize,
  pinLaunch,
  pruneOnce,
  pruneRecords,
} from './prune.ts';
export {
  CLEAN_TRIGGERS,
  type CleanTrigger,
  type CleanUpRules,
  cleanUp,
  localResults,
  type CleanUpSetting,
  readCleanUp,
  ROOT_PROFILE_FILE,
} from './cleanup.ts';
export { titlePathFileIndex, toPosix } from './paths.ts';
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
export {
  buildEntries,
  type BuildInput,
  type Entry,
  entryLine,
  fold,
  foldStack,
  signatureOf,
  templateOf,
  Templates,
} from './entries.ts';
export {
  cellsOf,
  compareGrids,
  cropPic,
  decodePicture,
  dhash,
  gridOf,
  hamming,
  learnVolatile,
  type Pic,
  processShots,
  pct,
  palette,
  paletteCloseness,
  pixelChange,
  regionDiff,
  type ShotRow,
  sha12,
  storePicture,
  VISUAL_DEFAULTS,
  type VisualSettings,
  visualLine,
} from './shots.ts';
export {
  blankShare,
  builtinIcon,
  DEFAULT_SIGNALS,
  effectiveSignals,
  findTemplate,
  type Hit,
  scanLog,
  scanPictures,
  scanText,
  SIGNAL_SCAN_DEFAULTS,
  type SignalDef,
  type SignalMap,
  type SignalScan,
  textMatcher,
} from './signals.ts';
export { type History, type HistoryRun, openHistory, readLog, runDirs } from './logindex.ts';
export { medianMad, shotFile, spans, type Summary, summaryLines, writeEvidence } from './evidence.ts';
export { type PictureIn, type PictureMode, type PictureOut, PicturePolicy } from './rppictures.ts';
export { streamBack, streamFiles } from './streamback.ts';
