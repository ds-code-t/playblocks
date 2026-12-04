// The Trials page's data (Phase 63): every field trial in the project (trials/*/report.json),
// summarised for comparing runs over time, with each trial's readable report beside it.
import { copyFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { trialReports } from '../record-tools/index.ts';

export function writeTrialsJson(results: string, outDir: string): void {
  try {
    const reports = trialReports(dirname(results));
    mkdirSync(join(outDir, 'trials'), { recursive: true });
    const rows = reports.map((r) => {
      const page = join(r.dir, 'report.html');
      if (existsSync(page)) copyFileSync(page, join(outDir, 'trials', `${r.trial.id}.html`));
      return {
        id: r.trial.id,
        agent: r.trial.agent,
        script: r.trial.script,
        startedAt: r.trial.startedAt,
        endedAt: r.trial.endedAt ?? null,
        cold: r.trial.cold ?? null,
        msToFirstUseful: r.orientation.msToFirstUseful,
        callsBefore: r.orientation.callsBefore,
        calls: r.totals.calls,
        personCalls: r.totals.personCalls,
        errors: r.totals.errors,
        deadEnds: r.deadEnds.length,
        slow: r.tools.filter((t) => t.slow).map((t) => t.op),
        wordy: r.tools.filter((t) => t.wordy).map((t) => t.op),
        medianRoundTripMs: r.channels.medianMs,
        orientation: r.words?.orientation ?? null,
        score: r.words?.score ?? null,
        wished: r.words?.wished?.map((w) => w.tool) ?? [],
        page: existsSync(page) ? `trials/${r.trial.id}.html` : null,
      };
    });
    writeFileSync(join(outDir, 'trials.json'), JSON.stringify({ trials: rows }));
  } catch {
    writeFileSync(join(outDir, 'trials.json'), JSON.stringify({ trials: [], error: true }));
  }
}
