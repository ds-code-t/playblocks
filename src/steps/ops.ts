import { defineOp, type OpDef } from '../registry/index.ts';
import { parseSentence } from './grammar.ts';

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

export const ops: OpDef[] = [parseOp];
