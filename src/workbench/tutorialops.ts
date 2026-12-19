// The built-in tutorials and the scratch area (GUI plan W14, Dan t220u). Tutorials are predefined
// data shipped with the package (site/tutorials.js) and run in the Workbench with no agent; an agent
// can list, start, move and stop one, but no op writes one. The person's progress lives in their
// browser, never in the project. The scratch area is a canvas to try blocks on; nothing on it is
// ever written under the project (its own page state, kept in the browser until cleared).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';
import { defineOp, type OpTags, PbError } from '../registry/index.ts';
import { collabOf } from './ops.ts';

const TAGS: OpTags = {
  input: ['human', 'control'],
  view: ['human', 'full'],
  on: ['cli', 'mcp', 'gui'],
  effect: 'write',
};
const READ: OpTags = { ...TAGS, effect: 'read' };

type TutorialStep = {
  title: string;
  text: string;
  target?: string;
  scratch?: boolean;
  until?: Record<string, string>;
};
type Tutorial = { id: string; kind: string; title: string; block?: string; steps: TutorialStep[] };

/** The shipped tutorials, read by the server as the page reads them (site/tutorials.js with the block catalog). */
export function tutorials(): Tutorial[] {
  const site = join(import.meta.dirname, 'site');
  const box: { globalThis: { pbTutorials?: { all(): Tutorial[] } } } = { globalThis: {} };
  runInNewContext(readFileSync(join(site, 'blockcatalog.js'), 'utf8'), box);
  runInNewContext(readFileSync(join(site, 'tutorials.js'), 'utf8'), box);
  // Plain copies: values made in the sandbox carry its own prototypes.
  return JSON.parse(JSON.stringify(box.globalThis.pbTutorials!.all()));
}

/** The shipped examples gallery, read as the page reads it (site/gallery.js). */
function galleryExamples(): {
  id: string;
  blocks: string[];
  title: string;
  about: string;
  lines: string[];
}[] {
  const box: { globalThis: { pbGallery?: { all(): unknown[] } } } = { globalThis: {} };
  runInNewContext(readFileSync(join(import.meta.dirname, 'site', 'gallery.js'), 'utf8'), box);
  return JSON.parse(JSON.stringify(box.globalThis.pbGallery!.all()));
}

const galleryList = defineOp({
  name: 'gallery.list',
  group: 'collab',
  summary:
    'The examples gallery: runnable uses of each kind of block (the lines, what each shows). They ship with PlayBlocks; no op writes one',
  tags: READ,
  params: { block: { type: 'string', desc: 'only the examples of this block type, e.g. sb_if' } },
  run: (i: { block?: string }) => galleryExamples().filter((e) => !i.block || e.blocks.includes(i.block)),
});

const galleryOpen = defineOp({
  name: 'gallery.open',
  group: 'collab',
  summary:
    "Open the examples gallery in the Workbench window (in the scratch area, never in the project): a block type's examples, or one example by id, and play it with --run",
  tags: TAGS,
  host: 'session',
  params: {
    block: { type: 'string', desc: 'a block type, e.g. sb_if' },
    example: { type: 'string', desc: 'an example id from gallery.list' },
    run: { type: 'boolean', desc: 'play the example and return what each line did' },
  },
  run: (i: { block?: string; example?: string; run?: boolean }, ctx) => {
    if (i.example && !galleryExamples().some((e) => e.id === i.example))
      throw new PbError('E_INPUT', `no example "${i.example}" (gallery.list names them)`);
    return collabOf(ctx).gui({
      action: 'scratch',
      ...(i.example ? { example: i.example, run: !!i.run } : { gallery: i.block ?? '' }),
    });
  },
});

const tutorialList = defineOp({
  name: 'tutorial.list',
  group: 'collab',
  summary:
    'The built-in Workbench tutorials (one walks through the Workbench and builds a click step; one per block kind): id, title, steps. They ship with PlayBlocks; no op writes one',
  tags: READ,
  params: {
    kind: { type: 'string', enum: ['workbench', 'block'], desc: 'only this kind' },
    steps: { type: 'boolean', desc: 'include each step (title, text, what it points at, what it waits for)' },
  },
  run(i: { kind?: string; steps?: boolean }) {
    return tutorials()
      .filter((t) => !i.kind || t.kind === i.kind)
      .map((t) => ({
        id: t.id,
        kind: t.kind,
        title: t.title,
        ...(t.block ? { block: t.block } : {}),
        ...(i.steps ? { steps: t.steps } : { count: t.steps.length }),
      }));
  },
});

const tutorialStart = defineOp({
  name: 'tutorial.start',
  group: 'collab',
  summary:
    'Start a tutorial in the Workbench window for the person (tutorial.list names them; "workbench" is the first one). It goes one step at a time and waits for the person',
  tags: TAGS,
  host: 'session',
  params: {
    id: {
      type: 'string',
      required: true,
      pos: 0,
      desc: 'the tutorial id, e.g. workbench or block:pb_line',
    },
    step: { type: 'number', desc: 'start at this step, counted from 1' },
  },
  run(i: { id: string; step?: number }, ctx) {
    if (!tutorials().some((t) => t.id === i.id))
      throw new PbError('E_INPUT', `no tutorial "${i.id}" (tutorial.list lists them)`);
    return collabOf(ctx).gui({ action: 'tutorial', start: i.id, ...(i.step ? { step: i.step } : {}) });
  },
});

const tutorialState = defineOp({
  name: 'tutorial.state',
  group: 'collab',
  summary:
    'The running tutorial and its step, whether it waits for the person, and the progress kept in the browser',
  tags: READ,
  host: 'session',
  params: {},
  run: (_i: Record<string, never>, ctx) => collabOf(ctx).gui({ action: 'tutorial' }),
});

const tutorialNext = defineOp({
  name: 'tutorial.next',
  group: 'collab',
  summary: "The running tutorial's next step; refused while the step waits for the person to do it",
  tags: TAGS,
  host: 'session',
  params: {},
  run: (_i: Record<string, never>, ctx) => collabOf(ctx).gui({ action: 'tutorial', next: true }),
});

const tutorialBack = defineOp({
  name: 'tutorial.back',
  group: 'collab',
  summary: "The running tutorial's previous step",
  tags: TAGS,
  host: 'session',
  params: {},
  run: (_i: Record<string, never>, ctx) => collabOf(ctx).gui({ action: 'tutorial', back: true }),
});

const tutorialStop = defineOp({
  name: 'tutorial.stop',
  group: 'collab',
  summary: 'Stop the running tutorial (its progress stays in the browser)',
  tags: TAGS,
  host: 'session',
  params: {},
  run: (_i: Record<string, never>, ctx) => collabOf(ctx).gui({ action: 'tutorial', stop: true }),
});

const scratchOpen = defineOp({
  name: 'scratch.open',
  group: 'collab',
  summary:
    'Open the scratch area in the Workbench: a canvas to try blocks on, never saved into the project (kept in the browser until cleared); --close closes it',
  tags: TAGS,
  host: 'session',
  params: { close: { type: 'boolean', desc: 'close it instead (what is on it stays)' } },
  run: (i: { close?: boolean }, ctx) =>
    collabOf(ctx).gui(i.close ? { action: 'scratch', close: true } : { action: 'scratch', open: true }),
});

const scratchState = defineOp({
  name: 'scratch.state',
  group: 'collab',
  summary: 'What is on the scratch area: whether it is open, its block kinds and its sentence steps',
  tags: READ,
  host: 'session',
  params: {},
  run: (_i: Record<string, never>, ctx) => collabOf(ctx).gui({ action: 'scratch' }),
});

const scratchClear = defineOp({
  name: 'scratch.clear',
  group: 'collab',
  summary: 'Take everything off the scratch area (it only ever lived in the browser)',
  tags: TAGS,
  host: 'session',
  params: {},
  run: (_i: Record<string, never>, ctx) => collabOf(ctx).gui({ action: 'scratch', clear: true }),
});

export const tutorialOps = [
  galleryList,
  galleryOpen,
  tutorialList,
  tutorialStart,
  tutorialState,
  tutorialNext,
  tutorialBack,
  tutorialStop,
  scratchOpen,
  scratchState,
  scratchClear,
];
