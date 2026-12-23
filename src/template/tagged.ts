// Tagged literals.
//
// `[~raw: …~]`, `[~mask: …~]` and the like attach an attribute to a piece of literal text anywhere
// inside a longer string. Nothing inside is ever resolved. The wrapper is stored with the value and
// stays while the value is only saved, copied, concatenated or combined; it comes off when an action
// uses the value (typed or entered, compared or matched, written to a file, sent in a service call):
// `forUse`. Text holding `~]` uses more tildes on both sides (`[~~raw: …~~]`): the closing uses as
// many tildes as the opening, so nothing inside is ever escaped or changed.
//
// `mask` stores its text under a unique key (a time stamp plus random characters), so the text
// carries only the key: `[~mask: pbm-lq3x9k-4f8a2c~]`. `raw` and `mask` are value types too
// (`"{{x}}" raw`, `"secret" mask`, `save … as mask`), each with a reverse: `resolveRaw` (the
// `resolve` block) and `unmask` (which leaves a plain note in the run log).
import { randomBytes } from 'node:crypto';
import { PbError } from '../registry/index.ts';

import { Kept, standsFor, textOf, writtenAlike } from '../lexicon/index.ts';
import { type TaggedSpan, taggedSpans } from './reference.ts';

export { taggedSpans };

/** Wrap text in a tag, with a fence long enough that nothing inside can close it. */
export function wrapTag(tag: string, text: string): string {
  if (!/^[A-Za-z][\w-]*$/.test(tag)) throw new PbError('E_INPUT', `bad tag "${tag}"`);
  let n = 1;
  while (text.includes(`${'~'.repeat(n)}]`)) n++;
  const t = '~'.repeat(n);
  return `[${t}${tag}: ${text}${t}]`;
}

// ---------- mask keys ----------

/** The masked texts of this process, by key. */
const maskStore = new Map<string, string>();
/** Masked texts by their value, so the same text gets the same key. */
const maskKeys = new Map<string, string>();
const KEY = /^pbm-[a-z0-9]+-[a-f0-9]{8}$/;

let onMasked: (value: string) => void = () => {};
/** Set by resolve.ts: a masked text goes into the mask map, so logs never show it. */
export function useMaskAdd(fn: (value: string) => void): void {
  onMasked = fn;
}
let onUnmasked: (value: string) => void = () => {};
/** Set by resolve.ts: an unmasked text leaves the mask map (it was hidden only by the tag). */
export function useMaskDrop(fn: (value: string) => void): void {
  onUnmasked = fn;
}

/** A fresh mask key: a time stamp plus random characters. */
function newMaskKey(): string {
  return `pbm-${Date.now().toString(36)}-${randomBytes(4).toString('hex')}`;
}

/**
 * Who a masked text belongs to: the test that was running when it was
 * masked, or nobody, which means the whole run. A secret does not stay in memory longer than the
 * test that made it.
 */
const maskOwners = new Map<string, object>();
let maskOwner: () => object | undefined = () => undefined;
/** Set by resolve.ts: the test running now, if any. */
export function useMaskOwner(fn: () => object | undefined): void {
  maskOwner = fn;
}

/** Store a text under a mask key (the same text keeps its key); returns the key. */
export function storeMasked(value: string): string {
  const owner = maskOwner();
  const had = maskKeys.get(value);
  if (had) {
    // Masked again outside any test, or by another test: it is the run's from now on.
    if (maskOwners.has(had) && maskOwners.get(had) !== owner) maskOwners.delete(had);
    return had;
  }
  const key = newMaskKey();
  maskStore.set(key, value);
  maskKeys.set(value, key);
  if (owner) maskOwners.set(key, owner);
  onMasked(value);
  return key;
}

/** A test ended: the texts masked during it leave the store (the run's stay). */
export function dropMaskStore(owner: object): void {
  for (const [key, o] of maskOwners) {
    if (o !== owner) continue;
    const value = maskStore.get(key);
    maskStore.delete(key);
    if (value !== undefined) maskKeys.delete(value);
    maskOwners.delete(key);
  }
}

/** The mask keys that stand in a value's texts. */
function keysIn(v: unknown): string[] {
  if (typeof v === 'string') return v.match(/pbm-[a-z0-9]+-[a-f0-9]{8}/g) ?? [];
  return v && typeof v === 'object' ? Object.values(v).flatMap(keysIn) : [];
}

/** A value saved for the run keeps the masked texts inside it for the run. */
export function keepMasksOf(v: unknown): void {
  for (const key of keysIn(v)) maskOwners.delete(key);
}

/** The masked texts inside a value, by their keys: what another process needs to use the value. */
export function maskedIn(v: unknown): Record<string, string> {
  return Object.fromEntries(
    keysIn(v).flatMap((key) => {
      const text = maskStore.get(key);
      return text === undefined ? [] : [[key, text]];
    }),
  );
}

/** A text another process masked under a key, which stands for it here too, for as long as this one lives. */
export function knowMasked(key: string, text: string): void {
  if (maskStore.has(key)) return;
  maskStore.set(key, text);
  if (!maskKeys.has(text)) maskKeys.set(text, key);
  onMasked(text);
}

/** How many masked texts are held, and how many of them belong to a test (for tests and health). */
export function maskStoreSize(): { all: number; owned: number } {
  return { all: maskStore.size, owned: maskOwners.size };
}

/**
 * Seal every `[~mask: secret~]` in a string: the secret goes into the mask store and the text keeps
 * only its key. A span that holds a key already is left alone, one of another process too: the key is no
 * secret, and using it says that what it stands for is not known here. Objects and lists are walked.
 */
export function sealMasks<T>(v: T): T {
  if (typeof v === 'string') {
    if (!v.includes('[~')) return v;
    const spans = taggedSpans(v).filter((s) => s.tag === 'mask' && !KEY.test(s.text));
    if (!spans.length) return v;
    let out = '';
    let i = 0;
    for (const s of spans) {
      out += v.slice(i, s.start) + `[~mask: ${storeMasked(s.text)}~]`;
      i = s.end;
    }
    return (out + v.slice(i)) as T;
  }
  return eachText(v, sealMasks);
}

/** The secret behind a mask key; an unknown key is an error naming it. */
function maskedText(key: string): string {
  const v = maskStore.get(key);
  if (v !== undefined) return v;
  // Not sealed yet (written by hand in a value): the text itself.
  if (!KEY.test(key)) return key;
  throw new PbError('E_STATE', `the masked value ${key} is not known in this process`, {
    possibleCause:
      'this may be because it was masked in another worker or another run: a masked value is known where it was masked, and in every worker once it is saved to the run',
  });
}

// ---------- tag definitions ----------

/** What a tag does when an action uses the value, and how a log shows it. */
interface TagDefinition {
  /** The text an action uses. */
  use(text: string): string;
  /** How a log shows the span (the whole span, wrapper included). */
  display(span: TaggedSpan, whole: string): string;
}

const tags = new Map<string, TagDefinition>();

/** Define a tag (projects may add their own; every word is definable, principle 22). */
function defineTag(name: string, def: TagDefinition): void {
  if (!/^[A-Za-z][\w-]*$/.test(name)) throw new PbError('E_INPUT', `bad tag "${name}"`);
  tags.set(name, def);
}

defineTag('raw', { use: (t) => t, display: (s, w) => w.slice(s.start, s.end) });
defineTag('mask', {
  use: (t) => maskedText(t),
  // Only the key (or dots when it was never sealed), never the secret.
  display: (s) => (KEY.test(s.text) ? `[~mask: ${s.text}~]` : '[~mask: ******~]'),
});

const defOf = (tag: string): TagDefinition => tags.get(tag) ?? (tags.get('raw') as TagDefinition);

/** A text with every wrapper off: raw gives its text, mask the secret, a tag without a definition its text. */
function bare(v: string): string {
  if (!v.includes('[~')) return v;
  let out = '';
  let i = 0;
  for (const s of taggedSpans(v)) {
    out += v.slice(i, s.start) + defOf(s.tag).use(s.text);
    i = s.end;
  }
  return out + v.slice(i);
}

/** A value with each of its texts made another way; lists and maps are walked, `kept` says what a kept value becomes. */
function eachText<T>(v: T, text: (t: string) => string, kept: (v: unknown) => unknown = (x) => x): T {
  if (typeof v === 'string') return text(v) as T;
  if (Array.isArray(v)) return writtenAlike(v.map((x) => eachText(x, text, kept)) as T, v);
  if (v instanceof Kept) return kept(v) as T;
  if (v && typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype)
    return writtenAlike(
      Object.fromEntries(Object.entries(v).map(([k, x]) => [k, eachText(x, text, kept)])) as T,
      v,
    );
  return v;
}

/** The value with every wrapper off, and still what it was read as: how it is compared and read on. */
export const unwrapped = <T>(v: T): T => eachText(v, bare);

/**
 * The value as an action uses it: every wrapper comes off, and a kept value is what it stands for (its
 * text, an element's value).
 */
export const forUse = <T>(v: T): T =>
  eachText(v, bare, (x) => {
    const is = standsFor(x);
    return typeof is === 'string' ? bare(is) : is;
  });

/** How a log shows a string: a raw span as written, a masked one only its key or dots. */
export function displayTagged(v: string): string {
  if (!v.includes('[~')) return v;
  const spans = taggedSpans(v);
  if (!spans.length) return v;
  let out = '';
  let i = 0;
  for (const s of spans) {
    out += v.slice(i, s.start) + defOf(s.tag).display(s, v);
    i = s.end;
  }
  return out + v.slice(i);
}

// ---------- value types and their reverses ----------

/** `raw` as a value type: the whole text wrapped, so nothing inside ever resolves. */
export function asRaw(v: unknown): string {
  const t = typeof v === 'string' ? v : textOf(v ?? 'null');
  // Already wholly raw: kept as it is.
  const s = taggedSpans(t);
  if (s.length === 1 && s[0].start === 0 && s[0].end === t.length && s[0].tag === 'raw') return t;
  return wrapTag('raw', t);
}

/** `mask` as a value type: the whole text stored under a key, the value only the key. */
export function asMask(v: unknown): string {
  const t = typeof v === 'string' ? forUse(v) : textOf(v ?? 'null');
  return `[~mask: ${storeMasked(t)}~]`;
}

const noteListeners: ((n: { kind: string; message: string; detail?: unknown }) => void)[] = [];
/** Be told about notes from templates (an unmask, an unresolved operand); run records keep them. */
export function onTemplateNote(fn: (n: { kind: string; message: string; detail?: unknown }) => void): void {
  noteListeners.push(fn);
}
export function templateNote(kind: string, message: string, detail?: unknown): void {
  for (const fn of noteListeners) fn({ kind, message, ...(detail !== undefined ? { detail } : {}) });
}

/**
 * The `unmask` block: every masked span becomes its text in clear, and the run log gets a plain
 * note of where it was revealed (`where`: the step or what asked). The text leaves the mask map,
 * since it was hidden only by the tag.
 */
export function unmask<T>(v: T, where = ''): T {
  let n = 0;
  const walkIt = (x: unknown): unknown => {
    if (typeof x === 'string') {
      if (!x.includes('[~')) return x;
      const spans = taggedSpans(x).filter((s) => s.tag === 'mask');
      if (!spans.length) return x;
      let out = '';
      let i = 0;
      for (const s of spans) {
        const clear = maskedText(s.text);
        onUnmasked(clear);
        out += x.slice(i, s.start) + clear;
        i = s.end;
        n++;
      }
      return out + x.slice(i);
    }
    if (Array.isArray(x)) return x.map(walkIt);
    if (x && typeof x === 'object' && Object.getPrototypeOf(x) === Object.prototype)
      return Object.fromEntries(Object.entries(x).map(([k, y]) => [k, walkIt(y)]));
    return x;
  };
  const out = walkIt(v) as T;
  if (n) templateNote('unmask', `unmasked ${n} value${n > 1 ? 's' : ''}${where ? ` at ${where}` : ''}`);
  return out;
}

/**
 * The `resolve` block's first half: every raw wrapper comes off, leaving the text inside to be
 * resolved by the caller (resolve.ts's resolveRaw does both).
 */
export function unwrapRaw<T>(v: T): T {
  if (typeof v === 'string') {
    if (!v.includes('[~')) return v;
    const spans = taggedSpans(v).filter((s) => s.tag === 'raw');
    let out = '';
    let i = 0;
    for (const s of spans) {
      out += v.slice(i, s.start) + s.text;
      i = s.end;
    }
    return (out + v.slice(i)) as T;
  }
  if (Array.isArray(v)) return v.map(unwrapRaw) as T;
  if (v && typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype)
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, unwrapRaw(x)])) as T;
  return v;
}

/** For tests: forget the mask store. */
export function resetMaskStore(): void {
  maskStore.clear();
  maskKeys.clear();
  maskOwners.clear();
}
