// Worker side: append events for the current test attempt. The reporter (main
// process) reads them at the end of the attempt. No IPC is needed: both sides compute the same file
// from the project output folder, test id, and retry.
import { createHash } from 'node:crypto';
import {
  appendFileSync,
  closeSync,
  existsSync,
  mkdirSync,
  openSync,
  readSync,
  rmSync,
  statSync,
} from 'node:fs';
import { join } from 'node:path';
import type { TestInfo } from '@playwright/test';
import {
  cameAs,
  currentTestInfo,
  onDefinitionUse,
  onSave,
  onSkip,
  onStepMeta,
  runningStep,
} from '../data/index.ts';
import { own } from '../own/index.ts';
import { keptShort, PbError } from '../registry/index.ts';
import {
  bareOf,
  MASK,
  maskDeep,
  maskValue,
  onBeginnings,
  onFill,
  onResolve,
  onSecret,
  onTemplateNote,
  withoutTyped,
} from '../template/index.ts';
import { shapeOf } from './entries.ts';
import { liveTargetNow, sendLive } from './live.ts';
import { toldRecord } from './masked.ts';
import {
  beginningsOf,
  hashSecret,
  lettersToldOf,
  RUN_KEY,
  toldOf,
  type ToldValues,
  wordsOf,
} from './told.ts';

export type ErrorScope = 'universal' | 'environmental' | 'entity';

type PbEvent =
  | { type: 'entity'; kind: string; id: string; attrs?: Record<string, unknown> }
  | { type: 'log'; msg: string; level?: 'info' | 'warn' | 'error' }
  | { type: 'error'; msg: string; scope: ErrorScope }
  | { type: 'plan'; sentence: string; plan: unknown }
  | { type: 'call'; name: string; request: unknown; response: unknown; ms: number }
  // `in` is the test's own folder in the output, whose attached files are masked there too.
  | ({ type: 'secrets'; held?: ToldValues; in?: string } & Partial<ToldValues> & ToldPart)
  | { type: string; [k: string]: unknown };

/** What a page made known of a secret in part, which is a secret in what is its own test's alone (`ShownParts`). */
interface ToldPart {
  part?: true;
  /** It is how this value begins, from so many letters on. */
  begun?: { of: string; least: number };
}

/** When something happened, and in which step. */
export interface When {
  at: number;
  /** The step's titles, outermost first; empty outside every step. */
  step: string;
  /** What the reporter finds the step by. */
  stepRef?: number;
}

/**
 * An event as stored: any fields, plus when and in which step. In a record the step is said as the
 * record's own list has it: its path, and its number (`st`).
 */
export type StampedEvent = { type: string; st?: number; [k: string]: any } & When;

const EVENTS_DIR = '.playblocks-events';

export function eventsFile(outputDir: string, testId: string, retry: number): string {
  return join(outputDir, EVENTS_DIR, `${testId}-${retry}.jsonl`);
}

/** Titles of the running steps, outermost first, joined with " > ". */
export const currentStepPath = (): string => runningStep()?.path ?? '';

let keepsDeep = (): boolean => false;
/** Who says whether the deep log is kept here whatever comes of the test (the setting timeline of the block in force). */
export function useKeepDeep(fn: () => boolean): void {
  keepsDeep = fn;
}

/** This moment, for an event written later. */
export function whenNow(): When {
  const step = runningStep();
  return { at: Date.now(), step: step?.path ?? '', ...(step ? { stepRef: step.ref } : {}) };
}

/**
 * Append one event to the current test attempt. Outside a test it is a no-op and returns false.
 * `when` gives the moment it belongs to, for an event written after it (a page kept in a step and
 * written at the attempt's end).
 */
export function recordEvent(event: PbEvent, when?: When): boolean {
  const ti = currentTestInfo();
  if (!ti) return false;
  own('write', () => append(ti, event, when));
  return true;
}

function append(ti: TestInfo, event: PbEvent, when = whenNow()): void {
  const file = eventsFile(ti.project.outputDir, ti.testId, ti.retry);
  mkdirSync(join(file, '..'), { recursive: true });
  // What a page does by itself while a secret is typed (its address moves) may tell how it begins.
  const e = event as Record<string, unknown>;
  const told = e.kind === 'noticed' ? { ...e, msg: withoutTyped(e.msg) } : e;
  const stamped = {
    // A hash that happens to hold a secret of a few digits is a hash all the same.
    ...(event.type === 'secrets' ? told : toldRecord(told)),
    type: event.type,
    ...(event.type === 'deep' && keepsDeep() ? { keep: true } : {}),
    ...when,
  };
  appendFileSync(file, JSON.stringify(stamped) + '\n');
  // A block's live reporting sends the same event, as it happens.
  const live = event.type === 'around' ? undefined : liveTargetNow();
  if (live)
    sendLive(
      {
        test: ti.title,
        file: ti.file,
        project: ti.project.name,
        retry: ti.retry,
        worker: ti.workerIndex,
        event: stamped,
      },
      live,
    );
}

/**
 * A test is over. With no reporter of PlayBlocks' in the run nobody reads what it recorded, nor takes out
 * of it what turned out to be a secret after it was written, so it goes with the test.
 */
export function dropUnread(ti: TestInfo): void {
  if (!process.env[RUN_KEY]) rmSync(eventsFile(ti.project.outputDir, ti.testId, ti.retry), { force: true });
}

/**
 * The events the running attempt recorded after a mark, and the mark for what comes next; with no mark,
 * the mark alone. Read back from its file, so nothing is kept in memory for it.
 */
export function eventsAfter(mark?: number): { events: Record<string, unknown>[]; mark: number } {
  const ti = currentTestInfo();
  const file = ti && eventsFile(ti.project.outputDir, ti.testId, ti.retry);
  const end = file && existsSync(file) ? statSync(file).size : 0;
  if (mark === undefined || mark >= end) return { events: [], mark: end };
  const part = Buffer.alloc(end - mark);
  const fd = openSync(file!, 'r');
  try {
    readSync(fd, part, 0, part.length, mark);
  } finally {
    closeSync(fd);
  }
  const lines = part.toString('utf8').split('\n').filter(Boolean);
  return { events: lines.map((l) => JSON.parse(l) as Record<string, unknown>), mark: end };
}

/** A value kept in a record: past 2,000 characters its beginning alone, cut between two words, and its full size. */
function cutValue(v: unknown, limit = 2000): unknown {
  const text = typeof v === 'string' ? v : JSON.stringify(v);
  if (text === undefined || text.length <= limit) return v;
  return { cut: true, size: text.length, head: keptShort(text, limit) };
}

// Every resolved reference and every save is kept with its step.
onResolve((e) => {
  recordEvent({
    type: 'resolve',
    ref: e.ref,
    layers: e.layers,
    value: e.secret ? MASK : cutValue(maskValue(e.value)),
    ...(e.inputs
      ? {
          inputs: e.inputs.map((x) => ({
            name: x.name,
            layer: x.layer,
            value: e.secret ? MASK : cutValue(maskValue(x.value), 300),
          })),
        }
      : {}),
    ...(e.order !== undefined ? { order: e.order } : {}),
    ...(e.depth ? { depth: e.depth } : {}),
    ...(e.missing ? { missing: true } : {}),
    ...(e.expression ? { expression: maskDeep(e.expression) } : {}),
  });
});
// The sentence or value before and after filling, with the order references resolved in.
onFill((e) => {
  recordEvent({
    type: 'fill',
    before: cutValue(e.before, 500),
    after: cutValue(e.after, 500),
    order: e.order,
    ...(e.unfilled ? { unfilled: e.unfilled } : {}),
  });
});
// Plain notes from templates: an unmask (where a masked value was revealed), an unresolved operand.
onTemplateNote((n) => {
  recordEvent({ type: 'note', kind: n.kind, message: n.message });
});
// Each use of a definition, and whether it handed back its last value or made a new one.
onDefinitionUse((e) => {
  recordEvent({ type: 'definition', name: e.name, cached: e.cached });
});
onStepMeta((m) => {
  recordEvent({ type: 'step', ...m });
});
onSave((e) => {
  // Beside the value, what it was read or found as and how it came: a number is a number, from "1,234.50".
  const as = cameAs(e.value) ?? e.read;
  recordEvent({
    type: 'save',
    key: e.key,
    to: e.map.kind,
    value: cutValue(maskValue(e.value instanceof RegExp ? e.value.source : e.value)),
    ...(as ? { as: as.type, original: cutValue(maskValue(as.original)) } : {}),
  });
});
// A value a name's filter rule skipped is not an error, but the log says why it never arrived.
onSkip((e) => {
  recordEvent({ type: 'skip', key: e.key, rule: e.rule, value: cutValue(maskValue(e.value)) });
});

// Secrets resolved in this worker are reported as hashes so the reporter can mask them.
onSecret((values, part) => onSecretValues(values, part));

/** Values as the history of runs and an analysis say them, which keep a message's shape without its numbers. */
const shapesOf = (values: string[]): string[] =>
  values.map(shapeOf).filter((as, i) => as !== values[i] && bareOf(as.replace(/<[a-z*]+>/g, '')).length >= 3);

/** Report values as secrets: each whole, and each of its words; `part`: a page showed a piece of one so. */
export function onSecretValues(values: string[], part = false): void {
  if (values.length)
    reportSecrets(
      {
        ...toldOf([...values, ...shapesOf(values)], values.flatMap(wordsOf)),
        beginnings: [...new Set(values.flatMap(beginningsOf))],
        letters: lettersToldOf(values),
      },
      part ? { part } : {},
    );
}

/**
 * Report what a page's secret fields hold, which nothing marked as a secret: the record's copy of the
 * runner's page of the failure leaves it out, the runner's own file is as it was.
 */
export function onHeldSecrets(values: string[]): void {
  if (values.length && process.env[RUN_KEY])
    recordEvent({ type: 'secrets', held: toldOf(values, values.flatMap(wordsOf)) });
}

/** Report the words a page cuts a masked value into: its change feed and the runner's page of the failure tell of each. */
export function onCutSecrets(words: string[]): void {
  if (words.length) reportSecrets({ hashes: words.map(hashSecret), sums: [] }, { part: true });
}

/** Texts that follow each other on a page or in a window, as it writes them, at a moment. */
export interface TextRow {
  t: number;
  texts: string[];
  /** The one of them that a style draws in other letters, by its place, and those letters. */
  drawn?: { at: number; as: string };
}

/**
 * Report what stood round what changed on a page or in a window. A value that only a later line, or a later
 * test, says is a secret may be cut between these texts, and nobody finds it in a part of it: the reporter looks
 * for it in the row. It is kept in the test's events alone, which no record shows and no live report is sent.
 */
export function onTextRows(rows: TextRow[]): void {
  if (rows.length && process.env[RUN_KEY]) recordEvent({ type: 'around', around: rows });
}

/** Tell the reporter of values; with no reporter of ours in the run, nobody asks. */
function reportSecrets(told: ToldValues, more: ToldPart = {}): void {
  if (process.env[RUN_KEY])
    recordEvent({ type: 'secrets', in: currentTestInfo()?.outputDir, ...told, ...more });
}

// A page repeats a secret: how it begins may stand in the runner's own files (its error page) too.
onBeginnings((value, least, beginnings) =>
  reportSecrets(toldOf(beginnings), { part: true, begun: { of: hashSecret(value), least } }),
);

/** Record a business entity (account number, case id, test user) used by this test. */
export function entity(
  kind: string,
  id: string | number,
  attrs?: Record<string, unknown>,
  use: 'read' | 'write' | 'mention' | 'created' | 'reused' | 'modified' | 'closed' = 'mention',
): void {
  if (!kind) throw new PbError('E_INPUT', 'entity kind is required');
  if (!['read', 'write', 'mention', 'created', 'reused', 'modified', 'closed'].includes(use))
    throw new PbError(
      'E_INPUT',
      'entity use must be read, write, mention, created, reused, modified or closed',
    );
  recordEvent({ type: 'entity', kind, id: String(id), attrs: maskValue(attrs), use });
}

/** Short stable hash used in record keys (step ids, sentence and definition hashes). */
export function shortHash(text: string): string {
  return createHash('sha256').update(text).digest('hex').slice(0, 12);
}

/** A step's stable key: its file, line, and sentence hash. */
export function stepId(file: string, line: number, title: string): string {
  return `${file}:${line}:${shortHash(title)}`;
}

/** Record an error with an explicit scope (it does not fail the test). */
export function recordError(error: unknown, scope: ErrorScope = 'universal'): void {
  const msg = error instanceof Error ? error.message : String(error);
  recordEvent({ type: 'error', msg, scope });
}
