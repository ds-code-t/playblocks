// The template forms in a step. Where a reference sits says what it is:
//
//   - bare `{{x}}`: a wildcard, spliced in as text; the step is read only after filling, so it can
//     stand for anything, even two words (`is not`) or a verb. Filled with nothing, it vanishes. One that
//     holds a kept element is that element, and no words: it stays as it is written.
//   - double-quoted `"{{x}}"`: a string value. Filled with nothing it is the empty string, a real
//     value (the trace says x resolved to empty).
//
// In single quotes a reference is a slot, which the grammar alone reads (`src/backbone/slots.ts`): it
// hands in what of a line stands in single quotes, and that is left as it stands.
//
// A reference to something that does not exist at all is unresolved, apart from empty: a warning
// and a flag on the step. This module only reads and fills; parsing the sentence is the grammar's.
// Nothing here resolves until asked: `templateForms` only parses (save checks and previews use it).
import { standsFor, textOf } from '../lexicon/index.ts';
import { PbError } from '../registry/index.ts';
import { scan } from './reference.ts';
import { emitFill, isThing, type ResolveOptions, resolveReference, takeHoles } from './resolve.ts';
import { templateNote } from './tagged.ts';

type TemplateForm = 'bare' | 'string';

type FormPart =
  | { kind: 'text'; text: string }
  | {
      kind: 'ref';
      /** The reference as written inside the braces. */
      raw: string;
      form: TemplateForm;
      /** The whole form as written, its braces included. */
      written: string;
    };

/**
 * The template forms in a step's text, without resolving anything. A double-quoted span is a string:
 * every reference inside it is of the string form. `sealed`: the pieces that are left as they stand.
 */
export function templateForms(src: string, sealed: readonly { at: number; end: number }[] = []): FormPart[] {
  const out: FormPart[] = [];
  let inString = false;
  let from = 0;
  const text = (to: number) => {
    if (to > from) out.push({ kind: 'text', text: src.slice(from, to) });
    from = to;
  };
  for (const p of scan(src)) {
    if (p.kind === 'text') {
      for (const c of p.text) if (c === '"') inString = !inString;
      continue;
    }
    const start = p.start ?? 0;
    if (sealed.some((s) => start >= s.at && start < s.end)) continue;
    const end = p.end ?? start;
    text(start);
    out.push({
      kind: 'ref',
      raw: p.raw,
      form: inString ? 'string' : 'bare',
      written: src.slice(start, end),
    });
    from = end;
  }
  text(src.length);
  return out;
}

/** What one form gave when it was filled. */
interface FormFill {
  /** The value, or undefined when nothing was found. */
  value: unknown;
  /** Nothing exists under the name at all (unresolved: a warning and a flag on the step). */
  missing: boolean;
}

const emptyValue = (given: unknown): boolean => {
  const v = standsFor(given);
  return v === '' || v === null || (Array.isArray(v) && !v.length);
};

/** Fill one form now (lazily: only when the piece using it runs). */
function fillForm(part: Extract<FormPart, { kind: 'ref' }>, opts: ResolveOptions = {}): FormFill {
  const { value: v, missing } = resolveReference(part.raw, opts);
  if (part.form === 'bare') return { value: v, missing };
  if (missing) templateNote('unresolved', `"{{${part.raw}}}" is not filled: nothing is saved under it`);
  else if (emptyValue(v)) templateNote('empty', `{{${part.raw}}} resolved to empty`);
  return { value: missing || v === null ? '' : v, missing };
}

/** What a text's bare references gave, each where its words, or the reference itself, stand in the text filled. */
interface Filled {
  raw: string;
  at: number;
  end: number;
}

/**
 * Fill the bare wildcards of a step's text (the grammar reads the step only after this): each bare
 * `{{x}}` is spliced in as text; one filled with nothing vanishes, with the space beside it; one that holds
 * a kept element, or several, stays as it is written (`things`). Quoted forms are left for the pieces that
 * use them (lazy). The trace gets the text before and after.
 */
export function fillWildcards(
  src: string,
  opts: ResolveOptions = {},
  sealed: readonly { at: number; end: number }[] = [],
): { text: string; filled: Filled[]; things: Filled[] } {
  const filled: Filled[] = [];
  const things: Filled[] = [];
  let text = '';
  for (const p of templateForms(src, sealed)) {
    if (p.kind === 'text' || p.form !== 'bare') {
      const written = p.kind === 'text' ? p.text : p.written;
      text += text ? written : written.trimStart();
      continue;
    }
    const { value } = fillForm(p, { ...opts, asLine: true });
    const thing = isThing(value);
    const words = thing ? p.written : textOf(value).trim();
    // Filled with nothing: it vanishes, and the double space it leaves closes up.
    if (!words) text = text.trimEnd();
    const at = text.length;
    text += words;
    (thing ? things : filled).push({ raw: p.raw, at, end: text.length });
  }
  takeHoles();
  if (filled.length) emitFill({ before: src, after: text, order: filled.map((f) => f.raw) });
  return { text, filled, things };
}

/** A template value the grammar holds and resolves only when the piece using it runs. */
interface LazyValue {
  /** The form as written. */
  readonly written: string;
  readonly form: TemplateForm;
  /** Resolve it now (each call resolves again: definitions decide whether to keep their value). */
  get(): FormFill;
}

/** A lazy template value for one form (`"{{x}}"`, `{{x}}`): nothing is resolved until `get()` is called. */
export function lazyValue(written: string, opts: ResolveOptions = {}): LazyValue {
  const parts = templateForms(written).filter((p) => p.kind === 'ref');
  if (parts.length !== 1)
    throw new PbError('E_TEMPLATE', `${JSON.stringify(written)} is not one template form`, {
      possibleCause: 'this may be because the text holds no reference, or several',
    });
  const part = parts[0] as Extract<FormPart, { kind: 'ref' }>;
  return { written, form: part.form, get: () => fillForm(part, opts) };
}
