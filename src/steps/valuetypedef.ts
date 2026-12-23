// A value type a project or a profile defines (`define('value type', 'order-id', { writings, … })`), as
// the lexicon takes one: every part read by its kind, as the value type parts table says, and the parts
// that are code imported when a run first needs them. One that is wrong is left out alone, with why.
import {
  defineValueType,
  memberDef,
  type Members,
  removeValueType,
  shippedValueType,
  VALUE_CODE_PARTS,
  VALUE_PARTS,
  type ValueTypeDef,
  valueTypeDef,
  valueTypeProfiles,
  withProfiles,
  wrongExamples,
  wrongMembers,
} from '../lexicon/index.ts';
import { type Definitions, engineFor, DEFINITIONS } from '../backbone/index.ts';
import { holdsCode, PbError } from '../registry/index.ts';
import { codeUnread, liveCode, waitsForCode } from './definitioncode.ts';
import {
  type DefinitionLayer,
  type HeldDefinition,
  type RefusedDefinition,
  ROOT_PROFILE,
} from './profilefiles.ts';

const WHAT_PART: Record<string, string> = {
  text: 'a text',
  number: 'a number, 0 or more',
  list: 'a list of texts',
  csv: 'a list of texts',
  'map-number': '{ word: size }, each size above 0',
  'map-text': '{ word: text }',
};
const every = (v: unknown, of: (x: unknown) => boolean): boolean =>
  !!v && typeof v === 'object' && !Array.isArray(v) && Object.values(v).every(of);

/** Whether a value is what a part of the table holds. */
function holds(kind: (typeof VALUE_PARTS)[number]['kind'], v: unknown): boolean {
  if (kind === 'text') return typeof v === 'string';
  if (kind === 'number') return typeof v === 'number' && Number.isFinite(v) && v >= 0;
  if (kind === 'list' || kind === 'csv')
    return Array.isArray(v) && v.every((x) => typeof x === 'string' || x instanceof RegExp);
  if (kind === 'map-number') return every(v, (x) => typeof x === 'number' && x > 0);
  if (kind === 'map-text') return every(v, (x) => typeof x === 'string');
  return true;
}

/** What is wrong with a value type's definition, beside its parts; nothing when it is right. */
export function valueTypeProblem(key: string, parts: Record<string, unknown> | 'off'): string | undefined {
  if (!/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(key))
    return `"${key}" is no name of a value type: lowercase, words joined by dashes (an element type starts with a capital)`;
  if (parts === 'off') return undefined;
  for (const p of VALUE_PARTS) {
    const [top, sub] = p.key.split('.');
    const given = parts[top];
    const v = sub === undefined ? given : (given as Record<string, unknown> | undefined)?.[sub];
    // What PlayBlocks ships may say a part by code (a duration's `near`).
    if (v === undefined || holdsCode(v)) continue;
    if (p.kind === 'map-member') {
      const wrong = wrongMembers(v, 'value');
      if (wrong) return wrong;
    } else if (!holds(p.kind, v)) return `"${p.key}" (${p.label}) is ${WHAT_PART[p.kind]}`;
  }
  for (const { key: part, label } of VALUE_CODE_PARTS)
    if (parts[part] !== undefined && !holdsCode(parts[part]))
      return `"${part}" (${label}) is code, a function`;
  const { near, plural, currency, writings, of, above } = parts as Partial<ValueTypeDef> & {
    above?: unknown;
  };
  const nears = VALUE_PARTS.flatMap((p) => (p.key.startsWith('near.') ? [p.key.slice(5)] : []));
  if (near !== undefined && Object.keys(near).some((x) => !nears.includes(x)))
    return `"near" is { ${nears.join(', ')} } (what "about" allows: a fraction of the value, and at least by)`;
  if (plural !== undefined && !/^[a-z][\w-]*$/.test(plural))
    return '"plural" is one word in lowercase (case-ids), as its name is';
  if (currency !== undefined && !/^[A-Z]{3}$/.test(currency))
    return '"currency" is a three-letter currency code (USD, CAD …): the currency a sign stands for';
  const { unit, units } = parts as Partial<ValueTypeDef>;
  if (unit !== undefined && units && !Object.hasOwn(units, unit))
    return `"unit" is one of its units (${Object.keys(units).join(', ')}), not "${unit}"`;
  return writings?.length || of || above !== undefined
    ? undefined
    : 'it says neither how it is written (writings) nor what it is a variant of (of)';
}

/** A definition as the lexicon takes a value type. */
function defOf(h: HeldDefinition): ValueTypeDef {
  const { example: _e, ...parts } = h.parts!;
  const code = VALUE_CODE_PARTS.filter(({ key }) => holdsCode(parts[key])).map(({ key }) => [
    key,
    liveCode(h, key),
  ]);
  const { members, reads } = parts as { members?: Members; reads?: Record<string, string> };
  const made = Object.keys(reads ?? {});
  // One that starts from a type PlayBlocks ships keeps what is no part of a definition too.
  let from = h;
  while (from.base) from = from.base;
  const ours = from.own.parts.above === undefined ? {} : shippedValueType(h.key);
  return {
    ...ours,
    // With no generator of its own, a type makes one up from what it reads.
    ...(made.length ? { generate: () => made[Math.floor(Math.random() * made.length)]! } : {}),
    ...(parts as Omit<ValueTypeDef, 'name'>),
    ...(members
      ? { members: Object.fromEntries(Object.entries(members).map(([k, m]) => [k, memberDef(m, 'value')])) }
      : {}),
    ...Object.fromEntries(code),
    name: h.key,
    from: h.own.path,
  };
}

/** The word a text spells already, of PlayBlocks' or of the layers of a chain: a value type is spelt like none of them. */
function spelledBy(
  layers: readonly DefinitionLayer[],
  text: string,
): { kind: string; key: string } | undefined {
  const ours = engineFor(DEFINITIONS).compiled.forms.find((f) => f.text === text);
  if (ours && ours.kind !== 'valuetype' && ours.kind !== 'member') return ours;
  const held = layers.flatMap((l) => l.held.filter((h) => h.parts));
  const kinds = new Set([
    ...DEFINITIONS.kinds.map((k) => k.id),
    ...held.flatMap((h) => (h.kind === 'word kind' ? [h.key] : [])),
  ]);
  return held.find((h) => {
    if (!kinds.has(h.kind) || h.kind === 'valuetype' || h.kind === 'type') return false;
    const { forms, aliases } = h.parts as { forms?: Record<string, string>; aliases?: { text: string }[] };
    const said = [h.key, ...Object.values(forms ?? {}), ...(aliases ?? []).map((a) => a.text)];
    return said.some((s) => s.toLowerCase() === text);
  });
}

/** What each profile gave the lexicon last: what its value types say, and their names. */
const given = new Map<string, { cwd: string; says: string; names: string[]; refused: RefusedDefinition[] }>();

/**
 * Give the lexicon the value types of each layer of a chain, each for its profile (the project's own
 * everywhere), and the ones that are refused, with why. A layer read again replaces what it gave before.
 */
export function loadValueTypes(cwd: string, layers: readonly DefinitionLayer[]): RefusedDefinition[] {
  const scope = (profile: string) => (profile === ROOT_PROFILE ? {} : { profile });
  const there = (profile: string, n: string) =>
    profile === ROOT_PROFILE ? !!valueTypeDef(n, [])?.from : valueTypeProfiles(n).includes(profile);
  const drop = (profile: string) => {
    for (const n of given.get(profile)?.names ?? []) removeValueType(n, scope(profile));
    given.delete(profile);
  };
  for (const [profile, had] of given) if (had.cwd !== cwd) drop(profile);
  const out: RefusedDefinition[] = [];
  for (const [i, { profile, held }] of layers.entries()) {
    const own = held.filter((h) => h.kind === 'valuetype' && h.parts);
    // Code runs only once it is imported: what it says then counts.
    const says = JSON.stringify(
      own.map((h) => [h.key, h.own.path, h.parts, codeUnread(h)]),
      (_k, v) => (typeof v === 'function' ? String(v) : v),
    );
    const had = given.get(profile);
    if (had?.says !== says || !had.names.every((n) => there(profile, n))) {
      drop(profile);
      const now = { cwd, says, names: [] as string[], refused: [] as RefusedDefinition[] };
      given.set(profile, now);
      const upTo = layers.slice(0, i + 1);
      const chain = upTo.map((l) => l.profile).filter((n) => n !== ROOT_PROFILE);
      const library = {
        ...DEFINITIONS.tags,
        ...Object.fromEntries(
          upTo.flatMap((l) => l.held.flatMap((h) => (h.kind === 'tag' && h.parts ? [[h.key, h.parts]] : []))),
        ),
      } as NonNullable<Definitions['tags']>;
      const refuse = (
        h: HeldDefinition,
        why: string,
        more: ConstructorParameters<typeof PbError>[2] = {},
      ) => {
        now.refused.push({ own: h.own, error: new PbError('E_CONFIG', `${h.own.file}: ${why}`, more) });
        if (!now.names.includes(h.key)) return;
        now.names.splice(now.names.indexOf(h.key), 1);
        removeValueType(h.key, scope(profile));
      };
      for (const h of own) {
        const spelt = [h.key, h.parts!.plural].flatMap((s) =>
          typeof s === 'string' ? [s.toLowerCase()] : [],
        );
        const taken = spelt.map((s) => spelledBy(upTo, s)).find((w) => w);
        const odd = ((h.parts!.tags ?? []) as string[]).find((t) => !library[t]);
        if (taken)
          refuse(
            h,
            `the value type "${h.key}" is spelt like the ${taken.kind} "${taken.key}": one name, one meaning`,
            {
              possibleCause: 'this may be because the name is taken by the grammar; another name is free',
            },
          );
        else if (odd)
          refuse(h, `the value type "${h.key}" carries the tag "${odd}", which is not in the tag library`, {
            candidates: Object.entries(library).flatMap(([k, x]) => (x.hidden || x.locked ? [] : [k])),
            possibleCause:
              'this may be because the tag is spelt another way, or because no profile in force adds it (a profile defines a tag of its own)',
          });
        else
          try {
            defineValueType(defOf(h), scope(profile));
            now.names.push(h.key);
          } catch (e) {
            refuse(h, (e as Error).message);
          }
      }
      // Its examples hold, once every type of the layer is there (a variant may stand before its parent).
      for (const h of own.filter((x) => now.names.includes(x.key))) {
        if (codeOnTheWay(h.key, chain)) continue;
        const wrong = withProfiles(chain, () => wrongExamples(h.key));
        if (wrong.length)
          refuse(h, `the value type "${h.key}" does not do what its examples say: ${wrong[0]}`, {
            candidates: wrong.slice(1),
            possibleCause:
              'this may be because an example is not a value of the type, or because a writing is too narrow or too wide',
          });
      }
    }
    out.push(...given.get(profile)!.refused);
  }
  return out;
}

/** Whether reading a type rests on code this process has not imported: what its examples give is then not known. */
function codeOnTheWay(name: string, chain: string[]): boolean {
  const seen = new Set<string>();
  for (let n: string | undefined = name; n && !seen.has(n); n = valueTypeDef(n, chain)?.of) {
    seen.add(n);
    const d = valueTypeDef(n, chain);
    if (d && Object.values(d).some(waitsForCode)) return true;
  }
  return false;
}
