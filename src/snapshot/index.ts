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
  keepSessionIndex,
  packFrame,
  readFrame,
  savedFrame,
  saveFrame,
  sessionSnapshotFile,
  sessionSnapshots,
  sessionStore,
  storeAsset,
  storeFrame,
} from './frames.ts';
export { graftHost, graftPage } from './graft.ts';
export { type Identity, identityOf, reanchor, replay } from './identity.ts';
export {
  CONTAINER_SEL,
  IDENTITY_KEYS,
  KEY_ATTRS,
  KEY_GROUP_MAX,
  KEY_SPOTS_MAX,
  keyBook,
  keyEntry,
  MEMBER_SEL,
  sameOf,
} from './same.ts';
export { applyBox, applyPoint, compose, IDENTITY, invert, pictureTransform } from './frame.ts';
export {
  type Drawing,
  type NestedFrame,
  type RevealAction,
  type SNode,
  type SnapshotFile,
  THRESHOLDS,
  type Thresholds,
} from './model.ts';
export { type Evidence, evidence, evidenceLine } from './evidence.ts';
export { MARKER_CSS, MARKER_TYPE, markersIn } from './markers.ts';
export { type Recipe, RECIPES, type RecipeSetting, recipeOf, sourcesFor } from './recipes.ts';
export { iou, mergeRecords, type SourceRecord } from './merge.ts';
export { loadSnapshot, ops } from './ops.ts';
export { applyOverrides, type Override, setOverrides } from './overrides.ts';
export { type HeldRead, holdRead } from './held.ts';
export { resolve } from './policy.ts';
export { independent, pickSources, sourceLevel } from './sources.ts';
export { agentFacts, outline, revealText, windowLine } from './outline.ts';
export { nodeFp } from './fp.ts';
export { snapshotChanges } from './diff.ts';
export { type Query, query, queryOne, stateOk, stateWay, thingQuery } from './query.ts';
export { INPUT_ROLES, INTERACTIVE, NAME_FROM_CONTENT, nameOf, norm, roleOf, TAG_ROLES } from './roles.ts';
export { contrastRatio, parseBox, REF_FORM, Snapshot } from './snapshot.ts';
export { COLOR_RE, deltaE, parseColor, snapshotBackend, xpathEngine } from './select.ts';
export { xpath } from './xpath.ts';
export { viewerHtml } from './viewer.ts';
export { learnStructure, mergeFindings } from './structure.ts';
export { focusOf } from './focus.ts';
export { parseMarkup } from './snapshot.ts';
export { styleFingerprint } from './style.ts';
export { ICON_REFS } from './iconrefs.ts';
export {
  cleanAttributeName,
  drawnPseudo,
  NAME_NOISE,
  severityOf,
  wordsFirst,
  type WordsQuery,
  wordsQueryFor,
} from './wordsfirst.ts';
export { type CatalogMap, mapCatalog, mapChanges } from './catalogmap.ts';
