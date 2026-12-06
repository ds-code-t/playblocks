// Unified search for agents (Dan, 2026-12-06 14:44 and 14:46): a decoupled core over generic inputs
// (text, tree, sequence, image), adapters from each source, and thin tools on top.
export * from '../search-core/index.ts';
export {
  everything,
  hasOcr,
  itemsIn,
  ocrCached,
  ocrPicture,
  pictureImage,
  registerOcr,
  runSequence,
  scopeOf,
  snapshotFiles,
  snapshotTree,
} from './adapters.ts';
export { ops } from './ops.ts';
