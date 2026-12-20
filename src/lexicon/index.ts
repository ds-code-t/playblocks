// What the step grammar's words mean: the evaluator's tree and its writer, the evaluator over any
// source, value types, the meanings of comparison words, quantifiers and acting words, and word
// forms for the editor. Nothing here reads text: the grammar (src/backbone) reads every line and the
// binder (src/steps/bind.ts) makes the tree. The evaluator takes a small adapter (principle 21), so it
// is tested with plain trees.
export { closest, formByRule, pluralOf, type RuleForm } from './forms.ts';
export {
  type Check,
  type Claim,
  type CountWord,
  type Filter,
  type Operand,
  type PartFilter,
  type Position,
  type Thing,
  type Value,
  type ValueList,
  useWordForms,
  type WordForms,
  writeCheck,
  writeOperand,
} from './tree.ts';
export {
  coreOverrides,
  defineDefinition,
  defineMeaning,
  resetDefinitionsFrom,
  definitionOf,
  modifierNames,
  DEFAULT_MODIFIER,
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
  ORDER_WORDS,
  orderHolds,
  ordersValues,
  pickPosition,
} from './evaluate.ts';
export { adverbDef, hasLineBreak, namePattern, TEXT_WORDS, textMatches } from './text.ts';
export {
  checkQuantifiedSlots,
  type LoopHead,
  writeLoopHead,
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
