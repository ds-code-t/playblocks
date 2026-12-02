import { defineOp, type OpDef } from '../registry/index.ts';
import { parseSentence, phraseTable } from './grammar.ts';

export const parseOp = defineOp({
  name: 'parse',
  summary: 'Show the plan of a reusable step sentence (phrases and actions)',
  tags: { input: ['human', 'control'], view: ['human', 'full'], on: ['cli', 'mcp', 'gui'], effect: 'read' },
  params: {
    sentence: { type: 'string', required: true, pos: 0 },
    phrases: { type: 'boolean', desc: 'phrases only' },
  },
  run(i: { sentence: string; phrases?: boolean }, ctx) {
    const plan = parseSentence(i.sentence);
    if (i.phrases) return plan.phrases;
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

export const ops: OpDef[] = [parseOp, phrasesOp];
