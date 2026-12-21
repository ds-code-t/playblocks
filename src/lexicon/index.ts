// What the step grammar's words mean: the evaluator's tree and its writer, the evaluator over any
// source, value types, the meanings of comparison words, quantifiers and mode words, and word
// forms for the editor. Nothing here reads text: the grammar (src/backbone) reads every line and the
// binder (src/steps/bind.ts) makes the tree. The evaluator takes a small adapter (principle 21), so it
// is tested with plain trees.
export { formByRule, pluralOf, type RuleForm } from './forms.ts';
export type {
  Check,
  Claim,
  CountWord,
  Filter,
  Operand,
  PartFilter,
  Position,
  Thing,
  Value,
  ValueList,
} from './tree.ts';
export {
  coreOverrides,
  defineDefinition,
  defineMeaning,
  resetDefinitionsFrom,
  definitionOf,
  modifierNames,
  DEFAULT_MODIFIER,
  FAILURE_WAYS,
  type IfItFails,
  resetDefinition,
  resetDefinitions,
  shippedMeanings,
} from './definitions.ts';
export {
  type Adapter,
  holdsKind,
  isOfValueType,
  compareStated,
  compareValues,
  comparesValues,
  convert,
  durationOf,
  Evaluator,
  everyNth,
  foundNothing,
  ORDER_WORDS,
  orderHolds,
  pickPosition,
} from './evaluate.ts';
export { adverbDef, namePattern, TEXT_WORDS, textMatches } from './text.ts';
export {
  checkQuantifiedSlots,
  type LoopHead,
} from './steps.ts';
export {
  DataNode,
  dataText,
  defineDataSplit,
  withData,
} from './data.ts';
export {
  compareTyped,
  convertTo,
  DURATION_UNITS,
  defineValueType,
  hasReading,
  isWholeValue,
  readAs,
  removeValueType,
  resetValueTypes,
  unitFamily,
  type ValueTypeDef,
  valuesIn,
  valueTypeDef,
  valueTypeTags,
  shippedValueTypeTags,
  valueTypeNames,
  valueTypeProfiles,
  BLANKS,
  useBlanks,
  useLocale,
  profilesInForce,
  useProfilesInForce,
  zipExists,
  zipState,
} from './valuetypes.ts';
export { VALUE_CODE_PARTS, VALUE_PARTS } from './valueparts.ts';
