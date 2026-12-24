// Composite snapshot engine: one canonical tree for browser pages and desktop
// windows, with levels (visible, reachable, hidden), pre-map, queries, and identity.
// No Playwright and no driver dependency; works offline on saved snapshots.
export { howAlike, likenessChanges, likenessLine } from './alike.ts';
export { isSnapshotFile, snapshotData } from './asdata.ts';
export {
  assetIn,
  assetName,
  assetsOf,
  drawFrame,
  frameFile,
  frameOf,
  type FrameBase,
  keepFramesAgain,
  keepSessionAgain,
  keepSessionIndex,
  packFrame,
  unpackFrame,
  readFrame,
  savedFrame,
  saveFrame,
  type SessionSnapshot,
  sessionSnapshots,
  sessionStore,
  storeAsset,
  storeFrame,
} from './frames.ts';
export { graftHost, graftPage } from './graft.ts';
export {
  badgeCss,
  type Identity,
  couldBe,
  identityOf,
  isCalledElse,
  keysAcrossRuns,
  mayBe,
  ofThisDocument,
  outOfSight,
  phraseIn,
  pointedTo,
  reanchor,
  replay,
  type SaidOf,
  saidStill,
} from './identity.ts';
export {
  CONTAINER_SEL,
  IDENTITY_KEYS,
  KEY_ATTRS,
  KEY_GROUP_MAX,
  KEY_SPOTS_MAX,
  KIND_ATTRS,
  keyBook,
  keyEntry,
  MEMBER_SEL,
  sameOf,
  type WasTold,
} from './same.ts';
export { applyBox, applyPoint, compose, IDENTITY, invert, pictureTransform } from './frame.ts';
export {
  ATTR,
  type Drawing,
  type NestedFrame,
  type RevealAction,
  type SNode,
  type SnapshotFile,
  THRESHOLDS,
  type Thresholds,
  withWords,
} from './model.ts';
export { type Evidence, evidence, evidenceLine } from './evidence.ts';
export { MARKER_TYPE, markersIn } from './markers.ts';
export { type Recipe, RECIPES, type RecipeSetting, recipeOf, sourcesFor } from './recipes.ts';
export { iou, mergeRecords, type SourceRecord } from './merge.ts';
export {
  loadSnapshot,
  ops,
  SLICE_PARAMS,
  type SliceInput,
  sliceOf,
  useRunSnapshots,
} from './ops.ts';
export { applyOverrides, type Override, overridesInForce } from './overrides.ts';
export { apartMark, type HeldRead, heldRead, holdRead, withApart } from './held.ts';
export { resolve } from './policy.ts';
export { independent, pickSources, sourceLevel } from './sources.ts';
export { HOOD_NAME } from './hoodname.ts';
export {
  agentFacts,
  firstText,
  isControl,
  lineOf,
  listed,
  outline,
  outlineLines,
  revealText,
  changedPast,
  saidOfNode,
  type Slice,
} from './outline.ts';
export { shortened, VALUE_LENGTH } from './clickable.ts';
export { nodeFp, useKeptWords } from './fp.ts';
export { type Change, changesBetween, sameDocument, snapshotChanges } from './diff.ts';
export {
  isOfType,
  isRow,
  isRowByWords,
  type LookMode,
  matchDescription,
  outlineCut,
  placesFor,
  type Query,
  cutName,
  query,
  queryOne,
  selectorOf,
  stateOk,
  memberWay,
  stateWay,
  thingQuery,
  unmarkedRow,
  useNameLists,
  waysCalled,
  wordsIn,
} from './query.ts';
export {
  holdsPointed,
  INTERACTIVE,
  NO_PROMPT,
  norm,
  rolesLike,
  SPACED,
  tickedPartly,
  UNNAMED_BUTTON,
} from './roles.ts';
export { isItsWords, labelTied, opensOf } from './belongs.ts';
export { type NumberPart, partKinds } from './drawndate.ts';
export { goesOn, wordsDrawn } from './drawnlist.ts';
export { pressOn, unreached } from './faces.ts';
export { byIdFrom } from './ids.ts';
export { byBoxes, nearestFirst, placedBy } from './places.ts';
export { markedBy, type Platforms, platformsOf } from './platforms.ts';
export { noElementIn } from './tagnames.ts';
export { ID_SCOPED, SCOPE_ATTR } from './ids.ts';
export { contrastRatio, notDisplayed, parseBox, REF_FORM, Snapshot } from './snapshot.ts';
export { withPointers } from './pointers.ts';
export { cssHovered, cssIn, DROPPED_ATTRIBUTE, isDropped, refuseDropped } from './framecss.ts';
export { deltaE, parseColor, snapshotBackend, xpathEngine } from './select.ts';
export { xpath } from './xpath.ts';
export {
  FRAMED,
  isBody,
  LEFT_LETTERS,
  leftName,
  type Writes,
  writtenOf,
  wroteAs,
  wroteIn,
} from './written.ts';
export { learnStructure, mergeFindings } from './structure.ts';
export { focusOf } from './focus.ts';
export { parseMarkup } from './snapshot.ts';
export {
  calledWithout,
  IN_LABEL,
  type PageWords,
  pageWords,
  readings,
  readWithDrawn,
  showsDots,
  behind,
  showsNow,
  wordsRead,
} from './shown.ts';
export { saysWords, wordsOn, wordsUnseen } from './stylewords.ts';
export { styleFingerprint } from './style.ts';
export { ICON_REFS } from './iconrefs.ts';
export { cleanAttributeName, NAME_NOISE, severityOf } from './wordsfirst.ts';
export { type CatalogMap, mapCatalog, mapChanges } from './catalogmap.ts';
