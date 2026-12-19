// The search core: generic inputs only (text, tree, sequence, image), no
// knowledge of snapshots, logs or screens. Reusable on its own; adapters live with the sources.
export {
  type Box,
  cropImg,
  findInImage,
  matchesInImage,
  flat,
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
