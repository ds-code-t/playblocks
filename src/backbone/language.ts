// The template language: the one locked layer of the grammar backbone, with the proof (lr.ts).
// Everything below it is a definition: kinds, templates and words, PlayBlocks' own included
//.
//
//   kind      a category of words: the forms each of its words has, and what each must be able to make
//   template  what may stand next to what, in what order: a pairing of kinds, never of words
//   word      a key, its kind, its forms and aliases, and which templates it fills
//
// A template's pattern is one or more forms separated by ` | `. A form is a line of parts:
//
//   Thing            a slot: another template's result, a kind's words (`State`, `Be.past`),
//                    or a built-in lexeme
//   Thing:target     the same, named `target` in the reading
//   'then'           a fixed word (or several: 'from last'); it carries nothing into the reading
//   <ing>            a form of the member word (by role), or a fixed word the member word binds;
//                    `<base>~Phrase` also takes several words that fill the template alike, joined
//   {Obj}            a slot the member word narrows to one of the template's choices ('-': nothing);
//                    the word picks what it takes (Thing), the template the shape: {Obj/1} is one,
//                    bare (Thing1), {Obj} one with what describes it (Thing), {Obj/s} a list (Things)
//   Thing:skip       a part left out of the reading
//   and~Item         a joiner, read together with the class of what follows it; `&~Item` is any
//                    joiner; `,&~Item` is the joiner with a comma before it; `,?&~Item` is either
//   X?               optional
//   [past] …         a name for this form, shown in the reading
//   @                in a template with `shapes`: the template is written once and stands in each
//                    shape (`ClaimCore@` with `{Obj/@}` is ClaimCore1 with one object, ClaimCores
//                    with a list)
//
// Built-in lexemes, in capitals: TEXT "…", VALUE '…', PATTERN /…/, REF {{…}}, SLOT '… {{…}}', NUMBER 3,
// COUNTOF `3 of`, ORDINAL 2nd, PICK #2, DOTTED .name, TYPE (a capitalised type name), POSSESSIVE
// `'s`, MEMBER (a member's name: right after a possessive a word is a member, whatever else it is a
// word for), and the pieces of a custom step: CUSTOM `'(`, WORDS its fixed words between two slots, PLAIN
// plain words that fill a slot, CUSTOMEND `)'`. Marks are fixed words: ','.
import { formByRule } from '../lexicon/index.ts';

type Layer = 'structure' | 'grammar' | 'vocabulary';

interface RoleDef {
  id: string;
  what: string;
  /**
   * Made from the word's stem when the word does not give it: `key` is the key itself, `stem` the
   * stem, `s`, `ing`, `past` and `plural` the usual English forms. Absent: the word gives it.
   */
  make?: 'key' | 'stem' | 's' | 'ing' | 'past' | 'plural';
  /** A word may leave it out; it is then never made. */
  optional?: boolean;
  /**
   * What this form adds to the reading of the piece it stands in, as a name and a value: the
   * plural of a type sets `number` to `many`. For a form that says something the key does not.
   */
  sets?: [string, string];
}

export interface KindDef {
  id: string;
  layer: Layer;
  /** What its words do. */
  about: string;
  /** A line that uses one of its words. */
  example?: string;
  roles: RoleDef[];
  /** How the stem is found from the key: `unS` takes the `s` off its first word (`contains`). */
  stem?: 'key' | 'unS';
  /** What each of its words must be able to make through the templates it fills: its completeness. */
  complete?: string[];
}

export interface TemplateDef {
  id: string;
  /** What the template builds. Several templates may build the same thing. */
  makes: string;
  pattern: string;
  /** What it builds, in a sentence. */
  about: string;
  example?: string;
  /** Templates of one family are one pairing in several positions: a word fills them all, bound alike. */
  family?: string;
  /** The kind whose words fill the `<…>` and `{…}` parts; each word says so in its `uses`. */
  boundTo?: string;
  /** For each `{Slot}`: what a word may narrow it to. The first is the widest. */
  choices?: Record<string, string[]>;
  /** Must come after one of these earlier on its line, or on the line before (`else` after `if`). */
  partner?: string[];
  /** What to say when its partner, or the link it is `like`, is missing. */
  miss?: string;
  /**
   * A list of the pattern's one slot, joined by joiners of this class. One joiner per list. The
   * comma before the joiner is never written, may be written, or is the only way to write it.
   */
  list?: { join: string; comma: 'never' | 'optional' | 'only' };
  /** The shapes the template stands in: each `@` in `makes` and `pattern` is one of them in turn. */
  shapes?: string[];
  /** Written as its own recursion (`Step | Steps Sep Step`): the reading is the run of its parts. */
  seq?: boolean;
  /** Builds nothing of its own: the reading is that of its one part. */
  pass?: boolean;
  /** Its parts belong to the template that holds it: the reading puts them there. */
  inline?: boolean;
  /** A noun: what comes after it in a run may describe it. */
  opens?: boolean;
  /** Holds a run: a `head` and the `links` after it, each of which joins a noun by its `attach`. */
  run?: boolean;
  /** For a run with no head written: the noun that is meant (`anything`). Its first link is `first`. */
  implied?: { is: string; word: string };
  /**
   * For a link in a run, which noun it describes: `nearest` is the last noun before it, `first`
   * the first noun of the run, `like` the noun that the last link named in `like` described.
   */
  attach?: 'nearest' | 'first' | 'like';
  like?: string[];
  /**
   * What an adverb in this template's `Adverb` part says how to do: an `action`, a `comparison`, a
   * `relation`. An adverb that does not apply to it is refused there (`WordDef.appliesTo`).
   */
  adverbOn?: AdverbSite;
}

/** Where an adverb can stand: before a verb, a comparing word, or a relation. */
export const ADVERB_SITES = {
  action: 'how something is done (before a verb)',
  comparison: 'how a value is compared (before a comparing word or `is`)',
  relation: 'how a relation holds (before a relation word)',
} as const;
export type AdverbSite = keyof typeof ADVERB_SITES;

export interface Use {
  /** A template, or a family of templates. */
  template: string;
  /** Fixed words this word supplies for `<name>` parts that are not one of its forms. */
  words?: Record<string, string>;
  /** What it narrows each `{Slot}` to. Absent: the widest choice. */
  accepts?: Record<string, string>;
}

export interface WordDef {
  /** The reference spelling, and the key everything else is made from. */
  key: string;
  kind: string;
  /** Forms given by hand, by role; the rest are made from the key. */
  forms?: Record<string, string>;
  /** Other spellings of a form with the same meaning; tags say where each fits. */
  aliases?: { text: string; role: string; tags?: string[] }[];
  uses?: Use[];
  /** A parent word: this one inherits its uses and may only narrow them. */
  variantOf?: string;
  /**
   * An adverb: what it applies to (`ADVERB_SITES`), each with what it means there when that
   * differs. It is read only where a template's `adverbOn` is one of these, and offered only there.
   */
  appliesTo?: Partial<Record<AdverbSite, string>>;
  /** Why a project may not redefine it. */
  fixed?: string;
  /** What the word means, in a sentence or two. */
  about?: string;
  /** A line that uses it. */
  example?: string;
  /**
   * Its tags, from the tag library in force: many per word. The first is its group, what its words
   * have in common (`input`, `outcome`, `presence`, `place` …). An element type's and a value type's
   * tags say what can be asked of it and done to it. A tag never changes which words a line is cut
   * into; a word that needs one is refused where it is missing (`needs`).
   */
  tags?: string[];
  /**
   * The tag that what the word is said of must carry for the word to fit there. What it is said of:
   * a verb, the thing it acts on; a state, the thing or value it is claimed of; a comparing word,
   * what stands on its left; a value type, the thing it is read from; an adverb, the word it stands
   * before, by that word's own tags. A word that needs none fits everywhere. Where the need goes
   * by what the word holds on its right, it says so for each: `between` two things needs `placed`,
   * between two values `orderable` or `dated` (a list: any one of them).
   */
  needs?: string | Needs;
  /**
   * An adverb: the tag it gives what it compares (`alphabetically` gives text the order
   * `greater than` needs). A word needing that tag fits with the adverb.
   */
  supplies?: string;
  /**
   * An element type's and a value type's: the members that can be read off it, by name, each with the
   * kind of value it is (its own and those of what it is a kind of, like its tags).
   */
  has?: Record<string, string>;
  /**
   * A member's: whether it takes a name in front (`"token" cookie`), what a step may do to it beside
   * reading it, the form a verb takes every one of them in with no name (`clear the Browser's
   * cookies`), and the type it is of when a line names none (`the title` is the Page's). Where the
   * types that have it are changed in different ways, `changesOf` says each one's.
   */
  held?: {
    named?: true;
    changes?: readonly string[];
    changesOf?: Record<string, readonly string[]>;
    whole?: Record<string, 'one' | 'many'>;
    alone?: string;
  };
  /** A state: the state that holds exactly when this one does not (`checked` and `unchecked`). */
  opposite?: string;
  /** A verb that brings a thing to a state: the state it ends in (`expand` ends in `expanded`). */
  ends?: string;
  /** A verb: what its step gives back, as a shape in words and, for a record, its fields. */
  gives?: { shape: string; fields?: string[] };
  /**
   * A verb of a project's own: the steps it runs, `it` what it acts on. A shipped verb is done by the
   * program, and has none.
   */
  way?: string;
}

/** A need that goes by what the word holds: the tag when it holds a thing, the tag when it holds a value. */
export interface Needs {
  thing?: string;
  value?: string | string[];
}
/** Every tag a word's need names, whatever it holds. */
export const needTags = (needs: string | Needs | undefined): string[] =>
  typeof needs === 'string' ? [needs] : Object.values(needs ?? {}).flat();

/**
 * A tag of the tag library: what the words, element types and value types carrying it have in
 * common. `hidden`: the tag itself is not listed for people (the runner and the editor still read
 * it). `locked`: PlayBlocks' own, which a project or profile may neither change nor give to
 * anything. `menus: false`: the words carrying it are not offered in the step menus (a line that
 * writes one still reads). `verbs`: verbs done this tag's way on a thing carrying it (verb to the
 * steps it runs, `it` the element), after the type's own way and before the profile's. `of`: what
 * carries the tag, when it is not a thing: `value` is a tag of values (value types carry it), and a
 * thing compared by a word needing it stands for the value read from it when the step runs, so
 * nothing is asked of its element type. `open`: a type carrying the tag is no kind of its own (the
 * Parent of a thing): what is found says what it is, so every word fits it until it resolves.
 */
export interface TagDef {
  about: string;
  of?: 'value';
  open?: boolean;
  hidden?: boolean;
  locked?: boolean;
  menus?: boolean;
  verbs?: Record<string, string>;
}

export interface Definitions {
  kinds: KindDef[];
  templates: TemplateDef[];
  words: WordDef[];
  /**
   * The members: the parts a type names (a Textbox's label, a date's month), gathered from the
   * element types and the value types. A list of their own, since a member may be spelt like a word
   * (a date's `month`, a Step's `duration`): the place it stands in says it is a member.
   */
  members?: WordDef[];
  /** What a line is. */
  start: string;
  /**
   * Joiner classes: a joiner (`and`, `or`) is read with the class of the word after it, so that
   * like joins like. Each class lists what it joins; no word may begin two classes.
   */
  joinClasses: Record<string, string[]>;
  joiners: string[];
  /** Kinds whose words are passed over when a joiner looks at the word after it (adverbs). */
  joinSkips: string[];
  /** Marks a joiner looks past in the same way: an opening parenthesis, so that a group joins like its first word. */
  joinPast?: string[];
  /**
   * What a hint may put into a refused line. `kinds`: the kinds whose words carry the grammar and
   * no meaning of their own (an article, the linking word, a mode word); a hint never adds a
   * relation, a verb or a name. `never`: fixed words that would change what the line says (`not`).
   */
  hints?: { kinds: string[]; never?: string[] };
  /**
   * Which slot is narrower than which (`Things` is within `Anys`): what a word, and a variant of a
   * word, may narrow a `{Slot}` to. A variant may only move down this tree, never up or sideways.
   */
  within: Record<string, string | string[]>;
  /** What each fixed word and mark does, in words: for lookup only, the templates hold the rules. */
  marks?: [string, string][];
  /** The tag library: every tag a word may carry, by name. */
  tags?: Record<string, TagDef>;
  /**
   * The roots: the element type every thing is a kind of, and the value type every value is a kind
   * of. A written value with no type named is one of the root value type, and carries its tags.
   */
  roots: { thing: string; value: string };
}

// ---------- patterns ----------

export type Part =
  | { type: 'slot'; name: string; label?: string; optional: boolean }
  | { type: 'word'; text: string; optional: boolean }
  | { type: 'role'; name: string; join?: string; optional: boolean }
  | { type: 'choice'; name: string; shape: string; label?: string; optional: boolean }
  | { type: 'join'; word: string; cls: string; comma: 'no' | 'yes' | 'either'; optional: boolean };

export interface Form {
  tag?: string;
  parts: Part[];
}

const PART = new RegExp(
  [
    "^(?:'(?<word>[^']*)'",
    '<(?<role>[a-z]+)>(?:~(?<rjoin>[A-Z]\\w*))?',
    '\\{(?<choice>[A-Za-z0-9]+)(?:/(?<shape>[a-z0-9]+))?(?::(?<clabel>[a-z]+))?\\}',
    '(?<comma>,\\??)?(?<joiner>[a-z&]+)~(?<cls>[A-Z]\\w*)',
    '(?<slot>[A-Za-z][\\w.]*)(?::(?<label>[a-z]+))?)(?<opt>\\?)?$',
  ].join('|'),
);

export function parsePattern(pattern: string): Form[] {
  const forms: Form[] = [];
  for (const alt of pattern.split(' | ')) {
    const form: Form = { parts: [] };
    // Split on spaces, keeping a quoted run of words whole.
    const tokens = alt.match(/'[^']*'\??|\S+/g) ?? [];
    for (const [i, tok] of tokens.entries()) {
      const tag = /^\[([\w-]+)\]$/.exec(tok);
      if (tag && i === 0) {
        form.tag = tag[1];
        continue;
      }
      const g = PART.exec(tok)?.groups;
      if (!g) throw new Error(`cannot read "${tok}" in the pattern "${pattern}"`);
      const optional = !!g.opt;
      if (g.word !== undefined) form.parts.push({ type: 'word', text: g.word, optional });
      else if (g.role) form.parts.push({ type: 'role', name: g.role, join: g.rjoin, optional });
      else if (g.choice)
        form.parts.push({ type: 'choice', name: g.choice, shape: g.shape ?? '', label: g.clabel, optional });
      else if (g.joiner)
        form.parts.push({
          type: 'join',
          word: g.joiner,
          cls: g.cls,
          comma: g.comma === ',' ? 'yes' : g.comma === ',?' ? 'either' : 'no',
          optional,
        });
      else form.parts.push({ type: 'slot', name: g.slot, label: g.label, optional });
    }
    if (!form.parts.length) throw new Error(`the pattern "${pattern}" has an empty form`);
    forms.push(form);
  }
  return forms;
}

// ---------- forms made from a key ----------

const VOWEL = /[aeiouy]/;

/** Applies `f` to the first written word of a phrase (`start with` → `starts with`). */
const onFirst = (phrase: string, f: (w: string) => string): string => {
  const [head, ...rest] = phrase.split(' ');
  return [f(head), ...rest].join(' ');
};

/** The stem of a key: the key, or the key with the `s` off its first word (`contains` → `contain`). */
export function stemOf(key: string, stem: KindDef['stem']): string {
  if (stem !== 'unS') return key;
  return onFirst(key, (w) => (/[^s]s$/.test(w) ? w.slice(0, -1) : w));
}

/** The form a role is made of when the word does not give it. Undefined: nothing can be made. */
export function makeForm(key: string, make: RoleDef['make'], stem?: KindDef['stem']): string | undefined {
  if (!make) return undefined;
  if (make === 'key') return key;
  const base = stemOf(key, stem);
  if (make === 'stem') return base;
  if (make === 'plural') {
    const words = key.split(' ');
    const last = words[words.length - 1];
    return [...words.slice(0, -1), formByRule(last, 'plural')].join(' ');
  }
  if (!VOWEL.test(base)) return undefined;
  return onFirst(base, (w) => formByRule(w, make));
}

/** Every written form of a word: role, text, and the tags of an alias. */
export function formsOf(
  word: Pick<WordDef, 'key' | 'forms' | 'aliases'>,
  kind: Pick<KindDef, 'roles' | 'stem'>,
): { role: string; text: string; tags?: string[]; made: boolean; alias?: boolean }[] {
  const out: { role: string; text: string; tags?: string[]; made: boolean; alias?: boolean }[] = [];
  for (const role of kind.roles) {
    const given = word.forms?.[role.id];
    const text = given ?? (role.optional ? undefined : makeForm(word.key, role.make, kind.stem));
    if (text === undefined) continue;
    out.push({ role: role.id, text, made: given === undefined && role.make !== 'key' });
  }
  for (const a of word.aliases ?? [])
    out.push({ role: a.role, text: a.text, tags: a.tags, made: false, alias: true });
  return out;
}
