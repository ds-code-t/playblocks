// Breakpoints: a Workbench run stops before a marked step, with the page
// open, until the person chooses Continue, Step (the next step) or Stop. Breakpoints belong to
// Workbench runs only: they come in PLAYBLOCKS_BREAKPOINTS and are never written in a test file,
// so a normal run never pauses. While paused, .playblocks/paused.json says where; the Workbench
// writes .playblocks/resume.json with what to do.
import { appendFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { recordEvent, toldRecord } from '../records/index.ts';
import { editValue, type ValueEdit, valueMap } from './valuemap.ts';
import { join } from 'node:path';
import type { Page, TestInfo } from '@playwright/test';
import { PbError } from '../registry/index.ts';

/** A breakpoint: a step's sentence, in one test (or any test). */
interface Breakpoint {
  sentence: string;
  test?: string;
}

const pausedFile = (cwd = process.cwd()) => join(cwd, '.playblocks', 'paused.json');
const resumeFile = (cwd = process.cwd()) => join(cwd, '.playblocks', 'resume.json');

let parsed: { raw: string; list: Breakpoint[] } | undefined;
function breakpoints(): Breakpoint[] {
  const raw = process.env.PLAYBLOCKS_BREAKPOINTS ?? '';
  if (parsed?.raw === raw) return parsed.list;
  let list: Breakpoint[] = [];
  try {
    list = raw ? (JSON.parse(raw) as Breakpoint[]) : [];
  } catch {
    list = [];
  }
  parsed = { raw, list };
  return list;
}

// "Step" pauses at the very next step, whatever it is.
let stepping = false;

/**
 * Called before each step: when it is a breakpoint (or the run is stepping), say where the run is
 * and wait for the Workbench's answer. Stop ends the test. `own` is what the step is given for itself
 * (`given` lines above it, `defines`), and comes back as the person's edits leave it.
 */
export async function maybePause(
  sentence: string,
  ti: TestInfo | undefined,
  page: Page | undefined,
  force = false,
  own?: Record<string, unknown>,
): Promise<Record<string, unknown> | undefined> {
  const list = breakpoints();
  if (!force && !list.length && !stepping) return own;
  const title = ti?.title;
  const hit = force || stepping || list.some((b) => b.sentence === sentence && (!b.test || b.test === title));
  if (!hit) return own;
  stepping = false;
  const cwd = process.cwd();
  mkdirSync(join(cwd, '.playblocks'), { recursive: true });
  rmSync(resumeFile(cwd), { force: true });
  // Memory while paused: the values go with where the run stopped, by the place that holds them, masked
  // ones masked, and the Workbench shows them as a tree.
  let values: ReturnType<typeof valueMap> | undefined;
  try {
    values = valueMap(undefined, Object.keys(own ?? {}));
  } catch {
    values = undefined;
  }
  writeFileSync(
    pausedFile(cwd),
    JSON.stringify(
      toldRecord({
        sentence,
        test: title,
        file: ti?.file,
        url: page?.url?.(),
        at: new Date().toISOString(),
        ...(values ? { values } : {}),
      }),
    ),
  );
  // A paused step waits as long as the person needs; the test's own timeout would end it first.
  ti?.setTimeout(0);
  let action = '';
  let edits: ValueEdit[] = [];
  while (!action) {
    await new Promise((r) => setTimeout(r, 200));
    if (existsSync(resumeFile(cwd))) {
      try {
        const r = JSON.parse(readFileSync(resumeFile(cwd), 'utf8')) as {
          action?: string;
          edits?: typeof edits;
        };
        action = String(r.action ?? '');
        edits = Array.isArray(r.edits) ? r.edits : [];
      } catch {
        action = 'continue';
      }
    }
  }
  // The person's edits ride along in the resume file: each value is changed in the place it names, else
  // where the step reads it, before the step goes on, and logged as the person's own.
  let now = own;
  for (const e of edits) {
    if (!e || typeof e.key !== 'string') continue;
    if (own && e.in === undefined && Object.hasOwn(own, e.key)) now = { ...now, [e.key]: e.value };
    else editValue(e);
    recordEvent({ type: 'personEdit', key: e.key, sentence });
  }
  rmSync(resumeFile(cwd), { force: true });
  rmSync(pausedFile(cwd), { force: true });
  if (action === 'step') stepping = true;
  if (action === 'stop')
    throw new PbError('E_STATE', `stopped at a breakpoint: ${sentence}`, {
      possibleCause: 'this may be because the run stops at a breakpoint by design',
    });
  return now;
}

// ---- Play from a block, play a selection, pause and stop from outside, the execution trail ----
//  Like
// breakpoints, all of it comes from the Workbench for its own runs (PLAYBLOCKS_SCOPE and files in
// .playblocks/) and is never written in a test file, so a plain run never sees it.

/** Which steps a Workbench run plays: `from` a step on, or `only` the selected steps, in order. */
interface RunScope {
  from?: string;
  only?: string[];
}

let scopeState: { raw: string; scope: RunScope; started: boolean; left: string[] } | undefined;
function runScope() {
  const raw = process.env.PLAYBLOCKS_SCOPE ?? '';
  if (scopeState?.raw === raw) return scopeState;
  let scope: RunScope = {};
  try {
    scope = raw ? (JSON.parse(raw) as RunScope) : {};
  } catch {
    scope = {};
  }
  scopeState = { raw, scope, started: !scope.from, left: [...(scope.only ?? [])] };
  return scopeState;
}

/**
 * Before each step: run it; lead up to the playhead (a step before it runs first, quickly: no
 * pause, no pace, not on the trail, since every run starts in a fresh browser and the steps
 * after the playhead need the page those steps made); skip it (not selected); or end the test
 * (the selection has all run, like a small flow).
 */
export function scopeVerdict(sentence: string): 'run' | 'lead' | 'skip' | 'end' {
  const st = runScope();
  if (!st.raw) return 'run';
  if (!st.started) {
    if (sentence !== st.scope.from) return st.scope.only ? 'skip' : 'lead';
    st.started = true;
  }
  if (!st.scope.only) return ranInScope(sentence);
  if (!st.left.length) return 'end';
  const k = st.left.indexOf(sentence);
  if (k < 0) return 'skip';
  st.left.splice(k, 1);
  return ranInScope(sentence);
}

/** Where a scoped run notes each step it played, so `test` can say when none did. */
const scopeRanFile = (cwd = process.cwd()) => join(cwd, '.playblocks', 'scope-ran.log');
function ranInScope(sentence: string): 'run' {
  try {
    mkdirSync(join(process.cwd(), '.playblocks'), { recursive: true });
    appendFileSync(scopeRanFile(), `${JSON.stringify(sentence)}\n`);
  } catch {}
  return 'run';
}

const workbenchRun = () => process.env.PLAYBLOCKS_RUN_KIND === 'workbench';
const pauseRequestFile = (cwd = process.cwd()) => join(cwd, '.playblocks', 'pause-request.json');
const trailFile = (cwd = process.cwd()) => join(cwd, '.playblocks', 'trail.json');

/** A pause or a stop asked from outside, between steps (no breakpoint needed). */
export function takeRequest(cwd = process.cwd()): 'pause' | 'stop' | undefined {
  if (!workbenchRun()) return undefined;
  const f = pauseRequestFile(cwd);
  if (!existsSync(f)) return undefined;
  let action: string | undefined;
  try {
    action = String((JSON.parse(readFileSync(f, 'utf8')) as { action?: string }).action ?? '');
  } catch {
    action = 'pause';
  }
  rmSync(f, { force: true });
  return action === 'stop' ? 'stop' : 'pause';
}

/** The execution trail: the step running now and the two before it, for the Workbench to draw. */
export function noteStep(sentence: string, ti: TestInfo | undefined, cwd = process.cwd()): void {
  if (!workbenchRun()) return;
  let trail: { sentence: string; test?: string; at: string }[] = [];
  try {
    trail = (JSON.parse(readFileSync(trailFile(cwd), 'utf8')) as { trail: typeof trail }).trail ?? [];
  } catch {}
  trail = [{ sentence, test: ti?.title, at: new Date().toISOString() }, ...trail].slice(0, 3);
  try {
    mkdirSync(join(cwd, '.playblocks'), { recursive: true });
    writeFileSync(trailFile(cwd), JSON.stringify(toldRecord({ running: true, file: ti?.file, trail })));
  } catch {}
}
