// The kinds a definition says its values are (`gives: 'money'`, a parameter's `kind: 'red/blue'`, a flow's
// input), written as a slot of a line writes them and read by the one reader there is (the grammar's).
import { type Definitions, kindsWritten, slotWritten, takes, wordsFor } from '../backbone/index.ts';
import { getTestScope, globalDefinition, NamedElement, onGives, onInput, thingKept } from '../data/index.ts';
import { asKind, convert, type OfKind, standsFor, textOf, typeOf, valueTypeDef } from '../lexicon/index.ts';
import { PbError, withArticle } from '../registry/index.ts';
import { addSecret, hasReference } from '../template/index.ts';
import { onGivenKinds, stepEngine } from './core.ts';
import { onCall, projectFunctions } from './functions.ts';
import { elementsIn } from './itvalue.ts';
import { needDefinitions } from './profiles.ts';
import { secretName } from './secretname.ts';

const read = new WeakMap<Definitions, Map<string, OfKind>>();

/** The kinds a definition writes, by the grammar in force. */
export function kindsOf(written: string): OfKind {
  const { defs, compiled } = stepEngine();
  let by = read.get(defs);
  if (!by) read.set(defs, (by = new Map()));
  let k = by.get(written);
  if (!k) {
    const t = takes(defs, kindsWritten(defs, written));
    by.set(written, (k = { ...t, listed: [...t.listed, ...wordsFor(compiled.forms, t)] }));
  }
  return k;
}

/** A value as the kind a definition writes; `says` starts the refusal, and names the definition; `named`: a text may name a thing, as in what a definition gives. */
export function ofKind(v: unknown, written: string, says: string, named = false): unknown {
  let kinds: OfKind;
  try {
    kinds = kindsOf(written);
  } catch (e) {
    if (!(e instanceof PbError)) throw e;
    throw new PbError(e.code, `${says} ${JSON.stringify(written)}: ${e.message}`, {
      ...(e.possibleCause ? { possibleCause: e.possibleCause } : {}),
    });
  }
  if (!(v instanceof NamedElement)) return asKind(v, { ...kinds, named }, says);
  // An element is itself where its type is asked for, or anything is; else it is the value it holds.
  const { type, is, description } = thingKept(v);
  const { things = [], values = [] } = kinds;
  if (values.includes('data') || things.some((t) => t === type || is?.(t))) return v;
  if (values.length || kinds.listed?.length) return asKind(standsFor(v), { ...kinds, things: [] }, says);
  throw new PbError(
    'E_INPUT',
    `${says} ${things.map(withArticle).join(' or ')}, and this is ${description}`,
    {
      possibleCause: `this may be because it is of another type (${type})`,
    },
  );
}

/** Whether a value is of a kind, written as a definition writes one: an element by what it is, never by what it says. */
export function holdsKind(v: unknown, written: string): boolean {
  const kinds = kindsOf(written);
  if (kinds.values?.includes('data')) return true;
  if (v instanceof NamedElement) {
    const { type, is } = thingKept(v);
    return !!kinds.things?.some((t) => t === type || is?.(t));
  }
  try {
    asKind(v, { ...kinds, things: [] }, '');
    return true;
  } catch {
    return false;
  }
}

onGives((v, gives, name) => ofKind(v, gives, `${name} gives`, true));
/** What a run gives an input of what it runs, as the kind that says it is. */
export const inputOf = (v: unknown, { name, kind, what }: { name: string; kind: string; what: string }) =>
  ofKind(v, kind, `the ${name} of ${what} is`);
/** One thing an input may be set to, as a line writes it: a word written out, a value of a type, a thing of one. */
interface Fill {
  group: 'words' | 'values' | 'things';
  kind: string;
  text: string;
}

/**
 * What an input of a kind may be set to: each value type as it says it is written, three of its ways at
 * most. Where the input takes several types, a text may be of more than one of them, or be taken for
 * another or for none: it stands there with its type behind it, and one that no type settles is left out.
 */
export function fillsOf(written: string): Fill[] {
  const { listed = [], values = [], things = [] } = kindsOf(written);
  const text = (x: string) => JSON.stringify(x);
  /** What the input holds once it is set to a value: which type it is of, and its text. */
  const held = (v: unknown): string | undefined => {
    try {
      const got = inputOf(v, { name: '', kind: written, what: '' });
      return JSON.stringify([typeOf(got) ?? 'text', textOf(got)]);
    } catch {
      return undefined;
    }
  };
  const fills = [
    ...listed.map((w): Fill => ({ group: 'words', kind: w, text: text(w) })),
    ...values.flatMap((kind) => {
      const ways = Object.keys(valueTypeDef(kind)?.reads ?? {}).slice(0, 3);
      return (ways.length ? ways : ['…']).flatMap((w): Fill[] => {
        if (values.length + things.length + listed.length === 1)
          return [{ group: 'values', kind, text: text(w) }];
        const typed = held(convert(w, kind));
        if (typed === undefined) return [];
        return [{ group: 'values', kind, text: held(w) === typed ? text(w) : `${text(w)} ${kind}` }];
      });
    }),
    ...things.map((kind): Fill => ({ group: 'things', kind, text: `the "…" ${kind}` })),
  ];
  return fills.filter((f, i) => fills.findIndex((x) => x.text === f.text) === i);
}

/**
 * What a line gives a definition under a name, handed on as a secret where the name says it is one; `as` gives
 * it the kind it says there. Several things (`every Row …`) are each of the kind.
 */
export function handedIn(v: unknown, name: string, as: (x: unknown) => unknown): unknown {
  // One called "password" is given a secret, as a field of that name is.
  const owner = getTestScope();
  if (typeof v === 'string' && !hasReference(v) && secretName(name)) addSecret(v, owner ? { owner } : {});
  // A type of the project's is a kind too, whether or not a line has read its types yet.
  needDefinitions(process.cwd());
  const several = Array.isArray(v) ? elementsIn(v) : [];
  return several.length ? several.map(as) : as(v);
}
onInput(async (v, input) => handedIn(v, input.name, (x) => inputOf(x, input)));
onCall(ofKind);

/** The call a reference is and nothing more (`$fee(order.total)`): the function's name. */
const CALL = /^\$([A-Za-z_]\w*)\(/;
function lone(ref: string): string | undefined {
  const name = CALL.exec(ref)?.[1];
  if (!name) return undefined;
  let depth = 0;
  let quote = '';
  for (let i = ref.indexOf('('); i < ref.length; i++) {
    const c = ref[i];
    if (quote) {
      if (c === '\\') i++;
      else if (c === quote) quote = '';
    } else if (c === '"' || c === "'") quote = c;
    else if (c === '(') depth++;
    else if (c === ')' && --depth === 0) return i === ref.length - 1 ? name : undefined;
  }
  return undefined;
}

// Where a reference is one definition's value and nothing more, its line knows what kind that is.
onGivenKinds((ref) => {
  const r = ref.trim();
  const call = lone(r);
  const gives = call ? projectFunctions().get(call)?.gives : globalDefinition(r)?.gives;
  return gives === undefined ? undefined : slotWritten(`'${gives}: {{x}}'`)?.kinds;
});
