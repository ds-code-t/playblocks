import { trialOps } from './trial.ts';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { runTests } from '../config/index.ts';
import {
  git,
  pinLaunch,
  slug,
  zip,
  type ZipEntry,
  brief,
  findLaunch,
  listLaunches,
  listRecords,
  RUN_REF,
  recordDir,
  resultsDir,
  runOf,
} from '../records/index.ts';
import { defineOp, type OpDef, PbError } from '../registry/index.ts';
import { recordHtml } from './html.ts';
import { libraryOps } from './library-ops.ts';
import {
  discardRerunPath,
  linkDir,
  newRerunPath,
  realPath,
  registeredWorktreeRoot,
  removeRerunWorktree,
  rerunWorktreePath,
} from './worktree.ts';

const READ = { input: ['control'], view: ['full'], on: ['cli', 'mcp', 'gui'], effect: 'read' } as const;
const WRITE = { ...READ, effect: 'write' } as const;

const listOp = defineOp({
  name: 'records.list',
  group: 'records',
  summary: 'List run records, newest first',
  example: 'npx playblocks records.list --launch l7',
  tags: READ,
  params: { launch: { type: 'string', desc: 'launch id or prefix' } },
  run: (i: { launch?: string }, ctx) => listRecords(resultsDir(ctx.cwd), i.launch).map(brief),
});

const launchesOp = defineOp({
  name: 'records.launches',
  group: 'records',
  summary: 'List launches with counts and commit',
  tags: READ,
  run: (_i, ctx) =>
    listLaunches(resultsDir(ctx.cwd)).map((l) => ({
      id: l.id,
      at: l.startedAt,
      status: l.status,
      counts: l.counts,
      commit: l.git?.commit.slice(0, 12),
      dirty: l.git?.dirty,
      rerunOf: l.rerunOf,
    })),
});

/** The DevTools trace engine's findings for a saved performance trace (loaded only when asked). */
async function perfFindings(file: string): Promise<string[]> {
  const text = gunzipSync(readFileSync(file)).toString('utf8');
  const json = JSON.parse(text) as { traceEvents?: unknown[] } | unknown[];
  const events = (Array.isArray(json) ? json : (json.traceEvents ?? [])) as {
    name?: string;
    dur?: number;
    ph?: string;
  }[];
  const out: string[] = [];
  try {
    // The engine Chrome's Performance panel uses (BSD-3, installed with Lighthouse).
    const mod = '@paulirish/trace_engine/analyze-trace.mjs';
    const { analyzeEvents } = (await import(mod)) as {
      analyzeEvents: (e: unknown[]) => Promise<{
        parsedTrace: {
          insights?: Map<
            string,
            {
              url?: URL;
              model: Record<
                string,
                { state?: string; strings?: { title?: string }; metricSavings?: Record<string, number> }
              >;
            }
          >;
        };
      }>;
    };
    const { parsedTrace } = await analyzeEvents(events);
    for (const [, set] of parsedTrace.insights ?? []) {
      for (const [name, m] of Object.entries(set.model)) {
        if (m.state !== 'fail') continue;
        const savings = Object.entries(m.metricSavings ?? {})
          .filter(([, v]) => v > 0)
          .map(([k, v]) => `${k} ${Math.round(v)}`)
          .join(', ');
        out.push(`- ${m.strings?.title ?? name}${savings ? ` (could save ${savings})` : ''}`);
      }
    }
    if (!out.length) out.push('- The trace engine found nothing failing in this stretch.');
  } catch (e) {
    out.push(
      `- The trace engine could not read the trace (${(e as Error).message}); the longest tasks instead:`,
    );
  }
  // Always: the longest tasks on the main thread, from the raw events.
  const tasks = events
    .filter((e) => e.name === 'RunTask' && (e.dur ?? 0) > 50_000)
    .sort((a, b) => (b.dur ?? 0) - (a.dur ?? 0))
    .slice(0, 5);
  if (tasks.length)
    out.push(`- Longest tasks: ${tasks.map((t) => `${Math.round((t.dur ?? 0) / 1000)} ms`).join(', ')}`);
  return out;
}

/**
 * One record, with its failure diagnosis when it failed: one command for both, so an agent has nothing
 * to mix up. The diagnosis is the failure's diagnosis.md and its failure recording's files; --perf adds
 * the DevTools trace engine's findings from the saved performance trace.
 */
const openOp = defineOp({
  name: 'records.open',
  group: 'records',
  summary:
    'Show one record, with its diagnosis (diagnosis.md and the failure recording) when it failed; --perf reads the performance trace; --html writes a report',
  tags: READ,
  params: {
    id: { type: 'string', required: true, pos: 0, desc: RUN_REF },
    html: { type: 'boolean' },
    perf: { type: 'boolean', desc: "read Chrome's performance trace with the DevTools trace engine" },
  },
  async run(i: { id: string; html?: boolean; perf?: boolean }, ctx) {
    const dir = resultsDir(ctx.cwd);
    const r = runOf(dir, i.id);
    const rd = recordDir(dir, r);
    if (i.html) {
      const file = join(rd, 'report.html');
      writeFileSync(file, recordHtml(r));
      return { file };
    }
    const md = r.attachments.find((a) => a.name === 'diagnosis.md' && a.file);
    const ddir = join(rd, 'diagnosis');
    const files = existsSync(ddir) ? readdirSync(ddir).map((f) => `diagnosis/${f}`) : [];
    const diagnosis: Record<string, unknown> | undefined =
      md || files.length ? { text: md ? readFileSync(join(rd, md.file!), 'utf8') : '', files } : undefined;
    if (i.perf) {
      const f = join(ddir, 'perf-trace.json.gz');
      if (!existsSync(f))
        throw new PbError('E_NOT_FOUND', 'this run has no performance trace', {
          possibleCause:
            "the recording may have been lighter than full for that run (timeline: 'onFailure' or 'dense', or PLAYBLOCKS_TIMELINE=onFailure, keeps the trace)",
        });
      diagnosis!.perf = (await perfFindings(f)).join('\n');
    }
    if (ctx.verbose) return { ...r, ...(diagnosis ? { diagnosis } : {}) };
    return {
      ...brief(r),
      steps: r.steps.map((s) => `${s.ok ? 'ok' : 'FAIL'} ${s.path} (${s.ms}ms)${s.err ? `: ${s.err}` : ''}`),
      errors: r.errors.map((e) => `[${e.scope}] ${e.msg.split('\n')[0]}`),
      entities: r.entities.map((e) => `${e.kind}=${e.id}${e.step ? ` @ ${e.step}` : ''}`),
      trace: r.trace,
      parent: r.parent,
      rerunOf: r.rerunOf,
      ...(diagnosis ? { diagnosis } : {}),
    };
  },
});

const entitiesOp = defineOp({
  name: 'records.entities',
  group: 'records',
  summary: 'Find entity usages across records',
  tags: READ,
  params: { kind: { type: 'string', pos: 0 }, id: { type: 'string', pos: 1 } },
  run(i: { kind?: string; id?: string }, ctx) {
    return listRecords(resultsDir(ctx.cwd)).flatMap((r) =>
      r.entities
        .filter((e) => (!i.kind || e.kind === i.kind) && (!i.id || e.id === i.id))
        .map((e) => ({
          kind: e.kind,
          id: e.id,
          step: e.step,
          record: r.id,
          title: r.test.title,
          status: r.status,
        })),
    );
  },
});

const errorsOp = defineOp({
  name: 'records.errors',
  group: 'records',
  summary: 'Find errors across records',
  tags: READ,
  params: { scope: { type: 'string', enum: ['universal', 'environmental', 'entity'] } },
  run(i: { scope?: string }, ctx) {
    return listRecords(resultsDir(ctx.cwd)).flatMap((r) =>
      r.errors
        .filter((e) => !i.scope || e.scope === i.scope)
        .map((e) => ({
          scope: e.scope,
          msg: e.msg.split('\n')[0],
          loc: e.loc,
          record: r.id,
          title: r.test.title,
        })),
    );
  },
});

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Add a note to an error's fix, keeping its code. */
function withNote(e: unknown, note: string): unknown {
  if (e instanceof PbError) {
    return new PbError(e.code, e.message, {
      possibleCause: [e.possibleCause, note].filter(Boolean).join('; '),
      candidates: e.candidates,
      cause: e,
    });
  }
  return new PbError('E_INTERNAL', (e as Error)?.message ?? String(e), { possibleCause: note, cause: e });
}

const rerunOp = defineOp({
  name: 'records.rerun',
  group: 'records',
  summary:
    'Rerun the test of a record at its commit with its uncommitted changes (not where those hold a secret, which is kept masked)',
  tags: WRITE,
  params: {
    id: { type: 'string', required: true, pos: 0, desc: RUN_REF },
    keep: { type: 'boolean', desc: 'keep the worktree' },
  },
  async run(i: { id: string; keep?: boolean }, ctx) {
    const dir = resultsDir(ctx.cwd);
    const rec = runOf(dir, i.id);
    const launch = findLaunch(dir, rec.launch);
    const g = launch.git;
    if (!g) throw new PbError('E_STATE', 'the record was not made inside a Git repository');
    if (g.diffMasked)
      throw new PbError(
        'E_STATE',
        'the uncommitted changes this run was made with hold a secret and are kept without it, so what ran cannot be had again',
        {
          possibleCause:
            "a secret's value may stand in a changed line, or in one beside it; the test itself can be run where the changes still are",
        },
      );
    const wt = newRerunPath();
    const add = git(g.root, ['worktree', 'add', '--detach', wt, g.commit]);
    if (!add.ok) {
      discardRerunPath(wt);
      throw new PbError('E_STATE', `git worktree failed: ${add.err.trim()}`);
    }
    let reply: Record<string, unknown> | undefined;
    let failure: unknown;
    let link: string | undefined;
    let nm: string | undefined;
    try {
      if (g.diffFile) {
        const ap = git(wt, ['apply', '--whitespace=nowarn', join(dir, launch.id, g.diffFile)]);
        if (!ap.ok) throw new PbError('E_STATE', `could not apply recorded changes: ${ap.err.trim()}`);
      }
      // Real paths: Git reports long names, while the recorded rootDir may hold Windows 8.3 short names.
      const root = join(wt, relative(realPath(g.root), realPath(launch.rootDir)));
      nm = join(launch.rootDir, 'node_modules');
      if (existsSync(nm) && !existsSync(join(root, 'node_modules'))) {
        linkDir(nm, join(root, 'node_modules'));
        link = join(root, 'node_modules');
      }
      const summary = await runTests(
        root,
        {
          files: [rec.test.file],
          grep: `${escapeRe(rec.test.title)}$`,
          project: rec.test.project || undefined,
        },
        { ...process.env, PLAYBLOCKS_RERUN_OF: rec.id, PLAYBLOCKS_RESULTS_DIR: dir },
      );
      const newLaunch = listLaunches(dir).find((l) => l.rerunOf === rec.id);
      reply = {
        rerunOf: rec.id,
        commit: g.commit.slice(0, 12),
        launch: newLaunch?.id,
        ...summary,
        report: undefined,
      };
    } catch (e) {
      failure = e;
    }
    // Links are removed before the worktree, and the worktree is left in place when a link cannot be
    // removed: on Windows, `git worktree remove` deletes through a junction and would empty the
    // project's own node_modules.
    const cleanup = i.keep ? undefined : removeRerunWorktree(g.root, wt);
    const remove = `playblocks records rerun-cleanup "${wt}"`;
    if (failure) {
      if (i.keep) throw withNote(failure, `worktree kept at ${wt}; remove it with: ${remove}`);
      if (cleanup?.error) throw withNote(failure, `worktree not removed: ${cleanup.error}`);
      throw failure;
    }
    const kept = i.keep
      ? {
          worktree: wt,
          link,
          linkTarget: link ? nm : undefined,
          warning: link
            ? `${link} is a ${process.platform === 'win32' ? 'junction' : 'symbolic link'} to ${nm}. Deleting the worktree with a tool that follows links (git worktree remove does on Windows) deletes the project's own node_modules. Remove it with: ${remove}`
            : `remove the worktree with: ${remove}`,
        }
      : undefined;
    return { ...reply, kept, cleanup: cleanup?.error ? cleanup : undefined };
  },
});

const rerunCleanupOp = defineOp({
  name: 'records.rerun-cleanup',
  group: 'records',
  summary:
    'Remove a worktree kept by records rerun --keep (its node_modules link first, never the link target)',
  tags: WRITE,
  params: {
    path: { type: 'string', required: true, pos: 0, desc: 'the worktree path from the rerun --keep reply' },
  },
  run(i: { path: string }) {
    const wt = rerunWorktreePath(i.path);
    if (!existsSync(wt)) {
      // Already removed (or never created): only an empty pb-rerun-* folder may be left.
      discardRerunPath(wt);
      return { worktree: wt, removed: false, already: true, parentRemoved: !existsSync(dirname(wt)) };
    }
    const r = removeRerunWorktree(registeredWorktreeRoot(wt), wt);
    if (r.error)
      throw new PbError('E_STATE', r.error, { possibleCause: 'a program may still be using the worktree' });
    return r;
  },
});

const pinOp = defineOp({
  name: 'records.pin',
  group: 'records',
  summary: 'Pin a launch so pruning old records never removes it (--off unpins it)',
  tags: WRITE,
  params: {
    launch: { type: 'string', required: true, pos: 0, desc: 'a launch id or its start' },
    off: { type: 'boolean', desc: 'unpin' },
  },
  run(i: { launch: string; off?: boolean }, ctx) {
    const dir = resultsDir(ctx.cwd);
    const l = findLaunch(dir, i.launch);
    pinLaunch(dir, l.id, !i.off);
    return { launch: l.id, pinned: !i.off };
  },
});

const cleanOp = defineOp({
  name: 'records.clean',
  group: 'records',
  summary:
    "Clean up old local run records now, by the root profile's run-wide cleanUp setting (profiles/default/profile.ts, cleanUp: { days, size, on }); for a scheduled CI job. Pinned runs and the newest launch are kept",
  tags: WRITE,
  params: {},
  async run(_i: Record<string, never>, ctx) {
    const { cleanUp } = await import('../records/index.ts');
    const r = cleanUp(ctx.cwd, resultsDir(ctx.cwd), 'command')!;
    return {
      removed: r.removed,
      rules: r.rules.cleanUp,
      from: r.rules.from,
    };
  },
});

const branchOp = defineOp({
  name: 'records.branch',
  group: 'records',
  summary: 'Write the spec as it ran into a new spec file linked to the record',
  tags: WRITE,
  params: {
    id: { type: 'string', required: true, pos: 0, desc: RUN_REF },
    name: { type: 'string', required: true, desc: 'new spec file, relative to the project' },
  },
  run(i: { id: string; name: string }, ctx) {
    const dir = resultsDir(ctx.cwd);
    const rec = runOf(dir, i.id);
    const specFile = join(recordDir(dir, rec), 'spec.ts');
    if (!existsSync(specFile)) throw new PbError('E_NOT_FOUND', 'the record has no spec text');
    const target = resolve(ctx.cwd, i.name);
    if (existsSync(target))
      throw new PbError('E_STATE', `${i.name} already exists`, {
        possibleCause: 'a file of that name may already be there from before (--name picks another)',
      });
    const spec = readFileSync(specFile, 'utf8').replace(/^\/\/ playblocks-branch-of: .*\n/m, '');
    mkdirSync(resolve(target, '..'), { recursive: true });
    writeFileSync(target, `// playblocks-branch-of: ${rec.id}\n${spec}`);
    return { file: relative(ctx.cwd, target), parent: rec.id };
  },
});

function filesUnder(base: string, sub = ''): ZipEntry[] {
  const out: ZipEntry[] = [];
  for (const n of readdirSync(join(base, sub))) {
    const rel = sub ? `${sub}/${n}` : n;
    const p = join(base, rel);
    if (statSync(p).isDirectory()) out.push(...filesUnder(base, rel));
    else out.push({ name: rel, data: readFileSync(p) });
  }
  return out;
}

/** The launch pictures (`shots/<hash>.<ext>`) that a record's text files point at. */
export function shotsReferenced(files: ZipEntry[]): string[] {
  const out = new Set<string>();
  for (const f of files) {
    if (!/\.(json|jsonl|html|md|txt)$/.test(f.name)) continue;
    for (const m of f.data.toString('utf8').matchAll(/shots\/([0-9a-f]{8,64}\.(?:png|jpe?g))/g))
      out.add(m[1]);
  }
  return [...out].sort();
}

const exportOp = defineOp({
  name: 'records.export',
  group: 'records',
  summary: 'Export a record or a whole launch as one zip',
  tags: WRITE,
  params: { id: { type: 'string', required: true, pos: 0, desc: `${RUN_REF}, or a launch id` } },
  run(i: { id: string }, ctx) {
    const dir = resultsDir(ctx.cwd);
    const launch = listLaunches(dir).find((l) => l.id === i.id);
    let entries: ZipEntry[];
    let name: string;
    if (launch) {
      entries = filesUnder(join(dir, launch.id)).map((e) => ({ ...e, name: `${launch.id}/${e.name}` }));
      name = launch.id;
    } else {
      const rec = runOf(dir, i.id);
      const ld = join(dir, rec.launch);
      const own = filesUnder(recordDir(dir, rec));
      entries = [
        ...own.map((e) => ({ ...e, name: `${rec.id}/${e.name}` })),
        ...['launch.json', 'changes.diff']
          .filter((f) => existsSync(join(ld, f)))
          .map((f) => ({ name: `${rec.launch}/${f}`, data: readFileSync(join(ld, f)) })),
        // A single test carries its own pictures: the launch keeps
        // each picture once in shots/, so the ones this test points at are copied in beside it, where
        // its `../shots/<id>.png` links still resolve.
        ...shotsReferenced(own)
          .filter((f) => existsSync(join(ld, 'shots', f)))
          .map((f) => ({ name: `shots/${f}`, data: readFileSync(join(ld, 'shots', f)) })),
      ];
      name = slug(rec.id);
    }
    const out = join(dir, 'exports', `${name}.zip`);
    mkdirSync(join(dir, 'exports'), { recursive: true });
    const buf = zip(entries);
    writeFileSync(out, buf);
    return { file: relative(ctx.cwd, out), files: entries.length, bytes: buf.length };
  },
});

import { logOps } from './logtools.ts';
import { runsWindow } from './window.ts';

export const ops: OpDef[] = [
  ...logOps,
  runsWindow,
  listOp,
  launchesOp,
  openOp,
  entitiesOp,
  errorsOp,
  rerunOp,
  rerunCleanupOp,
  pinOp,
  cleanOp,
  branchOp,
  exportOp,
  ...libraryOps,
  ...trialOps,
];
