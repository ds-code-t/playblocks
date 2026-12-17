// The select module: a query in, a node set plus an explanation out. Backends (page,
// snapshot, desktop) live with their own modules and plug in through the Backend interface.
export {
  type Backend,
  COSTS,
  type Cost,
  explainText,
  grouping,
  imageThreshold,
  namedSelectors,
  registerSelector,
  selector,
  type Result,
  type SelectOptions,
  type Stage,
  select,
  selectOne,
  setImageThreshold,
} from './eval.ts';
export { drawMarks, MARK_TINTS, type MarkBox } from './marks.ts';
export { looksLikeQuery, OPERANDS, type OperandKind, operandKind } from './operands.ts';
export {
  crop,
  decodePng,
  encodePng,
  grey,
  type Image,
  paintShare,
  pixelsAgree,
  spread,
  ssim,
} from './pixels.ts';
export { formatQuery, isSimple, type Node, parseQuery, tokenize } from './parse.ts';
