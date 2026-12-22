// The template forms in a step. Where a reference sits says what it is:
//
//   - bare `{{x}}`: a wildcard, spliced in as text; the step is read only after filling, so it can
//     stand for anything, even two words (`is not`) or a verb. Filled with nothing, it vanishes.
//   - double-quoted `"{{x}}"`: a string value. Filled with nothing it is the empty string, a real
//     value (the trace says x resolved to empty).
//
// In single quotes a reference is a slot, which the grammar alone reads (`src/backbone/slots.ts`): it
// hands in what of a line stands in single quotes, and that is left as it stands.
//
// A reference to something that does not exist at all is unresolved, apart from empty: a warning
// and a flag on the step. This module only reads and fills; parsing the sentence is the grammar's.
// Nothing here resolves until asked: `templateForms` only parses (save checks and previews use it).
import { PbError } from '../registry/index.ts';
import { scan } from './reference.ts';
import { emitFill, type ResolveOptions, resolveReference, takeHoles } from './resolve.ts';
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

const emptyValue = (v: unknown) => v === '' || v === null || (Array.isArray(v) && !v.length);

/** Fill one form now (lazily: only when the piece using it runs). */
function fillForm(part: Extract<FormPart, { kind: 'ref' }>, opts: ResolveOptions = {}): FormFill {
  const { value: v, missing } = resolveReference(part.raw, opts);
  if (part.form === 'bare') return { value: v, missing };
  if (missing) templateNote('unresolved', `"{{${part.raw}}}" is not filled: nothing is saved under it`);
  else if (emptyValue(v)) templateNote('empty', `{{${part.raw}}} resolved to empty`);
  return { value: missing || v === null ? '' : v, missing };
}

const toText = (v: unknown): string =>
  v === undefined || v === null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v);

/**
 * Fill the bare wildcards of a step's text (the grammar reads the step only after this): each bare
 * `{{x}}` is spliced in as text; one filled with nothing vanishes, with the space beside it. Quoted
 * forms are left for the pieces that use them (lazy). The trace gets the text before and after.
 */
export function fillWildcards(
  src: string,
  opts: ResolveOptions = {},
  sealed: readonly { at: number; end: number }[] = [],
): { text: string; filled: { raw: string; value: unknown; missing: boolean }[] } {
  const parts = templateForms(src, sealed);
  if (!parts.some((p) => p.kind === 'ref' && p.form === 'bare')) return { text: src, filled: [] };
  let out = '';
  const filled: { raw: string; value: unknown; missing: boolean }[] = [];
  for (const p of parts) {
    if (p.kind === 'text') out += p.text;
    else if (p.form !== 'bare') out += p.written;
    else {
      const f = fillForm(p, opts);
      filled.push({ raw: p.raw, value: f.value, missing: f.missing });
      const t = toText(f.value);
      if (t) out += t;
      // Filled with nothing: it vanishes, and the double space it leaves closes up.
      else out = out.replace(/[ \t]+$/, '');
    }
  }
  takeHoles();
  const text = out.replace(/^[ \t]+/, '').replace(/[ \t]{2,}/g, ' ');
  emitFill({ before: src, after: text, order: filled.map((f) => f.raw) });
  return { text, filled };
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
