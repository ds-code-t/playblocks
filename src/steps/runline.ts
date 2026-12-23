// A line that runs a flow, a test or a service call, by its parts: what the run block draws a field for.
// The parts are read off the line's own reading, and the words around each are the grammar's writer's, so
// the block writes the line as the grammar does and knows no word of its own.
import { isDeepStrictEqual } from 'node:util';
import {
  type Engine,
  type Reading,
  type ReadingNode as N,
  readingEnd,
  writeReading,
} from '../backbone/index.ts';
import { bindLine } from './bind.ts';
import type { Plan } from './grammar.ts';
import { type RunParts, runText, type RunWords } from './runtext.ts';

const isNode = (x: unknown): x is N => !!x && typeof x === 'object' && 'is' in x;
const idOf = (n: N): string => n.is.split('/')[0];

/** The kind of options a verb of the grammar that runs something takes. */
type Options = 'RunOpts' | 'CallOpts';

/** The verbs that run something, each with the kind of options it takes: a variant's are those of the verb it is one of. */
function runVerbs({ defs }: Engine): [word: string, takes: Options][] {
  const verbs = defs.words.filter((w) => w.kind === 'verb');
  const taken = (key: string | undefined): Options | undefined => {
    const w = verbs.find((v) => v.key === key);
    const o = w?.uses?.map((u) => u.accepts?.O).find((x) => x === 'RunOpts' || x === 'CallOpts');
    return (o as Options | undefined) ?? (w?.variantOf ? taken(w.variantOf) : undefined);
  };
  return verbs.flatMap((w) => {
    const o = taken(w.key);
    return o ? [[w.key, o] as [string, Options]] : [];
  });
}

/** A node of a reading made here, for the grammar's writer: it stands in no line. */
const made = (parts: { is: string } & Record<string, unknown>): N => ({ at: 0, ...parts }) as N;
/** A thing called by its name. */
const thing = (called: { type: string; name: string }): N =>
  made({ is: 'noun.thing', det: 'the', ...called });

/** What a verb of each kind runs, and its options in a row, as the grammar reads them. */
const SHAPE: Record<
  Options,
  {
    what: (name: string) => Reading;
    options: (items: Reading[], profile?: string) => N;
    map: (input: string) => N;
    inputs: (inputs: N) => N;
    /** The options that take nothing. */
    alone: (engine: Engine) => Reading[];
  }
> = {
  RunOpts: {
    what: (name) => name,
    options: (items, profile) =>
      made({
        is: profile ? 'runopts/using' : 'runopts',
        ...(items.length ? { list: items.length > 1 ? made({ is: 'runlist', items }) : items[0] } : {}),
        ...(profile ? { profile: thing({ type: 'Profile', name: profile }) } : {}),
      }),
    map: (input) => made({ is: 'runopt.input/map', input }),
    inputs: (inputs) => made({ is: 'runopt.input/named', inputs }),
    // One that nothing says what it does stands in no line.
    alone: ({ defs, meansNothing }) =>
      defs.words
        .filter((w) => w.kind === 'runoption' && !meansNothing?.({ kind: w.kind, key: w.key, at: 0, of: [] }))
        .map((w) => w.key),
  },
  CallOpts: {
    what: (name) => thing({ type: 'Service', name: name }),
    options: (items) => (items.length > 1 ? made({ is: 'callopts', items }) : (items[0] as N)),
    map: (input) => made({ is: 'callopt/input', input }),
    inputs: (inputs) => made({ is: 'callopt/named', inputs }),
    alone: () => [made({ is: 'callopt/context' })],
  },
};

const wordings = new WeakMap<Engine, Record<string, RunWords>>();

/** How each verb that runs something writes the parts of its line: the grammar's own words around each, by its writer. */
export function runWords(engine: Engine): Record<string, RunWords> {
  const have = wordings.get(engine);
  if (have) return have;
  const [NAME, ONE, TWO] = ['"a"', '"b"', '"c"'];
  const out = Object.fromEntries(
    runVerbs(engine).map(([word, takes]): [string, RunWords] => {
      const s = SHAPE[takes];
      const a = s.what(NAME);
      const line = (options?: N, key?: string): string =>
        writeReading(
          engine,
          made({
            is: 'step.act',
            action: options
              ? made({ is: 'action.options', word, a, options })
              : made({ is: 'action.do', word, obj: a }),
            ...(key ? { naming: made({ is: 'naming', name: key }) } : {}),
          }),
        );
      const bare = line();
      /** The words a part adds to the line, cut at what fills it. */
      const added = (whole: string, ...fills: string[]): string[] => {
        let rest = whole.slice(bare.length);
        const words = fills.map((f) => {
          const at = rest.indexOf(f);
          const before = rest.slice(0, at);
          rest = rest.slice(at + f.length);
          return before;
        });
        return [...words, rest];
      };
      const around = ([before, after]: string[]) => [before, after] as const;
      const input = (name: string, value: string) => made({ is: 'input/value', name, value });
      const two = made({ is: 'inputs', join: 'and', items: [input(ONE, '1'), input(TWO, '2')] });
      const [before, set, and] = added(line(s.options([s.inputs(two)])), ONE, '1', TWO, '2');
      const { runs } = bindLine(bare, engine).actions[0];
      return [
        word,
        {
          runs: takes === 'CallOpts' ? 'call' : (runs ?? 'flow'),
          name: around(bare.split(NAME)),
          map: around(added(line(s.options([s.map(ONE)])), ONE)),
          inputs: { before, set, and },
          options: Object.fromEntries(
            s.alone(engine).map((o) => {
              const text = line(s.options([o])).slice(bare.length);
              return [isNode(o) ? text.trim() : (o as string), text];
            }),
          ),
          ...(takes === 'RunOpts' ? { profile: around(added(line(s.options([], ONE)), ONE)) } : {}),
          as: around(added(line(undefined, ONE), ONE)),
        },
      ];
    }),
  );
  wordings.set(engine, out);
  return out;
}

/** What a plan says beside where it was read. */
const meaning = ({ sentence: _s, reading: _r, ...plan }: Plan): unknown =>
  JSON.parse(JSON.stringify(plan, (k, v) => (k === 'reading' ? undefined : v)));

/** The parts of a line that runs one thing; undefined for any other line, and for one that says more than its parts do. */
export function runPartsOf(plan: Plan, engine: Engine): RunParts | undefined {
  const { sentence, reading } = plan;
  if (!isNode(reading) || idOf(reading) !== 'step.act') return undefined;
  const act = reading.action as N;
  const words = runWords(engine)[(act.word as string) ?? ''];
  if (!words) return undefined;
  const written = (x: Reading): string =>
    isNode(x) ? sentence.slice(x.at, readingEnd(x) ?? sentence.length).trim() : String(x);
  /** The name a thing is called by (`the "admin" Profile`), or the text itself. */
  const nameOf = (x: Reading): string => (isNode(x) ? String(x.name ?? '') : String(x));
  const itemsOf = (x: unknown): Reading[] =>
    x === undefined ? [] : isNode(x) && Array.isArray(x.items) ? (x.items as Reading[]) : [x as Reading];
  const out: RunParts = {
    word: act.word as string,
    name: nameOf((act.obj ?? act.a) as Reading),
    inputs: [],
    options: [],
  };
  const options = act.options as N | undefined;
  const run = options && idOf(options) === 'runopts';
  for (const o of itemsOf(run ? options.list : options)) {
    if (isNode(o) && o.input !== undefined) out.map = written(o.input as Reading);
    else if (isNode(o) && o.inputs !== undefined)
      for (const i of itemsOf(o.inputs) as N[])
        out.inputs.push({ name: i.name as string, value: written(i.value as Reading) });
    else out.options.push(written(o));
  }
  if (run && options.profile !== undefined) out.profile = nameOf(options.profile as Reading);
  if (isNode(reading.naming)) out.as = reading.naming.name as string;
  // What the parts do not say (who does it, how, a thing described otherwise) is the line's alone.
  try {
    return isDeepStrictEqual(meaning(bindLine(runText(words, out), engine)), meaning(plan)) ? out : undefined;
  } catch {
    return undefined;
  }
}
