// The general hint system: a hint is a rule with a condition on a
// block, a sentence or a setting, a short message, and optionally a fix applied with one click.
// Hints live in one registry, like block info, so later ones are added the same way. The
// Workbench shows them on the block they concern (each can be dismissed, and turned off by kind);
// the agents' tools return the same hints with parse and check. Plain test runs never see them.
import { categoryWord } from '../element-types/index.ts';
import { allOfIt, inAllAtOnce, isCount, type Thing } from '../lexicon/index.ts';
import {
  type Engine,
  read,
  type ReadingNode,
  readingEnd,
  unknownNames,
  wordsTagged,
  writeReading,
} from '../backbone/index.ts';
import { checkItReach } from './itreach.ts';
import { type LineOfSetting, linesOfSettings, type PlacedStep } from './settingplaces.ts';
import { catalogEntry, pathHead } from '../data/index.ts';
import { parseSentence, type StepAction } from './grammar.ts';
import { allActions, setOf } from './bind.ts';
import { namesAsked, namesChecked, namesGiven, saidOver } from './namecheck.ts';
import { carriesTag, stepEngine } from './core.ts';
import { hasReference, references, unreadReferences } from '../template/index.ts';

/** The template a piece of a reading is of; undefined for a word or a value as written. */
const base = (n: ReadingNode | undefined): string | undefined =>
  typeof n === 'object' ? n.is.split('/')[0] : undefined;

/** The check of a count, as the grammar reads it: its subject is the members it counts. */
const COUNT_CHECK = `ensure the Rows' count is at least 1`;

/**
 * The check that a loop's members are there (`for every Row in the Table` gives `ensure the Rows
 * count in the Table is at least 1`): the count check's reading with the loop's members as what it
 * counts, written by the grammar.
 */
function countCheck(rep: StepAction, engine: Engine): string | undefined {
  const opener = rep.reading;
  const head = opener?.head as ReadingNode | undefined;
  const obj = (head?.filters as ReadingNode[] | undefined)?.[0]?.obj as ReadingNode | undefined;
  // Of what is read off things (`every Button's label`), the things; of `all of the Rows`, the Rows.
  const things = base(obj) === 'noun.part' ? (obj!.of as ReadingNode) : obj;
  const members = typeof things === 'object' ? (setOf(things) as ReadingNode) : things;
  const model = read(engine, COUNT_CHECK);
  if (!members || typeof members !== 'object' || !model.ok) return undefined;
  const step = model.reading as ReadingNode;
  const check = step.checks as ReadingNode;
  const part = check.subject as ReadingNode;
  const of = { ...members, det: 'the', number: 'many' } as ReadingNode;
  const edited = { ...step, checks: { ...check, subject: { ...part, of } } } as ReadingNode;
  try {
    return writeReading(engine, edited, [{ line: COUNT_CHECK, reading: model.reading }]);
  } catch {
    return undefined;
  }
}

interface Hint {
  /** The kind, for turning a kind off. */
  id: string;
  /** Which step (index in the list given) it concerns. */
  step: number;
  message: string;
  /** A fix: a sentence to insert before or after the step, or to put in its place. */
  fix?: { label: string; insert?: 'before' | 'after'; replace?: boolean; sentence: string };
  /** The references of the step it is about (the inside of each, as the step writes it), marked where they stand. */
  refs?: string[];
  /** Code that can never run: the step itself (part of it), or the steps nested under it, shaded. */
  shade?: 'this' | 'nested';
}

/** Does a step check a count (`… count is at least 1`, `exactly 2 Rows`), as its plan says? */
function countsBefore(actions: StepAction[]): boolean {
  return allActions(actions).some(
    (a) =>
      a.lex?.check?.subject.kind === 'thing' &&
      (isCount(a.lex.check.subject.vtype) || a.lex.check.subject.count !== undefined),
  );
}

interface HintRule {
  id: string;
  /** What it is about, in a few words (for the list of kinds). */
  about: string;
  check(steps: StepInfo[], i: number): Omit<Hint, 'id' | 'step'> | undefined;
}

interface StepInfo {
  /** The grammar the steps are read with. */
  engine: Engine;
  sentence: string;
  actions: StepAction[];
  /** Why the sentence does not read, when it does not. */
  error?: string;
  /** How many steps are nested under it, where that is known. */
  nested?: number;
  /** Its lines that set a setting, each with the block it reaches, or the one that pins it, in words. */
  settings: (LineOfSetting & { until: string; held?: string })[];
}

/** What is known of where the steps stand, beside their order: the steps of their test or flow, and which of those they are. */
interface Around {
  /** Every step and block of the test or flow, in order; none: the steps asked about, one after another. */
  steps?: (Omit<PlacedStep, 'sentence'> & { sentence?: string })[];
  /** Which of them each of the steps asked about is; none: they are all of them. */
  at?: number[];
  /** The flow they are in, by its name; none: a test. */
  flow?: string;
}

/** The named profile each step is under, none for one under none, and what reads something as its steps are read. */
interface Under {
  names: (string | undefined)[];
  read(name: string, fn: () => void): void;
}

const rules = new Map<string, HintRule>();

/** Add a hint rule (later ones: other syntax, steps, configurations). */
function defineHint(rule: HintRule): void {
  rules.set(rule.id, rule);
}

export function hintKinds(): { id: string; about: string }[] {
  return [...rules.values()].map((r) => ({ id: r.id, about: r.about }));
}

/** One rule's hint for one step. A rule that fails says so there, and every other hint still shows. */
function asked(r: HintRule, steps: StepInfo[], i: number): Omit<Hint, 'id' | 'step'> | undefined {
  try {
    return r.check(steps, i);
  } catch (e) {
    return { message: `The hint about ${r.about} could not be worked out here: ${(e as Error).message}` };
  }
}

/** The lines that change a setting among some steps; none where a profile they stand in cannot be read, which `check` says. */
function linesSettingThere(steps: PlacedStep[], engine: Engine, root: string): LineOfSetting[] {
  try {
    return linesOfSettings(steps, engine, root);
  } catch {
    return [];
  }
}

/**
 * The hints for a list of steps in order (one test, flow or block body), read with a project's grammar;
 * `nested` says how many steps are nested under each, and `around` where each stands, where the caller knows;
 * `root` is the project's folder, and `under` says the named profile each is under, whose words it is read with.
 */
export function hintsFor(
  sentences: string[],
  off: string[] = [],
  engine: Engine = stepEngine(),
  nested: number[] = [],
  around: Around = {},
  root = process.cwd(),
  under?: Under,
): Hint[] {
  const placed = (around.steps ?? sentences.map(() => ({}))).map((s, i) => ({
    sentence: around.at ? '' : (sentences[i] ?? ''),
    ...s,
  }));
  const block = (i: number) =>
    placed[i]!.sentence ? `the block "${placed[i]!.sentence}"` : 'the block around it';
  const settings = linesSettingThere(placed, engine, root).map((l) => ({
    ...l,
    until:
      l.block !== undefined
        ? block(l.block)
        : around.flow === undefined
          ? 'the test'
          : `the flow "${around.flow}"`,
    ...(l.pinned === undefined
      ? {}
      : { held: l.pinned === 'run' ? 'the project or the run' : block(l.pinned) }),
  }));
  /** Do something for the steps of each profile, under it, with its grammar; `none` for those of one there is none of. */
  const byProfile = (go: (i: number, engine: Engine) => void, none = (_i: number, _e: Error) => {}): void => {
    for (const own of new Set(sentences.map((_, i) => under?.names[i]))) {
      const its = sentences.flatMap((_, i) => (under?.names[i] === own ? [i] : []));
      if (own === undefined) for (const i of its) go(i, engine);
      else
        try {
          under!.read(own, () => {
            const words = stepEngine(root);
            for (const i of its) go(i, words);
          });
        } catch (e) {
          for (const i of its) none(i, e as Error);
        }
    }
  };
  const steps: StepInfo[] = [];
  const told = (i: number, engine: Engine) => ({
    engine,
    sentence: sentences[i]!,
    nested: nested[i],
    settings: settings.filter((l) => l.step === (around.at?.[i] ?? i)),
  });
  byProfile(
    (i, words) => {
      const step = told(i, words);
      try {
        steps[i] = { ...step, actions: parseSentence(step.sentence, words).actions };
      } catch (e) {
        steps[i] = { ...step, actions: [], error: (e as Error).message };
      }
    },
    (i, { message }) => {
      steps[i] = { ...told(i, engine), actions: [], error: message };
    },
  );
  const out: Hint[] = [];
  const hint = (i: number): void => {
    for (const r of rules.values()) {
      const h = off.includes(r.id) ? undefined : asked(r, steps, i);
      if (h) out.push({ id: r.id, step: i, ...h });
    }
  };
  byProfile(hint, hint);
  return out.sort((a, b) => a.step - b.step);
}

const cap = (w: string) => w.replace(/\b\w/g, (x) => x.toUpperCase());

// A sentence that does not read gets a hint saying why, so no hint is never silent.
defineHint({
  id: 'does-not-read',
  about: 'a step the grammar cannot read',
  check(steps, i) {
    const e = steps[i]!.error;
    return e ? { message: `This step does not read, so nothing else can be checked: ${e}` } : undefined;
  },
});

/**
 * What a line's type names ask. A type's name nothing defines reads as a type of its own, since a
 * project's type may be known only when its tests run. Spelt nearly like one there is, it is more
 * likely a slip: the hint asks, and so does the check of a project's specs.
 */
export function typeSlips(
  sentence: string,
  engine: Engine = stepEngine(),
): (Omit<Hint, 'step'> & { id: 'unknown-type' }) | undefined {
  const slips = unknownNames(engine, sentence).filter((n) => n.near.length);
  if (!slips.length) return undefined;
  const [first] = slips;
  const says = slips.map((n) => `"${n.name}" (is it ${n.near.map((x) => `"${x.word}"`).join(' or ')}?)`);
  return {
    id: 'unknown-type',
    message: `no type is called ${says.join(' or ')}: it is looked for on the page as a type of its own`,
    fix: { label: `Write ${first.near[0].word}`, replace: true, sentence: first.near[0].line },
  };
}

defineHint({
  id: 'unknown-type',
  about: "a type's name nothing defines, spelt nearly like one there is",
  check(steps, i) {
    const s = steps[i]!;
    return s.error ? undefined : typeSlips(s.sentence, s.engine);
  },
});

// A loop over every item on an empty set fails by default (`every` needs at least
// one; the emptyEvery setting can lower it). The hint says so and offers the count check that makes
// the minimum explicit; `any` is the form that allows none.
defineHint({
  id: 'repeat-without-count',
  about: 'a repeat for every item with no count check before it',
  check(steps, i) {
    const rep = allActions(steps[i]!.actions).find((a) => a.word === 'repeat' && a.each?.need === 'every');
    // What the phrase in front was on was there: `for all of them` needs no count of its own.
    if (!rep?.each || (rep.lex?.query && allOfIt(rep.lex.query))) return undefined;
    if (countsBefore(steps[i - 1]?.actions ?? [])) return undefined;
    // The members' count, written by the grammar (`the Rows' count in the "Orders" Table is at
    // least 1`); data as it is, with its count after it (`{{orders}}'s count`).
    const { engine } = steps[i]!;
    const sentence =
      (rep.lex?.query?.kind === 'thing' && countCheck(rep, engine)) ||
      `ensure ${rep.each.what.trim()} count is at least 1`;
    return {
      message:
        'An empty set fails `every` by default (the emptyEvery setting can lower it): this loop fails when there is nothing. Write `for any` to allow none, or check the count first to make the minimum explicit.',
      ...(read(engine, sentence, { hints: false }).ok
        ? { fix: { label: 'Add the count check before it', insert: 'before' as const, sentence } }
        : {}),
    };
  },
});

// Unused names: a name given with `as` (save … as "total", for every Row as "row") that no step
// after it reads (`{{total}}`, `{{row.name}}`) in this test, flow or block body.
defineHint({
  id: 'unused-name',
  about: 'a name given with "as" that nothing uses',
  check(steps, i) {
    const names = new Set<string>();
    for (const a of allActions(steps[i]!.actions)) {
      // What goes to the ledger is for later runs.
      if (a.saveAs && a.saveTo !== 'ledger') names.add(a.saveAs);
      const each = (a as { each?: { as?: string } }).each;
      if (each?.as) names.add(each.as);
    }
    const later = steps
      .slice(i)
      .map((x) => x.sentence)
      .join('\n');
    const unused = [...names].filter((n) => {
      const esc = n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      return !references(later).some((r) => new RegExp(`\\b${esc}\\b`).test(r.raw));
    });
    return unused.length
      ? {
          message: `${unused.map((n) => `"${n}"`).join(' and ')} ${unused.length > 1 ? 'are' : 'is'} saved here, but nothing after it in this test uses ${unused.length > 1 ? 'them' : 'it'} ({{${unused[0]}}})`,
        }
      : undefined;
  },
});

// A save `to the step` is read by the rest of its line and the steps nested under it, and by nothing else.
defineHint({
  id: 'step-save-unread',
  about: 'a value saved to the step, with nothing nested under it to read it',
  check(steps, i) {
    const { actions, nested, sentence } = steps[i]!;
    if (nested !== 0) return undefined;
    const acts = allActions(actions);
    const read = references(sentence).map((r) => pathHead(r.raw));
    const lost = acts.find((a) => a.saveTo === 'step' && a.saveAs && !read.includes(pathHead(a.saveAs)));
    return lost
      ? {
          message: `"${lost.saveAs}" is saved to the step, which only the steps nested under this one read, and there are none: leave out "to the step" to keep it for the steps after`,
        }
      : undefined;
  },
});

// Dead code: steps that can never run. "for no Row" runs its steps for each of none (zero
// times); an if comparing two plain values always holds or never does.
defineHint({
  id: 'dead-code',
  about: 'steps that can never run',
  check(steps, i) {
    const flat = (xs: StepAction[]): StepAction[] =>
      xs.flatMap((a) => (a.word === 'group' ? flat((a as { group?: StepAction[] }).group ?? []) : [a]));
    const acts = flat(steps[i]!.actions);
    for (const [k, a] of acts.entries()) {
      const each = (a as { each?: { need?: string; what?: string; colon?: boolean } }).each;
      if (a.word === 'repeat' && each?.need === 'no') {
        const rest = acts.slice(k + 1).length > 0;
        if (rest || each.colon)
          return {
            message: `"for no ${each.what}" runs its steps once for each of none, so ${rest ? 'the rest of this line' : 'the steps nested under it'} never run${rest ? 's' : ''}; to check there are none, write "ensure no ${each.what} exists"`,
            shade: rest ? 'this' : 'nested',
          };
      }
      const cond = (a as { cond?: { expect?: string; subject?: unknown; value?: unknown; op?: string } })
        .cond;
      if (a.word === 'if' && cond?.expect === 'compare' && (cond.op === 'is' || cond.op === 'equals')) {
        const plain = (x: unknown) => typeof x === 'string' && !hasReference(x);
        if (plain(cond.subject) && plain(cond.value)) {
          const holds = String(cond.subject).trim() === String(cond.value).trim();
          return {
            message: holds
              ? 'this if compares two fixed values that are equal: it always holds, so its else never runs'
              : 'this if compares two fixed values that differ: it never holds, so its steps never run',
            shade: 'this',
          };
        }
      }
    }
    return undefined;
  },
});

// A plural means two or more, as in plain English: say "any" when one is enough. It says neither how many nor
// each of them, so an action stops at it.
defineHint({
  id: 'plural-means-two',
  about: 'a plain plural, which needs at least two, and which no action takes',
  check(steps, i) {
    for (const a of steps[i]!.actions) {
      // "the number of Rows" counts: the plural there is how people say it.
      for (const t of [a.target, a.to]) {
        if (!t || 'it' in t) continue;
        if (!t.plural || t.quantity !== undefined || t.every || !t.category) continue;
        const one = cap(categoryWord(t.category)?.singular ?? t.category);
        const acts = ['input', 'mouse'].some((tag) => carriesTag('verb', a.word, tag));
        return {
          message: acts
            ? `"${a.word}" takes no ${t.category} in the plural by itself: say "every ${one}" for each of them, or how many.`
            : `"${t.category}" in the plural means two or more. If one is enough, say "any ${one}"; for each of them, "every".`,
        };
      }
    }
    return undefined;
  },
});

/** Each piece of a reading, whatever it stands in. */
function* piecesIn(x: unknown): Generator<ReadingNode> {
  if (Array.isArray(x)) for (const y of x) yield* piecesIn(y);
  else if (x && typeof x === 'object') {
    if ('is' in x) yield x as ReadingNode;
    yield* piecesIn(Object.values(x));
  }
}

// `every email in the "A" Section and the "B" Section` is the emails of the one and the other as a whole, as
// `and` joins any two things; whoever means both sections puts them in parentheses.
defineHint({
  id: 'found-in-one',
  about: 'values looked for in one thing, joined to another thing',
  check(steps, i) {
    const { actions, sentence, engine } = steps[i]!;
    for (const a of allActions(actions)) {
      const list = [...piecesIn(a.reading)].find((n) => {
        if (!Array.isArray(n.items) || n.join === undefined) return false;
        const [one, next] = n.items as ReadingNode[];
        const finds = base(one) === 'noun.value' || (base(one) === 'noun.thing' && one.type === 'Match');
        return finds && base(next) === 'noun.thing' && next.type !== 'Match' && !!foundIn(one);
      });
      if (!list) continue;
      const [one, next] = list.items as ReadingNode[];
      const end = readingEnd(list) ?? sentence.length;
      const said = (n: ReadingNode, to = readingEnd(n)) => sentence.slice(n.at, to).trim();
      const inside = foundIn(one)!;
      const both = `${sentence.slice(0, inside.at)}(${said(inside, end)})${sentence.slice(end)}`;
      return {
        message: `${said(next)} is taken whole here, beside what is found in ${said(inside)}: things looked in together go in parentheses`,
        ...(read(engine, both, { hints: false }).ok
          ? { fix: { label: 'Look in both', replace: true, sentence: both } }
          : {}),
      };
    }
    return undefined;
  },
});
/** Each thing the evaluator is asked for, whatever it stands in. */
function* thingsIn(x: unknown): Generator<Thing> {
  if (Array.isArray(x)) for (const y of x) yield* thingsIn(y);
  else if (x && typeof x === 'object') {
    if ((x as Thing).kind === 'thing') yield x as Thing;
    yield* thingsIn(Object.values(x));
  }
}

// `the "Go" Button in every Group` is one Button that is in all of them; whoever means the one in each puts the
// place in front.
defineHint({
  id: 'in-all-at-once',
  about: 'a thing said to be in several others at once',
  check(steps, i) {
    for (const t of thingsIn(allActions(steps[i]!.actions).map((a) => a.lex))) {
      const why = inAllAtOnce(t);
      if (why) return { message: `${why[0].toUpperCase()}${why.slice(1)}.` };
    }
    return undefined;
  },
});

/** The thing a kind of value is looked for in; undefined where that is no thing. */
const foundIn = (n: ReadingNode): ReadingNode | undefined =>
  ((n.filters ?? []) as ReadingNode[])
    .filter((f) => f.word === 'in')
    .map((f) => f.obj as ReadingNode)
    .find((o) => base(o) === 'noun.thing');

// A reference that cannot be read stops its step when it runs, and Save refuses it: said while it is
// written, each on the reference it is about.
defineHint({
  id: 'reference-does-not-read',
  about: 'a reference that cannot be read',
  check(steps, i) {
    const bad = unreadReferences(steps[i]!.sentence);
    if (!bad.length) return undefined;
    return {
      message: `This step cannot run: ${bad.map((x) => x.why).join('; ')}`,
      refs: bad.map((x) => x.raw),
    };
  },
});

// A key read but never saved or checked (unfilled templates): a typo there quietly
// reads as null, or stays unfilled in text. Saved earlier in the same list, a data file's key, a
// named step, a reserved $ value, a source (env:, ledger:, ...) or a check (has a value, $default,
// is resolved, is saved) all count as known. A reference that cannot be read names nothing.
defineHint({
  id: 'unknown-key',
  about: 'a {{key}} that nothing saves, and nothing checks',
  check(steps, i) {
    const s = steps[i]!;
    if (s.error) return undefined;
    const saved = new Set<string>();
    /** The names of lines before, which this one is not nested under. */
    const over = new Set<string>();
    const checked = new Set<string>();
    const noKey = new Set<string>();
    // Read once: a hint is asked of every step, and looks through all of them.
    const keyed = new Set(wordsTagged(s.engine.defs, 'keyed'));
    for (const [k, st] of steps.entries()) {
      const { saves, own, made } = namesGiven(st.actions);
      // Where nobody says how many steps are nested under it, any after its colon may be.
      const nested = st.nested ?? (st.sentence.trim().endsWith(':') ? steps.length : 0);
      for (const n of k < i ? saves : k === i ? made : []) saved.add(n);
      if (k <= i) for (const n of own) (i <= k + nested ? saved : over).add(n);
      for (const a of st.actions) {
        // What a flow saves without a key is read as any other value: only its own name is known to be none.
        if (k < i && !a.as && keyed.has(a.word) && a.value) noKey.add(a.value);
      }
      for (const n of namesChecked(st.sentence, st.actions)) checked.add(n);
    }
    const asked = namesAsked(s.sentence).filter(
      (n) => !saved.has(n) && !catalogEntry(n) && !catalogEntry(n, 'call'),
    );
    const gone = asked.find((n) => over.has(n));
    if (gone) return { message: saidOver(gone) };
    const unknown = asked.filter((n) => !checked.has(n) && (!noKey.size || noKey.has(n)));
    // Only names this list could have saved: a list that saves nothing may read values saved by
    // its caller or an earlier test, so it gets no hint.
    if (!unknown.length) return undefined;
    const ran = unknown.find((u) => noKey.has(u));
    if (ran)
      return {
        message: `{{${ran}}} is the name of what ran, and it ran with no key: as "…" on its run gives it one, which what it saves is read by`,
      };
    if (!steps.some((st) => st.actions.some((a) => a.saveAs && a.saveTo !== 'ledger'))) return undefined;
    return {
      message: `${unknown.map((u) => `{{${u}}}`).join(', ')} ${unknown.length > 1 ? 'are' : 'is'} not saved before this step and not checked: a typo reads as nothing`,
    };
  },
});

// A setting a line changes holds past the line, unlike one on a settings block.
defineHint({
  id: 'setting-from-here',
  about: 'a setting changed by a line, from there on',
  check(steps, i) {
    const lines = steps[i]!.settings.filter((l) => l.value !== undefined);
    const [first] = lines.filter((l) => !l.held);
    const held = lines.filter((l) => l.held).map((l) => `${l.name} stays as it is: ${l.held} pins it.`);
    if (!first) return held.length ? { message: held.join(' ') } : undefined;
    const says = lines
      .filter((l) => !l.held)
      .map((l) => `${l.name} is ${l.value}`)
      .join(' and ');
    return {
      message: [
        `From here on ${says}, to the end of ${first.until}. For a stretch only, put a settings block around its steps.`,
        ...held,
      ].join(' '),
    };
  },
});

// ---------- the locked grammar ----------

// `it` reaches the step it is nested in only through a colon with a subject: under a
// subjectless header (repeat 3 times:) it has nothing to point at, a save-time error.
defineHint({
  id: 'it-reach',
  about: '"it" under a header with no subject',
  check(steps, i) {
    if (!i) return undefined;
    const bad = checkItReach([
      { sentence: steps[i - 1].sentence, children: [{ sentence: steps[i].sentence }] },
    ]);
    return bad.length && steps[i - 1].sentence.trim().endsWith(':') ? { message: bad[0].message } : undefined;
  },
});
