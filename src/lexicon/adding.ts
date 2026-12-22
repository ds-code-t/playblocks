// `+` and `-` on a value that has a type: what its type says can be added to it (`adds`), and what comes
// of it, which is of the left side's type and written that type's way.
import { PbError, withArticle } from '../registry/index.ts';
import { isBareNumber, keptAs, plainOf, readValue, textOf, typeOf } from './reading.ts';
import { lineOf, partOf, type ValueTypeDef } from './valuetypes.ts';

const either = (kinds: string[]): string => kinds.map(withArticle).join(' or ');

/**
 * The nearest type on a line a plain form is one of: a variant that is stricter than its parent may
 * leave the sum out.
 */
const holding = (line: ValueTypeDef[], plain: unknown): ValueTypeDef =>
  line.find((_, i) => line.slice(i).every((d) => !d.narrows?.(plain))) ?? line.at(-1)!;

/** A value with an amount added to it, or taken from it (`sign` -1), by the value's own type. */
export function plus(v: unknown, amount: unknown, sign: 1 | -1): unknown {
  const type = typeOf(v);
  const line = type ? lineOf(type) : [];
  const word = sign === 1 ? 'added to' : 'taken from';
  const adds = Object.entries((type && partOf(type, 'adds')) ?? {});
  if (!adds.length)
    throw new PbError(
      'E_INPUT',
      `nothing is ${word} ${JSON.stringify(textOf(v))}: ${type ? `${withArticle(type)} takes nothing` : 'it is text'}`,
      {
        possibleCause: type
          ? 'this may be because another value stands on the left: what is on its right is added to it'
          : 'this may be because nothing says what it is: a value type reads it (date, money, number)',
      },
    );
  for (const [kind, add] of adds) {
    // A bare number says no unit, so added to a value of another kind it could be any (a date, and 3).
    if (isBareNumber(amount) && !line.some((d) => d.name === kind)) continue;
    const by = readValue(amount, kind);
    if (!by.ok) {
      if (by.could) plainOf(amount, kind);
      continue;
    }
    const plain = add(plainOf(v, type!), by.plain, sign);
    const { name } = holding(line, plain);
    const write = lineOf(name).find((d) => d.write)?.write ?? textOf;
    return keptAs({ type: name, original: write(plain), plain });
  }
  throw new PbError(
    'E_INPUT',
    `${JSON.stringify(textOf(amount))} is not ${word} ${withArticle(type!)}, which takes ${either(adds.map(([k]) => k))}`,
    isBareNumber(amount)
      ? { possibleCause: 'this may be because the number says no unit ("3 days" does)' }
      : {},
  );
}
