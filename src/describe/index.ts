// Element descriptions: how a person names an element, shared by the snapshot
// engine (agents, desktop) and reusable steps.
export {
  builtinCategory,
  type Category,
  categoryList,
  hasProjectCategory,
  categoryNames,
  categoryQuery,
  getCategory,
  categoryWord,
  suggestPlural,
  registerCategory,
  unregisterCategory,
} from './categories.ts';
export { ops } from './ops.ts';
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
export { NEW_STATE_NAMES, NEW_STATES, type StateDef, stateDef } from './states.ts';
export {
  type Choice,
  chooseAgain,
  REFIND_MARGIN,
  REFIND_MIN,
  sameSignature,
  scoreSignature,
  type Signature,
  similarText,
} from './refind.ts';
