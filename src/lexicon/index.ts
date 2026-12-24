// What the step grammar's words mean: the evaluator's tree and its writer, the evaluator over any
// source, value types, the meanings of comparison words, quantifiers and mode words, and word
// forms for the editor. Nothing here reads text: the grammar (src/backbone) reads every line and the
// binder (src/steps/bind.ts) makes the tree. The evaluator takes a small adapter (principle 21), so it
// is tested with plain trees.
export { formByRule, pluralOf, type RuleForm } from './forms.ts';
export { COLOR_WRITTEN, parseColor, type Rgba } from './colors.ts';
export type {
  Check,
  Claim,
  CountWord,
  Filter,
  FoundValue,
  Operand,
  PartFilter,
  Position,
  Sum,
  Thing,
  Value,
  ValueList,
} from './tree.ts';
export { allOfIt, areValues, eachNamed, isCount, isPlural, isPluralAlone, isValue, rangeOf } from './tree.ts';
export { asKind, cameSaid, fillsSlot, notFilled, type OfKind, type Slot } from './slot.ts';
export {
  coreOverrides,
  defineMeaning,
  meansAnew,
  resetDefinitionsFrom,
  definitionOf,
  typesSaying,
  modifierNames,
  DEFAULT_MODIFIER,
  FAILURE_WAYS,
  type IfItFails,
  resetDefinitions,
  shippedMeanings,
} from './definitions.ts';
// The shipped value types are put in force before anything here reads one.
import './types/index.ts';
export { numberTyped, pointedNumber } from './types/number.ts';
export {
  type Adapter,
  type Compared,
  Evaluator,
  everyNth,
  foundName,
  foundNothing,
  goneSaid,
  inAllAtOnce,
  notEachAThing,
  isNotThere,
  leavesOpen,
  itemsHeld,
  listHolds,
  nounName,
  notSeveral,
  ofWords,
  pickPosition,
  severalFit,
  thingIsNoValue,
  nothingLeft,
  WHY_GONE,
} from './evaluate.ts';
export { notAdded, plus } from './adding.ts';
export { neverFound } from './finding.ts';
export { compare, comparesValues, kindsHeld, asksPart, ORDER_WORDS, wayThat } from './compare.ts';
export { partSaid, thereSaid } from './parted.ts';
export { asksThing, isKindOfValue, looksInside, placesThing, referencesToThings } from './stands.ts';
export { countWordOf, saysOne } from './quantity.ts';
export {
  Kept,
  KeptThing,
  type ReadAs,
  readAsOf,
  standsFor,
  toldFor,
  whyUntold,
  TypedValue,
  writtenAlike,
  writtenByOf,
} from './kept.ts';
export {
  convert,
  isBareNumber,
  isOf,
  keptAs,
  lookIn,
  membersOf,
  plainOf,
  readThrough,
  readValue,
  textOf,
  typeOf,
  useHandingOn,
  valuesIn,
  whyNot,
  wrongExamples,
  writtenAs,
} from './reading.ts';
export { dateOf } from './types/dates.ts';
export { DURATION_UNITS, durationMs, durationWords, sizeBytes } from './types/measures.ts';
export { useStructures } from './types/structure.ts';
export { zipExists, zipState } from './types/address.ts';
export { TEXT_WORDS, textMatches } from './text.ts';
export {
  checkQuantifiedSlots,
  type LoopHead,
} from './steps.ts';
export {
  DataNode,
  dataText,
  defineDataSplit,
  isDataType,
  isQueried,
  withData,
} from './data.ts';
export {
  BLANKS,
  defineValueType,
  isBlankValue,
  isNotComparable,
  notComparable,
  partOf,
  profilesInForce,
  refused,
  removeValueType,
  resetValueTypes,
  sameLine,
  shippedValueType,
  shippedValueTypes,
  spanUnit,
  unitFamily,
  useBlanks,
  localeNow,
  useLocale,
  useProfilesInForce,
  lineOf,
  valueMembers,
  valueTypeDef,
  type ValueTypeDef,
  valueTypeNames,
  valueTypeProfiles,
  valueTypeTags,
  withProfiles,
} from './valuetypes.ts';
export {
  MEMBER_PARTS,
  type MemberDef,
  memberDef,
  memberForms,
  memberRead,
  type Members,
  noMember,
  readsMember,
  saidRead,
  wrongMembers,
} from './members.ts';
export { VALUE_CODE_PARTS, VALUE_PARTS } from './valueparts.ts';
