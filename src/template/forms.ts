// The four template forms in a step (batch 17, G166; lexicon "Template references", Dan, 2026-12-08
// 12:40 to 14:03, locked 15:30). Where a reference sits says what it is:
//
//   - bare `{{x}}`: a wildcard, spliced in as text; the step is read only after filling, so it can
//     stand for anything, even two words (`is not`) or a verb. Filled with nothing, it vanishes.
//   - double-quoted `"{{x}}"`: a string value. Filled with nothing it is the empty string, a real
//     value (the trace says x resolved to empty).
//   - single-quoted `'{{x}}'`: an entity slot of unknown kind. Filled with nothing, it stays a
//     visible placeholder. One sealed unit: in `'{{x}}' number`, number applies to the whole slot.
//   - declared `'Category: {{x}}'`: a slot of a named category, checked against what fills it.
//     Filled with nothing, it stays a placeholder, so PlayBlocks knows what belonged there.
//
// A reference to something that does not exist at all is unresolved, apart from empty: batch 14's
// warning and flag (G158). This module only reads and fills; parsing the sentence is the grammar's.
// Nothing here resolves until asked: `templateForms` only parses (save checks and previews use it).
import { PbError } from '../registry/index.ts';
import { scan } from './parse.ts';
import { emitFill, type ResolveOptions, resolveReference, takeHoles } from './resolve.ts';
import { templateNote } from './tagged.ts';

export type TemplateForm = 'bare' | 'string' | 'slot' | 'declared';

export type FormPart =
  | { kind: 'text'; text: string }
  | {
      kind: 'ref';
      /** The reference as written inside the braces. */
      raw: string;
      form: TemplateForm;
      /** A declared slot's category (`Value`, `Element Type`, `number`, ...). */
      category?: string;
      /** The whole form as written, quotes and category included. */
      written: string;
      start: number;
      end: number;
    };

/**
 * The template forms in a step's text, without resolving anything. A double-quoted span is a
 * string (every reference inside it is of the string form); a single quote right before `{{` and
 * right after `}}` makes a slot, with `Category: ` after the opening quote a declared slot.
 * Apostrophes elsewhere (`don't`) are text.
 */
export function templateForms(src: string): FormPart[] {
  const parts = scan(src);
  const out: FormPart[] = [];
  let inString = false;
  let text = '';
  const pushText = (t: string) => {
    text += t;
  };
  const flush = () => {
    if (text) out.push({ kind: 'text', text });
    text = '';
  };
  for (const p of parts) {
    if (p.kind === 'text') {
      for (const c of p.text) if (c === '"') inString = !inString;
      pushText(p.text);
      continue;
    }
    const start = p.start ?? 0;
    const end = p.end ?? start;
    if (inString) {
      flush();
      out.push({ kind: 'ref', raw: p.raw, form: 'string', written: src.slice(start, end), start, end });
      continue;
    }
    // A slot: ' just before and ' just after, or 'Category: just before.
    if (src[end] === "'") {
      const before = text;
      if (before.endsWith("'")) {
        text = before.slice(0, -1);
        flush();
        out.push({
          kind: 'ref',
          raw: p.raw,
          form: 'slot',
          written: src.slice(start - 1, end + 1),
          start: start - 1,
          end: end + 1,
        });
        continue;
      }
      const m = /'([A-Za-z][\w -]*?):\s*$/.exec(before);
      if (m) {
        text = before.slice(0, m.index);
        flush();
        const s0 = start - (before.length - m.index);
        out.push({
          kind: 'ref',
          raw: p.raw,
          form: 'declared',
          category: m[1].trim(),
          written: src.slice(s0, end + 1),
          start: s0,
          end: end + 1,
        });
        continue;
      }
    }
    flush();
    out.push({ kind: 'ref', raw: p.raw, form: 'bare', written: src.slice(start, end), start, end });
  }
  flush();
  // Drop the closing quote of slots from the text that follows them.
  return dropClosingQuotes(out);
}

function dropClosingQuotes(parts: FormPart[]): FormPart[] {
  const out: FormPart[] = [];
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    const prev = out.at(-1);
    if (p.kind === 'text' && prev?.kind === 'ref' && (prev.form === 'slot' || prev.form === 'declared')) {
      const t = p.text.startsWith("'") ? p.text.slice(1) : p.text;
      if (t) out.push({ kind: 'text', text: t });
      continue;
    }
    out.push(p);
  }
  return out;
}

/** What one form gave when it was filled. */
export interface FormFill {
  /** The value (for slots and strings), or undefined when nothing was found. */
  value: unknown;
  /** Nothing exists under the name at all (unresolved: batch 14's warning and flag). */
  missing: boolean;
  /** Found, and empty (a real value: the empty string, null, an empty list). */
  empty: boolean;
  /** For a slot left unfilled: the placeholder as written, kept visible. */
  placeholder?: string;
}

const slotChecks = new Map<string, (v: unknown) => boolean | string>();

/**
 * How a declared slot's category checks what fills it (the grammar registers its categories:
 * `Value`, `Element Type`, `Coupling`, value types). A check returns true, or false or a reason.
 */
export function registerSlotCategory(category: string, check: (v: unknown) => boolean | string): void {
  slotChecks.set(category.toLowerCase(), check);
}

const emptyValue = (v: unknown) => v === '' || v === null || (Array.isArray(v) && !v.length);

/** Fill one form now (lazily: only when the piece using it runs). */
export function fillForm(part: Extract<FormPart, { kind: 'ref' }>, opts: ResolveOptions = {}): FormFill {
  const { value: v, missing } = resolveReference(part.raw, opts);
  const empty = !missing && emptyValue(v);
  if (part.form === 'string') {
    if (missing) templateNote('unresolved', `"{{${part.raw}}}" is not filled: nothing is saved under it`);
    else if (empty) templateNote('empty', `{{${part.raw}}} resolved to empty`);
    return { value: missing || v === null ? '' : v, missing, empty };
  }
  if (part.form === 'slot' || part.form === 'declared') {
    if (missing || empty) return { value: undefined, missing, empty, placeholder: part.written };
    if (part.form === 'declared' && part.category) {
      const check = slotChecks.get(part.category.toLowerCase());
      const ok = check ? check(v) : true;
      if (ok !== true)
        throw new PbError(
          'E_TEMPLATE',
          `${part.written} was filled with ${JSON.stringify(v)}, which is not a ${part.category}${typeof ok === 'string' ? ` (${ok})` : ''}`,
          { possibleCause: `this may be because the value saved under ${part.raw} is of another kind` },
        );
    }
    return { value: v, missing, empty };
  }
  return { value: v, missing, empty };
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
): { text: string; filled: { raw: string; value: unknown; missing: boolean }[] } {
  const parts = templateForms(src);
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

/**
 * Fill every form of a text at once (for text that is not read as a step: a log line, a value): bare
 * as text, strings inside their quotes, slots with their value or kept as placeholders.
 */
export function fillTemplateForms(src: string, opts: ResolveOptions = {}): string {
  let out = '';
  for (const p of templateForms(src)) {
    if (p.kind === 'text') {
      out += p.text;
      continue;
    }
    const f = fillForm(p, opts);
    if (f.placeholder !== undefined) out += f.placeholder;
    else if (p.form === 'slot' || p.form === 'declared') out += `'${toText(f.value)}'`;
    else out += toText(f.value);
  }
  return out;
}

/** A template value the grammar holds and resolves only when the piece using it runs. */
export interface LazyValue {
  /** The form as written. */
  readonly written: string;
  readonly form: TemplateForm;
  /** Resolve it now (each call resolves again: definitions decide whether to keep their value). */
  get(): FormFill;
}

/**
 * A lazy template value for one form (`'{{x}}'`, `"{{x}}"`, `{{x}}`, `'Category: {{x}}'`): nothing
 * is resolved until `get()` is called.
 */
export function lazyValue(written: string, opts: ResolveOptions = {}): LazyValue {
  const parts = templateForms(written).filter((p) => p.kind === 'ref');
  if (parts.length !== 1)
    throw new PbError('E_TEMPLATE', `${JSON.stringify(written)} is not one template form`, {
      possibleCause: 'this may be because the text holds no reference, or several',
    });
  const part = parts[0] as Extract<FormPart, { kind: 'ref' }>;
  return { written, form: part.form, get: () => fillForm(part, opts) };
}
