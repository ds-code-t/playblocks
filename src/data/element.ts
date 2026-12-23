// A named or saved element, as it is kept.
//
// Saving or naming an element (`for every Row as "order":`, `save the "Total" Cell as "t"`) keeps the
// element: the words it was found by, what it is found again by (its identity, and the place it was
// looked for in), and what it held then. `{{order}}` gives its value (what is typed in a Textbox, whether
// a box is ticked, the text on a Label), and its parts by name what they were when it was kept
// (`{{order.text}}`, `{{order.label}}`, `{{order.attribute.href}}`); `{{order}}'s label` finds it again and
// reads it now. `{{order.live}}` is the same element by identity, wherever it moved; `{{order.query}}`
// re-runs the original description in the place it was found in (a loop's member: the same place in the
// loop's set). If one cannot be found it falls back to the other with a warning (configurable), never
// silently.
import { KeptThing } from '../lexicon/index.ts';
import { PbError } from '../registry/index.ts';

/** What an element held when it was kept. */
export interface ElementHeld {
  /** Its value, as the reader of an element gives it (what is in the field, else the text on it); undefined when it has none. */
  value: unknown;
  /** Why nobody can tell its value, where it may have one: whoever asks for it is told so. */
  untold?: string;
  /** Which of the ways to tell a value it was read by, for the log to say. */
  by?: string;
  /** Its parts by name (its text, and each member of its type), each read when it is asked for. */
  parts: Record<string, () => unknown>;
  /** Whether it was of a type then, a type it is a kind of among them; none in another process. */
  is?: (type: string) => boolean;
}

/** What an element is found again by, and where it is: its page or its app, which it lasts no longer than. */
export interface ElementKey {
  readonly where: object;
}

/** An element as it is kept. */
interface ElementKept extends ElementHeld {
  type: string;
  /** The words it was found by. */
  description: string;
  /** What it is found again by: opaque here, given and used by the steps module; none in another process. */
  key?: ElementKey;
}

const kept = new WeakMap<NamedElement, ElementKept>();

function valueIn({ value, untold }: ElementKept): unknown {
  if (untold) throw new PbError('E_UNSUPPORTED', untold);
  return value;
}

/** A named or saved element: its type, the words it was found by as its original, and its parts by name. */
export class NamedElement extends KeptThing {
  declare readonly type: string;
  declare readonly original: string;
  declare readonly description: string;
  declare readonly value: unknown;

  constructor(o: ElementKept) {
    super();
    kept.set(this, o);
    const own: Record<string, () => unknown> = {
      type: () => o.type,
      original: () => o.description,
      description: () => o.description,
      value: () => valueIn(o),
      // As a value it is what it held; a step that acts on one finds it (`live`, `query`).
      live: () => this,
      query: () => this,
    };
    for (const [name, get] of Object.entries({ ...own, ...o.parts }))
      Object.defineProperty(this, name, { get, enumerable: name === 'original', configurable: true });
  }
  protected holds(): unknown {
    return valueIn(kept.get(this)!);
  }
  protected untold(): string | undefined {
    return kept.get(this)!.untold;
  }
}

/** What an element is kept as. `parts` reads each of them now; one that nothing tells is left out. */
export function thingKept(el: NamedElement): Omit<ElementKept, 'parts'> & {
  parts(): Record<string, unknown>;
} {
  const { parts, ...rest } = kept.get(el)!;
  return {
    ...rest,
    parts: () =>
      Object.fromEntries(
        Object.entries(parts).flatMap(([k, get]) => {
          const v = get();
          return v === undefined ? [] : [[k, v]];
        }),
      ),
  };
}
