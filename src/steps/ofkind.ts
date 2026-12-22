// The kinds a definition says its values are (`gives: 'money'`, a parameter's `kind: 'red/blue'`), written
// as a slot of a line writes them and read by the one reader there is (the grammar's).
import { type Definitions, kindsWritten, slotWritten, takes, wordsFor } from '../backbone/index.ts';
import { globalDefinition, onGives } from '../data/index.ts';
import { asKind, type OfKind } from '../lexicon/index.ts';
import { PbError } from '../registry/index.ts';
import { FUNCTION_DEFS, onCall } from './blocks.ts';
import { onGivenKinds, stepEngine } from './core.ts';

const read = new WeakMap<Definitions, Map<string, OfKind>>();

/** The kinds a definition writes, by the grammar in force. */
function kindsOf(written: string): OfKind {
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

/** A value as the kind a definition writes; `says` starts the refusal, and names the definition. */
function ofKind(v: unknown, written: string, says: string): unknown {
  let kinds: OfKind;
  try {
    kinds = kindsOf(written);
  } catch (e) {
    if (!(e instanceof PbError)) throw e;
    throw new PbError(e.code, `${says} ${JSON.stringify(written)}: ${e.message}`, {
      ...(e.possibleCause ? { possibleCause: e.possibleCause } : {}),
    });
  }
  return asKind(v, kinds, says);
}

onGives((v, gives, name) => ofKind(v, gives, `${name} gives`));
onCall({
  takes: (v, p, name) => ofKind(v, p.kind, `the ${p.name} of $${name} is`),
  gives: (v, gives, name) => ofKind(v, gives, `$${name} gives`),
});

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
  const gives = call ? FUNCTION_DEFS.get(call)?.gives : globalDefinition(r)?.gives;
  return gives === undefined ? undefined : slotWritten(`'${gives}: {{x}}'`)?.kinds;
});
