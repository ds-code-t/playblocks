// What a phrase's slots hold, and where its values are kept: a value as written is filled when the
// phrase runs, and one it saves goes by the saving rules to the scope its line names. One way for a
// test's page, a desktop app in it and a live session (an agent's `step`, the Workbench's Try a step).
import {
  AsyncDefinitionNeeded,
  changeValue,
  data,
  onForget,
  pathName,
  rootOf,
  runWithNoKey,
  savePlain,
  type Scope,
  saveToLedger,
  saveToRun,
  saveValue,
  setValue,
} from '../data/index.ts';
import { currentStepPath, flagStep, recordEvent, unfilledDetail, unresolvedMode } from '../records/index.ts';
import { type Engine, quotedIn, read, unknownNames, wordSlots, wordsFor } from '../backbone/index.ts';
import { editDistance, PbError } from '../registry/index.ts';
import { cameSaid, convert, notFilled, type ReadAs } from '../lexicon/index.ts';
import { currentSettings } from '../settings/index.ts';
import {
  fillWildcards,
  forUse,
  hasReference,
  hasValue,
  isReference,
  isThing,
  keepsSaved,
  lazyValue,
  namesOf,
  onlyReference,
  reference,
  reservedWhy,
  resolve,
  rootNames,
  runQuery,
  takeHoles,
  truthy,
} from '../template/index.ts';
import { stepEngine } from './core.ts';
import type { DoKit } from './doers.ts';
import { type Plan, parseSentence, type StepAction } from './grammar.ts';
import { asText, intoField, textReadAs, valueReadAs } from './readas.ts';
import { readAsNamed } from './users.ts';

/** A value that is one bare reference as the data side's lazy value (undefined when it is not one form). */
function oneLazy(src: string): ReturnType<typeof lazyValue> | undefined {
  try {
    const l = lazyValue(src);
    return l.form === 'bare' ? l : undefined;
  } catch {
    return undefined;
  }
}

/**
 * A slot filled, as text; undefined when it is one template and that found nothing. `typed`: it goes into a
 * field, where a number is written as a person there writes it (`1,5`).
 */
function filledText(src: string, typed = false): string | undefined {
  // An action uses the value: tagged literals come off. A value that is one
  // reference is the data side's lazy value, resolved here where the phrase uses it.
  const one = isReference(src);
  const lazy = one ? oneLazy(src.trim()) : undefined;
  const got = lazy?.get();
  const r = forUse(got ? (got.missing ? undefined : got.value) : resolve(src));
  if (r === null || r === undefined) return one ? undefined : '';
  return asText(r, typed);
}

/** The names given with `as` in each test: a line's and a loop's own, which are over when it is. */
const given = new WeakMap<Scope, Set<string>>();
/** The names each test let go of (`forget`): something was saved under them, or a line gave them. */
const forgotten = new WeakMap<Scope, Set<string>>();
const testAround = (): Scope => data.scope.find('test') ?? rootOf(data.scope);
const note = (of: typeof given, name: string): void => {
  const here = testAround();
  of.set(here, (of.get(here) ?? new Set<string>()).add(name.trim()));
};
/** A line or a loop gives a name to what it found (`as "row"`). */
export const noteGiven = (name: string): void => note(given, name);
onForget((_map, name) => {
  note(forgotten, name);
  given.get(testAround())?.delete(name.trim());
});

/** Whether anything has a name; what a given line's name says is worked out by the step that uses it, and may be a thing. */
function hasName(name: string): boolean {
  try {
    return data.has(pathName(name));
  } catch {
    return true;
  }
}

/** Why a reference finds nothing, where it reads a name that was the name of a line, or of a loop, which is over. */
function nameOver(ref: string): string | undefined {
  const names = given.get(testAround());
  const name = names && namesOf(ref).find((n) => names.has(n) && !hasName(n));
  return name === undefined
    ? undefined
    : `this may be because "${name}" was given with \`as\`, and such a name is known to its own line or loop and the steps nested under it alone: a line of its own keeps it for the steps after (save … as "${name}")`;
}

/**
 * Whether anything has a name a reference starts from: something was saved under it, and may have been let go
 * since, or a data file holds it. One that says where it looks (`{{run: token}}`) asks that place, and one
 * that starts from no name asks for none (`$current` is a loop's own word).
 */
function nameKnown(ref: string): boolean {
  const names = namesOf(ref).filter((n) => !n.startsWith('$'));
  const gone = forgotten.get(testAround());
  return (
    !!reference.readHead(ref).layers ||
    !names.length ||
    names.some((n) => n === 'it' || gone?.has(n) || hasName(n))
  );
}

/**
 * A question about a name (`{{token}} is empty`). In a condition it may be about any (`asked`), and so is one
 * whether it has a value (`free`). Any other check of a name nothing was ever saved as, a misspelt one among
 * them, would hold or fail whatever the page shows, and stops; so does every question about a name that was
 * a line's own and is over.
 */
export function nameAsked(ref: string, asked: boolean | undefined, free = false): void {
  const src = `{{${ref}}}`;
  const stops = nameOver(ref) || (!asked && !free && (!nameKnown(ref) || reservedWhy(ref)));
  // One that says what stands in for it (`$default`) finds something.
  if (stops && filledText(src) === undefined) throw foundNothing(src);
}

/** Why a reference finds nothing, where that is known: no user acts, it names a run with no key, or a line's own name. */
export const whyNothing = (ref: string): string | undefined =>
  reservedWhy(ref) ?? ranWithNoKey(ref) ?? nameOver(ref);

/** Why a reference finds nothing, where it reads by its name a run that nobody gave a key. */
function ranWithNoKey(ref: string): string | undefined {
  const { name, rest } = /^`?(?<name>[^`.[\]]+)`?(?:\.(?<rest>.+))?$/.exec(ref.trim())?.groups ?? {};
  if (!name || !runWithNoKey(name)) return undefined;
  const key = name
    .replace(/\W+(\w?)/g, (_, c: string) => c.toUpperCase())
    .replace(/^\w/, (c) => c.toLowerCase());
  const saves =
    rest && !rest.startsWith('$') ? `, so what it saves is read as any other value ({{${rest}}})` : '';
  return `this may be because "${name}" ran with no key${saves}: run "${name}" as "${key}" keeps what it saves and how it went under one ({{${key}${rest ? `.${rest}` : ''}}})`;
}

/** Why the ledger may have nothing under a name. */
export const NOT_IN_LEDGER =
  'this may be because no run on this computer saved it (save … to the ledger), or it was another machine, whose entries come once its run is published';

/** The refusal of a slot whose one template found nothing. */
export function foundNothing(src: string, needs = 'the step'): PbError {
  const ref = onlyReference(src.trim()) ?? '';
  const { layers, source } = reference.readHead(ref);
  return new PbError('E_TEMPLATE', `${needs} needs a value, and ${src.trim()} found nothing`, {
    possibleCause:
      whyNothing(ref) ??
      (keepsSaved(source) ? NOT_IN_LEDGER : undefined) ??
      (layers?.join() === 'run'
        ? "this may be because the test that saves it ran in another worker, and workers run in no fixed order (a step with reuse: 'run' is shared)"
        : 'this may be because nothing saved that value before this step, and it has no default ({{$default(x, "...")}})'),
  });
}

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

/**
 * Refuse words just filled that say which thing is meant, where a reference among them found nothing (a misspelt
 * name): they say another thing than the line, and that none is there would hold whatever the page shows.
 */
export function refuseGap(): void {
  const [hole] = takeHoles();
  if (hole) throw foundNothing(hole);
}

/** A slot of the runner's own phrases (the network, the Clock, the Browser): what it holds, as the phrase uses it. */
export const written = (a: StepAction, v = a.value ?? ''): unknown => forUse(valueReadAs(a, v, resolve(v)));
/** The same as text. */
export const writtenText = (a: StepAction, v = a.value ?? ''): string =>
  textReadAs(a, v, { text: () => text(v), value: () => resolve(v) });

/** Templates sent as written are a flag on the step, so a later failure names it. */
const flagUnfilled = (how: string, unfilled: string[]): void => {
  const [why] = unfilled.flatMap((x) => whyNothing(onlyReference(x) ?? '') ?? []);
  const detail = unfilledDetail(how, unfilled, currentStepPath() || undefined);
  flagStep('unfilled', why ? `${detail}; ${why}` : detail);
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
  const filled = filledText(v ?? '', intoField(how));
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
          unfilled.map((x) => whyNothing(onlyReference(x) ?? '')).find((x) => x) ??
          'nothing may have saved these values before this step, and they have no default ({{$default(x, "...")}}); a block that means to send them as written sets unresolved: off',
      },
    );
  if (mode === 'warn') tell(how, unfilled);
  return out;
};

/** What a value that does not say so itself was read as, and what it came as. */
type Came = Pick<ReadAs, 'type' | 'original'>;

/** Where a line's saves go by its words. */
export interface SavePlaces {
  /** The line's own scope (`to the step`), which the steps nested under it see. */
  line: Scope;
  /** The group around it (`to the parent`). */
  group: Scope;
}

/**
 * Save by the saving rules, with the sentence's marks: where the line says, else as a plain save does (into
 * the nearest flow or group with a name of its own, else the test). `set` and `insert` change the value a
 * read finds, where it is.
 */
export function saveIt(places: SavePlaces, a: StepAction, v: unknown, read?: Came): void {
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
    ...(h.mode === 'insert' ? { how: 'insert' as const } : {}),
    mark,
    ...(read ? { read } : {}),
  };
  if (h.mode === 'set') setValue(data.scope, a.saveAs!, v, QUERY, read ? { read } : {});
  else if (a.saveTo === 'run') saveToRun(a.saveAs!, v, opts);
  else if (a.saveTo === 'ledger') saveToLedger(a.saveAs!, v, opts);
  else if (a.saveTo) saveValue(saveScope(places, a.saveTo), a.saveAs!, v, opts);
  else if (h.mode === 'insert') changeValue(data.scope, a.saveAs!, v, opts);
  else savePlain(data.scope, a.saveAs!, v, opts);
}

/**
 * A phrase with the name it keeps its value under filled (`save … as "total-{{user}}"`). One that a
 * reference leaves a gap in is another name than the line says, so nothing is kept.
 */
export function nameFilled(a: StepAction, k: Pick<DoKit, 'text' | 'unfilled'>): StepAction {
  if (!hasReference(a.saveAs)) return a;
  const [hole] = k.unfilled(a.saveAs!);
  if (hole) throw foundNothing(hole, `the name "${a.saveAs}"`);
  return { ...a, saveAs: k.text(a.saveAs) };
}

/** What reads a query into stored data. */
const QUERY = { run: runQuery, roots: (q: string): string[] => rootNames(q).map((r) => r.name) };

/** The scope a save goes to, by the place its line names. */
function saveScope(
  { line, group }: SavePlaces,
  to: Exclude<StepAction['saveTo'], 'run' | 'ledger' | undefined>,
): Scope {
  if (to === 'step') return line;
  return to === 'parent' ? group : (line.find('test') ?? rootOf(line));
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
 * The line is read as it then stands, where a bare {{x}} stands as a value or the thing it holds; when that
 * does not read, the bare forms are filled in (the data side's fillWildcards) and the step is read from the
 * filled text, so a bare {{x}} can stand for a word (`click {{which}} Button`, `is {{not}} checked`). A kept
 * element is never words: it stands in the line as itself, or the line is refused. Filled when the step runs,
 * never at a save check. A line that is filled whole before it is read (`dynamic`) is filled anew for a user
 * it names.
 */
export const readStep = (line: string, filled?: string): Plan =>
  readAsNamed(line, (again) => readFilled(filled === undefined ? line : again ? filledWhole(line) : filled));

/** A line with its references filled before it is read; one to a kept element stays, for the line to find it. */
export function filledWhole(line: string): string {
  const v = resolve(line, { asLine: true });
  return isThing(v) ? line : String(v);
}

type Fill = ReturnType<typeof fillWildcards>;

function readFilled(line: string): Plan {
  const sentence = wordsFilled(line);
  try {
    return parseSentence(sentence);
  } catch (e) {
    if (!hasReference(sentence)) throw e;
    // When it cannot be filled, or the filled text does not read either, the step's own reading error is
    // the one to show.
    let f: Fill;
    try {
      f = fillWildcards(sentence, {}, quotedIn(sentence));
    } catch (why) {
      // One that code still has to work out is waited for, and the line is read again.
      throw why instanceof AsyncDefinitionNeeded ? why : e;
    }
    if (f.text === sentence) throw thingAsWord(sentence, f.text, e) ?? e;
    recordEvent({ type: 'deep', kind: 'fill', msg: `${sentence} -> ${f.text}` });
    let plan: Plan;
    try {
      plan = parseSentence(f.text);
    } catch (why) {
      throw thingAsWord(sentence, f.text, why) ?? e;
    }
    refuseUnknownType(sentence, f);
    return plan;
  }
}

/**
 * Why a line, as it was filled, does not read where a kept element stands in the place of a word
 * (`no {{row}}`); undefined where it stops at anything else.
 */
function thingAsWord(line: string, text: string, why: unknown): PbError | undefined {
  const r = why instanceof PbError && read(stepEngine(), text, { hints: false });
  if (!r || r.ok) return undefined;
  const { things } = fillWildcards(text, {}, quotedIn(text));
  const thing = things.find((t) => t.at === r.at || (t.end <= r.at && !text.slice(t.end, r.at).trim()));
  return (
    thing &&
    new PbError(
      'E_INPUT',
      `cannot read "${line}": {{${thing.raw}}} holds a kept element, which cannot stand here`,
      {
        possibleCause:
          why.candidates?.length && why.possibleCause
            ? why.possibleCause
            : `this may be because a kept element stands in a line as itself, with nothing that counts or picks in front of it; {{${thing.raw}.text}} is its words`,
        candidates: why.candidates,
      },
    )
  );
}

/**
 * A name that no type has is taken as it is written in a line (`the X Card`). One that a reference's words
 * begin with, after a how-many word of the line (`no {{word}}`), was meant as a type by nobody: nothing would
 * be found by it, and a check that nothing is there would hold.
 */
function refuseUnknownType(line: string, { text, filled }: Fill): void {
  for (const { name, at, near } of unknownNames(stepEngine(), text)) {
    const from = filled.find((f) => at <= f.at && f.at < at + name.length);
    if (!from) continue;
    throw new PbError(
      'E_INPUT',
      `cannot read "${line}": {{${from.raw}}} stands here for a type, and no element type is called ${cameSaid(name)}`,
      {
        possibleCause: near.length
          ? `this may be a misspelling of ${near.map((n) => n.word).join(' or ')}`
          : `this may be because its words were meant: "{{${from.raw}}}" Text is a text that says them`,
        ...(near.length ? { candidates: near.map((n) => n.line) } : {}),
      },
    );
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

/** How the phrases of a line read their slots and keep their values. */
type SlotKit = Pick<DoKit, 'text' | 'value' | 'unfilled' | 'keep' | 'forget'>;

/** The slots of a line's phrases; `tell` hears of the templates that leave as written. */
export function slotKit(
  places: SavePlaces,
  tell: (how: string, unfilled: string[]) => void = flagUnfilled,
): SlotKit {
  return {
    text: (v, how) => (how ? textOut(v, how, tell) : text(v)),
    value: (v, whole) => resolve(v, { whole }),
    unfilled(v) {
      resolve(v);
      return [...new Set(takeHoles())];
    },
    // Text saved with templates still unfilled keeps them, to fill when it is read later.
    keep: (a, v, read) => saveIt(places, a, v, read),
    forget: (name) => data.forget(name),
  };
}
