// The Workbench: spec files as blocks, the GUI, the in-page overlay, and human and
// agent collaboration tools. It only produces finished tests; nothing it creates needs it.
import { ops as wbOps } from './ops.ts';
import { projectOps } from './projectops.ts';
import { defsOps } from './defsops.ts';
import { snapOps } from './snapops.ts';
import { tutorialOps } from './tutorialops.ts';
import { markOps } from './markops.ts';
import { specReadOps } from './specread.ts';
import { startOps } from './startop.ts';

export { startWorkbench } from './server.ts';
export { type Block, emitSpec, importedFlows, parkedLines, parseSpec, splitStatements } from './spec.ts';
export { type Part, STRUCTURES, WORD_SETS } from './structures.ts';
export { blockCatalog } from './tables.ts';
export const ops = [
  ...wbOps,
  ...startOps,
  ...projectOps,
  ...defsOps,
  ...specReadOps,
  ...snapOps,
  ...tutorialOps,
  ...markOps,
];
