// Turns definitions (kinds, templates, words) into one grammar over written words, for lr.ts.
//
// A template becomes productions over kinds. A word becomes a production of its kind: a form of
// several written words (`greater than`) is a production over those words, so the proof covers
// multi-word forms and fixed template words exactly like everything else. Words that behave alike
// (single written words of one class, used nowhere else) share one class terminal, which keeps the
// tables small without changing what is proved.
import { withArticle } from '../registry/index.ts';
import { createHash } from 'node:crypto';
import {
  ADVERB_SITES,
  type Definitions,
  type Form,
  formsOf,
  type KindDef,
  type Part,
  parsePattern,
  stemOf,
  type TemplateDef,
  type WordDef,
  needTags,
} from './language.ts';
import { formByRule } from '../lexicon/index.ts';
import type { Production } from './lr.ts';

export const LEXEMES = [
  'TEXT',
  'VALUE',
  'PATTERN',
  'REF',
  'SLOT',
  'NUMBER',
  'COUNTOF',
  'ORDINAL',
  'PICK',
  'DOTTED',
  'SELECTOR',
  'TYPE',
  'POSSESSIVE',
  'MEMBER',
  'CUSTOM',
  'WORDS',
  'PLAIN',
  'CUSTOMEND',
];

export interface Problem {
  kind: 'definition' | 'narrowing' | 'join' | 'conflict' | 'names' | 'fixed';
  message: string;
  /** The words or templates it is about. */
  subjects: string[];
  /** The written word it is seen at, where it is one of how lines are read. */
  at?: string;
}

interface ProdMeta {
  /** How the reading is built from the production's parts. */
  shape: 'plain' | 'pass' | 'seq' | 'list' | 'class' | 'word';
  /** The template it came from. */
  template?: string;
  /** The name of the template's form (`past`). */
  tag?: string;
  /** For each part of the production: its name in the reading, or null when it carries nothing. */
  labels: (string | null)[];
  /** For a word production: the word it is. */
  word?: { key: string; kind: string; role: string };
  /** Parts of the reading that the production itself fixes: the word written out in it. */
  fixed?: Record<string, string>;
  /** The fixed words a word brings to its template, by the name of the part (`link: 'into'`). */
  said?: Record<string, string>;
}

interface LexEntry {
  term: string;
  info?: { key: string; kind: string; role: string; plural?: boolean };
  joiner?: boolean;
  /** Passed over when a joiner looks at the word after it. */
  skip?: boolean;
}

export interface FormRow {
  text: string;
  key: string;
  kind: string;
  role: string;
  tags?: string[];
  /** Made by rule from the key, not given by hand. */
  made: boolean;
  /** Another spelling of a form, not the form itself. */
  alias?: boolean;
}

/** One way a word fills one template: the template, and what the word bound in it. */
export interface Filling {
  template: string;
  words: Record<string, string>;
  accepts: Record<string, string>;
}

export interface Compiled {
  start: string;
  productions: Production[];
  meta: Map<string, ProdMeta>;
  /** Lower-case written word -> its terminal. */
  lexicon: Map<string, LexEntry>;
  /** Capitalised name (one or more words) -> its terminal. */
  capitals: Map<string, LexEntry>;
  /** A member's name in its one or many form -> what it is, where a member stands. */
  members: Map<string, LexEntry>;
  forms: FormRow[];
  /** Word key -> the templates it fills, with what it bound in each. */
  fills: Map<string, Filling[]>;
  /** Template id -> the fixed written words in it. */
  literals: Map<string, string[]>;
  problems: Problem[];
  /** A short written example for a symbol, for conflict reports. */
  sample: (symbol: string) => string;
  /** Who a production belongs to, in words: a template id or a word key. */
  owner: (productionId: string) => string;
}

/** Names a reading keeps for itself. */
const RESERVED = ['is', 'at', 'filters', 'items', 'join'];
const q = (w: string): string => `'${w}'`;
const isCapital = (text: string): boolean => /^[A-Z]/.test(text);
const lowerFirst = (s: string): string => s[0].toLowerCase() + s.slice(1);

/** What of a word no table is made from: what it says for people, for the runner, and of its tags and of other words (`wordProblems`). */
type BesideTables =
  | 'about'
  | 'example'
  | 'fixed'
  | 'tags'
  | 'needs'
  | 'supplies'
  | 'has'
  | 'held'
  | 'opposite'
  | 'ends'
  | 'gives'
  | 'way';

type TabledWord = Omit<WordDef, BesideTables> & { reserved?: true };
type TabledTemplate = Omit<TemplateDef, 'about' | 'example' | 'miss'>;

/**
 * What the tables are made from, and nothing else: they are kept under a hash of it, so whatever is left
 * out here cannot be read where they are made, and what rests on it is asked of the definitions themselves.
 */
export interface Tabled
  extends Pick<Definitions, 'start' | 'joinClasses' | 'joiners' | 'joinSkips' | 'joinPast' | 'within'> {
  kinds: Omit<KindDef, 'about' | 'example'>[];
  templates: TabledTemplate[];
  words: TabledWord[];
  members?: TabledWord[];
}

const tabledWord = ({
  about: _a,
  example: _e,
  fixed: _f,
  tags,
  needs: _n,
  supplies: _s,
  has: _has,
  held: _h,
  opposite: _o,
  ends: _ends,
  gives: _g,
  way: _w,
  ...word
}: WordDef): TabledWord => ({ ...word, ...(tags?.includes('reserved') ? { reserved: true as const } : {}) });

export const tabled = (defs: Definitions): Tabled => ({
  start: defs.start,
  joinClasses: defs.joinClasses,
  joiners: defs.joiners,
  joinSkips: defs.joinSkips,
  joinPast: defs.joinPast,
  within: defs.within,
  kinds: defs.kinds.map(({ about: _a, example: _e, ...k }) => k),
  templates: defs.templates.map(({ about: _a, example: _e, miss: _m, ...t }) => t),
  words: defs.words.map(tabledWord),
  members: defs.members?.map(tabledWord),
});

/** A hash of a set of definitions, whatever order their parts are written in, but for the parts named. */
export function hashDefinitions(defs: object, under: string, but: readonly string[] = []): string {
  const stable = (v: unknown): unknown =>
    Array.isArray(v)
      ? v.map(stable)
      : v && typeof v === 'object'
        ? Object.fromEntries(
            Object.entries(v)
              .filter(([k, x]) => x !== undefined && !but.includes(k))
              .sort(([a], [b]) => (a < b ? -1 : 1))
              .map(([k, x]) => [k, stable(x)]),
          )
        : v;
  return createHash('sha256')
    .update(under)
    .update(JSON.stringify(stable(defs)))
    .digest('hex');
}

/** What is wrong with what the words say of their tags and of one another, which no table is made from. */
export function wordProblems(defs: Definitions): Problem[] {
  const problems: Problem[] = [];
  const states = new Set(defs.words.filter((w) => w.kind === 'state').map((w) => w.key));
  const inLibrary = (tag: string): boolean => !!defs.tags?.[tag];
  for (const w of defs.words) {
    const bad = (message: string, ...more: string[]): void => {
      problems.push({ kind: 'definition', message: `"${w.key}" ${message}`, subjects: [w.key, ...more] });
    };
    // Every tag a word carries or needs is a tag of the library, and so is what an adverb supplies.
    for (const t of w.tags ?? [])
      if (!inLibrary(t)) bad(`carries the tag "${t}", which is not in the tag library`, t);
    for (const t of needTags(w.needs))
      if (!inLibrary(t)) bad(`needs the tag "${t}", which is not in the tag library`, t);
    // A state's opposite, and the state a verb ends in, are states of the grammar.
    if (w.opposite !== undefined && (w.kind !== 'state' || !states.has(w.opposite)))
      bad(`says its opposite is "${w.opposite}", which is no state`);
    if (w.ends !== undefined && (w.kind !== 'verb' || !states.has(w.ends.replace(/^not /, ''))))
      bad(`says it ends in "${w.ends}", which is no state`);
    if (w.supplies !== undefined && w.kind !== 'adverb')
      bad(`says it supplies the tag "${w.supplies}": only an adverb supplies one`);
    else if (w.supplies !== undefined && !inLibrary(w.supplies))
      bad(`supplies the tag "${w.supplies}", which is not in the tag library`);
  }
  return problems;
}

/** Fixed words as terminals: a run of capitalised words is one name, every other word stands alone. */
function literalTerms(text: string): string[] {
  const out: string[] = [];
  let run: string[] = [];
  const flush = (): void => {
    if (run.length) out.push(run.join(' '));
    run = [];
  };
  for (const w of text.split(' ').filter(Boolean)) {
    if (isCapital(w)) run.push(w);
    else {
      flush();
      out.push(w);
    }
  }
  flush();
  return out;
}

export function compile(defs: Tabled): Compiled {
  const problems: Problem[] = [];
  const bad = (kind: Problem['kind'], message: string, subjects: string[]): void => {
    problems.push({ kind, message, subjects });
  };
  const kinds = new Map(defs.kinds.map((k) => [k.id, k]));
  const templates = new Map<string, TabledTemplate>();
  for (const t of defs.templates) {
    if (templates.has(t.id)) bad('definition', `the template ${t.id} is defined twice`, [t.id]);
    templates.set(t.id, t);
  }
  const families = new Map<string, TabledTemplate[]>();
  for (const t of defs.templates)
    if (t.family) families.set(t.family, [...(families.get(t.family) ?? []), t]);
  // One key is one word: a second definition of a key is reported and left out.
  const words = new Map<string, TabledWord>();
  for (const w of defs.words) {
    const have = words.get(w.key);
    if (have)
      bad(
        'definition',
        `the key "${w.key}" is defined twice${have.kind === w.kind ? '' : ` (as ${withArticle(have.kind)} and as ${withArticle(w.kind)})`}: one key is one word`,
        [w.key],
      );
    else words.set(w.key, w);
    // An adverb says what it applies to; a template says what its adverb applies to.
    if (w.kind === 'adverb' && !Object.keys(w.appliesTo ?? {}).length)
      bad(
        'definition',
        `the adverb "${w.key}" says nothing of what it applies to (appliesTo: ${Object.keys(ADVERB_SITES).join(', ')})`,
        [w.key],
      );
    for (const site of Object.keys(w.appliesTo ?? {}))
      if (!(site in ADVERB_SITES))
        bad(
          'definition',
          `the adverb "${w.key}" applies to "${site}", which is not a place an adverb stands`,
          [w.key],
        );
  }
  for (const t of defs.templates)
    if (t.adverbOn && !(t.adverbOn in ADVERB_SITES))
      bad(
        'definition',
        `the template ${t.id} puts its adverb on "${t.adverbOn}", which is not a place an adverb stands`,
        [t.id],
      );
  const wordList = [...words.values()];
  // A template with shapes is written once and stands once per shape: `@` is the shape.
  interface Inst {
    t: TabledTemplate;
    makes: string;
    forms: Form[];
  }
  const insts: Inst[] = [];
  const parsed = new Map<string, Form[]>();
  for (const t of defs.templates) {
    const all: Form[] = [];
    for (const shape of t.shapes ?? [undefined]) {
      const sub = (x: string): string => (shape === undefined ? x : x.replaceAll('@', shape));
      let forms: Form[] = [];
      try {
        forms = parsePattern(sub(t.pattern));
      } catch (e) {
        bad('definition', `${t.id}: ${(e as Error).message}`, [t.id]);
      }
      insts.push({ t, makes: sub(t.makes), forms });
      all.push(...forms);
    }
    parsed.set(t.id, all);
  }
  const made = new Set(insts.map((i) => i.makes));

  // ---- what a slot may be narrowed to
  const isWithin = (inner: string, outer: string): boolean => {
    if (inner === outer) return true;
    const up = defs.within[inner];
    return (Array.isArray(up) ? up : up ? [up] : []).some((x) => isWithin(x, outer));
  };

  // ---- how each word fills its templates; a variant takes its parent's and may only narrow them
  const fills = new Map<string, Filling[]>();
  const own = (w: TabledWord): Filling[] => {
    const out: Filling[] = [];
    for (const u of w.uses ?? []) {
      const ts = templates.has(u.template)
        ? [templates.get(u.template) as TabledTemplate]
        : families.get(u.template);
      if (!ts) {
        bad('definition', `"${w.key}" fills "${u.template}", which is not a template or a family`, [w.key]);
        continue;
      }
      for (const t of ts) {
        if (t.boundTo !== w.kind)
          bad(
            'definition',
            `"${w.key}" is ${withArticle(w.kind)} and fills ${t.id}, which ${t.boundTo ? `is for ${withArticle(t.boundTo)}` : 'no word fills'}`,
            [w.key, t.id],
          );
        const accepts: Record<string, string> = {};
        for (const [slot, list] of Object.entries(t.choices ?? {})) {
          const pick = u.accepts?.[slot] ?? list[0];
          if (!list.includes(pick))
            bad(
              'definition',
              `"${w.key}" narrows the slot ${slot} of ${t.id} to ${pick}, which is not one of its choices (${list.join(', ')})`,
              [w.key, t.id],
            );
          accepts[slot] = pick;
        }
        for (const slot of Object.keys(u.accepts ?? {}))
          if (!ts.some((x) => x.choices?.[slot]))
            bad('definition', `"${w.key}" narrows the slot ${slot}, which ${u.template} does not have`, [
              w.key,
              u.template,
            ]);
        out.push({ template: t.id, words: u.words ?? {}, accepts });
      }
    }
    return out;
  };
  const resolve = (w: TabledWord, seen: string[] = []): Filling[] => {
    const done = fills.get(w.key);
    if (done) return done;
    let mine = own(w);
    if (w.variantOf) {
      const parent = words.get(w.variantOf);
      if (!parent || seen.includes(w.key))
        bad(
          'definition',
          `"${w.key}" is a variant of "${w.variantOf}", which ${parent ? 'is a variant of it in turn' : 'is not defined'}`,
          [w.key],
        );
      else {
        if (parent.kind !== w.kind)
          bad(
            'narrowing',
            `"${w.key}" is ${withArticle(w.kind)} and its parent "${parent.key}" is ${withArticle(parent.kind)}: a variant keeps its parent's kind`,
            [w.key, parent.key],
          );
        const theirs = resolve(parent, [...seen, w.key]);
        if (!w.uses) mine = theirs;
        else
          for (const f of mine) {
            const same = theirs.filter((x) => x.template === f.template);
            if (!same.length) {
              bad(
                'narrowing',
                `"${w.key}" fills the template ${f.template}, which its parent "${parent.key}" does not: a variant may only be stricter than its parent`,
                [w.key, parent.key, f.template],
              );
              continue;
            }
            // It must sit inside one of its parent's fillings of that template.
            const wider = (p: Filling): string | undefined => {
              for (const [slot, pick] of Object.entries(f.accepts))
                if (!isWithin(pick, p.accepts[slot]))
                  return `takes ${pick === '-' ? 'nothing' : pick} in the slot ${slot} of ${f.template}, where its parent "${parent.key}" takes ${p.accepts[slot] === '-' ? 'nothing' : p.accepts[slot]}: a variant may narrow a slot, never widen it`;
              for (const name of new Set([...Object.keys(p.words), ...Object.keys(f.words)]))
                if (f.words[name] !== p.words[name])
                  return `changes the fixed word of ${f.template} from "${p.words[name] ?? ''}" to "${f.words[name] ?? ''}": that is a new word, not a variant`;
              return undefined;
            };
            const reasons = same.map(wider);
            if (reasons.every((r) => r !== undefined))
              bad('narrowing', `"${w.key}" ${reasons[0]}`, [w.key, parent.key, f.template]);
          }
      }
    }
    fills.set(w.key, mine);
    return mine;
  };
  for (const w of wordList) resolve(w);

  // ---- every written form
  const forms: FormRow[] = [];
  const formsByWord = new Map<string, FormRow[]>();
  const spelt = new Map<string, FormRow>();
  for (const w of wordList) {
    const kind = kinds.get(w.kind);
    if (!kind) {
      bad('definition', `"${w.key}" has the kind "${w.kind}", which is not defined`, [w.key]);
      continue;
    }
    // A reserved word (tag `reserved`) holds one place only: it has the forms it is given, and
    // needs none of the rest of its kind's (`where`, in the filter's place).
    const reserved = !!w.reserved;
    const rows = formsOf(w, kind)
      .filter((f) => !reserved || w.forms?.[f.role] !== undefined)
      .map((f) => ({ ...f, key: w.key, kind: w.kind }));
    // A kind that makes its forms from the key without its `s`: the key is the form that has it.
    if (!reserved && kind.stem === 'unS' && stemOf(w.key, 'unS') === w.key) {
      const made = kind.roles.filter((r) => r.make && r.make !== 'key' && !w.forms?.[r.id]);
      if (made.length)
        bad(
          'definition',
          `"${w.key}": ${withArticle(kind.id)} is written in the form that ends in s ("${w.key.replace(/^\S+/, (x) => formByRule(x, 's'))}"), from which its other forms are made; or give its ${made.map((r) => r.id).join(', ')} forms by hand`,
          [w.key],
        );
    }
    for (const role of reserved ? [] : kind.roles)
      if (!role.optional && !rows.some((r) => r.role === role.id))
        bad(
          'definition',
          `"${w.key}" has no ${role.id} form (${role.what}), which every ${kind.id} needs: it is not complete`,
          [w.key],
        );
    for (const a of w.aliases ?? [])
      if (!kind.roles.some((r) => r.id === a.role))
        bad(
          'definition',
          `the alias "${a.text}" of "${w.key}" names the role ${a.role}, which ${withArticle(kind.id)} does not have`,
          [w.key],
        );
    for (const role of Object.keys(w.forms ?? {}))
      if (!kind.roles.some((r) => r.id === role))
        bad('definition', `"${w.key}" gives a ${role} form, which ${withArticle(kind.id)} does not have`, [
          w.key,
        ]);
    formsByWord.set(w.key, rows);
    forms.push(...rows);
    // One spelling is one word: a form may not be spelt like a form of another word.
    for (const r of rows) {
      const other = spelt.get(r.text);
      if (other && other.key !== w.key)
        bad(
          'definition',
          `"${r.text}" is a form of both "${other.key}" (${other.kind}) and "${w.key}" (${w.kind}): one spelling is one word`,
          [other.key, w.key],
        );
      else spelt.set(r.text, r);
    }
    // Completeness: what every word of the kind must be able to make.
    const makes = new Set(
      (fills.get(w.key) ?? []).map((f) => templates.get(f.template)?.makes.replace('@', '')),
    );
    for (const need of reserved ? [] : (kind.complete ?? []))
      if (!makes.has(need))
        bad(
          'definition',
          `"${w.key}" fills no template that makes ${need}, which every ${kind.id} needs: it is not complete`,
          [w.key],
        );
  }

  // ---- classes of words: a kind's role, for all its words or for the group that binds a template alike
  interface Member {
    cls: string;
    text: string;
    word: { key: string; kind: string; role: string };
  }
  const members: Member[] = [];
  const classNames = new Set<string>();
  const groupNames = new Map<string, string>();
  const classFor = (
    kindId: string,
    role: string,
    group: TabledWord[] | undefined,
    forTemplate?: string,
  ): string => {
    let cls = `${kindId}.${role}`;
    if (group) {
      const sig = `${cls}|${group.map((w) => w.key).join('|')}`;
      let name = groupNames.get(sig);
      if (!name) {
        name = `${cls}/${group[0].key.replace(/ /g, '-')}`;
        for (let i = 2; classNames.has(name); i++) name = `${cls}/${group[0].key.replace(/ /g, '-')}.${i}`;
        groupNames.set(sig, name);
      }
      cls = name;
    }
    if (classNames.has(cls)) return cls;
    classNames.add(cls);
    for (const w of group ?? wordList.filter((x) => x.kind === kindId)) {
      const fs = (formsByWord.get(w.key) ?? []).filter((f) => f.role === role && f.text);
      if (!fs.length && forTemplate)
        bad('definition', `"${w.key}" fills ${forTemplate}, which needs its ${role} form, and has none`, [
          w.key,
          forTemplate,
        ]);
      for (const f of fs) members.push({ cls, text: f.text, word: { key: w.key, kind: w.kind, role } });
    }
    return cls;
  };

  /** What a slot name stands for: a template's result, a kind's words, or a lexeme. */
  const symbolOf = (name: string): { sym: string; label: string } => {
    if (LEXEMES.includes(name)) return { sym: name, label: name.toLowerCase() };
    if (made.has(name)) return { sym: name, label: lowerFirst(name) };
    const [k, role] = name.split('.');
    const kind = kinds.get(k.toLowerCase());
    if (kind) {
      const roleId = role ?? kind.roles[0]?.id;
      if (kind.roles.some((r) => r.id === roleId))
        return { sym: classFor(kind.id, roleId, undefined), label: kind.id };
    }
    return { sym: name, label: lowerFirst(name) };
  };

  // ---- templates into productions over symbols and fixed words
  interface Raw {
    lhs: string;
    rhs: (string | { lit: string })[];
    labels: (string | null)[];
    meta: Omit<ProdMeta, 'labels'>;
    id: string;
  }
  const raw: Raw[] = [];
  const literalWords = new Set<string>();
  const literals = new Map<string, string[]>();
  const usedJoins = new Set<string>();
  type Piece = {
    sym: string | { lit: string };
    label: string | null;
    fixed?: string;
    said?: [string, string];
  };
  /** Classes of words that may stand as a list: the class, and the joiner class of its list. */
  const wordLists = new Map<string, string>();
  type Group = { filling: Filling; members: TabledWord[] };

  // The words that bind each template alike. A word in two such groups for the same form (`enter "A"`
  // and `enter "A" into …`) is written out in each, so nothing has to be decided at the word itself.
  const groupsOf = new Map<string, Group[]>();
  const sigsOf = new Map<string, Set<string>>();
  const kindRoles = (t: TabledTemplate): string[] => {
    const kind = kinds.get(t.boundTo ?? '');
    const out = new Set<string>();
    for (const f of parsed.get(t.id) ?? [])
      for (const p of f.parts)
        if (p.type === 'role' && kind?.roles.some((r) => r.id === p.name)) out.add(p.name);
    return [...out];
  };
  for (const t of defs.templates) {
    const bound = (parsed.get(t.id) ?? []).some((f) =>
      f.parts.some((p) => p.type === 'role' || p.type === 'choice'),
    );
    if (!bound || t.list) continue;
    if (!t.boundTo || !kinds.has(t.boundTo)) {
      bad('definition', `${t.id} has parts a word must fill, and names no kind that fills them`, [t.id]);
      continue;
    }
    const bySig = new Map<string, Group>();
    for (const w of wordList)
      for (const f of fills.get(w.key) ?? []) {
        if (f.template !== t.id) continue;
        const sig = JSON.stringify([Object.entries(f.accepts).sort(), Object.entries(f.words).sort()]);
        const g = bySig.get(sig) ?? { filling: f, members: [] };
        if (!g.members.includes(w)) g.members.push(w);
        bySig.set(sig, g);
      }
    groupsOf.set(t.id, [...bySig.values()]);
    for (const g of bySig.values()) {
      const sig = g.members.map((w) => w.key).join('|');
      for (const role of kindRoles(t))
        for (const w of g.members) {
          const k = `${t.boundTo}.${role}|${w.key}`;
          sigsOf.set(k, (sigsOf.get(k) ?? new Set()).add(sig));
        }
    }
  }
  // The same holds for a word written alike in two of its roles (`at least` as a claim and as a count).
  const rolesOfText = new Map<string, Set<string>>();
  for (const f of forms)
    rolesOfText.set(f.text, (rolesOfText.get(f.text) ?? new Set()).add(`${f.kind}.${f.role}`));
  const isSplit = (kindId: string, role: string, w: TabledWord): boolean =>
    (sigsOf.get(`${kindId}.${role}|${w.key}`)?.size ?? 0) > 1 ||
    (formsByWord.get(w.key) ?? []).some((f) => f.role === role && (rolesOfText.get(f.text)?.size ?? 0) > 1);

  const lits = (t: TabledTemplate, text: string, fixed?: string): Piece[] => {
    const terms = literalTerms(text);
    if (!fixed) literals.set(t.id, [...new Set([...(literals.get(t.id) ?? []), ...terms])]);
    for (const w of terms) literalWords.add(w);
    return terms.map((lit, i) => ({ sym: { lit }, label: null, fixed: i === 0 ? fixed : undefined }));
  };

  const piecesOf = (t: TabledTemplate, p: Part, group: Group | undefined): Piece[][] => {
    const opt = (alts: Piece[][]): Piece[][] => (p.optional ? [[], ...alts] : alts);
    const named = (label: string | undefined, fallback: string): string | null => {
      const name = label ?? fallback;
      if (RESERVED.includes(name))
        bad(
          'definition',
          `${t.id} names a part "${name}", which the reading keeps for itself: give the part another name`,
          [t.id],
        );
      return name === 'skip' ? null : name;
    };
    if (p.type === 'word') return opt([lits(t, p.text)]);
    if (p.type === 'slot') {
      const { sym, label } = symbolOf(p.name);
      return opt([[{ sym, label: named(p.label, label) }]]);
    }
    if (p.type === 'join') {
      const out: Piece[][] = [];
      for (const j of p.word === '&' ? defs.joiners : [p.word]) {
        if (!defs.joiners.includes(j))
          bad('definition', `${t.id} uses "${j}" as a joiner, which is not one`, [t.id]);
        for (const comma of p.comma === 'either' ? ['', ','] : [p.comma === 'yes' ? ',' : '']) {
          const sym = `${comma}${j}~${p.cls}`;
          usedJoins.add(sym);
          out.push([{ sym, label: 'join' }]);
        }
      }
      if (!defs.joinClasses[p.cls])
        bad('definition', `${t.id} joins by the class ${p.cls}, which is not a joiner class`, [t.id]);
      return opt(out);
    }
    if (!group) return [[]];
    if (p.type === 'choice') {
      const pick = group.filling.accepts[p.name];
      if (pick === undefined) {
        bad('definition', `${t.id} has the slot {${p.name}} and lists no choices for it`, [t.id]);
        return [[]];
      }
      if (pick === '-') return [[]];
      const { sym } = symbolOf(`${pick}${p.shape}`);
      return opt([[{ sym, label: named(p.label, lowerFirst(p.name)) }]]);
    }
    const fixed = group.filling.words[p.name];
    if (fixed !== undefined) {
      // The word's own fixed words are part of what was said: the reading names them.
      const written = lits(t, fixed);
      if (written.length) written[0] = { ...written[0], said: [p.name, fixed] };
      return opt([written]);
    }
    const kind = kinds.get(t.boundTo as string);
    // Not a form of the word: the word must bind it. A word that does not, leaves the form out.
    if (!kind?.roles.some((r) => r.id === p.name)) return [];
    const out: Piece[][] = [];
    const together = group.members.filter((w) => !isSplit(kind.id, p.name, w));
    if (together.length) {
      const cls = classFor(kind.id, p.name, together, t.id);
      out.push([{ sym: cls, label: 'word' }]);
      // Several words that fill the template alike, joined: they share what follows them.
      if (p.join) {
        if (!defs.joinClasses[p.join])
          bad('definition', `${t.id} joins by the class ${p.join}, which is not a joiner class`, [t.id]);
        wordLists.set(cls, p.join);
        out.push([{ sym: `${cls}&list`, label: 'word' }]);
      }
    }
    for (const w of group.members.filter((x) => isSplit(kind.id, p.name, x))) {
      const fs = (formsByWord.get(w.key) ?? []).filter((f) => f.role === p.name && f.text);
      if (!fs.length)
        bad('definition', `"${w.key}" fills ${t.id}, which needs its ${p.name} form, and has none`, [
          w.key,
          t.id,
        ]);
      for (const f of fs) out.push(lits(t, f.text, w.key));
    }
    return opt(out);
  };

  for (const inst of insts) {
    const t = inst.t;
    const formsOfT = inst.forms;
    if (t.list) {
      const item = formsOfT[0]?.parts[0];
      if (formsOfT.length !== 1 || formsOfT[0].parts.length !== 1 || item?.type !== 'slot') {
        bad('definition', `${t.id} is a list: its pattern is the one slot it lists`, [t.id]);
        continue;
      }
      if (!defs.joinClasses[t.list.join])
        bad('definition', `${t.id} joins by the class ${t.list.join}, which is not a joiner class`, [t.id]);
      const x = symbolOf(item.name).sym;
      raw.push({
        lhs: inst.makes,
        rhs: [x],
        labels: ['item'],
        meta: { shape: 'pass', template: t.id },
        id: t.id,
      });
      for (const j of defs.joiners) {
        const run = `${inst.makes}&${j}`;
        raw.push({
          lhs: inst.makes,
          rhs: [run],
          labels: ['item'],
          meta: { shape: 'pass', template: t.id },
          id: t.id,
        });
        for (const comma of t.list.comma === 'optional'
          ? ['', ',']
          : t.list.comma === 'only'
            ? [',']
            : ['']) {
          const sym = `${comma}${j}~${t.list.join}`;
          usedJoins.add(sym);
          for (const first of [x, run])
            raw.push({
              lhs: run,
              rhs: [first, sym, x],
              labels: ['items', 'join', 'items'],
              meta: { shape: 'list', template: t.id },
              id: t.id,
            });
        }
      }
      continue;
    }
    const bound = formsOfT.some((f) => f.parts.some((p) => p.type === 'role' || p.type === 'choice'));
    const groups: (Group | undefined)[] = bound ? (groupsOf.get(t.id) ?? []) : [undefined];
    for (const g of groups)
      for (const form of formsOfT) {
        let seqs: Piece[][] = [[]];
        for (const p of form.parts) {
          const alts = piecesOf(t, p, g);
          seqs = seqs.flatMap((s) => alts.map((a) => [...s, ...a]));
        }
        for (const s of seqs) {
          if (!s.length) {
            if (!g)
              bad('definition', `${t.id} may be empty: every template must hold at least one word`, [t.id]);
            continue;
          }
          const fixed = s.find((x) => x.fixed)?.fixed;
          const said = s.flatMap((x) => (x.said ? [x.said] : []));
          raw.push({
            lhs: inst.makes,
            rhs: s.map((x) => x.sym),
            labels: s.map((x) => x.label),
            meta: {
              shape: t.seq ? 'seq' : t.pass ? 'pass' : 'plain',
              template: t.id,
              tag: form.tag,
              fixed: fixed ? { word: fixed } : undefined,
              said: said.length ? Object.fromEntries(said) : undefined,
            },
            id: form.tag ? `${t.id}/${form.tag}` : t.id,
          });
        }
      }
  }

  // ---- lists of words in a form position (`hover over and click the Button`). A list shares what
  // follows it, so a class that can also stand last in its template takes none: after it, a joiner
  // starts the next piece.
  const wordListSym = (s: string | { lit: string }): string | undefined =>
    typeof s === 'string' && s.endsWith('&list') ? s.slice(0, -'&list'.length) : undefined;
  const endsWith = new Set(
    raw.map((r) => r.rhs[r.rhs.length - 1]).filter((s): s is string => typeof s === 'string'),
  );
  for (let i = raw.length - 1; i >= 0; i--) {
    const cls = raw[i].rhs.map(wordListSym).find((c) => c !== undefined);
    const last = wordListSym(raw[i].rhs[raw[i].rhs.length - 1]);
    if (cls !== undefined && (last !== undefined || endsWith.has(cls))) raw.splice(i, 1);
  }
  for (const [cls, join] of wordLists) {
    if (endsWith.has(cls) || !raw.some((r) => r.rhs.includes(`${cls}&list`))) continue;
    for (const j of defs.joiners) {
      const run = `${cls}&${j}`;
      const sym = `${j}~${join}`;
      usedJoins.add(sym);
      raw.push({ lhs: `${cls}&list`, rhs: [run], labels: ['item'], meta: { shape: 'pass' }, id: 'words' });
      for (const first of [cls, run])
        raw.push({
          lhs: run,
          rhs: [first, sym, cls],
          labels: ['items', 'join', 'items'],
          meta: { shape: 'list', template: 'words' },
          id: 'words',
        });
    }
  }

  // ---- which written words need a terminal of their own
  const classesOfText = new Map<string, Set<string>>();
  for (const m of members) {
    if (isCapital(m.text)) continue;
    const ws = m.text.split(' ');
    if (ws.length > 1) for (const w of ws) literalWords.add(w);
    const set = classesOfText.get(m.text) ?? new Set();
    set.add(m.cls);
    classesOfText.set(m.text, set);
  }
  for (const [text, set] of classesOfText) if (set.size > 1 && !text.includes(' ')) literalWords.add(text);
  for (const j of defs.joiners) {
    if (literalWords.has(j) || classesOfText.has(j))
      problems.push({
        kind: 'join',
        message: `"${j}" is a joiner and cannot also be another word`,
        subjects: [j],
        at: j,
      });
    literalWords.delete(j);
  }

  // ---- the productions
  const productions: Production[] = [];
  const meta = new Map<string, ProdMeta>();
  const lexicon = new Map<string, LexEntry>();
  const capitals = new Map<string, LexEntry>();
  const seenProd = new Map<string, string>();
  const add = (lhs: string, rhs: string[], m: ProdMeta, idBase: string): void => {
    const sig = `${lhs}→${rhs.join(' ')}`;
    const have = seenProd.get(sig);
    if (have !== undefined) {
      const other = meta.get(have);
      if (m.template && other?.template && other.template !== m.template)
        bad(
          'conflict',
          `the templates ${other.template} and ${m.template} both make ${lhs} from the same parts`,
          [other.template, m.template],
        );
      return;
    }
    let id = idBase;
    for (let i = 2; meta.has(id); i++) id = `${idBase}~${i}`;
    seenProd.set(sig, id);
    productions.push({ lhs, rhs, id });
    meta.set(id, m);
  };
  for (const j of defs.joiners) lexicon.set(j, { term: j, joiner: true });
  for (const w of literalWords) {
    if (isCapital(w)) capitals.set(w, { term: q(w) });
    else lexicon.set(w, { term: q(w) });
  }
  for (const r of raw)
    add(
      r.lhs,
      r.rhs.map((s) => (typeof s === 'string' ? s : q(s.lit))),
      { ...r.meta, labels: r.labels },
      r.id,
    );
  for (const m of members) {
    if (m.word.kind === 'type') {
      // A type name is one lexeme (a run of capitalised words): the lexer finds it whole.
      capitals.set(m.text, { term: 'TYPE', info: { ...m.word, plural: m.word.role === 'many' } });
      continue;
    }
    if (isCapital(m.text)) {
      capitals.set(m.text, { term: q(m.text), info: m.word });
      add(m.cls, [q(m.text)], { shape: 'word', labels: [null], word: m.word }, `${m.cls}:${m.text}`);
      continue;
    }
    const ws = m.text.split(' ');
    if (ws.length === 1 && !literalWords.has(m.text)) {
      const term = `${m.cls}!`;
      lexicon.set(m.text, { term, info: m.word });
      add(m.cls, [term], { shape: 'class', labels: ['word'] }, `${m.cls}:class`);
    } else
      add(
        m.cls,
        ws.map(q),
        { shape: 'word', labels: ws.map(() => null), word: m.word },
        `${m.cls}:${m.text}`,
      );
  }
  // The `type` kind: its words reach the grammar as the TYPE lexeme, whether or not a template names it.
  for (const w of wordList)
    if (w.kind === 'type')
      for (const f of formsByWord.get(w.key) ?? [])
        if (f.text) {
          if (!isCapital(f.text))
            bad(
              'definition',
              `the type "${f.text}" must start with a capital letter: case tells a type from every other word`,
              [w.key],
            );
          capitals.set(f.text, {
            term: 'TYPE',
            info: { key: w.key, kind: 'type', role: f.role, plural: f.role === 'many' },
          });
        }
  // A member is one lexeme too, whatever its name. Where one stands and nothing else could, its name
  // is read as one (`memberNames`); anywhere else a word of the same spelling is that word.
  const memberNames = new Map<string, LexEntry>();
  const memberKind = kinds.get('member');
  for (const w of defs.members ?? [])
    for (const f of memberKind ? formsOf(w, memberKind) : []) {
      const row = { key: w.key, kind: w.kind, role: f.role };
      const have = memberNames.get(f.text);
      if (have && have.info?.key !== w.key)
        bad(
          'definition',
          `"${f.text}" is a form of both the member "${have.info?.key}" and the member "${w.key}": one spelling is one member`,
          [w.key],
        );
      else memberNames.set(f.text, { term: 'MEMBER', info: row });
      forms.push({ ...f, key: w.key, kind: w.kind });
      if (!lexicon.has(f.text)) lexicon.set(f.text, { term: 'MEMBER', info: row });
    }
  // A lower-case form may not be spelt like a type, and no other form may start with a capital
  // unless its kind is written that way on purpose (an actor).
  for (const f of forms) {
    const first = f.text.split(' ')[0];
    if (f.kind !== 'type' && isCapital(first) && capitals.get(f.text)?.term === 'TYPE')
      bad('names', `"${f.text}" is both a type and ${withArticle(f.kind)}`, [f.key]);
  }

  // ---- words a joiner passes over when it looks at what follows
  const firstWordKinds = new Map<string, Set<string>>();
  for (const f of forms) {
    const first = f.text.split(' ')[0];
    if (!first) continue;
    firstWordKinds.set(first, (firstWordKinds.get(first) ?? new Set()).add(f.kind));
  }
  for (const [w, e] of lexicon) {
    const ks = firstWordKinds.get(w);
    if (ks?.size && [...ks].every((k) => defs.joinSkips.includes(k))) e.skip = true;
  }

  // ---- every slot must be something
  const lhsSet = new Set(productions.map((p) => p.lhs));
  const known = (s: string): boolean =>
    lhsSet.has(s) || LEXEMES.includes(s) || s.startsWith("'") || s.endsWith('!') || usedJoins.has(s);
  for (const p of productions)
    for (const s of p.rhs)
      if (!known(s)) {
        const who = meta.get(p.id)?.template ?? p.id;
        bad('definition', `${who} names "${s}", which no template builds and no kind has`, [who]);
      }
  for (const [c, anchors] of Object.entries(defs.joinClasses))
    for (const anchor of anchors)
      if (!lhsSet.has(anchor) && !LEXEMES.includes(anchor) && !literalWords.has(anchor))
        bad('definition', `the joiner class ${c} names "${anchor}", which no template builds`, [c]);
  if (!lhsSet.has(defs.start))
    bad('definition', `nothing builds "${defs.start}", which a line is`, [defs.start]);
  // What a template makes must be taken by another template, or it could never be written.
  const taken = new Set<string>([
    defs.start,
    ...productions.flatMap((p) => p.rhs),
    ...Object.values(defs.joinClasses).flat(),
  ]);
  for (const inst of insts)
    if (!taken.has(inst.makes))
      bad(
        'definition',
        `${inst.t.id} makes ${inst.makes}, which no template takes: it could never be written`,
        [inst.t.id],
      );

  // ---- a written example of any symbol, for reports
  const shortest = new Map<string, string[]>();
  const SAMPLES: Record<string, string> = {
    TEXT: '"Save"',
    VALUE: "'5'",
    PATTERN: '/\\d+/',
    REF: '{{x}}',
    SLOT: "'{{x}}'",
    NUMBER: '3',
    COUNTOF: '3 of',
    ORDINAL: '2nd',
    PICK: '#2',
    DOTTED: '.name',
    SELECTOR: '@save',
    TYPE: 'Row',
    POSSESSIVE: "'s",
    MEMBER: 'label',
    CUSTOM: "'(",
    WORDS: 'the words of the custom step',
    PLAIN: 'red',
    CUSTOMEND: ")'",
    $end: 'the end of the line',
  };
  const termSample = new Map<string, string>();
  for (const [w, e] of lexicon) if (!termSample.has(e.term)) termSample.set(e.term, w);
  const sampleTerm = (s: string): string => {
    if (s.startsWith("'")) return s.slice(1, -1);
    if (SAMPLES[s]) return SAMPLES[s];
    const j = /^(,?)([a-z]+)~/.exec(s);
    if (j) return `${j[1] ? ', ' : ''}${j[2]}`;
    return termSample.get(s) ?? s;
  };
  for (let changed = true; changed; ) {
    changed = false;
    for (const p of productions) {
      const parts: string[] = [];
      let ok = true;
      for (const s of p.rhs) {
        if (lhsSet.has(s)) {
          const sub = shortest.get(s);
          if (!sub) {
            ok = false;
            break;
          }
          parts.push(...sub);
        } else parts.push(sampleTerm(s));
      }
      if (!ok) continue;
      const have = shortest.get(p.lhs);
      if (!have || parts.length < have.length) {
        shortest.set(p.lhs, parts);
        changed = true;
      }
    }
  }
  for (const s of lhsSet)
    if (!shortest.has(s))
      bad('definition', `"${s}" can never be finished: its templates only lead back to themselves`, [s]);
  const sample = (s: string): string => (shortest.get(s) ?? [sampleTerm(s)]).join(' ');
  const owner = (id: string): string => {
    const m = meta.get(id);
    if (m?.template) return m.template;
    if (m?.word) return `the word "${m.word.key}"`;
    return id.replace(/:class$/, '');
  };

  return {
    start: defs.start,
    productions,
    meta,
    lexicon,
    capitals,
    members: memberNames,
    forms,
    fills,
    literals,
    problems,
    sample,
    owner,
  };
}
