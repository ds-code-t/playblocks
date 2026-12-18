// Reusable steps: sentences passed to pb(), parsed with PlayBlocks' own grammar and run
// on Playwright locators inside test.step.
export { eachRow, expect, longText, type StepFixtures, test } from './fixture.ts';
export {
  actorKey,
  actorNames,
  agree,
  CHECK_STATES,
  type CheckOp,
  listOf,
  type ListTarget,
  OPS,
  registerActorName,
  SAVE_TARGETS,
  schema,
  VERBS,
  type VerbSig,
  writeAction,
  PHRASES,
  phraseTable,
  type Phrase,
  type Plan,
  ERROR_KINDS,
  failureSlot,
  withFailureSlot,
  parseSentence,
  RECORD_BASE,
  VERB_RESULT,
  registerSentence,
  underTheHood,
  type StepAction,
  type Target,
  type Verb,
} from './grammar.ts';
export { refusedPairings } from './hints.ts';
export { tagFits } from './tags.ts';
export { blocksDir, defineFunction, FUNCTION_DEFS, type FunctionDef, loadBlocks } from './blocks.ts';
export { ops } from './ops.ts';
export { afterTest, throttle } from './pacing.ts';
export { captureScreen, type ScreenLook, type ScreenOptions, screen, screenDir } from './screen.ts';
export { inBackground, settleBackground, waitFor, waitForState } from './background.ts';
export { type RepeatCondition, type RepeatOptions, repeat } from './repeat.ts';
export { parked } from './parked.ts';
export {
  fileDefines,
  flowFiles,
  flowTests,
  flowTestsFile,
  isPathRef,
  loadFlows,
  pathTarget,
  runTestByPath,
} from './flows.ts';
export {
  assetsDir,
  type CheckPageOptions,
  checkFile,
  checkPage,
  type FrozenPage,
  freezePage,
  frozenDir,
  frozenHtml,
  frozenHtmlInline,
  frozenSnapshot,
  likeness,
  type PageItem,
  readFrozen,
  type StepIndex,
  storeAsset,
  testFrozenDir,
  writeFrozen,
} from './frozen.ts';
export {
  checkSettings,
  currentSettings,
  diagnosisMay,
  type FocusRule,
  envLayer,
  LAUNCH_ENV,
  launchRows,
  masterSettings,
  SETTINGS_DEFAULTS,
  SETTINGS_DEFS,
  settingEnvName,
  type Settings,
  type SettingsPatch,
  blockProfile,
  PROFILE_PARTS,
  profile,
  splitProfile,
  useProfile,
  settingsWithSources,
  setSettings,
  writeMasterSettings,
} from './settings.ts';
export {
  addWheneverLine,
  MASTER_FILE,
  masterPath,
  type ProfileBlock,
  type ProfileBodyInput,
  readMaster,
  runMasterBody,
  writeMasterHeader,
} from './master.ts';
export {
  REPORTPORTAL_BLOCK,
  type SettingsBlockDef,
  type SettingsField,
  serviceSettings,
  settingsBlocks,
  writeSecretField,
  writeSettingsBlock,
} from './settingsblocks.ts';
export { checkClip, type Clip, makeClip, readClip } from './clips.ts';
export {
  always,
  guarded,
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
export { compileQuery, engineSource, hasPicture, locatePicture, registerEngine } from './pagequery.ts';
export {
  actingAs,
  currentPage,
  keyName,
  defineStep,
  locate,
  locateQuery,
  type PbOptions,
  pb,
  revealLocator,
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
export {
  AUDIT_CATEGORIES,
  AUDIT_MODES,
  AUDIT_OPT_IN,
  type AuditMode,
  type AuditNode,
  type AuditSummary,
  auditModeFor,
  auditPage,
  flaggedCap,
  flaggedNodes,
} from './audit.ts';
export {
  compareValues,
  type DriverHost,
  driverHost,
  type DriverRunOptions,
  type DriverState,
  driverKey,
  locateOn,
  revealOn,
  runOnDriver,
} from './ondriver.ts';
export {
  type App,
  appFacts,
  BUILT_IN_PROGRAMS,
  closeTestApps,
  desktopTurn,
  focusedApp,
  makeDriver as desktopDriver,
  notePersonInput,
  setDesktopDriverFactory,
} from './apps.ts';
export { defineShortcut, type KeysBySystem, secretFieldKey, shortcutList } from '../driver/index.ts';
export { type ValueEntry, valueMap } from './valuemap.ts';
export { type Tracked, type TrackRole, track, trackedValues } from './tracked.ts';
export { acquire, holdForTest, type LockOptions, lock, lockDir, machineName } from './lock.ts';
export { canvasTextRecorder, recordCanvasText } from './canvastext.ts';
export {
  type LedgerEntry,
  type LedgerQuery,
  ledgerAll,
  ledgerKeys,
  ledgerQuery,
  ledgerTimeline,
  ledgerWrite,
  recordIfFails,
  spanMs,
} from './ledger.ts';
import './ledgersteps.ts';
import './desktopscan.ts';
import './remotesteps.ts';
export {
  checksAt,
  type HealthContext,
  type HealthResult,
  healthLine,
  registerHealthCheck,
  runHealth,
  runSummary,
  signalCounts,
} from './health.ts';
export { type HealthItem, launchNameOf, runSettings } from './settings.ts';
export { ensureProfile, profileSettings } from './profiles.ts';
export { interruptedLaunches, recoverInterrupted } from './runrecover.ts';
// Named elements on a page: naming a loop's member or a saved element, and finding
// it again by `.live` (identity) or `.query` (its description).
export { findNamedLocator, keyLocator, nameLocator, readElement, type TrustedKey } from './named.ts';
// G175: a spec file's real nesting and the `it` reach rule over it (the save check).
export { itReachProblems, type SpecStep, specSteps, unsureFormProblems } from './specnest.ts';
export { bareIt, checkItReach, handsDownSubject } from './itreach.ts';
// A line cut into the pieces the Workbench's blocks show, from the grammar's reading.
export {
  type LinePieces,
  lineText,
  type PhrasePiece,
  type Piece,
  type QueryPiece,
  readPieces,
  textOf,
} from '../backbone/index.ts';
// The grammar core: every line read by the grammar backbone and bound to the plan; the
// plan written back as a line of the grammar.
export {
  bindLine,
  boundVerbs,
  defineBinder,
  describeThing,
  keysBySystemOf,
  litValue,
  readCheck,
  readQuery,
  type VerbBinder,
  type VerbInput,
} from './bind.ts';
export {
  GRAMMAR_FILE,
  grammarFileOf,
  profileChain,
  profileGrammarFile,
  stepDefinitions,
  stepEngine,
  withBlockGrammar,
  wordFormsOf,
  useGrammar,
} from './core.ts';
export {
  compareWords,
  pathWords,
  NoWording,
  noWording,
  writeLine,
  writeLine as writeSentence,
  writeStep,
} from './write.ts';
