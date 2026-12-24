// The select module: a query in, a node set plus an explanation out. Backends (page,
// snapshot, desktop) live with their own modules and plug in through the Backend interface.
export {
  type Backend,
  type Cost,
  explainText,
  grouping,
  imageThreshold,
  namedSelectors,
  selector,
  SELECTOR_NAME,
  select,
  selectOne,
} from './eval.ts';
export { drawMarks, MARK_TINTS } from './marks.ts';
export { looksLikeQuery, OPERANDS, operandKind } from './operands.ts';
export {
  COVER,
  crop,
  decodePng,
  encodePng,
  type Image,
  paintShare,
  resize,
  spread,
  ssim,
  whereUnlike,
} from './pixels.ts';
export { formatQuery, type Node, parseQuery, tokenize } from './parse.ts';
