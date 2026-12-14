// The search core (Dan, 2026-12-06 14:46): generic inputs only (text, tree, sequence, image), no
// knowledge of snapshots, logs or screens. Reusable on its own; adapters live with the sources.
export {
  type Box,
  context,
  cropImg,
  findInImage,
  matchesInImage,
  flat,
  type Hit,
  hitLines,
  type Img,
  matcherOf,
  range,
  type SeqItem,
  searchSequence,
  searchText,
  searchTree,
  type TextItem,
  type TreeNode,
  treeItems,
} from './core.ts';
