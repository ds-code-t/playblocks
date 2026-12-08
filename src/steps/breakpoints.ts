// Breakpoints (Dan, 2026-12-03, locked): a Workbench run stops before a marked step, with the page
// open, until the person chooses Continue, Step (the next step) or Stop. Breakpoints belong to
// Workbench runs only: they come in PLAYBLOCKS_BREAKPOINTS and are never written in a test file,
// so a normal run never pauses. While paused, .playblocks/paused.json says where; the Workbench
// writes .playblocks/resume.json with what to do.
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { data } from '../data/index.ts';
import { recordEvent } from '../records/index.ts';
import { valueMap } from './valuemap.ts';
import { join } from 'node:path';
import type { Page, TestInfo } from '@playwright/test';
import { PbError } from '../registry/index.ts';

/** A breakpoint: a step's sentence, in one test (or any test). */
export interface Breakpoint {
  sentence: string;
  test?: string;
}

export const pausedFile = (cwd = process.cwd()) => join(cwd, '.playblocks', 'paused.json');
export const resumeFile = (cwd = process.cwd()) => join(cwd, '.playblocks', 'resume.json');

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
 * and wait for the Workbench's answer. Stop ends the test.
 */
export async function maybePause(
  sentence: string,
  ti: TestInfo | undefined,
  page: Page | undefined,
  force = false,
): Promise<void> {
  const list = breakpoints();
  if (!force && !list.length && !stepping) return;
  const title = ti?.title;
  const hit = force || stepping || list.some((b) => b.sentence === sentence && (!b.test || b.test === title));
  if (!hit) return;
  stepping = false;
  const cwd = process.cwd();
  mkdirSync(join(cwd, '.playblocks'), { recursive: true });
  rmSync(resumeFile(cwd), { force: true });
  // Memory while paused (Dan, voice, 2026-12-04 16:40, locked): the value maps go with where the run
  // stopped, masked values masked, so the Workbench shows them as a tree.
  let values: unknown;
  try {
    values = valueMap();
  } catch {
    values = undefined;
  }
  writeFileSync(
    pausedFile(cwd),
    JSON.stringify({
      sentence,
      test: title,
      file: ti?.file,
      url: page?.url?.(),
      at: new Date().toISOString(),
      ...(values ? { values } : {}),
    }),
  );
  // A paused step waits as long as the person needs; the test's own timeout would end it first.
  ti?.setTimeout(0);
  let action = '';
  let edits: { key: string; value: unknown }[] = [];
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
  // The person's edits ride along in the resume file: saved into the current step's map before it
  // goes on, so they reach everything below like any other save, each logged as the person's own.
  for (const e of edits) {
    if (!e || typeof e.key !== 'string') continue;
    data.set(e.key, e.value);
    recordEvent({ type: 'personEdit', key: e.key, sentence });
  }
  rmSync(resumeFile(cwd), { force: true });
  rmSync(pausedFile(cwd), { force: true });
  if (action === 'step') stepping = true;
  if (action === 'stop')
    throw new PbError('E_STATE', `stopped at a breakpoint: ${sentence}`, {
      possibleCause: 'this may be because the run stops at a breakpoint by design',
    });
}
