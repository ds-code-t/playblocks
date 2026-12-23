// What PlayBlocks itself cost a run, step by step, from the run's own log.
import { join } from 'node:path';
import { partsText, runCost, runCostText, timeText } from '../own/index.ts';
import { readLog, ptrOf, resultsDir, runOf } from '../records/index.ts';
import { defineOp } from '../registry/index.ts';

export const runsOwn = defineOp({
  name: 'runs.own',
  group: 'records',
  guide: {
    layer: 'compare',
    rank: 5,
    next: '`runs_trend` for the runs before it, or `timeline: { ownProfile: true }` on the test for which functions',
  },
  summary:
    "What PlayBlocks' own work cost a run: a line for each step with its time, its own time, the largest parts and the DevTools calls; then the test's sum, the pages and pictures kept, and the memory left after a full collection",
  example: 'npx playblocks runs.own r42 --over 500',
  tags: { input: ['control'], view: ['full'], on: ['cli', 'mcp', 'gui'], effect: 'read' },
  params: {
    run: { type: 'string', required: true, pos: 0 },
    over: { type: 'number', default: 0, desc: 'only the steps whose own time is past this many ms' },
    tok: { type: 'number', default: 600 },
  },
  async run(i: { run: string; over: number; tok: number }, ctx) {
    const { reply } = await import('./logtools.ts');
    const results = resultsDir(ctx.cwd);
    const r = runOf(results, i.run);
    const log = readLog(join(results, r.id));
    const c = runCost(log);
    if (c.own === undefined) return reply([`${ptrOf(r)} says nothing of PlayBlocks' own cost`], i.tok);
    const rest = c.steps.filter((s) => s.ms > i.over);
    return reply(
      [
        `${ptrOf(r)} ${r.test.title}: ${runCostText(c)} · ${c.calls} calls`,
        ...rest.map(
          (s) =>
            `step ${s.st} ${timeText(s.took)}, own ${timeText(s.ms)} (${[partsText(s), `${s.calls} calls`].filter(Boolean).join('; ')}): ${s.title}`,
        ),
        ...(c.steps.length > rest.length
          ? [`${c.steps.length - rest.length} more steps, none past ${timeText(i.over)}`]
          : []),
        // A line may have changed what the steps after it cost (how long they wait, what is kept).
        ...log
          .filter((e) => e.k === 'setting' && (e.d as { line?: true } | undefined)?.line)
          .map((e) => `set by step ${e.st}: ${e.msg}`),
      ],
      i.tok,
    );
  },
});
