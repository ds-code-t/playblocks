// The layers of the agents' map of tools (guide/tools.md): an agent starts at the top layer that can
// answer. An operation on the map names its layer and the call that comes next where it is defined
// (`guide` in `defineOp`), so the map is written from the operations themselves.

/** Every layer, in the order the map shows them, each with its heading. */
export const GUIDE_LAYERS = {
  index: 'Index',
  look: 'Look',
  isolate: 'Isolate',
  see: 'See',
  compare: 'Compare',
  control: 'Control',
  devtools: 'DevTools',
  cheaper: 'Cheaper calls',
} as const;

/** A layer's name. */
export type GuideLayer = keyof typeof GUIDE_LAYERS;
