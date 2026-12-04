// The call log of an agent field trial (desktop-coverage-trials, section 4 and decision 7). While a
// trial is active in a project (`playblocks trial start` writes .playblocks/trial/active.json), every
// call an agent makes through the CLI or MCP is appended to the trial's calls.ndjson: which tool,
// where from, how long, how big the reply, whether it failed. The trial's report is worked out from
// this log when it stops. Nothing is written when no trial is active (one existsSync per call).
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export interface TrialCall {
  /** When the call started (ms since the epoch). */
  at: number;
  op: string;
  /** cli, mcp, agent-human, mcp-human, ... */
  surface: string;
  /** For whom: the agent, or the person (a trial's role-play). */
  actor: 'agent' | 'person';
  /** Wall time of the call as the caller saw it, ms. */
  ms: number;
  /** Size of the reply the agent had to read, in characters. */
  bytes: number;
  ok: boolean;
  err?: { code: string; msg: string };
  /** The call as written (arguments cut to 200 characters). */
  call: string;
}

/** The active trial's folder in this project, if a trial is running. */
export function activeTrial(cwd: string): string | undefined {
  const f = join(cwd, '.playblocks', 'trial', 'active.json');
  if (!existsSync(f)) return undefined;
  try {
    const a = JSON.parse(readFileSync(f, 'utf8')) as { dir?: string };
    return a.dir ? join(cwd, a.dir) : undefined;
  } catch {
    return undefined;
  }
}

/** Add a call to the active trial's log; does nothing when no trial is running. Never throws. */
export function noteTrialCall(cwd: string, c: TrialCall): void {
  try {
    const dir = activeTrial(cwd);
    if (!dir) return;
    appendFileSync(join(dir, 'calls.ndjson'), `${JSON.stringify({ ...c, call: c.call.slice(0, 200) })}\n`);
  } catch {
    // a trial log is never worth failing a call over
  }
}
