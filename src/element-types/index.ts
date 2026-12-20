// Element descriptions: how a person names an element, shared by the snapshot
// engine (agents, desktop) and reusable steps.
export {
  activeVariants,
  builtinCategory,
  projectCategory,
  setProfileRemoved,
  typeSources,
  type Category,
  catalogVersion,
  categoryList,
  type Holds,
  setPackTypes,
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
  categoryWord,
  holdsValue,
  namedApart,
  suggestPlural,
  checkTypeName,
  checkCategories,
  registerCategory,
  rolesOfTypes,
  slotOf,
  stateShows,
  type Variants,
  variantFind,
  variantList,
  variantsOf,
  unregisterCategory,
  nearPixels,
  typeTags,
  typeNames,
  type TypeNames,
} from './categories.ts';
export { CATALOG, CATALOG_CHANGES } from './catalog.ts';
export { ICON_MEANINGS, iconNamesOf, meaningsOfName, setProfileIconNames } from './icons.ts';
export {
  clashMessage,
  type IncludeRef,
  includeName,
  type ProfileFolder,
  type ResolvedProfile,
  readInclude,
  resolveProfile,
} from './profiles.ts';
export { countMarkers, PACKS, packsOn, SEVERITY_SHAPES } from './packs.ts';
export { FLUENT_SEVERITY_SHAPES } from './fluentshapes.ts';
export { type Description, formatDescription, nameWord, namePatternOf, quote } from './description.ts';
export { thingReader, useThingReader } from './reader.ts';
// What the comparing adverbs do to text is the lexicon's; the snapshot and the drivers ask through here.
export { hasLineBreak, textMatches } from '../lexicon/index.ts';
export { STATE_TABLE, stateAskedOf, stateRow } from './states.ts';
export { chooseAgain, type Signature } from './refind.ts';
export {
  activeBranch,
  branchFor,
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
export { TYPE_KEYS, TYPE_META, TYPE_PARTS } from './typeparts.ts';
