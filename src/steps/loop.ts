// The core: the one loop over a plan's actions, for both adapters. It owns the plan's structure
// (conditions and what they cover, groups and their context, the failure slot, `or`, a context
// over each of a set, loops, `return`, phrases joined by `->`, a phrase repeated a number of
// times) and hands every phrase to its side: the page's (`run.ts`, a test's `pb()` and
// `runSentence`) or the driver's (`ondriver.ts`, desktops, remote machines and the Workbench's
// `step`). A side gives mechanics and its own way of doing a phrase; it never runs a structure.
import {
  data,
  EndSignal,
  inPhrases,
  lookUp,
  parsePath,
  phraseBegins,
  tellRun,
  useRow,
  ValueMap,
} from '../data/index.ts';
import { recordEvent } from '../records/index.ts';
import { PbError, valueShort } from '../registry/index.ts';
import { inLine, type Phrases } from '../driver/index.ts';
import type { Description } from '../element-types/index.ts';
import { type Operand, rangeOf, saysOne, standsFor, type Value } from '../lexicon/index.ts';
import { currentSettings, type TriggerItem } from '../settings/index.ts';
import {
  forUse,
  isExpression,
  isReference,
  keepsSaved,
  onlyReference,
  reference,
  resolve,
  truthy,
} from '../template/index.ts';
import { noDialog } from './answers.ts';
import { givesInput, goesOn, isCheck, listOf, said, type StepAction } from './grammar.ts';
import { onlyPlaces } from './itvalue.ts';
import type { IfItFails } from './modes.ts';
import { onEachHeld } from './inownwords.ts';
import { namedTarget } from './named.ts';
import { Loop } from './passes.ts';
import { timesOf } from './slots.ts';
import { noneWillDo } from './tally.ts';
import { TriggerStop } from './triggerstop.ts';
import { workedHere } from './turns.ts';

/**
 * What a pass saves for its steps: the item as {{$current}}, its place as {{$loop}} (from 1), and, where
 * `named` says so, a map's properties by their names. `loop`: the loop whose pass it is.
 */
export function startPass(item: unknown, pass: number, named: boolean, loop?: Loop): void {
  data.scope.set('$current', item);
  if (loop) loop.pass(pass);
  else data.scope.set('$loop', pass);
  // A kept date or element is one value, whose parts are read by its own name.
  const row = named ? standsFor(item) : undefined;
  if (row && typeof row === 'object' && !Array.isArray(row)) useRow(row as Record<string, unknown>);
}

const toList = (v: unknown): unknown[] => (v === null || v === undefined ? [] : Array.isArray(v) ? v : [v]);

/** A text, a number or a yes or no that a path leads to is one value and nothing to go through; what a name was saved as is one pass for each. */
function refuseOne(ref: string, v: unknown): void {
  if (v === null || v === undefined || typeof v === 'object') return;
  const [head, ...rest] = ref.split(/[.[]/);
  // A filter may leave one of a list, which it gives by itself.
  if (!rest.length || !/^[\w$ .-]+(?:\[-?\d+\][\w$ .-]*)*$/.test(ref) || !data.has(ref)) return;
  if (lookUp(head!.trim())?.value instanceof ValueMap) return;
  throw new PbError(
    'E_INPUT',
    `for {{${ref}}}: it holds one value (${valueShort(forUse(v))}), and a loop goes through things or a list`,
    {
      possibleCause: 'this may be because the list itself is meant, one name before it',
    },
  );
}

/** The members of a stored list a loop names: a {{reference}}, or the key or path of saved data; undefined for anything else. */
export function storedItems(what: string): unknown[] | undefined {
  const ref = onlyReference(what);
  if (ref !== undefined) {
    const v = resolve(what);
    refuseOne(ref, v);
    return toList(v);
  }
  // A key or a path of saved data: a name with no quotes or spaces.
  if (!/^[A-Za-z_$][\w$.-]*(?:\[[^\]]*\])*(?:\.[\w$-]+)*$/.test(what)) return undefined;
  const v = resolve(`{{${what}}}`);
  return v === null || v === undefined ? undefined : toList(v);
}

/** A reference that is names alone, as a path (`rows`, `` `my-rows` ``, `run: page.rows`): its place, and all that was saved there. */
function namesAlone(ref: string): string | undefined {
  const { layers, source, bad, rest } = reference.readHead(ref);
  if ((source && !keepsSaved(source)) || bad || isExpression(rest) || /^\$/.test(rest)) return undefined;
  const from = layers?.join(',') ?? source;
  try {
    const names = parsePath(rest);
    if (!names.every((n) => typeof n === 'string')) return undefined;
    return `{{${from ? `${from}:` : ''}$all(${names.map((n) => `\`${n}\``).join('.')})}}`;
  } catch {
    return undefined;
  }
}

/**
 * Everything saved under the name a loop goes over, oldest first, where a line saved it more than once
 * (`save every Row as "rows"`): each is one pass. Undefined for any other reference, and for a name whose
 * last value is a list, which is what the loop goes through.
 */
export function savedEach(ref: string): unknown[] | undefined {
  const each = namesAlone(ref);
  if (each === undefined) return undefined;
  const last = resolve(`{{${ref}}}`);
  if (last === null || last === undefined || Array.isArray(last)) return undefined;
  const all = resolve(each);
  return Array.isArray(all) && all.length > 1 ? all : undefined;
}

/** The same of a reference the evaluator reads, each by a reference of its own. */
export const eachSaved = (v: Value): Value[] | undefined =>
  v.quote !== 'template' || v.filled
    ? undefined
    : savedEach(v.text)?.map((value, k) => ({
        kind: 'value',
        quote: 'template',
        text: `${v.text}[${k}]`,
        filled: { value },
      }));

/**
 * How many are saved under a name (`{{rows}}'s count`): each of what a loop over it goes through. Undefined
 * where it holds nothing, or a list or keys and values, which are counted as they are.
 */
export function savedCount(ref: string): number | undefined {
  const all = savedEach(ref);
  if (all) return all.length;
  const v = namesAlone(ref) === undefined ? undefined : resolve(`{{${ref}}}`);
  if (v === null || v === undefined) return undefined;
  // A kept thing or date is one value, which it is where a text is wanted.
  return typeof v === 'object' && standsFor(v) === v ? undefined : 1;
}

/** The first so many of what a loop goes through, where it says how many: with fewer there it fails, as a count of things does. */
export function firstOf<T>(items: T[], first: number | undefined, what: string): T[] {
  if (first === undefined || items.length === first) return items;
  if (items.length > first) return items.slice(0, first);
  throw new PbError('E_NOT_FOUND', `for ${first} of ${what}: ${items.length} found, and it needs ${first}`, {
    possibleCause: `this may be because fewer were saved than the step names; "for any of ${what}" takes whatever is there`,
  });
}

/** Whether an item of a list is gone through: a row marked `$skip` is switched off. */
export const switchedOn = (item: unknown): boolean =>
  !(item && typeof item === 'object' && (item as { $skip?: unknown }).$skip);

/** What a context over several is in, as it stands after its how-many word (`in every "A" Group`: `"A" Group`). */
export const placeWords = (written: string): string => written.replace(/^in (?:every |all of )?/, '');

/** A loop or a context said with `any`, which allows none: `for any Row`, `in any of the Rows`, `for any of them`. */
function withAny(written: string, what: string): string {
  const [, word, of] = /^(for|in) (?:every |all of )?(.*)$/s.exec(written) ?? ['', 'for', what];
  return `${word} any ${isReference(of!) || /^(?:the|them|it)\b|^\(/.test(of!) ? 'of ' : ''}${of}`;
}

/**
 * A loop, or a context over several, with nothing to go through (`what`, as the line says it: `written`), also
 * where each of those `found` was gone by its turn: it fails, or runs nothing where the setting lets it
 * (`emptyEvery`).
 */
export function noneForEvery(what: string, written = `for every ${what}`, found = 0): void {
  if (noneWillDo(written)) return;
  const none = found ? `each of the ${found} found was gone by its turn` : 'there is nothing to repeat for';
  throw new PbError('E_NOT_FOUND', `${written}: ${none}`, {
    possibleCause: `this may be because it is to be at least one; "${withAny(written, what)}" is the form that allows none`,
  });
}

/** What a context over several needs: one at least, as many as its how-many word says, or whatever is there. */
export const needOf = (many: Description | Operand): 'every' | 'count' | 'any' =>
  !('kind' in many) || many.kind !== 'thing'
    ? 'every'
    : many.count || rangeOf(many)
      ? 'count'
      : many.quant === 'any'
        ? 'any'
        : 'every';

/**
 * A line that was done in none of the places its context (`written`) names, of so many `found`: it fails, but
 * where there may be none, and none was there.
 */
export function doneInNone(many: Description | Operand, written: string, found: number): void {
  const need = needOf(many);
  if (need === 'every' || (need === 'count' && found)) noneForEvery(placeWords(written), written, found);
}

/** What a failure slot gives: whether what it guards worked, its value, and what went wrong. */
export interface Kept {
  ok: boolean;
  value?: unknown;
  error?: { message: string; code?: string; soft?: boolean };
  status?: 'passed' | 'soft-failed' | 'failed';
}

/**
 * How what a mode word covers went, kept under its name as a named block's record is: the name gives
 * true or false, and the rest is read off it (`{{login.$error.message}}`).
 */
export const keepWent = (name: string, g: Kept): void =>
  tellRun(name, {
    $RETURN: g.ok,
    $status: g.status,
    $passed: g.status === 'passed',
    $error: g.error,
  });

/** What the loop needs of where it runs. `C` is the side's own place: what a phrase runs in. */
export interface LoopSide<C> {
  /** Run one phrase, the side's way; its value is `it` for the phrase after it. */
  phrase(a: StepAction, c: C): Promise<unknown>;
  /** A claim's quick look (a condition's, a loop's): false when it does not hold; a broken one throws. */
  check(claim: StepAction, c: C): Promise<boolean>;
  /** A value's truth (`if "{{done}}"`), with what `it` is there read for it. */
  truth(a: StepAction, c: C): Promise<boolean>;
  /** `if <step>`: the step run for real, or only tried (`if able to`, a quick look). */
  attempt(a: StepAction, c: C, quick: boolean): Promise<unknown>;
  /** A failure kept softly (`if verified`): recorded, and the steps go on. */
  soft(err: Error): void;
  /** Run what the line itself answers for when it fails (`or`, `if able to`): a failure in it is thrown, whatever stands around the line. */
  throwing?<T>(fn: () => Promise<T>): Promise<T>;
  /**
   * Work out what given lines named among what a phrase or a condition reads, before anything reads it;
   * `look`: for a condition, with the time it has. The phrase as it is done then, and where.
   */
  given?(a: StepAction, c: C, look: boolean): Promise<{ a: StepAction; c: C }>;
  /** Before a condition is read (the level it needs). */
  reading?(a: StepAction, c: C): void;
  /** A condition was decided: the run log says so. */
  decided(a: StepAction, holds: boolean, ms: number, c: C): void;
  /** A phrase passed over by a condition that did not hold. */
  passedOver?(a: StepAction, c: C): void;
  /** For a line that starts with `else`: whether a branch of the `if` before it was taken. */
  taken?(c: C): boolean;
  /** The conditions of a list are over: whether a branch was taken, for an `else` on a line after. */
  branched?(taken: boolean, c: C): void;
  /** A group's own place: its context ends with it. */
  enter(c: C): C;
  /** What a group changed beyond its own context (a tab switched to, an app) carries back out. */
  leave(c: C, inner: C): void;
  /** What a mode word gives the phrase after it (`try …`: whether it worked). */
  gave(ok: boolean, c: C): void;
  /** How the steps of a mode word went, kept under its name (`try as "login": …`). */
  went(name: string, g: Kept, c: C): void;
  /** Run a phrase with a failure slot (`ensure`, `verify`, `try`). */
  guard(how: IfItFails, fn: () => Promise<unknown>): Promise<Kept>;
  /**
   * A context that is no part of the page the line looks at (another Browser, a Tab): what runs the rest
   * of the line there and then comes back. Undefined for any other phrase, and where a run has none.
   */
  elsewhere?(a: StepAction, c: C): ((rest: (there: C) => Promise<unknown>) => Promise<unknown>) | undefined;
  /**
   * A context or a loop that names an element kept in another browser, tab or app (`in {{order}}, …`): what
   * runs the line from this phrase on there, and then comes back. Undefined where the element is here, and
   * for one that names none.
   */
  whereKept?(a: StepAction, c: C): ((line: (there: C) => Promise<unknown>) => Promise<unknown>) | undefined;
  /** The rest of the line once in each element a context `a` names (`in every Row, …`), described or as the evaluator reads it. */
  eachContext(
    a: StepAction,
    many: Description | Operand,
    c: C,
    rest: (c: C) => Promise<unknown>,
  ): Promise<void>;
  /**
   * A `repeat` over each item a thing or a value names, whose passes `loop` counts; the body is the rest of the
   * line, and the steps nested under it.
   */
  repeatEach(a: StepAction, c: C, loop: Loop, body: (c: C) => Promise<unknown>): Promise<void>;
  /** Do the step of a whenever line that stopped a loop; none where no whenever line is in force. */
  stopped?(row: TriggerItem, c: C): Promise<unknown>;
  /** The place of one pass of a loop of times: what the pass scopes ends with it. */
  inPass(c: C): C;
  /** Run the steps nested under the line's colon, in the place the line has led to by its last phrase. */
  under?(c: C, last: StepAction | undefined, value: unknown): Promise<void>;
  /** Before a phrase, make the answers ready that the next phrases give to the Dialogs it opens; undefined where none is. */
  ahead?(a: StepAction, next: readonly StepAction[], c: C): Promise<Readied | undefined>;
  /**
   * Do a phrase once more than the one that is answered: a Dialog it opens is dismissed, where the browser does
   * not do that by itself, or another line has an answer ready.
   */
  unanswered?<T>(a: StepAction, fn: () => Promise<T>, c: C): Promise<T>;
  /** Phrases joined by `->`: one gesture, nothing between them. `run` does them, by the side of what is in one. */
  gesture?(group: StepAction[], c: C, run: (inside: LoopSide<C>, c: C) => Promise<unknown>): Promise<unknown>;
  /** After a phrase, before the next (a name kept, focus dropped, a pause). */
  after?(a: StepAction, next: StepAction | undefined, c: C): Promise<void>;
  /** Stop before the next phrase when a trigger said so (never mid-phrase). */
  stop?(): void;
}

/** The answers made ready for the Dialogs a phrase opens, before it opens them: one for each of the phrases after it. */
interface Readied {
  /** Whether a Dialog came in the step's time and has the answer of one of them, by its place. */
  given(k: number): Promise<boolean>;
  /** The phrases that give them see to that themselves: each is one of its own in what a session tells. */
  told?: true;
  /** Take those back that no Dialog has, so none that opens later is answered by them; it says how many were given. */
  back(): number;
  /** Make them all ready once more. */
  again(): void;
}

/** The phrases after a plan's last that answer the Dialogs it opens, one after the other, and how that went. */
interface Follows {
  phrases: readonly StepAction[];
  /** The Dialogs of so many of them came and were answered: they are done. */
  done: number;
  /** None came for the next in the time it has: it says so at once. */
  none?: boolean;
}

/** The phrases from a place on that answer Dialogs, up to the first that does something else. */
function answering(actions: readonly StepAction[], from: number): Follows | undefined {
  let end = from;
  while (actions[end]?.dialog) end++;
  return end > from ? { phrases: actions.slice(from, end), done: 0 } : undefined;
}

/**
 * How long a line keeps the mouse and the keyboard for a Dialog that is to come of its input (ms), so that one
 * that comes late is not taken for another line's. Then it may be another line that brings it.
 */
const DIALOG_IN = 1000;

/** Wait for a Dialog that what stands before opens: past `DIALOG_IN` the others have their turn. */
async function forDialog<T>(line: Phrases, fn: () => Promise<T>): Promise<T> {
  const late = setTimeout(() => line.letsGo(), DIALOG_IN);
  try {
    return await fn();
  } finally {
    clearTimeout(late);
  }
}

/**
 * Whether the phrase at a place in a line goes on from the one before it. An answer to a Dialog goes on from the
 * input that opens it.
 */
function staysWith(actions: readonly StepAction[], at: number): boolean {
  const a = actions[at];
  if (!a?.dialog) return !!a && goesOn(a);
  const opens = actions.slice(0, at).findLast((x) => !x.dialog);
  return !!opens && givesInput(opens);
}

/** Run a phrase with the answers made ready that those after it give to its Dialogs, and keep how that went. */
async function withAnswer<C>(
  a: StepAction,
  after: Follows,
  side: LoopSide<C>,
  c: C,
  line: Phrases,
  run: () => Promise<unknown>,
): Promise<unknown> {
  const { phrases } = after;
  // Another may have been tried before it (`or`), with answers of its own.
  Object.assign(after, { done: 0, none: false });
  // An answer is read before the phrase that opens the Dialog.
  for (const p of phrases) await side.given?.(p, c, false);
  const readied = await side.ahead?.(a, phrases, c);
  if (!readied) return run();
  // Of several things the phrase is on, the Dialogs of each have the answers.
  a.turn = {
    did: false,
    async next() {
      if (!this.did) return;
      this.did = false;
      for (const [k, p] of phrases.entries())
        if (!(await readied.given(k)))
          throw noDialog(
            p.dialog!,
            `this may be because one of the things in "${said(a)}" opened none; a line that names the ones that ask leaves the others out`,
          );
      readied.again();
    },
  };
  let result: unknown;
  try {
    result = await run();
  } catch (e) {
    // One that opened its Dialog and failed after that has it answered all the same.
    const given = readied.back();
    if (!readied.told) after.done = given;
    throw e;
  } finally {
    a.turn = undefined;
  }
  if (readied.told) return result;
  await forDialog(line, async () => {
    while (after.done < phrases.length && (await readied.given(after.done))) after.done++;
  });
  after.none = after.done < phrases.length;
  if (after.none) readied.back();
  return result;
}

/** A phrase as what its names hold now has it: `set {{x}} to …` sets the thing, or each of the things, `x` holds, else what is kept as `x`. */
const settled = (a: StepAction): StepAction =>
  a.orSaved === undefined || namedTarget(a.target) || onEachHeld(a)
    ? a
    : { ...a, target: undefined, orSaved: undefined, saveAs: a.orSaved, saveHow: { mode: 'set' } };

/** Run a phrase whose failure the line answers for, the side's way. */
const heard = <C, T>(side: LoopSide<C>, fn: () => Promise<T>): Promise<T> =>
  side.throwing ? side.throwing(fn) : fn();

/** Whether a failure is one `or` passes over, and a no to what is asked: a line that cannot be read or run here is not, nor one a time limit stopped. */
export function passable(e: unknown): boolean {
  return !(
    e instanceof EndSignal ||
    e instanceof TriggerStop ||
    (e instanceof PbError && (e.code === 'E_INPUT' || e.code === 'E_UNSUPPORTED'))
  );
}

/**
 * Whether what a condition's claim threw means that it does not hold (it failed, or the thing it is of is
 * not there), not that it is broken (an unknown type, a bad value). A value read off a thing that is not there
 * stops the line, as a value nothing gives does.
 */
export function doesNotHold(claim: StepAction, e: unknown): boolean {
  const code = (e as PbError).code;
  const about = claim.lex?.check?.subject;
  if (about && (about.kind !== 'thing' || about.vtype)) return code === 'E_ASSERT';
  return code === 'E_ASSERT' || code === 'E_TIMEOUT' || code === 'E_NOT_FOUND' || code === 'E_STALE_REF';
}

/** The context over a set that a context phrase names, when it may name more than one, or none (`in every Row`, `in any Row`, `in exactly 3 Rows`). */
function manyContext(a: StepAction): Description | Operand | undefined {
  if (a.word !== 'in') return undefined;
  const only = a.contexts ? (a.contexts.items.length === 1 ? a.contexts.items[0] : undefined) : a;
  const q = only?.lex?.query;
  if (q?.kind === 'thing' && !only?.relation && !only?.not && !saysOne(q))
    if (q.quant || q.count || q.plural) return q;
  const t = only?.target;
  if (!only || !t || 'it' in t || listOf(t) || only.relation || only.not) return undefined;
  const d = t as Description;
  return d.every || d.plural ? d : undefined;
}

/**
 * Run a plan's actions in order; the value is the last phrase's (or what `return` gave). With
 * `nested`, they reach the end of a line that holds steps nested under its colon: those run there,
 * as if they stood on the line. So they look in the place the line has led to, run once in each
 * pass of a loop, only where a condition holds, and a mode word covers them. `follows` is what comes
 * after them, where they are a phrase or a gesture taken out of its line.
 */
export const runPlan = <C>(
  actions: StepAction[],
  side: LoopSide<C>,
  c: C,
  nested = false,
  follows?: Follows,
): Promise<unknown> => inPhrases(() => inLine((line) => runPhrases(actions, side, c, nested, follows, line)));

async function runPhrases<C>(
  actions: StepAction[],
  side: LoopSide<C>,
  c: C,
  nested: boolean,
  follows: Follows | undefined,
  line: Phrases,
): Promise<unknown> {
  let result: unknown;
  /** The last action ran the nested steps itself, at its own end. */
  let ran = false;
  // A condition covers the rest of the line, split by `else if` and `else`; phrases before it always run.
  let inIf = false;
  let active = true;
  let taken = false;
  /** A phrase whose Dialog the one before it did not open: it waits for none. */
  let unopened: StepAction | undefined;
  /** The conditions are over: whether a branch was taken is kept for an `else` on a line after. */
  const over = () => {
    if (inIf) side.branched?.(taken, c);
  };
  for (let i = 0; i < actions.length; i++) {
    phraseBegins();
    let a = actions[i] === unopened ? { ...actions[i], unopened: true as const } : actions[i];
    line.begins(staysWith(actions, i), staysWith(actions, i + 1));
    /** The phrase after gave its answer, so it is done, or no Dialog came for it. */
    const goOn = (after?: Follows) => {
      if (after) i += after.done;
      if (after?.none) unopened = after.phrases[after.done];
    };
    if (a.word === 'if' || a.word === 'else') {
      const elseIf = a.word === 'else' && !!(a.cond || a.works || a.truth || a.chain);
      const t0 = Date.now();
      if (a.word === 'else' && !inIf) {
        // The `if` it answers is on a line before.
        inIf = true;
        taken = side.taken?.(c) ?? false;
      }
      if (a.word === 'if' || elseIf) side.reading?.(a, c);
      if (a.word === 'if') {
        inIf = true;
        active = await holds(a, side, c);
      } else if (elseIf) active = !taken && (await holds(a, side, c));
      else active = !taken;
      taken ||= active;
      side.decided(a, active, Date.now() - t0, c);
      continue;
    }
    if (inIf && !active) {
      side.passedOver?.(a, c);
      continue;
    }
    // A group runs what an opener, a condition or a sentence covers; its context ends with it. A
    // mode word with a colon guards the group.
    if (a.word === 'group') {
      const inner = side.enter(c);
      ran = nested && i === actions.length - 1;
      const run = () => runPlan(a.group ?? [], side, inner, ran);
      result = a.wrap ? await guardGroup(a.wrap, run, side, c) : await run();
      side.leave(c, inner);
      continue;
    }
    const next = actions[i + 1];
    // Phrases joined by `->` are one gesture: nothing at all runs between them.
    if (next?.gesture && !a.gesture) {
      const ends = actions.findIndex((x, k) => k > i && !x.gesture);
      // What given lines named is worked out before it begins; what may be passed over is, in its turn.
      for (const x of actions.slice(i, ends < 0 ? undefined : ends))
        if (!x.orElse && !x.ifItFails) await side.given?.(x, c, false);
    }
    if (next?.gesture && side.gesture) {
      const from = i;
      while (actions[i + 1]?.gesture) i++;
      const group = actions.slice(from, i + 1);
      side.stop?.();
      // A Dialog that the last of them opens is answered before anything goes on.
      const after = answering(actions, i + 1);
      result = await side.gesture(group, c, (inside, there) => runPlan(group, inside, there, false, after));
      goOn(after);
      await side.after?.(group.at(-1)!, actions[i + 1], c);
      continue;
    }
    /** The phrases after, where they answer Dialogs: they are done with this one, or the first says that none came. */
    const after = next ? answering(actions, i + 1) : follows;
    // A phrase with its own failure slot on a line of several (`verify`, `try`).
    if (a.ifItFails) {
      const g = await side.guard(a.ifItFails, () =>
        runPlan([{ ...a, ifItFails: undefined }], side, c, false, after),
      );
      result = a.ifItFails === 'ignore' ? g.ok : g.value;
      if (a.ifItFails === 'ignore') side.gave(g.ok, c);
      goOn(after);
      continue;
    }
    // Joined by `or`: the first that works.
    if (a.orElse) {
      try {
        result = await heard(side, () => runPlan([{ ...a, orElse: undefined }], side, c, false, after));
      } catch (e) {
        if (!passable(e)) throw e;
        recordEvent({
          type: 'log',
          level: 'info',
          msg: `${a.word} did not work (${(e as Error).message.split('\n')[0]}); trying the next`,
        });
        result = await runPlan([a.orElse], side, c, false, after);
      }
      goOn(after);
      continue;
    }
    // A loop until a claim holds reads the claim in each pass.
    let at = c;
    if (!a.untilAction && side.given) ({ a, c: at } = await side.given(a, c, false));
    a = settled(a);
    // `in {{order}}, …`, `for every Cell in {{order}}, …`: the line goes on where the order was kept.
    const kept = a.word === 'in' || a.word === 'repeat' ? side.whereKept?.(a, c) : undefined;
    if (kept) {
      result = await kept((there) => runPlan(actions.slice(i), side, there, nested));
      over();
      return result;
    }
    // What these three cover is the rest of the line, and the steps nested under its colon.
    const rest = (inner: C) => runPlan(actions.slice(i + 1), side, inner, nested);
    // `in the "Alice" Browser, …`: the rest of the line runs there.
    const there = a.word === 'in' ? side.elsewhere?.(a, c) : undefined;
    // `in every Row, …`: it runs once in each match.
    const many = manyContext(a);
    if (there || many || a.word === 'repeat') {
      if (there) result = await there(rest);
      else if (many) await side.eachContext(a, many, c, rest);
      else result = await inPasses(a, side, c, rest);
      over();
      return result;
    }
    // `return`: the line stops here and gives its value back.
    if (a.word === 'return') return side.phrase(a, c);
    side.stop?.();
    // `click the Button 3 times`: only this phrase repeats, and what answers it answers the last.
    const times = a.repeatTimes === undefined ? 1 : timesOf(a.repeatTimes);
    const once = a.repeatTimes === undefined ? a : { ...a, repeatTimes: undefined };
    for (let k = 1; k <= times; k++) {
      const one = k > 1 ? { ...once, again: true as const } : once;
      const run = () => side.phrase(one, at);
      if (after && k === times) result = await withAnswer(one, after, side, c, line, run);
      else if (after && side.unanswered) result = await side.unanswered(one, run, c);
      else result = await (a.dialog ? forDialog(line, run) : run());
    }
    if (at !== c) side.leave(c, at);
    // What asks or says where to look does nothing: a thing that goes after it is as one that went before.
    if (!isCheck(a) && !onlyPlaces(a)) workedHere();
    goOn(after);
    await side.after?.(a, actions[i + 1], c);
  }
  over();
  if (nested && !ran && (active || !inIf)) {
    // The steps under it are the test's own code.
    workedHere();
    await side.under?.(c, actions.at(-1), result);
  }
  return result;
}

/** Run what a mode word with a colon covers: its failure counts the word's way, and its name keeps how it went. */
async function guardGroup<C>(
  wrap: NonNullable<StepAction['wrap']>,
  run: () => Promise<unknown>,
  side: LoopSide<C>,
  c: C,
): Promise<unknown> {
  const how = wrap.ifItFails ?? 'stop';
  let g: Kept;
  try {
    g = await side.guard(how, run);
  } catch (e) {
    if (wrap.as && !(e instanceof EndSignal))
      side.went(wrap.as, { ok: false, status: 'failed', error: { message: (e as Error).message } }, c);
    throw e;
  }
  if (wrap.as) side.went(wrap.as, g, c);
  return how === 'ignore' ? g.ok : g.value;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** How long a loop runs at most, where the line says so (`until …, or the Step's round is greater than 5`). */
const limitsOf = ({ loop }: StepAction) => (loop && 'limits' in loop ? loop.limits : undefined);

/** Run the rest of a line in each pass of its loop: over things, so many times, or until a claim holds. */
function inPasses<C>(
  a: StepAction,
  side: LoopSide<C>,
  c: C,
  rest: (c: C) => Promise<unknown>,
): Promise<unknown> {
  const { stopped } = side;
  const loop = new Loop(a.each?.written ?? said(a), {
    // A line that says itself how long its loop runs is held to that, not to what the `loop limit` row says.
    ...(limitsOf(a) ? { own: { passes: undefined, over: undefined } } : {}),
    ...(stopped ? { stopped: (row) => stopped(row, c) } : {}),
  });
  return a.loop
    ? loopPasses(a, side, c, loop, (inner) => rest(side.inPass(inner)))
    : side.repeatEach(a, c, loop, rest);
}

/**
 * `N times`, which gives how many ran, and `until <claim>`, which gives whether the claim came true: false where
 * the line's own limit ended it, or a whenever line on loops.
 */
async function loopPasses<C>(
  a: StepAction,
  side: LoopSide<C>,
  c: C,
  loop: Loop,
  body: (c: C) => Promise<unknown>,
): Promise<unknown> {
  const h = a.loop!;
  const n = h.kind === 'times' ? timesOf(h.times) : undefined;
  const { times = Number.POSITIVE_INFINITY, ms = Number.POSITIVE_INFINITY } = limitsOf(a) ?? {};
  const began = Date.now();
  for (let ran = 0; ran !== n; ran++) {
    if (n === undefined && ran) await sleep(currentSettings().checkGap ?? 200);
    loop.pass(ran + 1);
    side.stop?.();
    // The claim is asked before each pass, and once more after the last that the line's own limit lets run.
    if (a.untilAction && (await holds(a.untilAction, side, c))) return true;
    if (ran && (ran >= times || Date.now() - began > ms)) return false;
    if (!(await loop.goesOn(ran))) return n === undefined ? false : ran;
    await body(c);
  }
  return n;
}

/** Does a condition hold now: a claim, a step that runs, a value's truth, or a chain of them. */
export async function holds<C>(a: StepAction, side: LoopSide<C>, c: C): Promise<boolean> {
  if (a.verified) {
    // `if verified`: a condition that does not hold gives false, as any condition does, and is also
    // recorded as a soft failure.
    const h = await holds({ ...a, verified: false }, side, c);
    if (!h) side.soft(new PbError('E_ASSERT', `if verified: the condition did not hold (${said(a)})`));
    return h;
  }
  if (a.negate) return !(await holds({ ...a, negate: false }, side, c));
  const chain = a.chain ?? a.cond?.chain;
  if (chain) {
    for (const item of chain.items) {
      const h = await holds({ word: a.word, ...item }, side, c);
      if (chain.by === 'or' && h) return true;
      if (chain.by === 'and' && !h) return false;
    }
    return chain.by === 'and';
  }
  if (a.works && !a.able) {
    // `if <step>`: the step runs for real (its failure fails the test, as anywhere), and the
    // condition is its result: the value it gave, read as true or false, else true.
    const works = (await side.given?.(a.works, c, false)) ?? { a: a.works, c };
    const r = await side.attempt(settled(works.a), works.c, false);
    const h = r === undefined ? true : truthy(r);
    recordEvent({ type: 'condition', text: said(a.works), holds: h });
    return h;
  }
  if (a.works) {
    // `if able to <step>`: true when it works, its failure kept, never thrown.
    try {
      const { a: works, c: at } = (await side.given?.(a.works, c, true)) ?? { a: a.works, c };
      // A wait whose time runs out did not work: only a wait that is no attempt gives false for it.
      const step = settled(works.orTime ? { ...works, orTime: undefined } : works);
      await heard(side, () => side.attempt(step, at, true));
      return true;
    } catch (e) {
      recordEvent({
        type: 'condition',
        text: said(a.works),
        holds: false,
        error: (e as Error).message,
      });
      return false;
    }
  }
  const asked = (await side.given?.(a.cond ?? a, c, true)) ?? { a: a.cond ?? a, c };
  return asked.a.truth ? side.truth(asked.a, asked.c) : side.check(asked.a, asked.c);
}
