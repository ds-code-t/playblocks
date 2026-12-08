// Triage (Dan, 2026-12-03, locked at 22:08 to 22:10; Phase 59): the routine for a reported or found
// failure, like finding a leak in plumbing, in one call that gives back a few lines:
//   1. find the matching test (by title, or by the error's text);
//   2. its history: when it first failed, every time or only sometimes;
//   3. what changed around the first failure: the test itself (a test with the same name may have
//      changed, so the test as it ran is compared, not its name), and the commit;
//   4. what else failed at the same moment with the same message, the error's scope, and the service
//      health checks: evidence that the cause is outside the test (the environment).
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { listLaunches, listRecords, resultsDir } from '../record-tools/index.ts';
import { defineOp, PbError } from '../registry/index.ts';
import { failureKey } from './query.ts';

/** The source of one test (from its `test('title'` to its closing bracket), or undefined. */
export function testSource(spec: string, title: string): string | undefined {
  const esc = title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const m = new RegExp(`\\btest(?:\\.\\w+)?\\(\\s*(['"\`])${esc}\\1`).exec(spec);
  if (!m) return undefined;
  let depth = 0;
  let quote = '';
  for (let i = spec.indexOf('(', m.index); i < spec.length; i++) {
    const c = spec[i];
    if (quote) {
      if (c === '\\') i++;
      else if (c === quote) quote = '';
      continue;
    }
    if (c === "'" || c === '"' || c === '`') quote = c;
    else if (c === '(') depth++;
    else if (c === ')' && --depth === 0) return spec.slice(m.index, i + 1);
  }
  return undefined;
}

type RunRecord = ReturnType<typeof listRecords>[number];
const failed = (r: RunRecord) => r.status !== 'passed' && r.status !== 'skipped';
const norm = (s: string | undefined) => s?.replace(/\s+/g, ' ').trim();

function specOf(results: string, r: RunRecord): string | undefined {
  const f = join(results, r.id, 'spec.ts');
  return existsSync(f) ? readFileSync(f, 'utf8') : undefined;
}

export interface Triage {
  test: string;
  file: string;
  verdict: 'environment' | 'the test changed' | 'the app or its data' | 'passing' | 'unclear';
  lines: string[];
  history: { at: string; status: string; commit?: string; record: string }[];
}

/** Triage one test, found by its title or by the text of its error. */
export function triage(cwd: string, target: string): Triage {
  const results = resultsDir(cwd);
  const all = listRecords(results);
  if (!all.length)
    throw new PbError('E_NOT_FOUND', 'no run records yet', {
      possibleCause: 'no tests may have run here yet',
    });
  const t = target.toLowerCase();
  let titles = [...new Set(all.filter((r) => r.test.title.toLowerCase() === t).map((r) => r.test.title))];
  if (!titles.length)
    titles = [...new Set(all.filter((r) => r.test.title.toLowerCase().includes(t)).map((r) => r.test.title))];
  if (!titles.length)
    titles = [
      ...new Set(
        all.filter((r) => r.errors.some((e) => e.msg.toLowerCase().includes(t))).map((r) => r.test.title),
      ),
    ];
  if (!titles.length)
    throw new PbError('E_NOT_FOUND', `no test or error matches "${target}"`, {
      candidates: [...new Set(all.map((r) => r.test.title))].slice(0, 8),
    });
  if (titles.length > 1)
    throw new PbError('E_AMBIGUOUS', `${titles.length} tests match "${target}"`, {
      candidates: titles.slice(0, 10),
    });
  const title = titles[0];
  const runs = all.filter((r) => r.test.title === title); // newest first
  // Each run's commit comes from its launch.
  const commits = new Map(listLaunches(results).map((l) => [l.id, l.git?.commit]));
  const commit = (r: RunRecord | undefined) => (r ? commits.get(r.launch) : undefined);
  const file = runs[0].test.file;
  const history = runs.slice(0, 20).map((r) => ({
    at: r.startedAt,
    status: r.status,
    ...(commit(r) ? { commit: commit(r)!.slice(0, 12) } : {}),
    record: r.id,
  }));
  const lines: string[] = [];
  const newest = runs[0];
  const nFailed = runs.filter(failed).length;
  if (!failed(newest)) {
    lines.push(`Passing now (${nFailed} of the last ${runs.length} runs failed).`);
    return { test: title, file, verdict: 'passing', lines, history };
  }
  // The failing streak: back to the last pass.
  let k = 0;
  while (k < runs.length && failed(runs[k])) k++;
  const firstFail = runs[k - 1];
  const lastPass = runs[k];
  const streak = k;
  const flaky = runs.slice(k).some(failed);
  lines.push(
    lastPass
      ? `Failing the last ${streak} run${streak === 1 ? '' : 's'}, since ${firstFail.startedAt}; it passed before that (${lastPass.startedAt}).${flaky ? ' It has failed now and then before too: it may be flaky.' : ''}`
      : `Failing in every recorded run (${runs.length}), since the first one.`,
  );
  // 3. What changed: the test as it ran, then and now; the commit.
  let changed = false;
  const now = existsSync(join(cwd, file)) ? readFileSync(join(cwd, file), 'utf8') : undefined;
  const src = (r: RunRecord | undefined) => {
    const s = r && specOf(results, r);
    return s ? norm(testSource(s, title)) : undefined;
  };
  const atPass = src(lastPass);
  const atFail = src(firstFail);
  const raw = (r: RunRecord | undefined) => {
    const s = r && specOf(results, r);
    return (s ? testSource(s, title) : undefined) ?? '';
  };
  const atNow = now ? norm(testSource(now, title)) : undefined;
  if (lastPass && atPass && atFail) {
    if (atPass === atFail)
      lines.push('Same test: its code is the same in the last pass and the first failure.');
    else {
      changed = true;
      lines.push('Not the same test: its code changed between the last pass and the first failure.');
      // Which lines (field trial 2026-12-04: the verdict named no line).
      lines.push(...changedLines(raw(lastPass), raw(firstFail)).map((l) => `  ${l}`));
    }
  }
  if (atFail && atNow && atFail !== atNow) lines.push('Its code has changed again since the first failure.');
  if (!atNow) lines.push(`There is no test "${title}" in ${file} now (renamed, moved or removed).`);
  const ca = commit(lastPass);
  const cb = commit(firstFail);
  if (ca && cb && ca !== cb) {
    const st = spawnSync('git', ['diff', '--stat', ca, cb], { cwd, encoding: 'utf8' });
    const summary = st.status === 0 ? st.stdout.trim().split('\n').pop() : undefined;
    lines.push(
      `Commit ${ca.slice(0, 12)} (last pass) to ${cb.slice(0, 12)} (first failure)${summary ? `: ${summary}` : ''}.`,
    );
  } else if (ca && cb)
    lines.push(
      `Same commit for the last pass and the first failure (${cb.slice(0, 12)}): uncommitted changes, data or the app changed.`,
    );
  // 4. Outside the test: the same failure elsewhere at the same moment, the error's scope, services.
  let outside = false;
  const keys = new Set(firstFail.errors.map((e) => failureKey(e.msg)));
  const same = all.filter(
    (r) =>
      r.launch === firstFail.launch &&
      r.test.title !== title &&
      failed(r) &&
      r.errors.some((e) => keys.has(failureKey(e.msg))),
  );
  if (same.length) {
    outside = same.length >= 2;
    lines.push(
      `${same.length} other test${same.length === 1 ? '' : 's'} failed in the same launch with the same message: ${same
        .slice(0, 5)
        .map((r) => r.test.title)
        .join(', ')}.`,
    );
  }
  const scopes = [...new Set(firstFail.errors.map((e) => e.scope))];
  if (scopes.includes('environmental')) {
    outside = true;
    lines.push('The error is environmental (network, server or browser start).');
  }
  const t0 = Date.parse(firstFail.startedAt);
  const down = all
    .filter((r) => Math.abs(Date.parse(r.startedAt) - t0) < 60 * 60_000)
    .flatMap((r) =>
      (r.entities ?? []).filter(
        (e) => e.kind === 'service' && (e.attrs as { status?: string } | undefined)?.status === 'down',
      ),
    );
  if (down.length) {
    outside = true;
    lines.push(
      `The health check found services down within an hour of it: ${[...new Set(down.map((e) => e.id))].join(', ')}.`,
    );
  }
  lines.push(`The error: ${firstFail.errors[0]?.msg.split('\n')[0] ?? 'none recorded'}`);
  const verdict: Triage['verdict'] = outside
    ? 'environment'
    : changed
      ? 'the test changed'
      : lastPass && atPass && atFail
        ? 'the app or its data'
        : 'unclear';
  lines.unshift(
    {
      environment:
        'The evidence points outside the test (the environment): check the services and the servers first.',
      'the test changed': 'The evidence points inside the test: it changed before it started failing.',
      'the app or its data': "The test didn't change: look at the app, its data, or what the commit changed.",
      unclear: 'No clear direction yet: rerun the last passing and first failing versions to narrow it down.',
      passing: '',
    }[verdict],
  );
  return { test: title, file, verdict, lines, history };
}

export const triageOp = defineOp({
  name: 'triage',
  summary:
    'Triage a failure in one call: find the test (by title or error text), its history, whether it is the same test as when it last passed, what changed, and what else failed with it (the environment)',
  tags: { input: ['control'], view: ['full'], on: ['cli', 'mcp', 'gui'], effect: 'read' },
  params: {
    target: {
      type: 'string',
      required: true,
      pos: 0,
      desc: "a test's title (or part of it), or text from its error",
    },
  },
  run: (i: { target: string }, ctx) => triage(ctx.cwd, i.target),
});

/** The lines that differ between two versions of a test: removed (-) and added (+), at most 8. */
export function changedLines(before: string, after: string): string[] {
  const a = before.split('\n').map((l) => l.trim());
  const b = after.split('\n').map((l) => l.trim());
  const inB = new Set(b);
  const inA = new Set(a);
  const out = [
    ...a.filter((l) => l && !inB.has(l)).map((l) => `- ${l}`),
    ...b.filter((l) => l && !inA.has(l)).map((l) => `+ ${l}`),
  ];
  return out.length > 8 ? [...out.slice(0, 8), `(${out.length - 8} more)`] : out;
}
