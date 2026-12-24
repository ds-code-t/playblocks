// A custom step of the project's as its definition says it: `define('custom step', 'apply discount to
// (row: Row) in (colour: color)', { run })`. Its name is its words; what each slot takes is written there as
// a slot of a line writes it, and what a slot is for goes under `inputs`. Which are in force the grammar is
// told (`core.ts`); running one is `customrun.ts`.
import {
  type CustomStep,
  customSlots,
  customText,
  customStepWords,
  type SlotTakes,
} from '../backbone/index.ts';
import type { Inputs } from '../data/index.ts';
import { neverBoth } from '../element-types/index.ts';
import { readValue, sameLine } from '../lexicon/index.ts';
import type { Level } from '../registry/index.ts';
import { referenceRoots } from '../template/index.ts';
import { codeIn } from './definitioncode.ts';
import type { HeldDefinition } from './profilefiles.ts';

export const CUSTOM_STEP = 'custom step';

/** What a custom step says of itself beside its words. */
export interface CustomStepSays {
  about?: string;
  example?: string;
  /** What each slot is for, by its name. */
  inputs?: Record<string, { help?: string }>;
  /** The kind of value it gives back; without it, whatever its code returns. */
  gives?: string;
  /** How far it reaches into the app. */
  level?: Level;
}

/** How far a custom step reaches into the app where it does not say. */
export const USUAL_LEVEL: Level = 'isolated';

/** What is wrong with a custom step's definition, beside its parts; nothing when it is right. */
export function customStepProblem(name: string, parts: Record<string, unknown> | 'off'): string | undefined {
  const step = customStepWords(name);
  // One that is switched off may be named by its words with each slot empty.
  if (parts === 'off') return undefined;
  if ('problem' in step) return step.problem;
  const slots = customSlots(step).map((s) => s.name);
  for (const [slot, said] of Object.entries((parts.inputs ?? {}) as Record<string, unknown>)) {
    if (!slots.includes(slot))
      return `\`inputs\` tells of "${slot}", which is no slot of it${slots.length ? ` (its slots: ${slots.join(', ')})` : ''}`;
    const { help, ...more } = (said ?? {}) as Record<string, unknown>;
    const [odd] = Object.keys(more);
    if (odd === 'kind') return `the kind of its slot "${slot}" is written in its words, (${slot}: Row)`;
    if (odd) return `what \`inputs\` says of its slot "${slot}" has no "${odd}" (it takes help)`;
    if (typeof help !== 'string') return `what its slot "${slot}" is for is text: { help: '…' }`;
  }
  return undefined;
}

/** What a custom step takes, in the one table of inputs a flow and a template function have too. */
export function customInputs(name: string, says: CustomStepSays): Inputs {
  const step = customStepWords(name);
  if ('problem' in step) return {};
  return Object.fromEntries(
    customSlots(step).map(({ name: slot, kind }) => [slot, { kind, ...says.inputs?.[slot] }]),
  );
}

/** A line that writes a custom step: its words, with a reference in each slot. */
export function customLine(name: string): string {
  const step = customStepWords(name);
  if ('problem' in step) return '';
  return `'(${customText(step.pieces.map((p) => ('name' in p ? `({{${p.name}}})` : p.words)))})'`;
}

/** A comment in code, or a text in quotes, which holds none. */
const COMMENT = /("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|`(?:[^`\\]|\\.)*`)|\/\/[^\n]*|\/\*[\s\S]*?\*\//g;

/**
 * The names that a step's code reads of what it is given: in a reference (`{{row}}`), but for one that it saves
 * itself, and off its first argument (`inputs.row`). What it takes apart there (`({ row }) =>`) is asked of every
 * custom step (`definitioncheck.ts`).
 */
function namesRead(written: string): string[] {
  const code = written.replace(COMMENT, (_comment, quoted?: string) => quoted ?? ' ');
  const saves = new Set([...code.matchAll(/\bas\s+\\?["'](\w+)\\?["']/g)].map((m) => m[1]));
  const inputs = /^(?:async\s+)?(?:function\b\s*)?\w*\s*\(?\s*([A-Za-z_]\w*)\s*(?:[:,)]|=>)/.exec(code)?.[1];
  const off = [
    `(?<![\\w$.])${inputs}(?:\\??\\.|\\s*\\[\\s*["'])(\\w+)`,
    `\\{([^{}]*)\\}\\s*=\\s*${inputs}\\b`,
  ]
    .flatMap((read) => (inputs ? [...code.matchAll(new RegExp(read, 'g'))] : []))
    .flatMap((m) => m[1]!.match(/\w+/g) ?? []);
  return [...referenceRoots(code).filter((name) => !saves.has(name)), ...off];
}

/** A slot of a custom step that its code reads by its name and that it would not have under other words. */
export function slotLost(from: string, to: string, parts: Record<string, unknown>): string | undefined {
  const [had, has] = [from, to].map((name) => Object.keys(customInputs(name, {})));
  const reads = new Set(codeIn(parts.run).flatMap(({ code }) => namesRead(code)));
  return had!.find((slot) => !has!.includes(slot) && reads.has(slot));
}

/** The custom steps among definitions in force, by their key. */
export function customStepsIn(
  held: readonly HeldDefinition[],
): Map<string, CustomStep & { held: HeldDefinition }> {
  const out = new Map<string, CustomStep & { held: HeldDefinition }>();
  for (const h of held) {
    const step = h.kind === CUSTOM_STEP && h.parts ? customStepWords(h.key) : undefined;
    if (step && 'key' in step) out.set(step.key, { ...step, held: h });
  }
  return out;
}

/**
 * Whether what a line names may be of the kinds a slot takes, as far as the line tells: a thing by its
 * type, a value by its value type or as it is written. What a thing holds may be any value.
 */
export function mayBe(
  said: { thing: string } | { type: string } | { written: string } | { number: string },
  { things, values, listed, by }: SlotTakes,
): boolean {
  const aValue = values.length > 0 || listed.length > 0;
  if ('thing' in said) return aValue || things.some((t) => t === said.thing || !neverBoth(t, said.thing));
  if (values.includes('data')) return true;
  if ('type' in said)
    // A text may be read as another type when the step runs.
    return (
      aValue && (said.type === 'text' || listed.length > 0 || values.some((v) => sameLine(v, said.type)))
    );
  // A bare number is no text: one that is meant as its digits stands in quotes. For a tag it is a number alone.
  if ('number' in said)
    return (
      listed.includes(said.number) ||
      (by ?? [{ kind: '', types: values }]).some(({ kind, types }) =>
        kind.startsWith('@')
          ? types.some((v) => sameLine(v, 'number'))
          : types.some((v) => v !== 'text' && mayRead(said.number, v)),
      )
    );
  return listed.includes(said.written) || values.some((v) => mayRead(said.written, v));
}

/** Whether a written value reads as a value type; one whose code only a run has may. */
function mayRead(written: string, type: string): boolean {
  try {
    const r = readValue(written, type);
    return r.ok || !!r.could;
  } catch {
    return true;
  }
}
