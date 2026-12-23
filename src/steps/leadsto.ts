// Where a definition leads: each query it holds, asked as a page would be asked it with no page there,
// and each name it says. What does not read, what comes back to itself and a role spelt nearly like one
// there is are wrong wherever the definition is used. A selector or a type that no definition gives is
// asked about: a test's own code may give the one, and the other is looked for as an element of that
// name. A step meets any of these only once it uses the definition, so `check` and the writer of a
// definition ask here.
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { type Engine, unknownNames } from '../backbone/index.ts';
import {
  type Description,
  getCategory,
  stateRow,
  stateShows,
  TYPE_PARTS,
  type Variants,
  variantList,
} from '../element-types/index.ts';
import { isOf, lineOf, type MemberDef, memberDef, valueTypeDef } from '../lexicon/index.ts';
import { editDistance } from '../registry/index.ts';
import { looksLikeQuery, namedSelectors, type Node, operandKind, parseQuery } from '../select/index.ts';
import {
  isDropped,
  noElementIn,
  rolesLike,
  selectorOf,
  Snapshot,
  snapshotBackend,
} from '../snapshot/index.ts';
import { describeText } from './bind.ts';
import { waitsForCode } from './definitioncode.ts';
import { readsOf } from './seen.ts';

/** What is said of where a definition leads. `asks`: nothing need be wrong, and the check asks. */
interface Leads {
  problem: string;
  asks?: true;
}
/** Where a definition stands: its project, the chain of its profile, and the grammar there. */
interface Place {
  cwd: string;
  chain: readonly string[];
  engine: Engine;
}
type Parts = Record<string, unknown>;

/** A query of a definition: what it is there, and its text. `state`: a CSS selector may stand there. */
interface Held {
  what: string;
  query: string;
  state?: true;
}

const isText = (v: unknown): v is string => typeof v === 'string' && !!v.trim();
const entriesOf = (v: unknown): [string, unknown][] =>
  v && typeof v === 'object' ? Object.entries(v as object) : [];

/** The queries of an element type, and of its variants at every depth: each part the table says is one. */
function typeQueries(d: Parts, of = ''): Held[] {
  const own = TYPE_PARTS.flatMap((p): Held[] => {
    const v = d[p.key];
    const said = `\`${p.key}\`${of}`;
    if (p.kind === 'query') return isText(v) ? [{ what: said, query: v }] : [];
    if (p.id === 'css' || p.id === 'round') return isText(v) ? [{ what: said, query: `css=${v}` }] : [];
    if (p.id === 'state')
      return entriesOf(v).flatMap(([k, way]) =>
        isText(way) ? [{ what: `state \`${k}\`${of}`, query: way, state: true as const }] : [],
      );
    if (p.id === 'member')
      return entriesOf(v).flatMap(([k, m]) => {
        const read = m && memberDef(m as MemberDef | string, 'thing').read;
        return isText(read) && !/^(?:builtin|attribute):/.test(read)
          ? [{ what: `member \`${k}\`${of}`, query: read }]
          : [];
      });
    return [];
  });
  return [...own, ...variantsIn(d).flatMap(({ name, parts }) => typeQueries(parts, `${of} in ${name}`))];
}

const variantsIn = (d: Parts): { name: string; parts: Parts }[] =>
  variantList(d.variants as Variants | undefined).map((v, i) => ({
    name: `the variant ${v?.name ? `"${v.name}"` : i + 1}`,
    parts: (v ?? {}) as Parts,
  }));

/** The roles an element type and its variants are found by. */
const typeRoles = (d: Parts): string[] => [
  ...(Array.isArray(d.roles) ? d.roles.filter(isText) : []),
  ...variantsIn(d).flatMap(({ parts }) => typeRoles(parts)),
];

/** The queries a definition of a kind holds. */
function queriesOf(kind: string, parts: Parts): Held[] {
  const one = (what: string, v: unknown, state?: true): Held[] =>
    isText(v) ? [{ what, query: v, ...(state ? { state } : {}) }] : [];
  switch (kind) {
    case 'type':
      return typeQueries(parts);
    case 'named selector':
      return one('`query`', parts.query);
    case 'tree correction':
      return one('`find`', parts.find);
    case 'state':
      return [parts.meaning].flat().flatMap((m) => one('`shows`', (m as Parts | undefined)?.shows, true));
    case 'attention rule':
      return one('`thing`', (parts.page as Parts | undefined)?.thing);
  }
  return [];
}

/** The operands of a query, in their order. */
const operandsOf = (n: Node): string[] => {
  switch (n.op) {
    case 'operand':
      return [n.src.trim()];
    case 'not':
      return operandsOf(n.arg);
    case 'within':
      return [...operandsOf(n.scope), ...operandsOf(n.inner)];
    default:
      return n.args.flatMap(operandsOf);
  }
};
const selectorIn = (operand: string): string | undefined => /^@([\w.-]+)$/.exec(operand)?.[1];

/** A thing in words and every thing it is placed by. */
const thingsIn = (d: Description): Description[] => [d, ...d.context.flatMap((c) => thingsIn(c.target))];

/** What a query is made of, with each thing in words read; what does not read is left out. */
function madeOf(query: string, { engine }: Place): { selectors: string[]; things: Description[] } {
  let operands: string[] = [];
  try {
    operands = operandsOf(parseQuery(query));
  } catch {}
  const things = operands.flatMap((o) => {
    if (operandKind(o).kind !== 'desc') return [];
    try {
      return thingsIn(describeText(o, engine));
    } catch {
      return [];
    }
  });
  return {
    selectors: [...operands.map(selectorIn), ...things.map((d) => d.selector)].filter((s) => s !== undefined),
    things,
  };
}

/** One step of the way a query leads: a name in it, and the query behind that name. */
interface Step {
  name: string;
  query?: string;
}
function stepsFrom(query: string, at: Place): Step[] {
  const { selectors, things } = madeOf(query, at);
  const named = namedSelectors();
  return [
    ...selectors.map((s) => ({ name: `@${s}`, query: named[s] })),
    ...things.flatMap((d): Step[] => [
      ...(d.category ? [{ name: d.category, query: getCategory(d.category)?.query }] : []),
      ...d.states.map((s) => {
        const state = s.replace(/^not /, '');
        const way = stateShows(state, d.category)?.value;
        return { name: `\`${state}\``, query: way && looksLikeQuery(way) ? way : undefined };
      }),
    ]),
  ];
}

/** The first operand of a query that is told by a picture, in it or behind a name it says; undefined where none is. */
function pictureIn(query: string, at: Place, seen = new Set<string>()): string | undefined {
  let own: string | undefined;
  try {
    own = operandsOf(parseQuery(query)).find((o) => ['image', 'paint'].includes(operandKind(o).kind));
  } catch {}
  if (own) return own;
  for (const { name, query: next } of stepsFrom(query, at)) {
    if (seen.has(name) || !next) continue;
    seen.add(name);
    const behind = pictureIn(next, at, seen);
    if (behind) return behind;
  }
  return undefined;
}

/** The way from a query back to the name it is of, name by name; undefined where it ends. */
function wayBack(self: string, query: string, at: Place): string[] | undefined {
  const seen = new Set<string>();
  const from = (q: string, path: string[]): string[] | undefined => {
    for (const { name, query: next } of stepsFrom(q, at)) {
      if (name === self) return [...path, name];
      if (seen.has(name) || !next) continue;
      seen.add(name);
      const back = from(next, [...path, name]);
      if (back) return back;
    }
    return undefined;
  };
  return from(query, [self]);
}

export const orLike = (near: string[]): string =>
  near.length ? ` (is it ${near.map((n) => `"${n}"`).join(' or ')}?)` : '';
/** The names a name may be a slip for, the nearest first. */
export const nearest = (name: string, all: readonly string[]): string[] =>
  all
    .map((n) => ({ n, off: editDistance(n.toLowerCase(), name.toLowerCase(), 2) }))
    .filter((x) => x.off <= 2)
    .sort((a, b) => a.off - b.off)
    .slice(0, 3)
    .map((x) => x.n);

/** What is said of a role a definition names, after what it does with it. */
function roleLeads(does: string, role: string): Leads[] {
  const like = rolesLike(role);
  if (!like) return [];
  return like.length
    ? [{ problem: `${does} the role "${role}", and there is none${orLike(like)}` }]
    : [{ problem: `${does} the role "${role}", which is none unless a page says so`, asks: true }];
}

/** A page with nothing on it: what is asked of it says whether it can be asked at all. */
const nothingThere = (cwd: string) =>
  snapshotBackend(
    new Snapshot({ v: 1, kind: 'browser', viewport: { width: 1, height: 1 }, html: '<body></body>' }),
    { mode: 'full', cwd, screenshot: { width: 1, height: 1, data: new Uint8Array(4) } },
  );

/** What is asked of the names of types in a line that no definition gives. */
export const namesNoType = (line: string, engine: Engine): Leads[] =>
  unknownNames(engine, line).map(({ name, near }) => ({
    problem: `names the type "${name}", which nothing defines${orLike(near.map((n) => n.word))}: it is looked for as an element of that name`,
    asks: true,
  }));

/** What is said of one operand of a query. */
function operandLeads(operand: string, at: Place): Leads[] {
  const selector = selectorIn(operand);
  if (selector !== undefined) return selectorLeads(selector);
  const picture = /^image=(.+?)(?:@[\d.]+)?$/i.exec(operand)?.[1];
  if (picture && !existsSync(resolve(at.cwd, picture)))
    return [{ problem: `names the picture "${picture}", and there is no such file yet`, asks: true }];
  try {
    if (operandKind(operand).kind !== 'desc') nothingThere(at.cwd).operand(operand, []);
    else {
      // Asked in a line, where a name of another spelling has to read too.
      const names = namesNoType(`ensure ${operand} is visible`, at.engine);
      const inside = thingsIn(describeText(operand, at.engine)).flatMap((d) =>
        d.selector ? selectorLeads(d.selector) : [],
      );
      return [...names, ...inside];
    }
  } catch (e) {
    return [{ problem: `does not read: ${(e as Error).message}` }];
  }
  const role = /^role=([\w-]+)/.exec(operand)?.[1];
  return role ? roleLeads('asks for', role) : [];
}

/** What is asked of a CSS selector that names what no page's element is called; how a state shows says that it means one by its `css=`. */
function noSuchElement(operand: string): Leads[] {
  const css = /^css=([\s\S]*)$/i.exec(operand)?.[1];
  const name = css === undefined ? undefined : noElementIn(css);
  return name === undefined
    ? []
    : [
        {
          problem: `asks for the element <${name}>, which is none of HTML's: only a page that makes one of its own has it`,
          asks: true,
        },
      ];
}

function selectorLeads(name: string): Leads[] {
  const all = Object.keys(namedSelectors());
  if (all.includes(name)) return [];
  const like = orLike(nearest(name, all).map((n) => `@${n}`));
  return [
    {
      problem: `names the selector "@${name}", and no definition gives one${like}: only a test's own code may (selector)`,
      asks: true,
    },
  ];
}

function queryLeads({ query, state }: Held, at: Place): Leads[] {
  if (state && query.startsWith('builtin:')) {
    const name = query.slice('builtin:'.length);
    return stateRow(name) || name === 'pickable'
      ? []
      : [{ problem: `names the state "${name}", and PlayBlocks has none of that name` }];
  }
  try {
    const css = state ? selectorOf(query, (text) => describeText(text, at.engine)) : undefined;
    if (css !== undefined) return operandLeads(`css=${css}`, at);
    const picture = state && pictureIn(query, at);
    if (picture)
      return [
        {
          problem: `asks for a picture (${picture}), and a state is asked of every look at the page, where a picture is taken only for a thing: a type or a named selector may be found by one`,
        },
      ];
    return operandsOf(parseQuery(query)).flatMap((o) => {
      const said = operandLeads(o, at);
      return said.length || state ? said : noSuchElement(o);
    });
  } catch (e) {
    return [{ problem: `does not read: ${(e as Error).message}` }];
  }
}

/** That there is no value type of a name, and the ones it is like. */
const noValueType = (name: string, engine: Engine): string => {
  const known = engine.defs.words.filter((w) => w.kind === 'valuetype').map((w) => w.key);
  return `and there is no value type of that name${orLike(nearest(name, known))}`;
};

/** What is said of the members of an element type and of its variants: the kind each is of, and what PlayBlocks reads for it. */
function memberLeads(d: Parts, at: Place, of = ''): Leads[] {
  const own = entriesOf(d.members).flatMap(([name, m]): Leads[] => {
    const { kind, read } = memberDef(m as MemberDef | string, 'thing');
    const said = `its member \`${name}\`${of}`;
    const reads = /^builtin:(.*)$/.exec(read ?? '')?.[1];
    return [
      ...unkept(said, read),
      ...(kind && !valueTypeDef(kind, [...at.chain])
        ? [{ problem: `${said} is of the kind "${kind}", ${noValueType(kind, at.engine)}` }]
        : []),
      ...(reads !== undefined && !readsOf(name).includes(reads)
        ? [
            {
              problem: `${said} is read by "${read}", which PlayBlocks does not know${orLike(nearest(reads, readsOf(name)).map((n) => `builtin:${n}`))}`,
            },
          ]
        : []),
    ];
  });
  const gives = (['value', 'text'] as const).flatMap((part) => unkept(`its ${part}${of}`, d[part]));
  const inner = variantsIn(d).flatMap(({ name, parts }) => memberLeads(parts, at, `${of} in ${name}`));
  return [...own, ...gives, ...inner];
}

/** An attribute that is on no element of a page as a step has it: what it reads is nothing, whatever the page says. */
function unkept(said: string, read: unknown): Leads[] {
  const name = isText(read) ? /^attribute:(.*)$/.exec(read)?.[1] : undefined;
  if (name === undefined || !isDropped(name)) return [];
  return [
    { problem: `${said} is read by "${read}", which is for the page's scripts alone: no step sees it` },
  ];
}

/** What is asked of the types and variants a word's meaning is kept to: a line says the word of nothing else. */
function meaningLeads(parts: Parts, { chain, engine }: Place): Leads[] {
  const types = engine.defs.words.filter((w) => ['type', 'valuetype'].includes(w.kind)).map((w) => w.key);
  return [parts.meaning].flat().flatMap((m): Leads[] => {
    const { type, variant } = (m ?? {}) as Parts;
    const kept = 'its meaning is kept to';
    if (isText(type) && !getCategory(type) && !valueTypeDef(type, [...chain]))
      return [
        {
          problem: `${kept} the type "${type}", which nothing defines${orLike(nearest(type, types))}`,
          asks: true,
        },
      ];
    if (!isText(variant)) return [];
    const all = allVariants(isText(type) ? getCategory(type)?.variants : undefined);
    if (!isText(type) || all.some((n) => n.toLowerCase() === variant.toLowerCase())) return [];
    return [
      {
        problem: `${kept} the variant "${variant}" of ${type}, and there is none${orLike(nearest(variant, all))}`,
        asks: true,
      },
    ];
  });
}

const allVariants = (v: Variants | undefined): string[] =>
  variantList(v).flatMap((x) => [...(x.name ? [x.name] : []), ...allVariants(x.variants)]);

/** What is said of the names a value type rests on: the type it is a variant of, and the kinds of its members. */
function valueLeads(key: string, parts: Parts, { chain, engine }: Place): Leads[] {
  const of = [...chain];
  const none = (name: string) => noValueType(name, engine);
  const out: Leads[] = [];
  const line = lineOf(key, of);
  if (isText(parts.of)) {
    const last = line.at(-1);
    if (!valueTypeDef(parts.of, of))
      out.push({ problem: `it is a variant of "${parts.of}", ${none(parts.of)}` });
    else if (last?.of && line.some((d) => d.name === last.of))
      out.push({
        problem: `it is a variant of itself: ${[...line.map((d) => d.name), last.of].join(' of ')}`,
      });
  }
  // What code reads, code may give a member of.
  const written = line.some((d) => d.read)
    ? undefined
    : new Set(
        line
          .flatMap((d) => d.writings ?? [])
          .flatMap((w) => [...String(w).matchAll(/\(\?<([\w$]+)>/g)].map((m) => m[1])),
      );
  for (const [name, m] of entriesOf(parts.members)) {
    const { kind } = memberDef(m as MemberDef | string, 'value');
    if (kind && !valueTypeDef(kind, of))
      out.push({ problem: `its member \`${name}\` is of the kind "${kind}", ${none(kind)}` });
    const group = name.replace(/-(.)/g, (_, c: string) => c.toUpperCase());
    if (written && !written.has(group))
      out.push({
        problem: `its member \`${name}\` is in none of its writings: one gives it as a group, (?<${group}>…)`,
      });
  }
  return out;
}

/** Whether a text is a value of a type, as people write it; undefined where only a test can tell (its code is not run here). */
export function isValueOf(key: string, text: string, chain: readonly string[]): boolean | undefined {
  if (lineOf(key, [...chain]).some((d) => Object.values(d).some(waitsForCode))) return undefined;
  try {
    return isOf(text, key);
  } catch {
    return undefined;
  }
}

/** Everything that is said of where a definition leads: `self` is the name a query says it by. */
export function leadsOf(kind: string, key: string, parts: Parts, at: Place): Leads[] {
  if (kind === 'valuetype') return valueLeads(key, parts, at);
  const self = kind === 'named selector' ? `@${key}` : kind === 'state' ? `\`${key}\`` : key;
  const queries = queriesOf(kind, parts);
  const roles = kind === 'type' ? typeRoles(parts) : [];
  return [
    ...queries.flatMap((q) => [
      ...queryLeads(q, at).map((l) => ({ ...l, problem: `its ${q.what} ${l.problem}` })),
      ...[wayBack(self, q.query, at)].flatMap((back) =>
        back ? [{ problem: `its ${q.what} leads back to itself: ${back.join(' -> ')}` }] : [],
      ),
    ]),
    ...roles.flatMap((r) => roleLeads('it is found by', r)),
    ...(kind === 'type' ? memberLeads(parts, at) : []),
    ...meaningLeads(parts, at),
  ];
}
