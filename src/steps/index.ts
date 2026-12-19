// Reusable steps: sentences passed to pb(), parsed with PlayBlocks' own grammar and run
// on Playwright locators inside test.step.
export { eachRow, expect, longText, test } from './fixture.ts';
export {
  PHRASES,
  ERROR_KINDS,
  failureSlot,
  withFailureSlot,
  parseSentence,
  RECORD_BASE,
  VERB_RESULT,
  registerSentence,
  underTheHood,
  type StepAction,
} from './grammar.ts';
export { refusedPairings } from './hints.ts';
export { tagFits } from './tags.ts';
export { blocksDir, defineFunction } from './blocks.ts';
export { ops } from './ops.ts';
export { afterTest, throttle } from './pacing.ts';
export { captureScreen, type ScreenOptions, screen } from './screen.ts';
export { inBackground, waitFor } from './background.ts';
export { type RepeatOptions, repeat } from './repeat.ts';
export { parked } from './parked.ts';
export { fileDefines, flowFiles, flowTests, flowTestsFile } from './flows.ts';
export {
  checkFile,
  checkPage,
  freezePage,
  frozenDir,
  frozenHtml,
  frozenHtmlInline,
  readFrozen,
  type StepIndex,
  writeFrozen,
} from './frozen.ts';
export {
  checkSettings,
  currentSettings,
  diagnosisMay,
  LAUNCH_ENV,
  launchRows,
  SETTINGS_DEFAULTS,
  type Settings,
  type SettingsPatch,
  profile,
  settingsWithSources,
} from './settings.ts';
export {
  addWheneverLine,
  MASTER_FILE,
  masterPath,
  type ProfileBlock,
  type ProfileBodyInput,
  readMaster,
  writeMasterHeader,
} from './master.ts';
export { serviceSettings, writeSecretField, writeSettingsBlock } from './settingsblocks.ts';
export { checkClip } from './clips.ts';
export {
  always,
  type IfItFails,
  ensure,
  log,
  verify,
  type LogOptions,
  onFailure,
  onHardFailure,
  onPass,
  onSoftFailure,
  softly,
  walk,
  works,
  attempt,
} from './outcome.ts';
export { hasPicture, locatePicture } from './pagequery.ts';
export {
  actingAs,
  defineStep,
  locateQuery,
  type PbOptions,
  pb,
  runSentence,
  type StepContext,
  type StepMode,
  usePage,
} from './run.ts';
export {
  type ActorDef,
  defineActor,
  loadActorFiles,
  loadSelectorFiles,
  valueTypeFromFile,
} from './session.ts';
export { auditPage } from './audit.ts';
export { type DriverHost, locateOn, revealOn, runOnDriver } from './ondriver.ts';
export { makeDriver as desktopDriver, notePersonInput } from './apps.ts';
export { defineShortcut, type KeysBySystem, secretFieldKey, shortcutList } from '../driver/index.ts';
export { type ValueEntry, valueMap } from './valuemap.ts';
export { type Tracked, type TrackRole, track, trackedValues } from './tracked.ts';
export { acquire, type LockOptions, lock, machineName } from './lock.ts';
export { canvasTextRecorder, recordCanvasText } from './canvastext.ts';
export { type LedgerEntry, ledgerQuery, ledgerWrite, recordIfFails } from './ledger.ts';
import './ledgersteps.ts';
import './desktopscan.ts';
import './remotesteps.ts';
export { registerHealthCheck } from './health.ts';
export { ensureProfile, profileSettings } from './profiles.ts';
// A spec file's real nesting and the `it` reach rule over it (the save check).
export { itReachProblems, unsureFormProblems } from './specnest.ts';
export { handsDownSubject } from './itreach.ts';
// A line cut into the pieces the Workbench's blocks show, from the grammar's reading.
export { readPieces } from '../backbone/index.ts';
// The grammar core: every line read by the grammar backbone and bound to the plan; the
// plan written back as a line of the grammar.
export { bindLine, readCheck, readQuery } from './bind.ts';
export { profileChain, savePlaces, stepEngine, withBlockGrammar } from './core.ts';
export { IF_FORMS, LOG_TYPES, REPEAT_SLOTS } from './modes.ts';
export { compareWords, pathWords, writeLine, writeLine as writeSentence, writeStep } from './write.ts';
