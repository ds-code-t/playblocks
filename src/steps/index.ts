// Reusable steps: sentences passed to pb(), parsed with PlayBlocks' own grammar and run
// on Playwright locators inside test.step.
export { CUSTOM_STEP, slotLost } from './customstep.ts';
export { eachRow, expect, longText, test } from './fixture.ts';
export {
  ERROR_KINDS,
  failureSlot,
  withFailure,
  parseSentence,
  type Plan,
  readClaim,
  RECORD_BASE,
  rewrite,
  said,
  underTheHood,
  type StepAction,
  wheneverLine,
} from './grammar.ts';
export { tagFits } from './tags.ts';
export { projectFunctions } from './functions.ts';
export { ops, phraseForms } from './ops.ts';
export { afterTest, throttle } from './pacing.ts';
export { captureScreen, type ScreenOptions, screen } from './screen.ts';
export { inBackground, waitFor } from './background.ts';
export { type Answer, answerDialog, Answers } from './answers.ts';
export { type RepeatOptions, repeat } from './repeat.ts';
export { keyOf } from './keys.ts';
export { fillsOf } from './ofkind.ts';
export { parked } from './parked.ts';
export { fileDefines, flowFiles, flowTests, flowTestsFile, isPathRef } from './flows.ts';
export {
  type DeclaredProblem,
  declaredProblems,
  type FlowDeclared,
  runProblems,
  runsNothing,
} from './runcheck.ts';
export { runPartsOf, runWords } from './runline.ts';
export type { RunParts } from './runtext.ts';
export { checkPage, frozenStore, keptFrame, maskedFile, toldPage } from './frames.ts';
export { giveText, wentTo, windowHolds } from './given.ts';
export { readAxTree, writtenAxTree } from './axtree.ts';
export { keptTrace } from './recording.ts';
export { keptWindow } from './maskshot.ts';
export { serviceSettings } from './settingsblocks.ts';
export { needNamed, wrongSettings } from './settingline.ts';
export { definitionsAnywhere, kindsHere } from './defs.ts';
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
export { hasPicture } from './pagequery.ts';
export {
  holdsNoSettings,
  type PbOptions,
  pb,
  runSentence,
  type StepMode,
  usePage,
} from './run.ts';
export { unknownActing, unknownUsers } from './users.ts';
export { auditPage } from './audit.ts';
export { stillLooks, withThresholds } from './capture.ts';
export { chooseOn, type DriverHost, type PhraseRan, runOnDriver } from './ondriver.ts';
export { locateOn, revealOn } from './finder.ts';
export {
  contextIn,
  likelyAct,
  likenessStep,
  nameElement,
  nameOfGone,
  optionsStep,
  type PickedAct,
  pickedNode,
  stepSaying,
} from './naming.ts';
export { desktopOf, makeDriver as desktopDriver, notePersonInput } from './apps.ts';
export { type KeysBySystem, shortcutList } from '../driver/index.ts';
export { type ValuePlace, valueMap } from './valuemap.ts';
export { type Tracked, type TrackRole, track, trackedValues } from './tracked.ts';
export { acquire, type LockOptions, lock, machineName } from './lock.ts';
export { canvasTextRecorder, recordCanvasText } from './canvastext.ts';
export { recordIfFails } from './ledger.ts';
import './desktopscan.ts';
export { registerHealthCheck } from './health.ts';
export {
  ensureProfile,
  loadDefinitions,
  needDefinitions,
  readUnder,
  underProfile,
} from './profiles.ts';
// The profiles of a project and what each defines: one definition to a file, read and written in one way.
export {
  chainTo,
  copiedFrom,
  definitionsMark,
  definitionsOf,
  innermost,
  layersOf,
  needProfile,
  profileFiles,
  profileFolders,
  profileSettings,
  ROOT_PROFILE,
  strayDefinitions,
  toolDefinitions,
} from './profilefiles.ts';
export {
  definitionInForce,
  ownDefinition,
  refusedUnder,
  removeDefinition,
  writeDefinition,
  writtenDefinition,
} from './definitionstore.ts';
export { withoutWrong } from './withoutwrong.ts';
// A spec file's real nesting and the `it` reach rule over it (the save check).
export { itReachProblems, unsureFormProblems } from './specnest.ts';
export { quietProblems, unexported } from './definitioncheck.ts';
export { handsDownSubject } from './itreach.ts';
// A line cut into the pieces the Workbench's blocks show, from the grammar's reading.
export { readPieces } from '../backbone/index.ts';
// The grammar core: every line read by the grammar backbone and bound to the plan; the
// plan written back as a line of the grammar.
export { bindLine, describeText, readCheck, readQuery } from './bind.ts';
export {
  profileChain,
  savePlaces,
  stepDefinitions,
  stepEngine,
  valueTypesRefused,
  verbRead,
  withBlockGrammar,
} from './core.ts';
export { typeSlips } from './hints.ts';
export { nameProblems, namesKept } from './namecheck.ts';
export { IF_FORMS, LOG_TYPES, REPEAT_SLOTS } from './modes.ts';
export { WHENEVER_ON } from './whenon.ts';
export { compareWords, pathWords } from './adverbs.ts';
