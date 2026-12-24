// A custom step as the grammar knows it: the words a project's definition gives one, with each slot in
// parentheses (`apply discount to (row: Row) in (colour: color)`), and whether a line that writes one
// (`'(apply discount to (the "Ada" Row) in (red))'`) says the words of one in force and fills each slot with
// what it takes. Four templates read every custom step of every project, so a project's steps add nothing
// to the proof: which there are is handed in (`Engine.customSteps`), as the readings of the value types are.
import { editDistance, withArticle } from '../registry/index.ts';
import { opensReference } from '../template/index.ts';
import type { Engine, Reading, ReadingNode } from './engine.ts';
import { given, kindSaid, mayFill, type SaidOf, saidOf } from './fits.ts';
import { customStepAt, customStepsIn, type CustomWritten } from './quoted.ts';
import { kindsWritten, plainOf, type SlotKind, type SlotTakes, takes } from './slots.ts';

/** A slot of a custom step: its name, and the kind of what fills it, written as a slot of a line writes one. */
interface CustomSlot {
  name: string;
  kind: string;
}

/** A custom step by its words. */
export interface CustomStep {
  /** Its words as its definition gives them. */
  name: string;
  /** Its words with every slot emptied (`apply discount to () in ()`): two that have the same are one step. */
  key: string;
  /** Its fixed words and its slots, in order. */
  pieces: ({ words: string } | CustomSlot)[];
}

/** The slots of a custom step, in order. */
export const customSlots = (step: CustomStep): CustomSlot[] =>
  step.pieces.filter((p): p is CustomSlot => 'name' in p);

/** The words and the slots of a custom step as one text: a space between each two, and none before a comma. */
export const customText = (parts: string[]): string =>
  parts
    .map((x) => x.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join(' ')
    .replace(/ (?=[,.;:!?])/g, '');

/** The words written for a custom step with each slot emptied, whatever stands in it. */
export const customKey = (said: string): string =>
  customText(said.split(/(\([^()]*\))/).map((x, i) => (i % 2 ? '()' : x)));

/** The keys of the custom steps a line writes, by its marks alone. */
export const customStepsWritten = (line: string): string[] =>
  customStepsIn(line).map((pieces) => customKey(pieces.map((p) => (p.slot ? '()' : p.text)).join(' ')));

/** Names that a slot's own code cannot take it by: words of JavaScript, and `it`, which is what the phrase before gave. */
const NO_NAMES = new Set(
  `it them await break case catch class const continue debugger default delete do else enum eval export extends
  false finally for function if implements import in instanceof interface let new null package private protected
  public return static super switch this throw true try typeof var void while with yield arguments`.split(
    /\s+/,
  ),
);
/** Whether a slot of a custom step may be called so: its code takes it by its name, and a step in it as {{name}}. */
export const slotName = (name: string): boolean => /^[A-Za-z_]\w*$/.test(name) && !NO_NAMES.has(name);

/** What the fixed words may not hold beside a reference: a quote mark that opens a quote, a parenthesis. */
const MARKS = /["“”`()]|(?<!\p{L})['‘’]/u;
const markIn = (text: string): string | undefined =>
  MARKS.exec(text)?.[0] ?? (text.split('').some((_, i) => opensReference(text, i)) ? '{{' : undefined);

/** The words a definition gives a custom step, cut into fixed words and slots; why not, where they are none. */
export function customStepWords(said: string): CustomStep | { problem: string } {
  const pieces: CustomStep['pieces'] = [];
  const names = new Set<string>();
  for (const [i, text] of said.split(/(\([^()]*\))/).entries()) {
    if (i % 2 === 0) {
      const mark = markIn(text);
      if (mark === '(' || mark === ')')
        return {
          problem: `a parenthesis of "${said}" opens or closes no slot: each slot stands in its own, (row: Row)`,
        };
      if (mark)
        return {
          problem: `its fixed words hold ${mark}, which begins something else in a line: of the quote marks, only an apostrophe right after a letter may stand there`,
        };
      if (text.trim()) pieces.push({ words: text.replace(/\s+/g, ' ').trim() });
      continue;
    }
    const [, name, kind] = /^\(\s*([^:]*?)\s*(?::([\s\S]*))?\)$/.exec(text) as RegExpExecArray;
    if (!/^[A-Za-z_]\w*$/.test(name))
      return {
        problem: `${text} is no slot: a slot is its name (letters, digits and _) and the kind it takes, (row: Row)`,
      };
    if (!slotName(name))
      return {
        problem:
          name === 'it' || name === 'them'
            ? `no slot is called "${name}": that is what the phrase before gave, in the steps of its code too`
            : `no slot is called "${name}": its code takes it by that name, and "${name}" is a word of JavaScript`,
      };
    if (!kind?.trim())
      return { problem: `its slot "${name}" says no kind: (${name}: Row), or (${name}: data) for anything` };
    if (names.has(name)) return { problem: `two of its slots are called "${name}"` };
    names.add(name);
    pieces.push({ name, kind: kind.trim() });
  }
  if (!pieces.some((p) => 'words' in p && /\p{L}/u.test(p.words)))
    return { problem: `"${said}" has no words of its own beside its slots` };
  return { name: said, key: customKey(said), pieces };
}

/** The kinds a slot of a custom step takes: things and values, and never a word of the line or nothing at all. */
export function customTakes(
  engine: Pick<Engine, 'defs'>,
  slot: CustomSlot,
): SlotKind[] | { problem: string } {
  const kinds = kindsWritten(engine.defs, slot.kind);
  const no = kinds.find((k) => k.is === 'word' || k.is === 'none');
  return no
    ? {
        problem: `its slot "${slot.name}" takes ${no.name}, and a slot of a custom step holds a thing or a value`,
      }
    : kinds;
}

/** The words that the slot a custom step has at a piece lists itself (`on/off/all`); none where the line writes none in force. */
export function listedThere(
  { defs, customSteps }: Pick<Engine, 'defs' | 'customSteps'>,
  written: CustomWritten,
  k: number,
): string[] {
  const step = customSteps?.get(customKey(written.map((p) => (p.slot ? '()' : p.text)).join(' ')));
  const slot = step && customSlots(step)[written.slice(0, k).filter((p) => p.slot).length];
  if (!slot) return [];
  try {
    return kindsWritten(defs, slot.kind).flatMap((x) => (x.is === 'listed' ? [x.name] : []));
  } catch {
    // A kind there is none of is the definition's to say.
    return [];
  }
}

// ---------- a custom step in a line ----------

type N = ReadingNode;
const isNode = (r: unknown): r is N => !!r && typeof r === 'object' && !Array.isArray(r) && 'is' in r;
const baseOf = (n: N): string => n.is.split('/')[0];

/** What a line fills a slot of a custom step with (`node`, the slot's own piece): plain words, a value as they are written, or a thing or a value of the line. */
type CustomFill = { node: ReadingNode } & ({ plain: string } | { piece: Reading });

/** A custom step as a line writes it: its key, and what it fills each slot with, in order. */
interface CustomRead {
  at: number;
  key: string;
  fills: CustomFill[];
}

/** The custom step an action of a reading is; undefined for any other. */
export function customRead(n: N): CustomRead | undefined {
  if (baseOf(n) !== 'action.custom') return undefined;
  const all = n.parts as N;
  const parts = baseOf(all) === 'custom.parts' ? (all.items as N[]) : [all];
  return {
    at: n.at,
    key: customKey(parts.map((p) => (typeof p.words === 'string' ? p.words : '()')).join(' ')),
    fills: parts
      .filter((p) => baseOf(p) === 'custom.slot')
      .map((p) =>
        typeof p.plain === 'string' ? { node: p, plain: p.plain } : { node: p, piece: p.fill as Reading },
      ),
  };
}

/** Every custom step in a reading, in the order written. */
export function customsIn(r: unknown, out: CustomRead[] = []): CustomRead[] {
  if (Array.isArray(r)) for (const x of r) customsIn(x, out);
  else if (isNode(r)) {
    const one = customRead(r);
    if (one) out.push(one);
    else for (const [k, v] of Object.entries(r)) if (k !== 'is' && k !== 'at') customsIn(v, out);
  }
  return out;
}

/** Why a line's custom step is none in force, or a slot of it takes another kind; `instead`: the line with the nearest one's words, or with what fills the slot as a text. */
export function customProblem(
  engine: Engine,
  line: string,
  reading: Reading,
): { at: number; message: string; instead?: string[] } | undefined {
  const { customSteps } = engine;
  if (!customSteps) return undefined;
  for (const c of customsIn(reading)) {
    const step = customSteps.get(c.key);
    if (!step) {
      const near = nearest(c.key, [...customSteps.values()]);
      return {
        at: c.at,
        message: `no custom step "${c.key}"${near.length ? `; did you mean "${near[0].key}"?` : ' is defined in the profiles in force'}`,
        instead: [...near.flatMap((s) => withWordsOf(line, c, s) ?? []), ...inQuotes(line, c)],
      };
    }
    for (const [i, slot] of customSlots(step).entries()) {
      const why = misfit(engine, slot, c.fills[i]);
      const there = why && customStepAt(line, c.at)?.pieces.filter((p) => p.slot)[i];
      if (why)
        return {
          at: c.fills[i].node.at,
          message: why,
          ...(there ? { instead: slotInQuotes(line, there) } : {}),
        };
    }
  }
  return undefined;
}

/** The custom steps whose words are spelt nearly like these, the nearest first: a letter off in every six or so. */
function nearest(key: string, all: CustomStep[]): CustomStep[] {
  const most = Math.max(2, Math.floor(key.length / 6));
  return all
    .map((step) => ({ step, off: editDistance(step.key.toLowerCase(), key.toLowerCase(), most) }))
    .filter((x) => x.off <= most)
    .sort((a, b) => a.off - b.off)
    .slice(0, 3)
    .map((x) => x.step);
}

/** The line with a custom step's own words in place of those written, where both have as many slots. */
function withWordsOf(line: string, c: CustomRead, step: CustomStep): string | undefined {
  const there = customStepAt(line, c.at);
  const slots = there?.pieces.filter((p) => p.slot).map((p) => line.slice(p.at, p.end));
  if (!there || slots?.length !== customSlots(step).length) return undefined;
  const words = customText(step.pieces.map((p) => ('name' in p ? slots.shift()! : p.words)));
  return `${line.slice(0, c.at)}'(${words})'${line.slice(there.end)}`;
}

/** The line with it as a text, which goes in double quotes, where it has no slot. */
function inQuotes(line: string, c: CustomRead): string[] {
  const { end } = customStepAt(line, c.at) ?? {};
  return end === undefined || c.fills.length
    ? []
    : [`${line.slice(0, c.at)}${plainOf(line.slice(c.at + 1, end - 1))}${line.slice(end)}`];
}

/** The line with what fills a slot of a custom step in quotes, where it is words, a number, a date or an amount alone: they may be a value. */
export function slotInQuotes(text: string, { at, end }: { at: number; end: number }): string[] {
  const said = text.slice(at + 1, end - 1).trim();
  return /[\p{L}\p{N}]/u.test(said) && !/["'{}()[\]]/.test(said)
    ? [`${text.slice(0, at)}(${plainOf(said)})${text.slice(end)}`]
    : [];
}

/** Why what a line fills a slot with is of none of the slot's kinds; undefined where it may be, or only the run can tell. */
function misfit(engine: Engine, slot: CustomSlot, fill: CustomFill): string | undefined {
  if (!engine.mayBe) return undefined;
  let kinds: SlotKind[] | { problem: string };
  try {
    kinds = customTakes(engine, slot);
  } catch {
    // A kind there is none of is the definition's to say.
    return undefined;
  }
  if ('problem' in kinds) return undefined;
  const may = takes(engine.defs, kinds);
  const said: SaidOf[] = 'plain' in fill ? [{ is: 'value', written: fill.plain }] : saidOf(fill.piece);
  const no = said.map((s) => given(engine, s)).find((s) => !mayBeOf(engine, s, may));
  if (!no) return undefined;
  const names = kinds.map((k) =>
    k.is === 'listed'
      ? JSON.stringify(k.name)
      : k.is === 'tag'
        ? `what carries @${k.name}`
        : withArticle(k.name),
  );
  const all = names.length > 1 ? `${names.slice(0, -1).join(', ')} or ${names.at(-1)}` : names[0];
  return `(${slot.name}) takes ${all}, and this is ${came(engine, no)}`;
}

/** Whether what a line names may be of the kinds a slot takes, as far as the line tells. */
function mayBeOf(engine: Engine, said: SaidOf, may: SlotTakes): boolean {
  const asked = (x: Parameters<NonNullable<Engine['mayBe']>>[0]) => engine.mayBe!(x, may);
  if (said.is === 'slot') {
    const all = mayFill(engine, said.slot);
    return !all.length || all.some((x) => mayBeOf(engine, x, may));
  }
  if (said.is === 'thing') return asked({ thing: said.type });
  if (said.is !== 'value') return true;
  const type = kindSaid(engine, said);
  if (type !== undefined) return asked({ type });
  if (said.member !== undefined || said.written === undefined) return true;
  return asked(said.number ? { number: said.written } : { written: said.written });
}

/** What a line fills a slot with, in words. */
const came = (engine: Engine, said: SaidOf): string => {
  if (said.is === 'thing') return withArticle(said.type);
  if (said.is === 'slot') return `what fills ${said.slot.written}`;
  const type = said.is === 'value' ? kindSaid(engine, said) : undefined;
  if (type !== undefined) return withArticle(type);
  if (said.is === 'value' && said.number) return `the number ${said.written}`;
  return said.is === 'value' ? `the value ${JSON.stringify(said.written ?? '')}` : 'something else';
};
