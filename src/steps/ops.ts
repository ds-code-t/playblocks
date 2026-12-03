import { defineOp, type OpDef } from '../registry/index.ts';
import { categoryNames } from '../describe/index.ts';
import { parseSentence, phraseTable, schema, type StepAction, writeSentence } from './grammar.ts';
import { FUNCTION_HELP, queryFunctionNames } from '../template/index.ts';
import { FUNCTION_DEFS } from './blocks.ts';
import { STEP_DEFS } from './run.ts';
import { loadActorFiles, loadSelectorFiles } from './session.ts';
import {
  projectSettings,
  SETTINGS_DEFAULTS,
  SETTINGS_FILE,
  SETTINGS_HELP,
  type SettingsPatch,
  writeProjectSettings,
} from './settings.ts';

export const parseOp = defineOp({
  name: 'parse',
  summary: 'Show the plan of a reusable step sentence (phrases and actions)',
  tags: { input: ['human', 'control'], view: ['human', 'full'], on: ['cli', 'mcp', 'gui'], effect: 'read' },
  params: {
    sentence: { type: 'string', required: true, pos: 0 },
    phrases: { type: 'boolean', desc: 'phrases only' },
    raw: { type: 'boolean', desc: 'the actions with the phrases and joiners as typed (for blocks)' },
  },
  async run(i: { sentence: string; phrases?: boolean; raw?: boolean }, ctx) {
    await loadActorFiles(ctx.cwd);
    await loadSelectorFiles(ctx.cwd);
    const plan = parseSentence(i.sentence);
    if (i.phrases) return plan.phrases;
    if (i.raw) return { actions: plan.actions, raw: plan.raw };
    return ctx.verbose
      ? plan
      : { actions: plan.actions, phrases: plan.phrases.map((p) => `${p.kind}: ${p.text}`) };
  },
});

export const phrasesOp = defineOp({
  name: 'phrases',
  summary: 'Every sentence form the step grammar reads, with an example of each (plus project sentences)',
  tags: { input: ['human', 'control'], view: ['human', 'full'], on: ['cli', 'mcp', 'gui'], effect: 'read' },
  run: () => phraseTable(),
});

export const schemaOp = defineOp({
  name: 'phrases.schema',
  summary:
    'The step grammar as data (verbs, slots, states, comparisons, save targets, actors, categories), for building blocks',
  tags: { input: ['human', 'control'], view: ['human', 'full'], on: ['cli', 'mcp', 'gui'], effect: 'read' },
  async run(_i, ctx) {
    await loadActorFiles(ctx.cwd);
    await loadSelectorFiles(ctx.cwd);
    return {
      ...schema(),
      categories: categoryNames(),
      steps: [...STEP_DEFS.values()],
      functions: Object.fromEntries(FUNCTION_DEFS),
      functionHelp: FUNCTION_HELP,
      queryFunctions: queryFunctionNames(),
    };
  },
});

export const writeOp = defineOp({
  name: 'phrases.write',
  summary: 'Write step actions back as a sentence (unchanged phrases keep their original text)',
  tags: { input: ['human', 'control'], view: ['human', 'full'], on: ['cli', 'mcp', 'gui'], effect: 'read' },
  params: {
    actions: { type: 'json', required: true },
    raw: { type: 'json' },
    original: { type: 'json' },
  },
  run(i: { actions: StepAction[]; raw?: { phrases: string[]; joins: string[] }; original?: StepAction[] }) {
    const sentence = writeSentence(i.actions, i.raw, i.original);
    parseSentence(sentence); // never hand back a sentence the grammar does not read
    return sentence;
  },
});

export const settingsShowOp = defineOp({
  name: 'settings.show',
  summary:
    "PlayBlocks' default settings, the project's global settings, and help for each (the settings panel)",
  tags: { input: ['human', 'control'], view: ['human', 'full'], on: ['cli', 'mcp', 'gui'], effect: 'read' },
  run: (_i, ctx) => ({
    defaults: SETTINGS_DEFAULTS,
    project: projectSettings(ctx.cwd),
    file: SETTINGS_FILE,
    help: SETTINGS_HELP,
  }),
});

export const settingsSetOp = defineOp({
  name: 'settings.set',
  summary: `Write the project's global settings (${SETTINGS_FILE}); the whole map, as the panel shows it`,
  tags: { input: ['human', 'control'], view: ['human', 'full'], on: ['cli', 'mcp', 'gui'], effect: 'write' },
  params: { settings: { type: 'json', required: true, pos: 0 } },
  run: (i: { settings: SettingsPatch }, ctx) => {
    writeProjectSettings(i.settings, ctx.cwd);
    return { file: SETTINGS_FILE, project: projectSettings(ctx.cwd) };
  },
});

export const ops: OpDef[] = [parseOp, phrasesOp, schemaOp, writeOp, settingsShowOp, settingsSetOp];
