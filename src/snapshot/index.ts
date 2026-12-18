// Composite snapshot engine: one canonical tree for browser pages and desktop
// windows, with levels (visible, reachable, hidden), pre-map, queries, and identity.
// No Playwright and no driver dependency; works offline on saved snapshots.
export { type ElementData, isSnapshotFile, type SnapshotData, snapshotData } from './asdata.ts';
export { type FrozenLike, fromFrozen } from './frozen.ts';
export { type GraftPlace, graftHost, graftPage } from './graft.ts';
export {
  type Fingerprint,
  type Identity,
  identityOf,
  reanchor,
  type ReplayResult,
  replay,
  scoreNode,
  type Strategy,
} from './identity.ts';
export {
  type BookConfig,
  CONTAINER_SEL,
  type GroupKey,
  ID_ATTRS,
  IDENTITY_KEYS,
  KEY_ATTRS,
  KEY_GROUP_MAX,
  KEY_SPOTS_MAX,
  type KeysTaken,
  keyBook,
  keyEntry,
  MEMBER_SEL,
  type SameAnswer,
  type SameFacts,
  sameOf,
} from './same.ts';
export {
  applyBox,
  applyPoint,
  compose,
  IDENTITY,
  invert,
  pictureTransform,
  type Transform,
} from './frame.ts';
export {
  ATTR,
  type Box,
  type FrameOfReference,
  type Level,
  type NestedFrame,
  type RevealAction,
  type SNode,
  type SnapshotFile,
  THRESHOLDS,
  type Thresholds,
} from './model.ts';
export { type Evidence, evidence, evidenceLine } from './evidence.ts';
export { MARKER_CSS, MARKER_TYPE, type MarkerKind, markersIn } from './markers.ts';
export { type Recipe, RECIPES, type RecipeSetting, recipeOf, sourcesFor } from './recipes.ts';
export { mapBox, type Space, type SpaceKind, spaceOfRef, spacesOf, toTop } from './spaces.ts';
export { iou, type MergeResult, mergeRecords, type SourceRecord } from './merge.ts';
export { loadSnapshot, ops } from './ops.ts';
export { applyOverrides, currentOverrides, type Override, setOverrides } from './overrides.ts';
export {
  type Candidate,
  type Field,
  type FieldPolicy,
  POLICY,
  type Resolved,
  type Rule,
  resolve,
  sameValue,
} from './policy.ts';
export {
  ancestry,
  baseSource,
  type CostClass,
  independent,
  type Fact,
  pickSources,
  type Place,
  registerSource,
  type Tier,
  type SourceInfo,
  type SourceReport,
  sourceInfo,
  sources,
  type Surface,
} from './sources.ts';
export { agentFacts, type OutlineOptions, outline, revealText, windowLine } from './outline.ts';
export { fpValue, nodeFp, structureOf, testIdOf } from './fp.ts';
export {
  applyOutline,
  diffOutlines,
  type OutlineChange,
  type OutlineDiff,
  parseOutlineLine,
} from './diff.ts';
export {
  type Match,
  matchDescription,
  type QueryMode,
  type QueryOptions,
  query,
  queryOne,
  toMatch,
  stateOk,
} from './query.ts';
export {
  CONTROLS,
  INPUT_ROLES,
  INTERACTIVE,
  LANDMARKS,
  NAME_FROM_CONTENT,
  nameOf,
  norm,
  roleOf,
  TAG_ROLES,
} from './roles.ts';
export { contrastRatio, intersect, parseBox, Snapshot } from './snapshot.ts';
export {
  type BackendOptions,
  COLOR_RE,
  deltaE,
  IMAGE_RE,
  PAINT_RE,
  parseColor,
  snapshotBackend,
  XPATH3_RE,
  xpathEngine,
} from './select.ts';
export { parseXPath, xpath } from './xpath.ts';
export { viewerHtml } from './viewer.ts';
export {
  ATTR_RANK,
  type AttributeFinding,
  type GroupFinding,
  learnStructure,
  mergeFindings,
  type Reliability,
  type SectionFinding,
  type StructureFindings,
  trustedAttributes,
} from './structure.ts';
export { type FocusLink, focusOf } from './focus.ts';
export { parseMarkup } from './snapshot.ts';
export { type StyleFingerprint, styleCloseness, styleFingerprint } from './style.ts';
export { ICON_LICENSES, ICON_REFS } from './iconrefs.ts';
export {
  cleanAttributeName,
  drawnPseudo,
  NAME_NOISE,
  NAME_PREFIXES,
  severityOf,
  svgFingerprint,
  typeSelector,
  type WordsEnv,
  wordsFirst,
  type WordsOptions,
  type WordsQuery,
  wordsQueryFor,
  type WordsResult,
} from './wordsfirst.ts';
export {
  type CatalogMap,
  type MapStatus,
  mapCatalog,
  mapChanges,
  type ProposedType,
  type TypeMapping,
} from './catalogmap.ts';
