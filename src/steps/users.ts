// The users of a project, and who the steps act as. A user is a definition (`define('user', 'Alice',
// { values: … })`, a file of a profile) and information only: it opens no browser, and logging in is
// ordinary steps (AGENTS.md principle 16). Who acts is the setting `user`, inherited down the blocks as
// every setting is; a line that names a user (`User "Alice" clicks …`) sets it for the rest of its group,
// and `I` is the person running the test, who is no user. Who acts is read as {{$USER.email}}, any other
// user as {{$USERS.Bob.email}}.
//
// What is known of a user is written in the file, points at other data ('{{users.bob}}'), or is worked out
// by code, whole or value by value, with the caching its own definition says (`cache.oncePerTest(…)`).
// Nothing is worked out until something reads it, and the file is imported only then, in a test alone.
import {
  currentScope,
  type Definition,
  runInScope,
  type Scope,
  useDefinition,
  workedOut,
} from '../data/index.ts';
import { recordEvent } from '../records/index.ts';
import { editDistance, PbError } from '../registry/index.ts';
import { currentSettings, ownSettings, setSettings, SETTINGS_DEFAULTS } from '../settings/index.ts';
import {
  definePartsBuiltIn,
  hasReference,
  keptUnder,
  onlyReference,
  type Parts,
  partsOf,
  references,
  resolve,
} from '../template/index.ts';
import { allActions } from './bind.ts';
import { liveCode } from './definitioncode.ts';
import type { Plan } from './grammar.ts';
import { type HeldDefinition, profileSettings } from './profilefiles.ts';
import { profileDefinitions } from './profiles.ts';

/** Who acts where no user does: the person running the test. */
const SELF = SETTINGS_DEFAULTS.user;

/** The name of the user the steps act as here, or `I`. */
export const userActing = (scope?: Scope): string => currentSettings(scope).user;

const usersInForce = (): HeldDefinition[] => profileDefinitions('user').filter((h) => h.parts);

/** A user by the exact name; one there is not is refused, with the names near it. */
function needUser(name: string): HeldDefinition {
  const all = usersInForce();
  const user = all.find((h) => h.key === name);
  if (user) return user;
  const near = all
    .map(({ key }) => ({ key, d: editDistance(key.toLowerCase(), name.toLowerCase()) }))
    .sort((a, b) => a.d - b.d);
  const meant = near[0] && near[0].d <= 2 ? `; did you mean "${near[0].key}"?` : '';
  throw new PbError('E_INPUT', `there is no user "${name}"${meant}`, {
    possibleCause: all.length
      ? "this may be because a user's name is exact, its letter case too, or because the user is another profile's"
      : "this may be because the project has no users yet (a file of a profile each: export default define('user', 'Alice', { values: { role: 'admin' } }))",
    candidates: near.map((n) => n.key),
  });
}

/**
 * The group a user acts in that a line with a profile of its own names: the one the line is in, or, for a user that
 * only its profile has, the line itself, since nobody after it knows that user.
 */
export function groupOf(name: string, line: Scope, around: Scope): Scope {
  if (name === SELF) return around;
  const known = runInScope(around, () => usersInForce().some(({ key }) => key === name));
  return known ? around : line;
}

/** A line names who acts: the steps of its group act as that user from here on. */
export function actAs(name: string, group: Scope): void {
  if (name !== SELF) needUser(name);
  // What a block says between the line and its group is further out than what the line itself says.
  for (let s: Scope | undefined = currentScope(); s && s !== group; s = s.parent)
    if (ownSettings(s)?.user !== undefined) setSettings(s, { user: name });
  if (userActing(group) === name) return;
  setSettings(group, { user: name });
  const now = userActing(group);
  if (now !== name)
    recordEvent({
      type: 'log',
      level: 'info',
      msg: `user stays ${now === SELF ? now : `"${now}"`}: it is pinned here, so a line does not change who acts`,
    });
}

/** The users the phrases of a line act as, each once: the one it begins with, then whom it names or sets. */
function actingIn(plan: Plan): string[] {
  let now = userActing();
  const who = new Set<string>();
  for (const { word, actor, setting, value } of allActions(plan.actions)) {
    if (word === 'group') continue;
    if (actor !== undefined) now = String(resolve(actor));
    // Setting the user reads nothing among its words; the phrases after it are that user's.
    if (setting === 'user' && value !== undefined) now = String(resolve(value));
    else who.add(now);
  }
  return [...who];
}

/**
 * A line with a word or a number that a reference gives (`{{$USER.num}} times`, or `{{n}} times` where that is
 * stored as one) is read as the user it names acts. What stands among its words is read before any of it runs,
 * so in a line of several users that reads otherwise for one than for another, nothing says whose it is. `read`
 * is told where it reads the line again, for another user.
 */
export function readAsNamed(line: string, read: (again: boolean) => Plan): Plan {
  const plan = read(false);
  const left = references(plan.sentence).map(({ raw }) => raw);
  const among = references(line).filter(({ raw }) => {
    const at = left.indexOf(raw);
    if (at >= 0) left.splice(at, 1);
    return at < 0;
  });
  if (!among.length) return plan;
  const acting = userActing();
  const who = actingIn(plan);
  if (who.every((name) => name === acting)) return plan;
  const plans = who.map((name) => {
    if (name === acting) return plan;
    const scope = currentScope().child('step', line);
    setSettings(scope, { user: name });
    return runInScope(scope, () => read(true));
  });
  if (new Set(plans.map((p) => p.sentence)).size === 1) return plans[0];
  const [{ raw }] = among;
  const own = raw.replace('$USER', '$USERS.<name>');
  throw new PbError(
    'E_INPUT',
    `{{${raw}}} stands among the words of a line in which ${who.join(' and ')} act`,
    {
      possibleCause: `this may be because such a word is read before the line runs, when nothing says whose it is (${own === raw ? '' : `{{${own}}} does, or `}a line for each)`,
    },
  );
}

/** The user a block or a line says acts here is one there is. */
export function needActing(name = userActing()): void {
  if (name !== SELF) needUser(name);
}

/** The users a line names, to act or to be read, that there are none of, as far as its words tell before it runs. */
export function unknownUsers(plan: Plan): string[] {
  const acting = allActions(plan.actions)
    .flatMap(({ actor, setting, value }) => [actor, setting === 'user' ? value : undefined])
    .filter((name): name is string => name !== undefined && name !== SELF && !hasReference(name));
  const read = references(plan.sentence).flatMap(({ raw }) =>
    [...raw.matchAll(/\$USERS\.(?:`([^`{]*)`|([\w-]+))/g)].map(([, quoted, bare]) => quoted ?? bare!),
  );
  return noSuch([...acting, ...read]);
}

/** Who acts by what a profile's own settings say, where there is no such user in it. */
export function unknownActing(cwd: string, profile: string): string[] {
  const { user } = profileSettings(cwd, profile);
  return typeof user === 'string' && user !== SELF && !hasReference(user) ? noSuch([user]) : [];
}

/** What is said of each name there is no user of. */
const noSuch = (names: string[]): string[] =>
  [...new Set(names)].flatMap((name) => {
    try {
      needUser(name);
      return [];
    } catch (e) {
      return [(e as Error).message];
    }
  });

// ---------- what is known of a user ----------

/** Each piece of a user's values that code works out. */
const worked = new WeakSet<object>();
const isWorked = (v: unknown): v is Definition => !!v && typeof v === 'object' && worked.has(v);

/** The code of a user's file as definitions, each where it stands: what each gave last is remembered with the file. */
const written = new WeakMap<object, unknown>();

function valuesWritten(h: HeldDefinition): unknown {
  if (!written.has(h.own)) {
    const parts = h.own.parts;
    // The file's own values alone: what it starts from is another file's.
    const code = liveCode({ ...h, parts, base: undefined }, 'values');
    const walk = (v: unknown, at: string): unknown => {
      if (typeof v === 'function') {
        const piece = workedOut(at, v as Definition['fn']);
        worked.add(piece);
        return piece;
      }
      if (Array.isArray(v)) return v.map((x, i) => walk(x, `${at}[${i}]`));
      return v && typeof v === 'object'
        ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x, `${at}.${k}`)]))
        : v;
    };
    written.set(h.own, walk(code, `$USERS.\`${h.key}\``));
  }
  return written.get(h.own);
}

/** What a piece of the values holds now: code is asked, a map or a list with some in it part by part. */
function now(v: unknown, at: string): unknown {
  if (isWorked(v)) return useDefinition(v).value;
  if (Array.isArray(v)) return v.map((x, i) => now(x, `${at}[${i}]`));
  if (v && typeof v === 'object' && holdsWorked(v))
    return partsOf(() => new Map(Object.entries(v).map(([k, x]) => [k, () => now(x, `${at}.${k}`)])), at);
  return v;
}
const holdsWorked = (v: unknown): boolean =>
  isWorked(v) || (!!v && typeof v === 'object' && Object.values(v).some(holdsWorked));

/** The values one file gives, each read only when it is asked for. */
function valuesOfFile(h: HeldDefinition): [string, () => unknown][] {
  const v = valuesWritten(h);
  if (v === undefined) return [];
  const at = `$USERS.\`${h.key}\``;
  const ref = typeof v === 'string' ? onlyReference(v) : undefined;
  const all = ref !== undefined ? keptUnder(ref) : isWorked(v) ? now(v, at) : v;
  if (!all || typeof all !== 'object' || Array.isArray(all))
    throw new PbError(
      'E_STATE',
      `what is known of the user "${h.key}" is a map of values, and ${ref !== undefined ? `{{${ref}}}` : 'its code'} gives ${all === undefined ? 'nothing' : Array.isArray(all) ? 'a list' : JSON.stringify(all)} (${h.own.file})`,
    );
  const map = all as Record<string, unknown>;
  return Object.keys(map).map((k) => [k, () => now(map[k], `${at}.${k}`)]);
}

/** The definition and the ones it starts from, the one furthest out first. */
const standing = (h: HeldDefinition): HeldDefinition[] => (h.base ? [...standing(h.base), h] : [h]);

/** What is known of a user: its name, then what each file gives over the one it starts from. */
const known = (h: HeldDefinition): Parts =>
  new Map<string, () => unknown>([['name', () => h.key], ...standing(h).flatMap(valuesOfFile)]);

definePartsBuiltIn(
  'USER',
  () => {
    const name = userActing();
    if (name === SELF) return undefined;
    const user = needUser(name);
    return () => known(user);
  },
  {
    example: 'email',
    about:
      'The user the steps act as here (the setting `user`): its name and every value its definition gives, each worked out as it is read. Nothing where none acts.',
    why(ref) {
      const name = userActing();
      return name === SELF
        ? `this may be because no user acts here: a line names one (User "Alice" clicks …), or a block does (profile: { user: 'Alice' })`
        : whyNothingOf(needUser(name), pathIn(ref));
    },
  },
);
definePartsBuiltIn(
  'USERS',
  () => () =>
    new Map(usersInForce().map((h) => [h.key, () => partsOf(() => known(h), `$USERS.\`${h.key}\``)])),
  {
    example: 'Bob.email',
    about: 'Every user of the project by its name, whoever acts: the same values as $USER.',
    why(ref) {
      const [name = '', ...path] = pathIn(ref);
      const user = usersInForce().find((h) => h.key === name);
      return user ? whyNothingOf(user, path) : 'this may be because no user of the project goes by that name';
    },
  },
);

/** The names a path into a user is made of; none for an expression, which says no one place. */
const pathIn = (ref: string): string[] =>
  /^\$USERS?(?:\.(?:`[^`]*`|[\w-]+))+$/.test(ref.trim())
    ? [...ref.matchAll(/\.(?:`([^`]*)`|([\w-]+))/g)].map(([, quoted, bare]) => quoted ?? bare!)
    : [];

/** Why a path into a user finds nothing: no such value, or one that is there and leads nowhere. */
function whyNothingOf(h: HeldDefinition, path: string[]): string {
  const of = `of the user "${h.key}" (${h.own.file})`;
  const [first, ...inside] = path;
  // The file that says it, the innermost: its value there is whole.
  const files = standing(h).reverse().map(mapWritten);
  const at = files.find((m) => first !== undefined && m && Object.hasOwn(m, first));
  let v: unknown = at?.[first!];
  let name = first ?? '';
  for (const part of inside) {
    if (typeof v !== 'object' || v === null || isWorked(v)) break;
    if (!Object.hasOwn(v, part)) return `this may be because "${name}" ${of} has no "${part}"`;
    v = (v as Record<string, unknown>)[part];
    name = `${name}.${part}`;
  }
  if (!at) return `this may be because nothing of that name is known ${of}`;
  return isWorked(v)
    ? `this may be because the code of "${name}" ${of} gives nothing there`
    : typeof v === 'string' && hasReference(v)
      ? `this may be because "${name}" ${of} is there as ${v}, and that finds nothing`
      : `this may be because "${name}" ${of} is there and holds nothing`;
}

/** The map of values a file writes for a user, or leads to; undefined where its code gives them. */
function mapWritten(h: HeldDefinition): Record<string, unknown> | undefined {
  const v = valuesWritten(h);
  const ref = typeof v === 'string' ? onlyReference(v) : undefined;
  const all = ref !== undefined ? keptUnder(ref) : v;
  return all && typeof all === 'object' && !isWorked(all) ? (all as Record<string, unknown>) : undefined;
}

/** Whether code works out some of what is known of a user in force: only then is it looked for in what a line reads. */
export const codeOfUsers = (): boolean =>
  usersInForce().some((h) => standing(h).some((x) => holdsWorked(valuesWritten(x))));
/** Whether a definition is a piece of what is known of a user. */
export const isOfUser = (def: Definition): boolean => worked.has(def);
