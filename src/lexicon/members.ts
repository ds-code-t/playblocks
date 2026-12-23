// What a member is made of: a part the whole names, read with a possessive (`the "Email" Textbox's
// label`, `"{{due}}" date's month`). The one description of it, for the members of a thing (an
// element type's `members`) and of a value (a value type's) alike, so both are defined, checked and
// drawn by the same parts.
import { PbError } from '../registry/index.ts';
import { formByRule } from './forms.ts';

export interface MemberDef {
  /** The kind of value it is: a value type (`data`, any value at all, when unsaid). */
  kind?: string;
  /** One line on it. */
  about?: string;
  /** A step that reads it. */
  example?: string;
  /** What several are called, by the usual rule when unsaid (`labels`). */
  plural?: string;
  /** It is a list by itself (a Dropdown's options). */
  several?: true;
  /**
   * How it is read off a thing: a query, for the text of what it finds inside the thing;
   * `attribute:<name>` for an attribute of its markup; `builtin:<name>` for what PlayBlocks reads.
   */
  read?: string;
  /**
   * How it is worked out from a value's plain form, and the named groups of the writing it came as; with none
   * it is the writing's group of its name.
   */
  from?: (plain: unknown, groups: Record<string, string | undefined>) => unknown;
  /** It takes a name in front, which says which one (`the Browser's "token" cookie`). */
  named?: true;
  /** What a step may do to it beside reading it. */
  changes?: readonly ('set' | 'clear')[];
  /** By verb, the form that takes every one of them with no name in front (`clear the Browser's cookies`). */
  whole?: Record<string, 'one' | 'many'>;
  /** What may be why a check of it fails, for the failure to say. */
  cause?: string;
  /** The type it is of when a line names none (`the title` is the Page's). */
  alone?: string;
}

/** What a type's or a value type's `members` part holds: each member, or how it is read (its kind, of a value) alone. */
export type Members = Record<string, MemberDef | string>;

interface MemberPart {
  key: 'read' | 'kind' | 'plural' | 'about' | 'several' | 'named' | 'example' | 'cause';
  /** Its words on the member's block. */
  label: string;
  /** What it says, in full. */
  about: string;
  /** Said of a thing's member only: a value's is a group of its writing. */
  of?: 'thing';
  /** Kept as a file says it, with no field on the block. */
  kept?: true;
}

/** The parts of a member a file may hold, in the order they are drawn; the rest only code can say. */
export const MEMBER_PARTS: readonly MemberPart[] = [
  {
    key: 'read',
    label: 'is read by',
    about:
      'a query, for the text of what it finds inside the thing (css=.status), or attribute:<name> for an attribute of its markup',
    of: 'thing',
  },
  { key: 'kind', label: 'of the kind', about: 'the value type it is: any value at all when unsaid' },
  { key: 'plural', label: 'several are', about: 'what several are called, by the usual rule when unsaid' },
  { key: 'about', label: 'which is', about: 'one line on what it is' },
  { key: 'several', label: 'a list by itself', about: 'true for a list by itself (options)', kept: true },
  {
    key: 'named',
    label: 'by name',
    about: 'true when a name in front says which one',
    of: 'thing',
    kept: true,
  },
  { key: 'example', label: 'for example', about: 'a step that reads it', kept: true },
  { key: 'cause', label: 'fails when', about: 'what may be why a check of it fails', kept: true },
];

/** A member as it is defined, whichever way it was written: a text alone is how a thing's is read, and what kind a value's is. */
export const memberDef = (m: MemberDef | string, of: 'thing' | 'value'): MemberDef =>
  typeof m === 'string' ? (of === 'thing' ? { read: m } : { kind: m }) : m;

/** The written forms of a member's name: one, and several. */
export function memberForms(name: string, m: MemberDef): { one: string; many: string } {
  return { one: name, many: m.several ? name : (m.plural ?? formByRule(name, 'plural')) };
}

/**
 * What is wrong with the members a file gives a type, or undefined: a name is lowercase words joined
 * by dashes, a thing's member says how it is read, and each part is one a member has.
 */
export function wrongMembers(members: unknown, of: 'thing' | 'value'): string | undefined {
  if (!members || typeof members !== 'object' || Array.isArray(members))
    return 'its members are a map: { status: "css=.status" }';
  for (const [name, m] of Object.entries(members as Members)) {
    if (!/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(name))
      return `the member "${name}" is not lowercase, words joined by dashes`;
    if (typeof m !== 'string' && (!m || typeof m !== 'object')) return `the member "${name}" says nothing`;
    const def = memberDef(m, of);
    const parts = MEMBER_PARTS.filter((p) => !p.of || p.of === of).map((p): string => p.key);
    const stray = Object.keys(def).find((k) => !parts.includes(k));
    if (stray)
      return `the member "${name}" has "${stray}", which is no part of a member (${parts.join(', ')})`;
    if (of === 'thing' && !def.read) return `the member "${name}" does not say how it is read (read)`;
    if (of === 'thing' && def.read === 'attribute:')
      return `the member "${name}" is read by an attribute and names none (attribute:data-status)`;
  }
  return undefined;
}

/** How a member is written as what a value is read as: `.label`, and with a name in front `.attribute:href`. */
export const memberRead = (name: string, of?: string): string =>
  `.${name}${of === undefined ? '' : `:${of}`}`;

/** The member something is read as, with the name in front of it; undefined for a value type. */
export function readsMember(vtype: string | undefined): { member: string; name?: string } | undefined {
  const m = /^\.([a-z0-9-]+)(?::([\s\S]*))?$/.exec(vtype ?? '');
  return m ? { member: m[1], ...(m[2] === undefined ? {} : { name: m[2] }) } : undefined;
}

/** What is read, as a line says it: `label`, `"href" attribute`, `number`. */
export function saidRead(vtype: string): string {
  const m = readsMember(vtype);
  if (!m) return vtype;
  return m.name === undefined ? m.member : `${JSON.stringify(m.name)} ${m.member}`;
}

/** The refusal of a member that what it is read off does not have. */
export function noMember(member: string, of: string, has: string[]): PbError {
  return new PbError('E_INPUT', `${of} has no member ${member}`, {
    possibleCause: has.length
      ? `this may be because its members are ${has.join(', ')}`
      : 'this may be because it is a plain value, which has no parts',
  });
}
