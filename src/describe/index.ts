// Element descriptions: how a person names an element, shared by the snapshot
// engine (agents, desktop) and reusable steps.
export { type Category, categoryNames, categoryQuery, getCategory, registerCategory } from './categories.ts';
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
