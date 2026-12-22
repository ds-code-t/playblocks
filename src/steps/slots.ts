// What a phrase's slots hold, and where its values are kept: a value as written is filled when the
// phrase runs, and one it saves goes by the saving rules to the scope its line names. One way for a
// test's page, a desktop app in it and a live session (an agent's `step`, the Workbench's Try a step).
import { data, type Scope, saveToRun, saveValue, writeMatches } from '../data/index.ts';
import { currentStepPath, flagStep, recordEvent, unfilledDetail, unresolvedMode } from '../records/index.ts';
import { type Engine, quotedIn, wordSlots, wordsFor } from '../backbone/index.ts';
import { editDistance, PbError } from '../registry/index.ts';
import { cameSaid, convert, notFilled, type ReadAs, textOf } from '../lexicon/index.ts';
import { currentSettings } from '../settings/index.ts';
import {
  fillWildcards,
  forUse,
  hasReference,
  hasValue,
  isReference,
  lazyValue,
  onlyReference,
  reference,
  resolve,
  rootNames,
  runQuery,
  takeHoles,
  truthy,
} from '../template/index.ts';
import { stepEngine } from './core.ts';
import type { DoKit } from './doers.ts';
import { type Plan, parseSentence, type StepAction } from './grammar.ts';
import { textReadAs, valueReadAs } from './readas.ts';

/** A value that is one bare reference as the data side's lazy value (undefined when it is not one form). */
function oneLazy(src: string): ReturnType<typeof lazyValue> | undefined {
  try {
    const l = lazyValue(src);
    return l.form === 'bare' ? l : undefined;
  } catch {
    return undefined;
  }
}

/** A slot filled, as text; undefined when it is one template and that found nothing. */
function filledText(src: string): string | undefined {
  // An action uses the value: tagged literals come off. A value that is one
  // reference is the data side's lazy value, resolved here where the phrase uses it.
  const one = isReference(src);
  const lazy = one ? oneLazy(src.trim()) : undefined;
  const got = lazy?.get();
  const r = forUse(got ? (got.missing ? undefined : got.value) : resolve(src));
  if (r === null || r === undefined) return one ? undefined : '';
  return textOf(r);
}

/** The refusal of a slot whose one template found nothing. */
const foundNothing = (src: string): PbError =>
  new PbError('E_TEMPLATE', `the step needs a value, and ${src.trim()} found nothing`, {
    possibleCause:
      reference.readHead(onlyReference(src.trim()) ?? '').layers?.join() === 'run'
        ? "this may be because the test that saves it ran in another worker, and workers run in no fixed order (a step with reuse: 'run' is shared)"
        : 'this may be because nothing saved that value before this step, and it has no default ({{$default(x, "...")}})',
  });

/**
 * A slot's value when the step runs: templates resolve. A value
 * that is one template finding nothing is an error here, because the step needs a value (a blank
 * template next to other text leaves a blank, and never changes how the sentence was read).
 */
export const text = (v?: string): string => {
  const filled = filledText(v ?? '');
  if (filled === undefined) throw foundNothing(v!);
  return filled;
};

/** A slot of the runner's own phrases (the network, the Clock, the Browser): what it holds, as the phrase uses it. */
export const written = (a: StepAction, v = a.value ?? ''): unknown => forUse(valueReadAs(a, v, resolve(v)));
/** The same as text. */
export const writtenText = (a: StepAction, v = a.value ?? ''): string =>
  textReadAs(a, v, { text: () => text(v), value: () => resolve(v) });

/** Templates sent as written are a flag on the step, so a later failure names it. */
const flagUnfilled = (how: string, unfilled: string[]): void => {
  flagStep('unfilled', unfilledDetail(how, unfilled, currentStepPath() || undefined));
};

/**
 * A value that leaves PlayBlocks (typed, selected, navigated to): templates still unfilled in it
 * are a warning and a flag on the step by default, and a later failure names the step; the block's
 * `unresolved` setting makes them an error (`error`) or sends them as written with no flag (`off`).
 * Only templates from the step's own parse count, never braces that came inside a value. A template
 * that cannot be read, or that says itself that it fails, stops the step at every setting: the data
 * is not at fault, the line is.
 */
const textOut = (v?: string, how = 'used', tell = flagUnfilled): string => {
  const mode = unresolvedMode(currentSettings().unresolved);
  const filled = filledText(v ?? '');
  if (filled === undefined && mode === 'error') throw foundNothing(v!);
  // One reference finding nothing: under warn and off it is used as written.
  const out = filled ?? v!.trim();
  const holes = filled === undefined ? [out] : [];
  const unfilled = [...new Set([...holes, ...takeHoles()])];
  if (!unfilled.length) return out;
  if (mode === 'error')
    throw new PbError(
      'E_TEMPLATE',
      `${unfilled.join(', ')} ${unfilled.length > 1 ? 'are' : 'is'} not filled`,
      {
        possibleCause:
          'nothing may have saved these values before this step, and they have no default ({{$default(x, "...")}}); a block that means to send them as written sets unresolved: off',
      },
    );
  if (mode === 'warn') tell(how, unfilled);
  return out;
};

/** What a value that does not say so itself was read as, and what it came as. */
type Came = Pick<ReadAs, 'type' | 'original'>;

/** Save by the saving rules: to the run store, or to a scope; with the sentence's marks. */
export function saveIt(caller: Scope, a: StepAction, v: unknown, read?: Came): void {
  const h = a.saveHow ?? {};
  const mark =
    h.single ||
    h.constant ||
    h.rules?.length ||
    h.ignore?.length ||
    h.keep !== undefined ||
    h.secret ||
    h.linked
      ? {
          single: h.single,
          constant: h.constant,
          linked: h.linked,
          rules: h.rules,
          ignore: h.ignore,
          keep: h.keep,
          whenFull: h.whenFull,
          secret: h.secret,
        }
      : undefined;
  const opts = {
    oneEntry: h.oneEntry,
    ...(h.as ? { as: h.as } : {}),
    how:
      h.mode === 'insert' ? ('insert' as const) : h.mode === 'overwrite' ? ('overwrite' as const) : undefined,
    mark,
    ...(read ? { read } : {}),
  };
  if ((a.saveTo ?? 'step') === 'run') saveToRun(a.saveAs!, v, opts);
  else saveValue(saveScope(caller, a.saveTo), a.saveAs!, v, opts);
}

/** set "users[role='admin'].status" to "x": write into every match (all or nothing). */
function writeInto(caller: Scope, a: StepAction, v: unknown, read?: Came): void {
  const path = a.saveAs!;
  const dot = lastTopDot(path);
  if (dot < 0) {
    saveIt(caller, { ...a, saveHow: { mode: 'overwrite' } }, v, read);
    return;
  }
  const scope = saveScope(caller, a.saveTo);
  writeMatches(scope, path.slice(0, dot), path.slice(dot + 1).replace(/^`|`$/g, ''), v, runQuery, (q) =>
    rootNames(q).map((r) => r.name),
  );
}

function lastTopDot(p: string): number {
  let depth = 0;
  let quote = '';
  let last = -1;
  for (let i = 0; i < p.length; i++) {
    const c = p[i];
    if (quote) {
      if (c === '\\') i++;
      else if (c === quote) quote = '';
    } else if (c === '"' || c === "'" || c === '`') quote = c;
    else if (c === '[' || c === '(') depth++;
    else if (c === ']' || c === ')') depth--;
    else if (c === '.' && depth === 0) last = i;
  }
  return last;
}

/** The scope a save goes to. */
function saveScope(c: Scope, to: StepAction['saveTo']): Scope {
  switch (to ?? 'step') {
    case 'step':
      return c;
    case 'parent':
      return c.kind === 'step' && c.parent ? c.parent : c;
    case 'test':
      return c.find('test') ?? c;
    case 'run':
      // Saves to the run go to the run store (saveIt); this is only reached for marks.
      return c.find('worker') ?? c.find('test') ?? c;
  }
}

/**
 * What fills a slot that takes a word (`'~verb: {{x}}'`, `'click/double-click: {{x}}'`): one of its
 * words, nothing where it may vanish, or undefined where what fills it is a thing or a value.
 */
function wordFor({ slot, takes }: ReturnType<typeof wordSlots>[number], engine: Engine): string | undefined {
  const { value, missing } = lazyValue(`{{${slot.ref}}}`).get();
  if (missing || value === null || value === '') {
    if (takes.none) return '';
    throw notFilled(slot, slot.ref);
  }
  const said = typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : undefined;
  const words = [...takes.listed, ...wordsFor(engine.compiled.forms, takes)];
  if (said !== undefined && words.includes(said)) return said;
  if (takes.things.length || takes.values.length) return undefined;
  const near = said && words.find((w) => editDistance(w.toLowerCase(), said.toLowerCase(), 2) <= 1);
  const [kind] = takes.words;
  throw new PbError(
    'E_INPUT',
    `${slot.written} takes ${takes.listed.length ? `one of ${takes.listed.join(', ')}${kind ? `, or one ${kind}` : ''}` : `one word (${[...new Set(takes.words)].join(', ')})`}, and {{${slot.ref}}} holds ${cameSaid(value)}`,
    {
      possibleCause: near
        ? `this may be a misspelling of "${near}"`
        : 'this may be because a slot for a word never brings in more than one; a bare {{x}} puts in any words',
    },
  );
}

/** A line with each slot that takes a word filled: its word stands in its place, and nothing where it vanishes. */
function wordsFilled(sentence: string): string {
  const engine = stepEngine();
  let out = '';
  let from = 0;
  for (const x of wordSlots(engine, sentence)) {
    const word = wordFor(x, engine);
    if (word === undefined) continue;
    out += sentence.slice(from, x.at) + word;
    from = x.end;
    // Filled with nothing: the space beside it goes with it.
    if (!word && /(^|\s)$/.test(out)) while (sentence[from] === ' ') from++;
  }
  if (!from) return sentence;
  out += sentence.slice(from);
  recordEvent({ type: 'deep', kind: 'fill', msg: `${sentence} -> ${out}` });
  return out;
}

/**
 * Read a step: the slots that take a word are filled first, since a word decides how the line reads.
 * The line is read as it then stands, where a bare {{x}} stands as a value; when that does not read,
 * the bare forms are filled in (the data side's fillWildcards) and the step is read from the filled
 * text, so a bare {{x}} can stand for a word (`click {{which}} Button`, `is {{not}} checked`). Filled
 * when the step runs, never at a save check.
 */
export function readStep(line: string): Plan {
  const sentence = wordsFilled(line);
  try {
    return parseSentence(sentence);
  } catch (e) {
    if (!hasReference(sentence)) throw e;
    const f = fillWildcards(sentence, {}, quotedIn(sentence));
    if (!f.filled.length || f.text === sentence) throw e;
    recordEvent({ type: 'deep', kind: 'fill', msg: `${sentence} -> ${f.text}` });
    // When the filled text does not read either, the step's own reading error is the one to show.
    try {
      return parseSentence(f.text);
    } catch {
      throw e;
    }
  }
}

/** What a condition on a value alone asks (`if "{{done}}"`, `… has a value`, `… is resolved`), by its word. */
export function truthOf(a: StepAction): boolean {
  const v = resolve(a.value ?? '');
  const unfilled = takeHoles();
  switch (a.truth ?? 'true') {
    case 'resolved':
      return !unfilled.length;
    case 'false':
      return !truthy(v);
    case 'value':
      return hasValue(v);
    case 'novalue':
      return !hasValue(v);
    default:
      return truthy(v);
  }
}

/** A number of times: a number, {{n}}, or the name of a saved one. */
export function timesOf(t: string): number {
  const s = t.trim();
  const n = /^\d+$/.test(s) ? Number(s) : resolve(hasReference(s) ? s : `{{${s}}}`);
  const times = convert(n, 'integer') as number;
  if (times < 0)
    throw new PbError('E_INPUT', `nothing is done ${times} times: a number of times is 0 or more`);
  return times;
}

/** How the phrases of a line read their slots and keep their values, for the scope that runs the line. */
type SlotKit = Pick<DoKit, 'text' | 'value' | 'unfilled' | 'keep' | 'forget'>;

/** The slots of a line's phrases; `tell` hears of the templates that leave as written. */
export function slotKit(
  caller: Scope,
  tell: (how: string, unfilled: string[]) => void = flagUnfilled,
): SlotKit {
  return {
    text: (v, how) => (how ? textOut(v, how, tell) : text(v)),
    value: (v) => resolve(v),
    unfilled(v) {
      resolve(v);
      return [...new Set(takeHoles())];
    },
    keep(a, v, read) {
      // Text saved with templates still unfilled keeps them, to fill when it is read later.
      const holes = takeHoles();
      if (a.saveHow?.mode === 'set') return writeInto(caller, a, v, read);
      saveIt(caller, a, v, read);
      if (a.saveAs && typeof v === 'string') data.scope.owner(a.saveAs)?.markHoles(a.saveAs, holes);
    },
    forget: (name) => data.forget(name),
  };
}
