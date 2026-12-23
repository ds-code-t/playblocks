// The lookup engine: what any word, form, alias, fixed word, mark, template, family, kind or slot
// is, straight from the definitions. It reads no tables, so it answers at once; it is the record
// to ask during a talk instead of anyone's memory.
import { editDistance } from '../registry/index.ts';
import { isReference } from '../template/index.ts';
import { type Compiled, compile, type Filling, type FormRow } from './compile.ts';
import { type CustomStep, customKey, customSlots, customStepsWritten } from './customstep.ts';
import { DEFINITIONS } from './definitions.ts';
import type { Engine } from './engine.ts';
import { givesText, needsText } from './fits.ts';
import { type Definitions, parsePattern, type TemplateDef } from './language.ts';
import { slotWritten } from './slots.ts';

interface TemplateInfo {
  id: string;
  family?: string;
  makes: string;
  pattern: string;
  about: string;
  example?: string;
  /** The kind whose words fill it. */
  filledBy?: string;
  /** For each slot a word narrows: what it may be narrowed to, widest first. */
  choices?: Record<string, string[]>;
  /** Short notes on what the reading does with it. */
  notes?: string[];
}

interface WordHit {
  is: 'word';
  /** The form asked for. */
  text: string;
  key: string;
  kind: string;
  layer: string;
  /** What the kind's words do. */
  kindAbout: string;
  /** Which of the word's forms this is, and where that form stands. */
  role: string;
  where: string;
  /** For an alias: where it fits. */
  tags?: string[];
  /** Made by rule from the key (not given by hand). */
  made: boolean;
  /** The word's own tags, its group first. */
  carries?: string[];
  /** An adverb: what it applies to, each with what it means there when that differs. */
  appliesTo?: Record<string, string>;
  /** The tag what the word is said of must carry, in words. */
  needs?: string;
  /** A state: the state that says the reverse. */
  opposite?: string;
  /** A verb: the state it ends in. */
  ends?: string;
  /** A verb: what its step gives back. */
  gives?: string;
  /** A member: the element types and value types that have it, each with the kind of value it is there. */
  of?: Record<string, string>;
  variantOf?: string;
  fixed?: string;
  about?: string;
  example?: string;
  /** Every form of the word. */
  forms: { role: string; text: string; made: boolean; tags?: string[] }[];
  /** The templates it fills, with what it bound in each. */
  fills: (TemplateInfo & { takes?: Record<string, string>; fixedWords?: Record<string, string> })[];
  /** The templates open to every word of its kind. */
  open: TemplateInfo[];
}

export type Hit =
  | WordHit
  | { is: 'fixed word'; text: string; what?: string; templates: TemplateInfo[] }
  | {
      is: 'template';
      template: TemplateInfo;
      words: { key: string; takes: Record<string, string>; fixedWords: Record<string, string> }[];
    }
  | { is: 'family'; id: string; what: string; templates: TemplateInfo[]; words: string[] }
  | {
      is: 'kind';
      id: string;
      layer: string;
      about: string;
      roles: { id: string; what: string; make?: string; optional?: boolean }[];
      complete?: string[];
      words: string[];
      templates: string[];
    }
  | { is: 'slot'; name: string; what: string; madeBy: TemplateInfo[]; usedIn: string[] }
  | { is: 'lexeme'; name: string; what: string; example: string }
  | { is: 'custom step'; key: string; slots: { name: string; kind: string }[] }
  | { is: 'joiner class'; name: string; what: string; begins: string[] };

interface Answer {
  query: string;
  hits: Hit[];
  /** When nothing matches: the closest things that exist. */
  near: string[];
}

const LEXEME_NOTES: Record<string, [string, string, { test(q: string): boolean }]> = {
  TEXT: ['A name or a text, in double quotes.', '"Save"', /^".*"$/],
  VALUE: [
    'A value, in single quotes; doubled quotes fence a value that holds one.',
    "'5'",
    { test: (q) => /^'.*'$/.test(q) && !slotWritten(q) && !customStepsWritten(q).length },
  ],
  PATTERN: ['A pattern, between slashes.', '/^Case/', /^\/.+\/[a-z]*$/],
  REF: ['A stored value or thing, by name.', '{{total}}', { test: isReference }],
  SLOT: [
    'A slot: one reference in single quotes, with the kinds of what may fill it in front of a colon (`grammar.words` lists them as `slot kind`).',
    "'Button: {{target}}'",
    { test: (q) => !!slotWritten(q) },
  ],
  NUMBER: ['A whole number.', '3', /^\d+$/],
  COUNTOF: [
    'A number right before `of`: so many of a set. The two are read as one word.',
    '3 of',
    /^\d+ of$/,
  ],
  ORDINAL: ['A place by number, in front of a type.', '2nd', /^\d+(st|nd|rd|th)$/],
  PICK: ['A pick by number, right after a type; it takes `from last` and a range.', '#2', /^#\d+/],
  DOTTED: ['A stored member, right after a value or a thing with no space.', '.name', /^\.[A-Za-z0-9]/],
  POSSESSIVE: [
    'Says that the member after it is of what stands before it: `s` with its mark, or the mark alone after an s.',
    "'s",
    /^'s?$/,
  ],
  MEMBER: [
    'A part that a thing or a value names, after a possessive, `its`, `their` or `whose`.',
    'label',
    /^$/,
  ],
  TYPE: ['A type name: one capitalised word or a run of them.', 'Row', /^$/],
  CUSTOM: [
    "Opens a custom step of the project's: its fixed words follow, with each slot in parentheses, up to the parenthesis and the quote mark that close it.",
    `'(apply discount to (the "Ada" Row) in (red))'`,
    { test: (q) => /^'\(.*\)'$/.test(q) && customStepsWritten(q).length === 1 },
  ],
  WORDS: [
    'The fixed words of a custom step, up to its next slot: one piece, whatever words they hold.',
    'apply discount to',
    /^$/,
  ],
  PLAIN: [
    'Plain lower-case words that fill a slot of a custom step and begin no thing: a value as they are written.',
    'red',
    /^$/,
  ],
  CUSTOMEND: ['Closes a custom step.', ")'", /^\)'$/],
};

/** What a template makes: one thing, or one per shape (`ClaimCore@` is ClaimCore1 and ClaimCores). */
export function makesOf(t: TemplateDef): string[] {
  return t.shapes ? t.shapes.map((x) => t.makes.replaceAll('@', x)) : [t.makes];
}

/** A template's pattern, once per shape. */
function formsIn(t: TemplateDef): ReturnType<typeof parsePattern> {
  try {
    return (t.shapes ?? ['']).flatMap((x) =>
      parsePattern(t.shapes ? t.pattern.replaceAll('@', x) : t.pattern),
    );
  } catch {
    return [];
  }
}

function info(t: TemplateDef): TemplateInfo {
  const notes: string[] = [];
  if (t.list)
    notes.push(
      `a list joined by and / or in front of a ${t.list.join}; a comma before the joiner is ${t.list.comma === 'optional' ? 'allowed' : 'not allowed'}`,
    );
  if (t.partner) notes.push(`needs ${t.partner.join(' or ')} before it`);
  if (t.opens) notes.push('a noun: what follows it may describe it');
  if (t.run) notes.push('holds a run: a noun and the links after it');
  if (t.attach)
    notes.push(
      `describes ${t.attach === 'nearest' ? 'the nearest noun before it' : t.attach === 'first' ? 'the first noun of the phrase' : `the same noun as the ${(t.like ?? []).join(' or ')} before it`}`,
    );
  return {
    id: t.id,
    family: t.family,
    makes: t.makes,
    pattern: t.pattern,
    about: t.about,
    example: t.example,
    filledBy: t.boundTo,
    choices: t.choices,
    notes: notes.length ? notes : undefined,
  };
}

interface Index {
  defs: Definitions;
  compiled: Compiled;
  /** The custom steps in force, by their key. */
  customSteps?: Engine['customSteps'];
}
let shipped: Index | undefined;
/** The definitions compiled for lookup; the shipped ones are compiled once per process. */
export function indexOf(defs: Definitions = DEFINITIONS): Index {
  if (defs === DEFINITIONS) {
    shipped ??= { defs, compiled: compile(defs) };
    return shipped;
  }
  return { defs, compiled: compile(defs) };
}

export function lookup(query: string, index: Index = indexOf()): Answer {
  const { defs, compiled, customSteps = new Map() } = index;
  const q = query.trim();
  const hits: Hit[] = [];
  const templates = new Map(defs.templates.map((t) => [t.id, t]));
  const kinds = new Map(defs.kinds.map((k) => [k.id, k]));
  const all = [...defs.words, ...(defs.members ?? [])];
  const words = new Map(all.map((w) => [`${w.kind} ${w.key}`, w]));
  const madeNames = new Set(defs.templates.flatMap(makesOf));
  const slotUses = (name: string): string[] =>
    defs.templates
      .filter((t) =>
        formsIn(t).some((f) =>
          f.parts.some(
            (p) =>
              (p.type === 'slot' && p.name === name) ||
              (p.type === 'choice' && (t.choices?.[p.name] ?? []).some((c) => `${c}${p.shape}` === name)),
          ),
        ),
      )
      .map((t) => t.id);
  /** Templates any word of a kind can stand in, without filling them: they name the kind as a slot. */
  const openTo = (kindId: string): TemplateInfo[] =>
    defs.templates
      .filter((t) =>
        formsIn(t).some((f) =>
          f.parts.some(
            (p) =>
              p.type === 'slot' && !madeNames.has(p.name) && p.name.split('.')[0].toLowerCase() === kindId,
          ),
        ),
      )
      .map(info);

  const wordHit = (row: FormRow): WordHit => {
    const w = words.get(`${row.kind} ${row.key}`);
    const kind = kinds.get(row.kind);
    const member = row.kind === 'member';
    const fills = (member ? [] : (compiled.fills.get(row.key) ?? [])).map((f: Filling) => ({
      ...info(templates.get(f.template) as TemplateDef),
      takes: Object.keys(f.accepts).length ? f.accepts : undefined,
      fixedWords: Object.keys(f.words).length ? f.words : undefined,
    }));
    return {
      is: 'word',
      text: row.text,
      key: row.key,
      kind: row.kind,
      layer: kind?.layer ?? '',
      kindAbout: kind?.about ?? '',
      role: row.role,
      where: kind?.roles.find((r) => r.id === row.role)?.what ?? '',
      tags: row.tags,
      made: row.made,
      ...(w?.tags?.length ? { carries: w.tags } : {}),
      ...(w?.appliesTo ? { appliesTo: w.appliesTo as Record<string, string> } : {}),
      ...(w?.needs ? { needs: needsText(w.needs) } : {}),
      ...(w?.opposite ? { opposite: w.opposite } : {}),
      ...(w?.ends ? { ends: w.ends } : {}),
      ...(w?.gives ? { gives: givesText(w.gives) } : {}),
      ...(member
        ? {
            of: Object.fromEntries(
              defs.words.flatMap((x) => (x.has?.[row.key] ? [[x.key, x.has[row.key]]] : [])),
            ),
          }
        : {}),
      variantOf: w?.variantOf,
      fixed: w?.fixed,
      about: w?.about,
      example: w?.example,
      forms: compiled.forms
        .filter((f) => f.key === row.key && f.kind === row.kind)
        .map((f) => ({ role: f.role, text: f.text, made: f.made, tags: f.tags })),
      fills,
      open: openTo(row.kind),
    };
  };

  const collect = (same: (a: string) => boolean): void => {
    // A custom step: by a line that writes it, by its words and slots, or by its words alone.
    const [written = customKey(q)] = customStepsWritten(q);
    for (const step of customSteps.values() as Iterable<CustomStep>)
      if (step.key === written || same(step.key.replaceAll('()', '').replace(/\s+/g, ' ').trim()))
        hits.push({ is: 'custom step', key: step.key, slots: customSlots(step) });
    // Words: by any form, or by key.
    const seen = new Set<string>();
    for (const row of compiled.forms) {
      if (!same(row.text) && !(same(row.key) && row.text === row.key)) continue;
      const id = `${row.kind}|${row.key}|${row.role}|${row.text}`;
      if (seen.has(id)) continue;
      seen.add(id);
      hits.push(wordHit(row));
    }
    // Fixed words and marks of templates.
    const fixedIn = defs.templates.filter((t) => (compiled.literals.get(t.id) ?? []).some(same));
    const mark = (defs.marks ?? []).find(([m]) => same(m));
    const joiner = defs.joiners.find(same);
    if (fixedIn.length || mark || joiner)
      hits.push({
        is: 'fixed word',
        text: mark?.[0] ?? joiner ?? q,
        what: mark?.[1],
        templates: (joiner
          ? defs.templates.filter((t) => t.list || /[a-z&]~[A-Z]/.test(t.pattern))
          : fixedIn
        ).map(info),
      });
    // Templates, families, kinds, slots.
    for (const t of defs.templates)
      if (same(t.id))
        hits.push({
          is: 'template',
          template: info(t),
          words: defs.words
            .filter((w) => (compiled.fills.get(w.key) ?? []).some((f) => f.template === t.id))
            .flatMap((w) =>
              (compiled.fills.get(w.key) ?? [])
                .filter((f) => f.template === t.id)
                .map((f) => ({ key: w.key, takes: f.accepts, fixedWords: f.words })),
            ),
        });
    const families = [...new Set(defs.templates.map((t) => t.family).filter((f): f is string => !!f))];
    for (const f of families)
      if (same(f)) {
        const ts = defs.templates.filter((t) => t.family === f);
        hits.push({
          is: 'family',
          id: f,
          what: 'One pairing in several positions: a word that fills the family fills every template in it, bound alike.',
          templates: ts.map(info),
          words: defs.words
            .filter((w) =>
              ts.every((t) => (compiled.fills.get(w.key) ?? []).some((x) => x.template === t.id)),
            )
            .map((w) => w.key),
        });
      }
    for (const k of defs.kinds)
      if (same(k.id))
        hits.push({
          is: 'kind',
          id: k.id,
          layer: k.layer,
          about: k.about,
          roles: k.roles,
          complete: k.complete,
          words: all.filter((w) => w.kind === k.id).map((w) => w.key),
          templates: [
            ...defs.templates.filter((t) => t.boundTo === k.id).map((t) => t.id),
            ...openTo(k.id).map((t) => t.id),
          ],
        });
    for (const name of madeNames)
      if (same(name))
        hits.push({
          is: 'slot',
          name,
          what: 'What templates build, and other templates take as a part.',
          madeBy: defs.templates.filter((t) => makesOf(t).includes(name)).map(info),
          usedIn: slotUses(name),
        });
    for (const [name, [what, example, shape]] of Object.entries(LEXEME_NOTES))
      if (same(name) || shape.test(q)) hits.push({ is: 'lexeme', name, what, example });
    for (const [name, anchors] of Object.entries(defs.joinClasses))
      if (same(name) && !madeNames.has(name))
        hits.push({
          is: 'joiner class',
          name,
          what: 'What a joiner joins when the word after it begins one of these.',
          begins: anchors,
        });
  };

  collect((a) => a === q);
  if (!hits.length) collect((a) => a.toLowerCase() === q.toLowerCase());

  const near: string[] = [];
  if (!hits.length) {
    const pool = new Set<string>([
      ...compiled.forms.map((f) => f.text),
      ...defs.templates.map((t) => t.id),
      ...defs.kinds.map((k) => k.id),
      ...madeNames,
      ...(defs.marks ?? []).map(([m]) => m),
      ...customSteps.keys(),
    ]);
    const lower = q.toLowerCase();
    const scored = [...pool]
      .map((c) => {
        const cl = c.toLowerCase();
        const d =
          Math.min(cl.length, lower.length) >= 3 && (cl.includes(lower) || lower.includes(cl))
            ? 1
            : editDistance(lower, cl, 2);
        return { c, d };
      })
      .filter((x) => x.d <= 2)
      .sort((a, b) => a.d - b.d || a.c.length - b.c.length || (a.c < b.c ? -1 : 1));
    near.push(...scored.slice(0, 12).map((x) => x.c));
  }
  return { query: q, hits, near };
}
