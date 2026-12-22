// Whether a word of a line means anything where it stands: the one answer, asked by the reader of
// every word a line holds (`Engine.meansNothing`), so a line is never read as if a word of it were
// not there. A shipped word means what PlayBlocks says of it. A word a project adds in its
// grammar.json is only a place in the line until something gives it a meaning, and each kind of word
// gets it its own way:
//
//   an adverb that compares   a comparison modifier of its name
//   an adverb of an action    its tag: `path` (how the mouse gets there) or `timing` (looks once)
//   a state                   the type it is asked of, one of its variants, a type it is a kind of, a
//                             profile or the project says how it shows
//   a comparing word          a coupling of its name, or the type's own `words` part
//   a place word              a coupling of its name, for a value on its right; between two things
//                             only the shipped ones are told
//   a how-many word           a quantifier of its name
//   an order word             a coupling of its name, for a value on its right; in front of a number
//                             of things only the shipped ones say how many
//   a unit, a measure         the units of a kind of value in force (an amount of time: `duration`)
//   a type                    the project's own element type, or its own kind of value
//   an article, an actor with no name, a position, an option of a save, a run, a track or an end
//                             nothing yet: only what PlayBlocks ships does anything there
//
// A condition word is the branch or the loop its template says, and an actor with a name is that user.
// A verb gets its meaning from its binder and a mode word from what it says of a failure: a line
// that holds one with none is refused as it is bound (bind.ts).
//
// Meanings given in the project's code (`blocks/`) are in force only where that code has run: in a
// test. A tool that reads a line without running the project's code (parse, check, the Workbench)
// cannot tell what the code gives, so a word the code names is taken to mean something there. The
// same holds for a state where the project's own types have not been read. What passes here and has
// no meaning after all stops the step when it runs (seen.ts, lexrun.ts).
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { type Asked, DEFINITIONS, type Definitions, type SaidOf, type Unmeant } from '../backbone/index.ts';
import {
  getCategory,
  slotOf,
  stateAskedOf,
  stateRow,
  tellsState,
  typesTelling,
  typeTags,
} from '../element-types/index.ts';
import {
  countWordOf,
  definitionOf,
  profilesInForce,
  spanUnit,
  unitFamily,
  valueTypeDef,
} from '../lexicon/index.ts';
import { blocksDir, blocksRan } from './blocks.ts';

type Why = Pick<Unmeant, 'message' | 'cause'>;

const tagsIn = (defs: Definitions, kind: string, key: string): readonly string[] =>
  defs.words.find((w) => w.kind === kind && w.key === key)?.tags ?? [];

const shippedWords = new Set(
  DEFINITIONS.words.filter((w) => !w.tags?.includes('reserved')).map((w) => `${w.kind}:${w.key}`),
);

/** What a comparing word may hold, for a meaning given only for one of them. */
const HOLDS = [undefined, 'text', 'number', 'regex', 'element'] as const;

/** Whether the lexicon has a meaning for a word where it is used, whatever it holds. */
const defined = (kind: 'modifier' | 'coupling' | 'quantifier', word: string, type?: string): boolean =>
  HOLDS.some((holds) =>
    definitionOf(kind, word, {
      profiles: profilesInForce(),
      ...(type ? { type } : {}),
      ...(holds ? { holds } : {}),
    }),
  );

/** Whether a comparing word means something, for a word the grammar keeps a place for (`where`) too. */
export const comparesHere = (word: string, type?: string): boolean =>
  defined('coupling', word, type) || !!slotOf(type, 'words', word);

/** The type of the thing a word is said of: the thing's own, or the thing's a part is read from. */
const thingOf = (said: SaidOf): string | undefined =>
  said.is === 'thing' ? said.type : said.is === 'value' && said.owner ? thingOf(said.owner) : undefined;

const an = (name: string): string => `${/^[aeiou]/i.test(name) ? 'an' : 'a'} ${name}`;

/** What is known where a line is read. */
interface Known {
  /** The grammar in force. */
  defs: Definitions;
  /** The project's folder. */
  cwd: string;
  /** Whether the project's own types have been read in this process: they are types, and may say how a state shows. */
  types: boolean;
}

/** Why a word a line holds means nothing where it stands; undefined when it means something, or may. */
export function meansNothing(q: Asked, { defs, cwd, types }: Known): Why | undefined {
  const { kind, key } = q;
  if (kind === 'state') {
    if (!types && !stateRow(key)) return undefined;
    for (const said of q.of) {
      const why = stateSaysNothing(key, said);
      if (why && !namedInCode(key, cwd)) return why;
    }
    return undefined;
  }
  if (shippedWords.has(`${kind}:${key}`)) return undefined;
  if (!types && (kind === 'type' || kind === 'valuetype')) return undefined;
  const why = saysNothing(q, defs);
  return why && !namedInCode(key, cwd) ? why : undefined;
}

const nothing = (key: string, cause: string, of = ''): Why => ({
  message: `\`${key}\` has no meaning ${of}in this profile`,
  cause: `this may be because ${cause}`,
});

function stateSaysNothing(key: string, said: SaidOf): Why | undefined {
  const type = thingOf(said);
  const row = stateRow(key);
  if (row) {
    // A state a value has (`true`, `resolved`) is asked of a value, not of what is on the screen.
    const ofValue = stateAskedOf(key).includes('value') && !stateAskedOf(key).includes('element');
    const onScreen =
      !!type && said.is === 'thing' && (!getCategory(type) || typeTags(type).includes('placed'));
    return ofValue && onScreen
      ? nothing(
          key,
          `\`${key}\` is asked of a value, and ${an(type)} is a thing on the page; a value read from it can be asked (the ${type} text is ${key})`,
          `for ${an(type)} `,
        )
      : undefined;
  }
  // A type nothing here defines may be one the project's code makes: known when the step runs.
  if (type && !getCategory(type)) return undefined;
  // Any element may be of a type that tells it: known when the step runs, and asked again there.
  const any = !type || type === 'Element';
  if (tellsState(key, any ? undefined : type)) return undefined;
  const tell = typesTelling(key);
  if (any && tell.length) return undefined;
  return nothing(
    key,
    tell.length
      ? `only ${tell.join(' and ')} ${tell.length > 1 ? 'say' : 'says'} how it shows (the \`states\` part of a type, or "state:${key}": { "shows": "<selector>" } in a grammar.json for every type)`
      : `the grammar in force adds the state \`${key}\` and nothing says how it shows ("state:${key}": { "shows": "<selector>" } under meanings in a grammar.json, or the \`states\` part of a type)`,
    any ? '' : `for ${an(type)} `,
  );
}

function saysNothing(q: Asked, defs: Definitions): Why | undefined {
  const { kind, key } = q;
  const adds = (what: string) =>
    `the grammar in force adds the ${what} \`${key}\` and nothing says what it does`;
  const type = q.of.map(thingOf).find(Boolean);
  switch (kind) {
    case 'adverb': {
      const tags = tagsIn(defs, kind, key);
      const before = q.of[0];
      if (tags.includes('timing') || defined('modifier', key)) return undefined;
      if (before?.is === 'word' && before.kind === 'verb')
        return tags.includes('path')
          ? undefined
          : nothing(key, `${adds('adverb')} to an action (its tag does: path or timing)`);
      return nothing(
        key,
        `${adds('adverb')} ("modifier:${key}": { "like": "loosely" } under meanings in a grammar.json, or defineDefinition('modifier', '${key}', …) in the project's blocks/)`,
      );
    }
    case 'claimverb':
    case 'order':
    case 'relation': {
      if (q.counts)
        return countWordOf(key)
          ? undefined
          : nothing(
              key,
              `${adds('order word')}: how many of a thing there are is told only by the shipped order words (at least, at most, more than, fewer than, exactly)`,
              'in front of a number of things ',
            );
      if (kind === 'relation' && q.holds === 'thing')
        return nothing(
          key,
          `${adds('place word')}: where one thing stands to another is told only by the shipped place words`,
        );
      if (comparesHere(key, type)) return undefined;
      return nothing(
        key,
        `${tagsIn(defs, kind, key).includes('reserved') ? `\`${key}\` is reserved: a profile gives it a meaning` : adds('comparing word')} (defineDefinition('coupling', '${key}', …) in the project's blocks/)`,
      );
    }
    case 'quantifier':
      if (defined('quantifier', key, type)) return undefined;
      return nothing(
        key,
        `${adds('how-many word')} ("quantifier:${key}": { "atLeast": 2 } under meanings in a grammar.json)`,
      );
    case 'article':
      return nothing(
        key,
        `${adds('article')}: only \`the\` (the one meant) and \`a\` (the first that fits) do`,
      );
    case 'actor':
      return nothing(key, `${adds('actor')}: a user is named after \`User\` (User "Ada" clicks …)`);
    case 'position':
      return nothing(
        key,
        `${adds('position')}: only the shipped ones pick by place (first, last, next, previous, a number)`,
      );
    case 'unit':
      return spanUnit(key) === undefined
        ? nothing(key, `the grammar in force adds the unit \`${key}\` and nothing says how long it is`)
        : undefined;
    case 'measure':
      return unitFamily(key)
        ? undefined
        : nothing(
            key,
            `the grammar in force adds the measure \`${key}\` and no kind of value in force is measured in it`,
          );
    case 'type':
      return getCategory(key)
        ? undefined
        : nothing(
            key,
            `the grammar in force adds the type \`${key}\` and nothing says how one is found (its entry in a *.selectors.yaml, or registerCategory('${key}', …) in the project's blocks/)`,
          );
    case 'valuetype':
      return valueTypeDef(key)
        ? undefined
        : nothing(
            key,
            `the grammar in force adds the kind of value \`${key}\` and nothing says how one is written (its entry in valuetypes.selectors.yaml, or defineValueType({ name: '${key}', … }) in the project's blocks/)`,
          );
    case 'saveoption':
    case 'runoption':
    case 'endoption':
    case 'trackoption':
      return nothing(key, `${adds('option')}: only the options PlayBlocks ships do anything yet`);
    default:
      return undefined;
  }
}

/** The calls of the library that give words and types their meanings in code. */
const DEFINERS = /\b(defineDefinition|registerCategory|defineValueType)\s*\(/;

/** The blocks folders of a project: its own, and each profile's. */
function blocksFolders(cwd: string): string[] {
  const out = [blocksDir(cwd)];
  const walk = (dir: string, depth: number): void => {
    if (depth > 6 || !existsSync(dir)) return;
    for (const n of readdirSync(dir)) {
      const p = join(dir, n);
      if (n.startsWith('.') || !statSync(p).isDirectory()) continue;
      if (n === 'blocks') out.push(p);
      else walk(p, depth + 1);
    }
  };
  walk(join(cwd, 'profiles'), 0);
  return out;
}

const texts = new Map<string, { mtime: number; text: string }>();

/**
 * Whether code of the project that has not run in this process gives meanings and names a word
 * (`defineDefinition('modifier', 'accent-blindly', …)` in blocks/): what it says of the word is
 * then not known here.
 */
function namedInCode(word: string, cwd: string): boolean {
  const named = (dir: string): boolean => {
    if (!existsSync(dir)) return false;
    return readdirSync(dir).some((n) => {
      if (n.startsWith('.') || n === 'node_modules') return false;
      const p = join(dir, n);
      const st = statSync(p);
      if (st.isDirectory()) return named(p);
      if (!/\.[cm]?[jt]s$/.test(n)) return false;
      let had = texts.get(p);
      if (had?.mtime !== st.mtimeMs)
        texts.set(p, (had = { mtime: st.mtimeMs, text: readFileSync(p, 'utf8') }));
      const written = [`'${word}'`, `"${word}"`, `\`${word}\``, `${word}:`];
      return DEFINERS.test(had.text) && written.some((w) => had.text.includes(w));
    });
  };
  return blocksFolders(cwd).some((dir) => !blocksRan(dir) && named(dir));
}
