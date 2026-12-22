// Worker side: append events for the current test attempt. The reporter (main
// process) reads them at the end of the attempt. No IPC is needed: both sides compute the same file
// from the project output folder, test id, and retry.
import { createHash, createHmac } from 'node:crypto';
import { appendFileSync, closeSync, existsSync, mkdirSync, openSync, readSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { test as base, type TestInfo } from '@playwright/test';
import { currentScope, onDefinitionUse, onSave, onSkip, onStepMeta } from '../data/index.ts';
import { own } from '../own/index.ts';
import { PbError } from '../registry/index.ts';
import {
  MASK,
  maskDeep,
  maskValue,
  onBeginnings,
  onFill,
  onResolve,
  onSecret,
  onTemplateNote,
  withoutTyped,
  WORD,
} from '../template/index.ts';
import { liveTargetNow, sendLive } from './live.ts';

export type ErrorScope = 'universal' | 'environmental' | 'entity';

type PbEvent =
  | { type: 'entity'; kind: string; id: string; attrs?: Record<string, unknown> }
  | { type: 'log'; msg: string; level?: 'info' | 'warn' | 'error' }
  | { type: 'error'; msg: string; scope: ErrorScope }
  | { type: 'plan'; sentence: string; plan: unknown }
  | { type: 'call'; name: string; request: unknown; response: unknown; ms: number }
  | { type: 'secrets'; hashes: string[]; begun?: { of: string; least: number }; held?: string[] }
  | { type: string; [k: string]: unknown };

/** An event as stored: any fields, plus time and step path. */
export type StampedEvent = { type: string; at: number; step: string; [k: string]: any };

const EVENTS_DIR = '.playblocks-events';

export function eventsFile(outputDir: string, testId: string, retry: number): string {
  return join(outputDir, EVENTS_DIR, `${testId}-${retry}.jsonl`);
}

/**
 * The run's own key for the hashes of secrets, made by the reporter and handed to its workers. It is
 * written nowhere, so a hash left in an events file tells nobody the value, however short.
 */
export const RUN_KEY = 'PLAYBLOCKS_RUN_KEY';

export function hashSecret(value: string): string {
  return createHmac('sha256', process.env[RUN_KEY] ?? '')
    .update(value)
    .digest('hex')
    .slice(0, 24);
}

function info(): TestInfo | undefined {
  try {
    return base.info();
  } catch {
    return undefined;
  }
}

/** Titles of the enclosing steps, outermost first, joined with " > ". */
export function currentStepPath(): string {
  const titles: string[] = [];
  for (let s: ReturnType<typeof currentScope> | undefined = currentScope(); s; s = s.parent) {
    // The master block holds every test; it is not a step of the test's own.
    const master = s.name === 'master block' && (s.parent?.kind === 'worker' || s.parent?.kind === 'run');
    if (s.kind === 'step' && !master) titles.unshift(s.name);
  }
  return titles.join(' > ');
}

/**
 * Append one event to the current test attempt. Outside a test it is a no-op and returns false.
 * `when` gives the moment it belongs to, for an event written after it (a page kept in a step and
 * written at the attempt's end): its time and the step it was in.
 */
export function recordEvent(event: PbEvent, when?: { at: number; step: string }): boolean {
  const ti = info();
  if (!ti) return false;
  own('write', () => append(ti, event, when));
  return true;
}

function append(ti: TestInfo, event: PbEvent, when?: { at: number; step: string }): void {
  const file = eventsFile(ti.project.outputDir, ti.testId, ti.retry);
  mkdirSync(join(file, '..'), { recursive: true });
  // What a page does by itself while a secret is typed (its address moves) may tell how it begins.
  const e = event as Record<string, unknown>;
  const told = e.kind === 'noticed' ? { ...e, msg: withoutTyped(e.msg) } : e;
  const stamped = {
    ...maskDeep(told),
    type: event.type,
    at: when?.at ?? Date.now(),
    step: when?.step ?? currentStepPath(),
  };
  appendFileSync(file, JSON.stringify(stamped) + '\n');
  // A block's live reporting sends the same event, as it happens.
  const live = liveTargetNow();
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
 * The events the running attempt recorded after a mark, and the mark for what comes next; with no mark,
 * the mark alone. Read back from its file, so nothing is kept in memory for it.
 */
export function eventsAfter(mark?: number): { events: Record<string, unknown>[]; mark: number } {
  const ti = info();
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

/** Values kept in records are cut at 2,000 characters, with their full size noted. */
function cutValue(v: unknown, limit = 2000): unknown {
  const text = typeof v === 'string' ? v : JSON.stringify(v);
  if (text === undefined || text.length <= limit) return v;
  return { cut: true, size: text.length, head: text.slice(0, limit) };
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
  recordEvent({ type: 'save', key: e.key, to: e.scope, value: cutValue(maskValue(e.value)) });
});
// A value a name's filter rule skipped is not an error, but the log says why it never arrived.
onSkip((e) => {
  recordEvent({ type: 'skip', key: e.key, rule: e.rule, value: cutValue(maskValue(e.value)) });
});

// Secrets resolved in this worker are reported as hashes so the reporter can mask them.
onSecret((value) => onSecretValue(value));

/** A value and each of its words of 3 or more characters, as it is and as JSON and YAML write it. */
const wordsOf = (value: string): string[] => [
  value,
  ...[value, JSON.stringify(value).slice(1, -1)].flatMap((v) => v.match(WORD) ?? []),
];

/**
 * Report a value as a secret (by hash): the whole value and each of its words. One that is more than
 * its words (`xK(9q;Z=2`) is found by no word of a text, so its length is told too (`#maskParts`).
 */
export function onSecretValue(value: string): void {
  const parts = value.length <= 100 && /\S/.test(value.replace(WORD, '')) ? value.length : undefined;
  reportSecrets(wordsOf(value), parts ? { parts } : {});
}

/**
 * Report what a page's secret fields hold (by hash), which nothing marked as a secret: the record's
 * copy of the runner's page of the failure leaves it out, the runner's own file is as it was.
 */
export function onHeldSecrets(values: string[]): void {
  if (values.length && process.env[RUN_KEY])
    recordEvent({ type: 'secrets', hashes: [], held: [...new Set(values.flatMap(wordsOf))].map(hashSecret) });
}

/** Report the words a page cuts a masked value into (by hash): the runner's page of the failure lists each. */
export function onCutSecrets(words: string[]): void {
  if (words.length) reportSecrets(words);
}

/** Tell the reporter of values by their hashes; with no reporter of ours in the run, nobody asks. */
function reportSecrets(
  values: string[],
  more: { begun?: { of: string; least: number }; parts?: number } = {},
): void {
  if (process.env[RUN_KEY])
    recordEvent({
      type: 'secrets',
      hashes: [...new Set(values)].map(hashSecret),
      ...more,
    });
}

// A page repeats a secret: how it begins may stand in the runner's own files (its error page) too.
onBeginnings((value, least, beginnings) =>
  reportSecrets(beginnings, { begun: { of: hashSecret(value), least } }),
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
