// The word inventory: every reserved word of the grammar with a meaning, by category, and the check
// that flags what breaks the pattern (asked by Dan, 2026-12-13 02:33). It records decisions; it does
// not drive the reader. The core redesign's registry can take it over.
export {
  checkInventory,
  type CodeWords,
  FLAG_ORDER,
  FLAG_TITLES,
  type Flag,
  type FlagKind,
} from './check.ts';
export { codeWords } from './code.ts';
export { ops } from './ops.ts';
export { inventoryReport } from './report.ts';
export {
  CATEGORIES,
  type Category,
  DROPPED,
  type Dropped,
  ENTRIES,
  type Entry,
  type Form,
  type Layer,
  OPEN,
  type Status,
  UNCOVERED,
  type Uncovered,
} from './words.ts';
