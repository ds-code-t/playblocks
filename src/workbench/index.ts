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

export {
  CATALOG,
  Collab,
  describeAction,
  type Message,
  type Placement,
  type RecordedStep,
} from './collab.ts';
export { collabOf } from './ops.ts';
export { installOverlay } from './overlay.ts';
export { SITE, startWorkbench, type Workbench, type WorkbenchOptions } from './server.ts';
export {
  type Block,
  blockLabel,
  emitBlock,
  emitSpec,
  importedFlows,
  matchBracket,
  parkedLines,
  parseSpec,
  parseStatement,
  quote,
  type SpecModel,
  splitStatements,
} from './spec.ts';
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
