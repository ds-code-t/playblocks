// Element descriptions: how a person names an element, shared by the snapshot
// engine (agents, desktop) and reusable steps.
export {
  activeVariants,
  builtinCategory,
  type Category,
  catalogVersion,
  categoryList,
  type Holds,
  migrateCategory,
  packsInForce,
  setPackTypes,
  setProfileTypes,
  variantName,
  removeCategory,
  removedCategories,
  type Route,
  ROUTES,
  typeDefinition,
  type Variant,
  variantNames,
  type WordSlot,
  WORD_SLOTS,
  hasProjectCategory,
  categoryNames,
  categorySource,
  categoryQuery,
  getCategory,
  categoryWord,
  suggestPlural,
  narrowCategory,
  registerCategory,
  type SlotKind,
  slotOf,
  type Variants,
  variantFind,
  variantList,
  variantsOf,
  unregisterCategory,
} from './categories.ts';
export { CATALOG, CATALOG_CHANGES } from './catalog.ts';
export { ICON_MEANINGS, ICON_PREFIXES, type IconMeaning, meaningsOfName } from './icons.ts';
export { ops } from './ops.ts';
export {
  clashMessage,
  type IncludeRef,
  includeName,
  type ProfileClash,
  type ProfileFolder,
  type ProfileType,
  type ResolvedProfile,
  readInclude,
  resolveProfile,
} from './profiles.ts';
export { countMarkers, PACKS, type PackMarker, packsOn, type PlatformPack } from './packs.ts';
export {
  type Description,
  formatDescription,
  parseDescription,
  quote,
  type Relation,
  STATES,
  type Token,
  tokenize,
} from './parse.ts';
export {
  hasLineBreak,
  type MatchHow,
  type MatchMode,
  modeOfQuote,
  namePattern,
  normalizeText,
  quotesOf,
  textMatches,
} from './match.ts';
export { NEW_STATE_NAMES, NEW_STATES, STATE_SLOTS, type StateDef, stateDef } from './states.ts';
export {
  type Choice,
  chooseAgain,
  lineUp,
  REFIND_MARGIN,
  REFIND_MIN,
  sameSignature,
  scoreSignature,
  type Signature,
  similarText,
} from './refind.ts';
