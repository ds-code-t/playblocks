// The operation `glance`: the page at a glance when it is asked for, on a live session or at any step
// of a finished run. A run's is worked out from the pages and the log it kept.
import {
  baselineOfStep,
  onNone,
  pageAfter,
  pageBefore,
  pagesOf,
  type RunPages,
  stepOf,
} from '../record-tools/index.ts';
import { defineOp, type OpContext, PbError } from '../registry/index.ts';
import { runSettings, SETTINGS_DEFAULTS } from '../settings/index.ts';
import { loadSnapshot } from '../snapshot/index.ts';
import type { WatchRow } from '../watch/index.ts';
import { type AttentionFlag, collectFlags, type FlagRule, rulesHere } from './attention.ts';
import { flagLine, glance } from './glance.ts';
import { sessionsOf } from './ops.ts';
import { sessionGlance, sideOf } from './sessionglance.ts';
import { failedStep, ptrOf, RUN_REF, resultsDir, runOf } from '../records/index.ts';

/** What the log of a run says went wrong during a step, as the rules read the event stream. */
function flagsOf(r: RunPages, st: number, rules: FlagRule[]): AttentionFlag[] {
  const rows = r.entries
    .filter((e) => e.st === st && (e.k === 'pageerror' || (e.k === 'net' && e.lvl)))
    .map((e): WatchRow => {
      const cause = (e.d as { cause?: string } | undefined)?.cause;
      const status = /(?:^| )([45]\d\d)(?: |$)/.exec(e.msg)?.[1];
      return {
        seq: e.id,
        at: '',
        ...(e.k === 'net' ? { kind: 'net', sub: status ? 'response' : 'failed' } : { kind: 'error' }),
        ...(e.lvl ? { level: e.lvl } : {}),
        ...(cause ? { cause } : {}),
        text: e.msg,
      };
    });
  const run = ptrOf(r.run);
  return collectFlags(rows, rules, new Set(), 0, Infinity).map((f) => ({
    ...f,
    ptr: `${run}/e${f.row.seq}`,
  }));
}

/** The page a step of a run left, at a glance. */
function runGlance(cwd: string, ref: string, step: number | undefined, lines: number): string[] {
  const results = resultsDir(cwd);
  const run = runOf(results, ref);
  const r = pagesOf(results, run);
  const st = step ?? failedStep(r.entries)?.st ?? [...r.steps.keys()].at(-1) ?? 0;
  const at = stepOf(r, st, ref);
  const { rules } = rulesHere(cwd);
  const flags = flagsOf(r, st, rules);
  const after = pageAfter(r, st);
  const { aside } = r;
  const why = onNone(r, st);
  if (why) {
    const ptr = `snap:${ptrOf(run)}.failure`;
    const said = `step ${st} ${at.msg}: it was on no page (${why})`;
    if (aside?.entry.st !== st) return [said, ...flags.map((f) => flagLine(f).line)];
    return [
      said,
      ...glance({
        now: loadSnapshot(aside.file, cwd),
        aside: true,
        rules,
        lines: Math.max(1, lines - 1),
        flags,
        controls: 'always',
        rest: `snapshot.outline ${ptr}`,
        find: `snapshot.query ${ptr}`,
      }),
    ];
  }
  if (!after) {
    const shot = r.entries.filter((e) => e.k === 'shot' && e.st === st && e.ref?.[0]).at(-1);
    return [
      `step ${st} ${at.msg}: the run kept no page after it`,
      ...flags.map((f) => flagLine(f).line),
      ...(shot
        ? [`its picture: shots.get ${shot.ref![0]}`]
        : [`what the log holds of it: runs.window ${ptrOf(run)} --at e${at.id}`]),
    ];
  }
  const before = pageBefore(r, st);
  const baseline = sideOf(baselineOfStep(results, run, st), cwd);
  const was = before && loadSnapshot(before.file, cwd);
  // What the step acted on, as the page kept before it says.
  const acted = before?.st === st ? (before.entry.d as { acted?: string } | undefined)?.acted : undefined;
  const box = acted && was?.byRef.get(acted)?.box;
  return glance({
    now: loadSnapshot(after.file, cwd),
    ...(was ? { before: was } : {}),
    ...(acted
      ? {
          acted: {
            ref: acted,
            ...(box ? { box: [box.x, box.y, box.w, box.h].map(Math.round).join(',') } : {}),
          },
        }
      : {}),
    // A step that acts on nothing (a check) is told from the page an earlier step met.
    ...(before?.st && before.st !== st ? { since: `since step ${before.st} began` } : {}),
    step: st,
    sentence: at.msg,
    rules,
    lines,
    flags,
    controls: 'always',
    rest: `snapshot.outline snap:${ptrOf(run)}.st${st}`,
    find: `snapshot.query snap:${ptrOf(run)}.st${st}`,
    ...(baseline ? { baseline } : {}),
  });
}

/** How many lines a glance that is asked for has: the setting's number, and the default where it is off. */
function sizeOf(ctx: OpContext, asked?: number): number {
  const set = runSettings(ctx.cwd).glance;
  const own = SETTINGS_DEFAULTS.glance;
  return asked ?? (set !== 'off' ? set.lines : own !== 'off' ? own.lines : 0);
}

export const glanceOp = defineOp({
  name: 'glance',
  group: 'page',
  guide: { layer: 'see', rank: 0, next: '`snap --under <ref>` or `screenshot --of <ref>` on a line' },
  listed: { on: 'core', rank: 3, says: 'is the page at a glance: what shouts, what changed, the controls' },
  summary:
    'The page at a glance, as the reply of a step carries it: where it is, what shouts (a message, an error, something laid over the page, a request that failed), what came, went or changed since the last step and against the last passes, and the controls to act on. On the session, or with --run at any step of a finished run (the one that failed unless --step says)',
  example: 'npx playblocks glance --run r1a2b --step 4',
  tags: {
    input: ['human'],
    view: ['human', 'full'],
    on: ['cli', 'mcp', 'gui'],
    effect: 'read',
    level: 'outside',
  },
  host: 'session',
  params: {
    session: { type: 'string', desc: 'session id (default: current)' },
    run: { type: 'string', desc: `a finished run instead of the session: ${RUN_REF}`, files: true },
    step: {
      type: 'number',
      desc: "with --run: the step's number (default: the one that failed, else the last)",
    },
    max: { type: 'number', desc: 'at most this many lines (default: the setting glance)' },
  },
  async run(i: { session?: string; run?: string; step?: number; max?: number }, ctx) {
    const lines = sizeOf(ctx, i.max);
    if (i.run) return runGlance(ctx.cwd, i.run, i.step, lines);
    if (i.step !== undefined)
      throw new PbError('E_INPUT', '--step names a step of a run', {
        possibleCause:
          'the run may be missing (--run r1a2b --step 4); on a session the glance is of the page now',
      });
    const m = sessionsOf(ctx);
    const s = m.get(i.session);
    const from = s.watch?.rows.at(-1)?.seq ?? 0;
    return sessionGlance(m, s, ctx, { lines, input: false, pages: [], from }, 'asked');
  },
});
