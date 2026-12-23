// The words a definition would give the custom step a typed line writes and no profile in force has: each
// slot named and told its kind from what the line fills it with. The Workbench offers to define it so.
import { type Engine, readThing } from './engine.ts';
import { given, kindSaid, saidOf } from './fits.ts';
import { customKey, customText, slotName } from './customstep.ts';
import { customStepsIn } from './quoted.ts';
import { onlyReference } from '../template/index.ts';

/** What closes a line that writes a custom step and is not typed to its end. */
const ENDS = ['', "'", ")'", "))'"];

/** The words of a new custom step, from a line that writes it; undefined where it writes none, or one in force. */
export function newStepWords(engine: Engine, line: string): string | undefined {
  const typed = ENDS.map((end) => customStepsIn(line.trimEnd() + end)).find((all) => all.length);
  const made = typed?.find(
    (ps) => !engine.customSteps?.has(customKey(ps.map((p) => (p.slot ? '()' : p.text)).join(' '))),
  );
  if (!made) return undefined;
  const taken = new Set<string>();
  const slot = ({ name: said, kind }: { name: string; kind: string }): string => {
    // A word its code cannot take it by is a value.
    const name = slotName(said) ? said : 'value';
    let one = name;
    for (let n = 2; taken.has(one); n++) one = `${name}${n}`;
    taken.add(one);
    return `(${one}: ${kind})`;
  };
  return customText(made.map((p) => (p.slot ? slot(slotOf(engine, p.text.slice(1, -1).trim())) : p.text)));
}

/** A type's name as a slot is called by it: `Radio Button` as `radioButton`. */
const called = (type: string): string =>
  type
    .split(/\W+/)
    .filter(Boolean)
    .map((w, i) => (i ? w[0].toUpperCase() : w[0].toLowerCase()) + w.slice(1))
    .join('');

/** A slot's name and kind, from what stands in it: a name it is given there, a thing's type, or any value. */
function slotOf(engine: Engine, text: string): { name: string; kind: string } {
  const own = /^([A-Za-z_]\w*)\s*:\s*(.+)$/s.exec(text);
  if (own) return { name: own[1], kind: own[2] };
  const typed = (name: string) =>
    engine.defs.words.find((w) => w.kind === 'type' && w.key.toLowerCase() === name.toLowerCase())?.key;
  // A reference, or one plain word, is what the slot is called.
  const name = (onlyReference(text) ?? text).split('.').at(-1)!.trim();
  if (/^[A-Za-z_]\w*$/.test(name)) return { name, kind: typed(name) ?? 'data' };
  const read = readThing(engine, text, { hints: false });
  const said = read.ok ? given(engine, saidOf(read.reading)[0]) : undefined;
  if (said?.is === 'thing') return { name: called(said.type), kind: said.type };
  const kind = said?.is === 'value' ? kindSaid(engine, said) : undefined;
  return kind && kind !== 'text' ? { name: called(kind), kind } : { name: 'value', kind: 'data' };
}
