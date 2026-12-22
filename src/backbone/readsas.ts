// What a menu offers for a value of a line: the kinds it may be read as where it stands.
import { hasReference, onlyReference } from '../template/index.ts';
import { type Engine, read } from './engine.ts';
import { kindNames, slotWritten } from './slots.ts';
import { writeSlot } from './slottext.ts';

/** A kind that a value of a line may be read as, and the value written so. */
interface ReadAs {
  group: 'things' | 'values' | 'tags' | 'words';
  kind: string;
  text: string;
}

/**
 * The kinds a value of a line may be read as where it stands, each with the value written so: a
 * reference as a slot of that kind, a text written out as a value of that type (`"5" number`), which
 * `is` asks of the type itself.
 */
export function kindsThatRead(
  engine: Engine,
  line: string,
  at: number,
  written: string,
  is: (text: string, type: string) => boolean,
): ReadAs[] {
  const slot = slotWritten(written);
  const text = /^"((?:\\.|[^"\\])*)"$/.exec(written)?.[1];
  const ref = slot?.ref ?? onlyReference(text ?? written);
  const names = kindNames(engine.defs);
  const as: ReadAs[] =
    ref !== undefined
      ? (['things', 'values', 'tags', 'words'] as const).flatMap((group) =>
          names[group].map((kind) => ({ group, kind, text: writeSlot(ref, [kind]) })),
        )
      : text !== undefined && !hasReference(text)
        ? names.values
            .filter((kind) => is(text.replace(/\\(.)/g, '$1'), kind))
            .map((kind) => ({ group: 'values', kind, text: `${written} ${kind}` }))
        : [];
  const reads = (put: string): boolean =>
    read(engine, line.slice(0, at) + put + line.slice(at + written.length), { hints: false }).ok;
  return as.filter((x) => reads(x.text));
}
