// `plus` and `minus`, in a step and in an expression, on a value that has a type: what its type says can
// be added to it (`adds`), and what comes of it, which is of the left side's type and written that type's
// way.
import { PbError, withArticle } from '../registry/index.ts';
import { isBareNumber, keptAs, plainOf, readValue, shown, textOf, typeOf } from './reading.ts';
import { lineOf, partOf, type ValueTypeDef } from './valuetypes.ts';

const addsOf = (type: string | undefined) => Object.entries((type && partOf(type, 'adds')) ?? {});

/**
 * The nearest type on a line a plain form is one of: a variant that is stricter than its parent may
 * leave the sum out.
 */
const holding = (line: ValueTypeDef[], plain: unknown): ValueTypeDef =>
  line.find((_, i) => line.slice(i).every((d) => !d.narrows?.(plain))) ?? line.at(-1)!;

/** An amount as the kind a type takes, and how the type adds it; undefined where it takes none like it. */
function amountOf(type: string, amount: unknown) {
  for (const [kind, add] of addsOf(type)) {
    // A bare number says no unit: it is a number, and an amount of time or of data in any unit.
    if (isBareNumber(amount) && !lineOf(kind).some((d) => d.name === 'number')) continue;
    const read = readValue(amount, kind);
    if (read.ok || read.could) return { kind, add, read };
  }
  return undefined;
}

/** One of a kind of value, as a sentence says it: money is not counted. */
const oneOf = (type: string): string => (type === 'money' ? type : withArticle(type));

/** An amount of a kind as a person writes it, with its unit (`90 minutes`). */
const withUnit = (kind: string): string =>
  Object.keys(lineOf(kind).find((d) => d.reads)?.reads ?? {})[0] ?? kind;

/**
 * Why nothing is added to a value (`said`, as a failure names it) or taken from it, by its type alone, or
 * why this amount is not; undefined where it may be. An amount known only later is left out.
 */
export function notAdded(
  said: string,
  type: string | undefined,
  sign: 1 | -1,
  amount?: { value: unknown },
): PbError | undefined {
  const word = sign === 1 ? 'added to' : 'taken from';
  const kinds = addsOf(type).map(([k]) => k);
  if (!type || !kinds.length)
    return new PbError(
      'E_INPUT',
      `nothing is ${word} ${said}: ${type ? `${oneOf(type)} takes nothing` : 'it is text'}`,
      {
        possibleCause: type
          ? 'this may be because another value stands on the left: what is on its right is added to it'
          : 'this may be because nothing says what it is: a value type reads it (date, money, number)',
      },
    );
  if (!amount || amountOf(type, amount.value)) return undefined;
  return new PbError(
    'E_INPUT',
    `${shown(textOf(amount.value))} is not ${word} ${oneOf(type)}, which takes ${kinds.map(oneOf).join(' or ')}`,
    isBareNumber(amount.value)
      ? { possibleCause: `this may be because the number says no unit ("${withUnit(kinds[0])}" does)` }
      : {},
  );
}

/** A value with an amount added to it, or taken from it (`sign` -1), by the value's own type. */
export function plus(v: unknown, amount: unknown, sign: 1 | -1): unknown {
  const type = typeOf(v);
  const by = type && amountOf(type, amount);
  if (!by) throw notAdded(shown(textOf(v)), type, sign, { value: amount });
  const line = lineOf(type);
  // One that could be two amounts is refused as it is read.
  const came = textOf(v);
  const plain = by.add(plainOf(v, type), by.read.ok ? by.read.plain : plainOf(amount, by.kind), sign, came);
  const { name } = holding(line, plain);
  const write = lineOf(name).find((d) => d.write)?.write ?? textOf;
  return keptAs({ type: name, original: write(plain, came), plain });
}
