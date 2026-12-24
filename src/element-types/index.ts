// Element descriptions: how a person names an element, shared by the snapshot
// engine (agents, desktop) and reusable steps.
export {
  builtinCategory,
  setProfileRemoved,
  builtOn,
  keptType,
  shippedType,
  typeOf,
  typeSources,
  type Category,
  catalogVersion,
  categoryList,
  setProfileTypes,
  variantName,
  ROUTES,
  typeDefinition,
  type Variant,
  hasProjectCategory,
  categoryNames,
  categorySource,
  categoryQuery,
  customCategory,
  customTagOf,
  unsureTypeForms,
  guessPlural,
  getCategory,
  nests,
  categoryWord,
  holdsValue,
  namedApart,
  roleNamedApart,
  neverBoth,
  checkTypeName,
  lacksRule,
  memberShows,
  memberVariants,
  typesWithMember,
  checkCategories,
  needFound,
  registerCategory,
  rolesOfTypes,
  slotOf,
  stateByVariant,
  stateShows,
  isStateTold,
  tellsState,
  typesTelling,
  type Variants,
  variantFind,
  variantList,
  unregisterCategory,
  nearPixels,
  typeMembers,
  typeTags,
  typeNames,
  type TypeNames,
  titled,
} from './categories.ts';
export { CATALOG, CATALOG_CHANGES } from './catalog.ts';
export {
  ICON_MEANINGS,
  iconNamesOf,
  meaningsOfName,
  withoutLibrary,
} from './icons.ts';
export {
  clashMessage,
  type IncludeRef,
  includeName,
  type ProfileFolder,
  type ResolvedProfile,
  readInclude,
  resolveProfile,
} from './profiles.ts';
export { countMarkers, type MarkerCounts, markup, PACKS, packsOn, SEVERITY_SHAPES } from './packs.ts';
export { FLUENT_SEVERITY_SHAPES } from './fluentshapes.ts';
export { atPlace, compares, type Description, type Held, thingLabel, wordsFit } from './description.ts';
export { thingReader, useThingReader } from './reader.ts';
// What the comparing adverbs do to text is the lexicon's; the snapshot and the drivers ask through here.
export { textMatches } from '../lexicon/index.ts';
export { chosenByTick, drawn, seeksUnseen, STATE_TABLE, stateAskedOf, stateRow } from './states.ts';
export {
  activeBranch,
  branchFor,
  branchSet,
  CONSONANT_PREFIX,
  chainOf,
  describeTree,
  GLOBAL_PREFIXES,
  onActiveBranch,
  profileTree,
  setActiveBranch,
  setTreeNode,
  treeList,
  treeValue,
} from './tree.ts';
export { SEVERITIES, strayPart, TYPE_PARTS, UNDRAWN, wrongTypePart } from './typeparts.ts';
