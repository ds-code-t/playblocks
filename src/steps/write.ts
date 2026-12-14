// Writing a plan back as a line of the grammar (the grammar core, 2026-12-13). The Workbench writes
// its blocks with it, and `grammar.migrate` writes older lines with it. Every line it writes is a
// line the grammar reads: the tests read each one back.
//
// Most actions are written by the older writer of src/steps/grammar.ts, whose words are the
// grammar's; the actions the grammar writes another way are written here, each in the wording of its
// template (definitions in src/backbone/definitions.ts).
import { type Description, quote } from '../describe/index.ts';
import { writeCheck, writeOperand } from '../lexicon/index.ts';
import { PbError } from '../registry/index.ts';
import {
  type CheckOp,
  parseLegacy,
  type Plan,
  type StepAction,
  writeAction,
  writeTarget,
} from './grammar.ts';
import { comparingAdverbs, PATH_ADVERBS } from './adverbs.ts';

/** A written value, in double quotes; a reference inside it is written as it is. */
const V = (x?: string): string => {
  const v = x ?? '';
  // A whole reference with quotes of its own inside is written bare, as quoting it would break it.
  if (/^\{\{(?:(?!\}\}).)*\}\}$/s.test(v) && v.includes('"')) return v;
  // Any other quote inside is written with a backslash.
  if (/\{\{|\[\[/.test(v)) return `"${v.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
  return quote(v);
};
/** `all Rows` is an older spelling of `every Row`: the grammar has one wording for it. */
const everyNotAll = <V>(x: V): V =>
  Array.isArray(x)
    ? (x.map(everyNotAll) as V)
    : x && typeof x === 'object'
      ? (Object.fromEntries(
          Object.entries(x)
            .filter(([k, v]) => !(k === 'spelling' && (v as { article?: string })?.article === 'all'))
            .map(([k, v]) => [k, everyNotAll(v)]),
        ) as V)
      : x;
/** A type is written in capitals, word by word, as the grammar spells it (`Icon Button`). */
const capitals = <V>(x: V): V =>
  Array.isArray(x)
    ? (x.map(capitals) as V)
    : x && typeof x === 'object'
      ? (Object.fromEntries(
          Object.entries(x).map(([k, v]) => [
            k,
            k === 'category' && typeof v === 'string' && !v.includes('*')
              ? v.replace(/(^|\s)([a-z])/g, (_, a: string, b: string) => `${a}${b.toUpperCase()}`)
              : capitals(v),
          ]),
        ) as V)
      : x;
/** Change only the words outside quotes, patterns and references. */
const outside = (s: string, f: (x: string) => string): string =>
  s
    .split(/("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|\/(?:[^/\\]|\\.)+\/|\{\{[\s\S]*?\}\})/)
    .map((x, i) => (i % 2 ? x : f(x)))
    .join('');
/** Groups, items and parents as the grammar names them: types of their own (the plan, 4.3). */
const relatives = (s: string): string =>
  outside(s, (x) =>
    x
      .replace(/\bthe (\S+ )?parent group\b/g, 'the Parent of the $1Group')
      .replace(/\bthe parent /g, 'the Parent of the ')
      .replace(/\bthe item of\b/g, 'the Item of')

      .replace(/\bgroups?\b/g, (g) => (g === 'groups' ? 'Groups' : 'Group')),
  );
const T = (t: StepAction['target']): string => {
  // A thing named by its text alone is `the "Save" Element`; a stored thing alone is its reference.
  const d = t && !('it' in t && t.it) ? (t as Description) : undefined;
  const only =
    d &&
    !d.category &&
    !d.selector &&
    !d.where &&
    d.text !== undefined &&
    !d.states?.length &&
    !d.context?.length &&
    !d.every &&
    d.quantity === undefined &&
    !d.ordinal &&
    !d.item &&
    !d.parentLevel &&
    d.group === undefined;
  if (d?.where !== undefined)
    throw new NoWording(
      `where the query is ${quote(d.where)}`,
      "a query belongs in a type's definition (2026-12-13 01:01): define a type with it and name the type",
    );
  if (d && only) {
    if (/^\{\{(?:(?!\}\}).)*\}\}$/s.test(d.text as string)) return d.text as string;
    return `the ${quote(d.text as string)} Element`;
  }
  return relatives(writeTarget(capitals(everyNotAll(elements(t)))));
};
/** A place named by its text alone (`near "A-2"`) is `the "A-2" Element`, as at the top. */
function elements<V>(x: V): V {
  if (Array.isArray(x)) return x.map(elements) as V;
  if (!x || typeof x !== 'object') return x;
  const o = Object.fromEntries(Object.entries(x).map(([k, v]) => [k, elements(v)])) as Record<
    string,
    unknown
  >;
  if (Array.isArray(o.context))
    o.context = (o.context as { rel: string; target: Description }[]).map((c) =>
      c.target &&
      !c.target.category &&
      c.target.text !== undefined &&
      !c.target.selector &&
      !c.target.where &&
      c.target.group === undefined &&
      !/^\{\{/.test(c.target.text)
        ? { ...c, target: { ...c.target, category: 'Element' } }
        : c,
    );
  return o as V;
}

function duration(ms: number): string {
  for (const [u, n] of [
    ['day', 86_400_000],
    ['hour', 3_600_000],
    ['minute', 60_000],
    ['second', 1000],
  ] as const)
    if (ms >= n && ms % n === 0) return `${ms / n} ${u}${ms / n === 1 ? '' : 's'}`;
  return `${ms} millisecond${ms === 1 ? '' : 's'}`;
}

/** A step that has no wording in the grammar: said, so that a migration can list it. */
export class NoWording extends PbError {
  constructor(what: string, why: string) {
    super('E_UNSUPPORTED', `"${what}" has no wording in the grammar: ${why}`);
  }
}

/** One action as the grammar writes it. */
export function writeStep(given: StepAction): string {
  return counted(grammarOnly(modern(writeStep0(given))));
}

/**
 * The older spellings the plans carry, in the grammar's: lists without commas, a decimal margin in
 * single quotes, a time window in front, `fully resolved`, matches as Match, below for `under`.
 */
/** Where the reference opening at `i` (`{{`) ends: just after its own `}}`, references inside counted. */
function refEnd(line: string, i: number): number {
  let depth = 0;
  for (let k = i; k < line.length - 1; k++) {
    if (line.startsWith('{{', k)) {
      depth++;
      k++;
    } else if (line.startsWith('}}', k)) {
      depth--;
      k++;
      if (depth === 0) return k + 1;
    }
  }
  return -1;
}

/**
 * References kept whole: a quoted whole reference with quotes of its own is written bare (as the
 * grammar reads it), and nothing inside a reference is respelled. `f` gets the line with each
 * reference masked, and the references go back after it.
 */
function keepRefs(line: string, f: (x: string) => string): string {
  const refs: string[] = [];
  let out = '';
  for (let k = 0; k < line.length; ) {
    if (line.startsWith('{{', k)) {
      const end = refEnd(line, k);
      if (end > 0) {
        let ref = line.slice(k, end);
        // `"{{…"x"…}}"`: bare, as quoting it would end the text early.
        // (A reference with references inside stays quoted, its quotes with a backslash: the
        // reader ends a bare reference at the first `}}`.)
        if (
          out.endsWith('"') &&
          line[end] === '"' &&
          /"/.test(ref.slice(2, -2)) &&
          !ref.slice(2).includes('{{')
        ) {
          out = out.slice(0, -1);
          refs.push(ref.replace(/\\(["\\])/g, '$1'));
          out += `\u0000${refs.length - 1}\u0000`;
          k = end + 1;
          continue;
        }
        // Quoted with references inside: its own quotes take a backslash.
        if (out.endsWith('"') && line[end] === '"') ref = ref.replace(/(?<!\\)"/g, '\\"');
        refs.push(ref);
        out += `\u0000${refs.length - 1}\u0000`;
        k = end;
        continue;
      }
    }
    out += line[k];
    k++;
  }
  return f(out).replace(/\u0000(\d+)\u0000/g, (_, n: string) => refs[Number(n)]);
}

const grammarOnly = (line: string): string => keepRefs(line, grammarOnly0);
const grammarOnly0 = (line: string): string => {
  let out = line;
  // Lists in parentheses join by `and` or `or`, with no comma (held: commas only join steps).
  for (let k = 0; k < 4; k++)
    out = out.replace(/\(([^()"]*(?:"(?:[^"\\]|\\.)*"[^()"]*)*)\)/g, (all, inner: string) => {
      if (!/,/.test(outside(inner, (x) => x))) return all;
      const by = /,\s*or\s/.test(inner) ? 'or' : 'and';
      const joined = outside(inner, (x) =>
        x.replace(/,\s*(?:and|or)\s+/g, ` ${by} `).replace(/,\s*/g, ` ${by} `),
      );
      return `(${joined})`;
    });
  // A group of whole checks or of openers needs no parentheses: `ensure A is visible, or B is visible`.
  out = out
    .replace(
      /^((?:ensure|verify) )\((.+ is [a-z]+(?: or .+ is [a-z]+)+)\)$/,
      (_, m: string, inner: string) => `${m}${inner.replace(/ or /g, ', or ')}`,
    )
    .replace(/^\(((?:not )?(?:in|near|above|below|under) .+)\), /, '$1, ')
    .replace(/^\((.+ (?:and|or) .+)\) are /, '$1 are ')
    .replace(/^((?:ensure|verify) )\(((?!all of|any of|none of).+ and .+)\) are /, '$1$2 are ')
    .replace(/\bis \(("(?:[^"\\]|\\.)*"(?: or "(?:[^"\\]|\\.)*")+)\)$/, 'is $1');
  return outside(out, (x) =>
    x
      .replace(/\bwithin (\d+\.\d+)\b/g, "within '$1'")
      .replace(/\bfully resolved\b/g, 'resolved')
      .replace(/\bthe ([a-z]+) matches in\b/g, 'every $1 Match in')
      .replace(/^(not )?under the (?!hood\b)/, '$1below the '),
  ).replace(/^((?:ensure|verify) .+) in the last (\d+ [a-z]+)$/, 'in the last $2, $1');
};

/** Outside an action's object a count says its word (the grammar: `exactly 3`). */
const counted = (line: string): string =>
  outside(line, (x) =>
    x
      .replace(
        /^((?:ensure|verify)(?: not)? |(?:if|else if|until) (?:verified |able to )?)(\d+) $/,
        '$1exactly $2 ',
      )
      .replace(
        // A number compared as a value (`ensure 5 is greater than 4`) is not a count.
        /^((?:ensure|verify)(?: not)? |(?:if|else if|until) (?:verified |able to )?)(\d+) (?!(?:is|are|equals|does|contains|starts|ends|matches|loosely|literally|precisely|numerically)\b)(?=\S)/,
        '$1exactly $2 ',
      )
      .replace(/\b(has|have|with|without) (\d+) (?=\S|$)/g, '$1 exactly $2 '),
  );

/** The held adverbs for the older quote styles (C22): `'x'` is loosely, `` `x` `` literally. */
const ADVERB: Record<string, string | undefined> = { 'ignore-case': 'loosely', exact: 'literally' };

/**
 * The compare menu, built from what the binder reads (A43): one row per value the runner stores,
 * labelled with the adverb the writer emits for it first, then every other adverb that binds to
 * the same value (`literally / precisely`). `(no adverb)` is the plain comparison. One stored value
 * is one row, so a block reopens on the row it was saved from.
 */
export function compareWords(): [string, string][] {
  const rows: [string, string][] = [];
  for (const value of ['normal', 'ignore-case', 'exact'] as const) {
    const first = value === 'normal' ? '(no adverb)' : ADVERB[value];
    if (!first) continue;
    const others = comparingAdverbs()
      .filter(([w, v]) => v === value && w !== first)
      .map(([w]) => w);
    rows.push([[first, ...others].join(' / '), value]);
  }
  return rows;
}

/** The mouse-path menu: the path adverbs the binder reads, the value stored for each. */
export function pathWords(): [string, string][] {
  return [['(default path)', 'default'], ...PATH_ADVERBS.map(([w, v]): [string, string] => [w, v])];
}
const OP_WORD: Partial<Record<CheckOp, [string, string]>> = {
  is: ['equals', 'equal'],
  equals: ['equals', 'equal'],
  contains: ['contains', 'contain'],
  starts: ['starts with', 'start with'],
  ends: ['ends with', 'end with'],
};

function writeStep0(given: StepAction): string {
  // A value compared with an adverb (C22). A margin stays on the same comparison (C62).
  if (given.verb === 'assert' && given.expect === 'compare' && given.compare && given.subject !== undefined) {
    const adv = ADVERB[given.compare];
    const w = given.op ? OP_WORD[given.op] : undefined;
    if (!adv || !w)
      throw new NoWording(
        writeAction(given),
        given.compare === 'letters'
          ? 'comparing letters only (`~x~`) has no wording in the grammar'
          : 'this comparison has no adverb form',
      );
    const v = (x: unknown) => `"${String(x).replace(/"/g, '\\"')}"`;
    const head = given.check === 'verify' ? 'verify' : 'ensure';
    const within = given.margin !== undefined ? ` within ${given.margin}` : '';
    return given.not
      ? `${head} ${v(given.subject)} does not ${adv} ${w[1]} ${v(given.value)}${within}`
      : `${head} ${v(given.subject)} ${adv} ${w[0]} ${v(given.value)}${within}`;
  }
  // An element named in an older quote style: its label compared with the adverb.
  const tm = given.target && !('it' in given.target) ? (given.target as Description) : undefined;
  if (tm?.mode && tm.mode !== 'normal' && tm.text !== undefined && !/^\{\{/.test(tm.text)) {
    const adv = ADVERB[tm.mode];
    if (!adv)
      throw new NoWording(writeAction(given), 'matching letters only (`~x~`) has no wording in the grammar');
    const { mode: _m, text, exact: _e, ...rest } = tm;
    const marker = '\u0000LABEL\u0000';
    const out = writeStep0({ ...given, target: { ...rest, exact: true, text: marker } as Description });
    const re = new RegExp(`"${marker}" (\\w+)`);
    if (!re.test(out))
      throw new NoWording(writeAction(given), 'this name compared ignoring case has no place to go');
    return out.replace(
      re,
      (_all, type: string) => `${type} with a label that ${adv} equals "${text.replace(/"/g, '\\"')}"`,
    );
  }
  // An element named in an app: the app after the element, where the reader reads it back.
  if (given.inApp?.name && given.target && !('it' in given.target)) {
    const { inApp, ...rest } = given;
    const head = writeStep0(rest);
    const thing = T(given.target);
    if (head.endsWith(thing)) return `${head} in the ${V(inApp.name)} App`;
  }
  // One spelling: types in capitals, `every` and not `all`; a thing named by its text alone is
  // `the "Save" Element`, in every place (the older `click "Save"`).
  const t0 = given.target && !('it' in given.target) ? (given.target as Description) : undefined;
  const textOnly =
    t0 &&
    !t0.category &&
    t0.text !== undefined &&
    !/^\{\{/.test(t0.text) &&
    !t0.selector &&
    !t0.where &&
    t0.group === undefined;
  const a = capitals(
    everyNotAll(elements(textOnly ? { ...given, target: { ...t0, category: 'Element' } } : given)),
  );
  if (a.verb === 'group') return writeGroup(a);
  if (a.ifItFails) {
    const s = writeStep({ ...a, ifItFails: undefined });
    return `${a.ifItFails === 'soft' ? 'verify' : 'try'} ${s.replace(/^ensure /, '')}`;
  }
  if (a.orElse) return `${writeStep({ ...a, orElse: undefined })} or ${writeStep(a.orElse)}`;
  if (a.actor && a.actor !== 'I') {
    const rest = writeStep({ ...a, actor: undefined });
    return `User ${quote(a.actor)} ${toS(rest)}`;
  }
  if (a.nameAs && a.verb !== 'save')
    return `${writeStep({ ...a, nameAs: undefined })} as ${quote(a.nameAs.name)}`;
  if (a.repeatTimes !== undefined) {
    const n = a.repeatTimes;
    return `${writeStep({ ...a, repeatTimes: undefined })} ${/^\d+$/.test(n) ? n : V(n)} times`;
  }
  if (a.path) {
    const { path, ...rest } = a;
    return `${PATH_ADVERBS.find(([, v]) => v === path)?.[0] ?? 'straight'} ${writeStep(rest)}`;
  }
  if (a.onlyIf)
    throw new NoWording(writeAction(a), 'a quiet condition on an action is written as an `if` before it');
  if (a.inBrowser || a.inApp) {
    const { inBrowser, inApp, ...rest } = a;
    const where = inApp
      ? inApp.desktop
        ? 'the Root Context'
        : `the ${V(inApp.name)} App`
      : inBrowser?.owner
        ? `the ${quote(inBrowser.owner)} Browser`
        : `the ${V(inBrowser?.name)} Browser`;
    return `in ${where}, ${writeStep(rest)}`;
  }
  if (a.lex && a.verb !== 'repeat') return lexStep(a);
  switch (a.verb) {
    case 'if':
      return `if ${condText(a)}`;
    case 'elseif':
      return `else if ${condText(a)}`;
    case 'dblclick':
      return `double-click ${T(a.target)}`;
    case 'rightclick':
      return `right-click ${T(a.target)}`;
    case 'click': {
      if (a.button === 'middle') return `middle-click ${T(a.target)}`;
      const m = a.modifiers ?? [];
      if (m.length === 1 && ['Shift', 'Control', 'Alt', 'Meta'].includes(m[0]))
        return `${m[0].toLowerCase()}-click ${T(a.target)}`;
      if (m.length)
        throw new NoWording(
          writeAction(a),
          'a click holds one key: shift-click, control-click, alt-click, meta-click',
        );
      return `click ${T(a.target)}`;
    }
    case 'overwrite':
      return `set ${T(a.target)} to ${V(a.value)}`;
    case 'type':
      return `enter ${V(a.value)}`;
    case 'press':
      if (a.keysBySystem) {
        const k = a.keysBySystem;
        const by = new Map<string, string[]>();
        for (const [who, keys] of Object.entries(k))
          if (keys)
            by.set(keys, [
              ...(by.get(keys) ?? []),
              who === 'mac' ? 'Mac' : who === 'windows' ? 'Windows' : who === 'linux' ? 'Linux' : 'otherwise',
            ]);
        const shape = [...by].map(([keys, who]) => `${who.join(', ')}: ${keys}`).join('; ');
        return `press '${shape}'${a.target ? ` on ${T(a.target)}` : ''}`;
      }
      return `press ${V(a.value)}${a.target ? ` on ${T(a.target)}` : ''}${a.times && a.times > 1 ? ` ${a.times} times` : ''}`;
    case 'scroll':
      if (a.target) return `scroll to ${T(a.target)}`;
      return `scroll ${a.direction ?? 'down'}${a.amount !== undefined ? ` by ${a.amount}` : ''}`;
    case 'mouse':
      if (a.by) return `move the mouse by '${a.by.x}, ${a.by.y}'`;
      if (a.mouse === 'down') return `press the mouse on ${T(a.target)}`;
      if (a.mouse === 'up') return `release the mouse${a.target ? ` on ${T(a.target)}` : ''}`;
      return `move the mouse to ${T(a.target)}`;
    case 'drag':
      if (a.by) return `drag ${T(a.target)} by '${a.by.x}, ${a.by.y}'`;
      return `drag ${T(a.target)} to ${T(a.to)}`;
    case 'wait':
      if (a.stepState) {
        const st = `wait for the ${V(a.value)} Step that is ${a.stepState}`;
        return a.timeout ? untilLimited(`the ${V(a.value)} Step is ${a.stepState}`, a.timeout) : st;
      }
      if (a.loading) return 'wait for the Loading';
      if (a.ms !== undefined) return `wait for ${duration(a.ms)}`;
      if (a.until !== undefined)
        return a.orTime && a.timeout !== undefined
          ? untilLimited(a.until, a.timeout)
          : // `wait until` (dropped): an ensure waits for its claim, up to the step's time.
            `ensure ${claimText(a.until.replace(/^ensure /, ''))}`;
      // `wait for the "Done" Text or 20 seconds`: at most that long, quietly.
      if (a.timeout !== undefined && a.orTime && a.target)
        return `wait for ${T(a.target)} or ${duration(a.timeout)}`;
      if (a.timeout !== undefined)
        // `wait up to` (dropped 02:28): a limit is a claim joined by `or`.
        return untilLimited(`${T(a.target)} is visible`, a.timeout);
      return `wait for ${T(a.target)}`;
    case 'download':
      return 'wait for the Download';
    case 'network':
      switch (a.net) {
        case 'answer':
          return a.status !== undefined
            ? `answer ${V(a.value)} with a ${quote(String(a.status))} status`
            : `answer ${V(a.value)} with ${V(a.input)}`;
        case 'block':
          return `block requests to ${V(a.value)}`;
        case 'stop':
          return `stop answering ${V(a.value)}`;
        case 'offline':
          return 'go offline';
        case 'online':
          return 'go online';
        case 'await':
          return `wait for the ${V(a.value)} Request`;
      }
      break;
    case 'clock':
      switch (a.clock) {
        case 'set':
          return `set the Clock to ${V(a.value)}`;
        case 'pause':
          return `pause the Clock${a.value !== undefined ? ` at '${a.value}'` : ''}`;
        case 'forward':
          return `advance the Clock by ${duration(a.ms ?? 0)}`;
        case 'resume':
          return 'resume the Clock';
      }
      break;
    case 'passkey':
      if (a.passkey === 'add') return 'add a Passkey to the Browser';
      if (a.passkey === 'save') return `save the Passkeys${a.saveAs ? ` as ${quote(a.saveAs)}` : ''}`;
      return `use the ${V(a.value)} Passkeys`;
    case 'end': {
      const what = a.endTarget === 'flow' ? 'this flow' : 'the test';
      const named = a.endTarget !== undefined && a.endTarget !== 'flow' && a.endTarget !== 'test';
      const head = named
        ? `${a.outcome === 'fail' ? 'fail' : a.outcome === 'soft' ? 'soft-fail' : 'leave'} the ${V(a.endTarget)} Step`
        : `${a.outcome === 'fail' ? 'fail' : a.outcome === 'soft' ? 'soft-fail' : a.endTarget === 'flow' ? 'leave' : 'pass'} ${what}`;
      return `${head}${a.value !== undefined ? ` ${named ? 'because' : 'with'} ${V(a.value)}` : ''}${a.force ? ' anyway' : ''}${
        a.returns !== undefined
          ? ` returning ${/^\{\{[\s\S]*\}\}$/.test(a.returns) ? a.returns : V(a.returns)}`
          : ''
      }${a.noCleanup ? ' without cleanup' : ''}`;
    }
    case 'forget':
      return `forget ${(a.values ?? []).map((x) => V(x)).join(' and ')}`;
    case 'track':
      return `track ${a.fromIt ? 'it' : V(a.value)} under ${V(a.trackKind)}${a.trackRole ? ` that was ${a.trackRole}` : ''}`;
    case 'attach':
      if (a.newFile)
        return `attach a new ${V(a.value)} File${a.input !== undefined ? ` containing ${V(a.input)}` : ''} to ${T(a.target)}`;
      return `attach ${V(a.value)} to ${T(a.target)}`;
    case 'select':
      return `select ${(a.values ?? [a.value ?? '']).map((x) => V(x)).join(' and ')} from ${T(a.target)}`;
    case 'screenshot':
      if (a.target && a.around !== undefined)
        return `take a screenshot of ${T(a.target)} reaching ${a.around} pixels around it${a.value !== undefined ? ` as ${V(a.value)}` : ''}`;
      break;
    case 'log':
      // The level is the verb (`warn "x"`); the error level fails the step.
      if (a.level && a.level !== 'info' && !a.lex)
        return a.level === 'error' ? `fail the step with ${V(a.value)}` : `${a.level} ${V(a.value)}`;
      break;
    case 'open':
      if (a.kind === 'browser')
        return `open a new Browser${
          a.props?.length ? ` having ${a.props.map(([k, v]) => `${V(k)} set to ${V(v)}`).join(' and ')}` : ''
        }${a.value !== undefined ? ` as ${V(a.value)}` : ''}`;
      break;
    case 'switch':
      if (a.kind === 'app' && a.app?.desktop) return 'switch to the Root Context';
      if (a.kind === 'browser' && a.owner) return `switch to the ${quote(a.owner)} Browser`;
      break;
    case 'context':
      if (a.app?.desktop) return 'in the Root Context';
      if (a.app?.name) return `in the ${V(a.app.name)} App`;
      break;
    case 'dialog':
      if (a.value !== undefined) return `answer ${V(a.value)} to the ${a.now ? '' : 'next '}Dialog`;
      return `${a.dialog} the ${a.now ? '' : 'next '}Dialog`;
    case 'run': {
      const opts = [
        a.callSettings === 'nested' || a.passParent ? 'passing the current context' : '',
        a.background ? 'in the background' : '',
        a.callSettings === 'without' ? 'with its own settings' : '',
        a.atEnd ? 'when the test ends' : '',
      ].filter(Boolean);
      // The input is an option like the others; the profile comes last.
      if (a.input !== undefined) opts.push(`passing ${V(a.input)}`);
      const link = a.set !== undefined ? ` using the ${V(a.set)} Profile` : '';
      return `run${a.runs ? ` ${a.runs}` : ''} ${V(a.value)}${opts.length ? ` ${opts.join(' ')}` : ''}${link}`;
    }
    case 'call': {
      const opts = `${a.passParent ? ' passing the current context' : ''}${a.input !== undefined ? ` passing ${V(a.input)}` : ''}`;
      return `${a.place === 'app' ? `call the ${V(a.value)} Service` : `call ${V(a.value)}`}${opts}`;
    }
    case 'login':
      return a.value === undefined
        ? 'log in'
        : `log in to the ${V(a.value)} ${a.place === 'page' ? 'Page' : 'App'}`;
    case 'save':
      return writeSave(a);
    case 'get':
      return writeGet(a);
    case 'repeat':
      if (a.untilAction && a.loop?.kind === 'until') {
        const lim = a.loop.limits;
        const ors = [
          lim?.ms !== undefined ? `, or the Step duration is greater than ${duration(lim.ms)}` : '',
          lim?.times !== undefined ? `, or the Step round is greater than ${lim.times}` : '',
        ].join('');
        return `until ${condText(a.untilAction)}${ors}`;
      }
      if (a.loop?.kind === 'times')
        return `${/^\d+$/.test(a.loop.times) ? a.loop.times : V(a.loop.times)} times`;
      // Once for each item of a stored list: `for all of {{orders}}` (the older `for every {{orders}}`,
      // and `for any orders` naming the data by its bare name).
      if (
        a.each &&
        !a.lex &&
        (/^\{\{[\s\S]*\}\}$/.test(a.each.what) || /^[a-z_$][\w.$]*$/.test(a.each.what))
      ) {
        const ref = a.each.what.startsWith('{{') ? a.each.what : `{{${a.each.what}}}`;
        const word = a.each.need === 'any' ? 'any' : a.each.need === 'no' ? 'none' : 'all';
        return `for ${word} of ${ref}${a.each.as !== undefined ? ` as ${V(a.each.as)}` : ''}`;
      }
      if (a.loop?.kind === 'until' || a.loop?.kind === 'while') {
        const claim = a.loop.kind === 'while' ? notOf(a.loop.claim) : a.loop.claim;
        const lim = a.loop.limits;
        const ors = [
          lim?.ms !== undefined ? `, or the Step duration is greater than ${duration(lim.ms)}` : '',
          lim?.times !== undefined ? `, or the Step round is greater than ${lim.times}` : '',
        ].join('');
        return `until ${claim}${ors}`;
      }
      if (a.each) {
        const det = a.each.need === 'count' ? '' : `${a.each.need} `;
        return `for ${det}${a.each.what}${a.each.as ? ` as ${quote(a.each.as)}` : ''}`;
      }
      break;
    case 'assert':
      // The options a Dropdown offers (the older `has exactly the options (…)`).
      if (a.expect === 'options' && a.target && a.values)
        return `${a.check ?? 'ensure'} ${T(a.target)} options ${a.not ? 'do not ' : ''}${a.compare && ADVERB[a.compare] ? `${ADVERB[a.compare]} ` : ''}${a.exactOptions ? 'equal' : 'contain'} ${a.values.map((x) => V(x)).join(' and ')}`;
      return writeAssert(a);
    case 'clip':
    case 'frozen': {
      const thing = `the ${V(a.value)} ${a.verb === 'clip' ? 'Clip' : 'Frozen Page'}`;
      return a.closeness !== undefined
        ? `ensure ${thing} likeness is at least ${Math.round(a.closeness * 100)}`
        : `ensure ${thing} is${a.not ? ' not' : ''} alike`;
    }
    case 'browser': {
      const kind =
        a.store === 'cookie'
          ? a.prop !== undefined
            ? 'cookie'
            : 'cookies'
          : a.store === 'local'
            ? 'local-storage'
            : 'session-storage';
      const part =
        a.store === undefined
          ? `the Browser ${V(a.prop)} setting`
          : `the Browser${a.prop !== undefined ? ` ${V(a.prop)}` : ''} ${kind}`;
      if (a.browserOp === 'set') return `set ${part} to ${V(a.value)}`;
      if (a.browserOp === 'clear') return `clear ${part}`;
      return `save ${part}${a.saveAs ? ` as ${quote(a.saveAs)}` : ''}`;
    }
  }
  return modern(writeAction(a));
}

/** What a condition (an if, a loop) says, without its mode word. */
function condText(a: StepAction): string {
  if (a.verified) return `verified ${condText({ ...a, verified: false })}`;
  if (a.works) return `${a.able ? 'able to ' : ''}${writeStep(a.works)}`;
  if (a.cond) {
    if (a.cond.chain)
      return a.cond.chain.items.map((x) => condText({ verb: 'if', ...x })).join(`, ${a.cond.chain.by} `);
    return writeStep(a.cond).replace(/^(ensure|verify) /, '');
  }
  if (a.chain) return a.chain.items.map((x) => condText({ verb: 'if', ...x })).join(`, ${a.chain.by} `);
  const v = V(a.value);
  if (a.truth === 'resolved') return `${v} is${a.negate ? ' not' : ''} resolved`;
  const truth = a.negate ? (a.truth === 'false' ? 'true' : 'false') : (a.truth ?? 'true');
  return {
    true: v,
    false: `${v} is false`,
    value: `${v} has a value`,
    novalue: `${v} has no value`,
    resolved: `${v} is resolved`,
  }[truth];
}

/** `wait up to …`, `… or 20 seconds`: the limit as a claim joined by `or` (held 02:28). */
function untilLimited(claim: string, ms: number): string {
  return `until ${claimText(claim)}, or the Step duration is greater than ${duration(ms)} then wait for 1 second`;
}

/**
 * A claim the older reader kept as text (`wait until …`), in the grammar's words: read as a check by
 * that reader and written by this writer. A claim that does not read so stays as it was.
 */
function claimText(claim: string): string {
  try {
    const acts = parseLegacy(`ensure ${claim}`).actions;
    if (acts.length === 1 && acts[0].verb === 'assert') return writeStep(acts[0]).replace(/^ensure /, '');
  } catch {
    // Kept as it was.
  }
  return claim;
}

function notOf(claim: string): string {
  return claim.replace(/\b(is|are|was|were) (?!not )/, '$1 not ');
}

/** The older writer's words for a thing, where the grammar writes them another way. */
/** A comparison modifier is an adverb before the verb (held 13:00 and 00:40): `literally`, `loosely`. */
function adverbs(s: string): string {
  const VAL = String.raw`"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|\/(?:[^/\\]|\\.)+\/`;
  const ADV: Record<string, string> = { 'as written': 'literally', 'ignoring case': 'loosely' };
  const FINITE: Record<string, string> = {
    equaling: 'equals',
    containing: 'contains',
    'starting with': 'starts with',
    'ending with': 'ends with',
  };
  return s
    .replace(
      new RegExp(
        String.raw`\b(not )?(equaling|containing|starting with|ending with) (${VAL}) (as written|ignoring case)\b`,
        'g',
      ),
      (_, not: string | undefined, w: string, v: string, m: string) =>
        `that ${not ? 'does not ' : ''}${ADV[m]} ${not ? FINITE[w].replace(/s( |$)/, '$1') : FINITE[w]} ${v}`,
    )
    .replace(
      new RegExp(
        String.raw`\b(is not|does not equal|does not contain|is|equals|contains|starts with|ends with) (${VAL}) (as written|ignoring case)\b`,
        'g',
      ),
      (_, w: string, v: string, m: string) =>
        w === 'is not' || w.startsWith('does not')
          ? `does not ${ADV[m]} ${w === 'is not' ? 'equal' : w.replace('does not ', '')} ${v}`
          : `${ADV[m]} ${w === 'is' ? 'equals' : w} ${v}`,
    );
}

function modern(s: string): string {
  return adverbs(
    relatives(
      s
        // So many of a list of values (held 2026-12-11 10:54) goes in parentheses, joined by `and`:
        // `none of ("Save" and "Delete")`; a plain number is `exactly`.
        .replace(
          /\b((?:none|any|all|exactly|at least|at most|more than|fewer than) (?:\d+ )?|\d+ )of ((?:"(?:[^"\\]|\\.)*"\s+)+"(?:[^"\\]|\\.)*")/g,
          (_, how: string, list: string) =>
            `${/^\d/.test(how) ? `exactly ${how}` : how}of (${(list.match(/"(?:[^"\\]|\\.)*"/g) ?? []).join(' and ')})`,
        )
        // A part's name stands in front (question 2): `the Link "href" attribute`.
        .replace(/\battribute "([^"]*)"/g, '"$1" attribute')
        // A part compared is written after `with` (the grammar has no `where`): `with a label containing "x"`.
        .replace(
          /\bwhere the (identifier|label|text|value|content|"[^"]*" attribute) (is not|is|contains|does not contain|starts with|ends with) /g,
          (_, part: string, word: string) => {
            const p = part;
            const ing: Record<string, string> = {
              is: 'equaling',
              'is not': 'not equaling',
              contains: 'containing',
              'does not contain': 'not containing',
              'starts with': 'starting with',
              'ends with': 'ending with',
            };
            return `with ${/^[aeiou]/i.test(p) ? 'an' : 'a'} ${p} ${ing[word]} `;
          },
        )
        // A value type in front of a type (`the URL`) is lowercase.
        .replace(/\bthe (URL|Title)\b(?! [A-Z])/g, (_, w) => `the ${w.toLowerCase()}`),
    ),
  );
}

/** `with every Checkbox checked` (an in-chain test, batch 25): `with no Checkbox that is not checked`. */
function noTests<T>(x: T): T {
  if (Array.isArray(x)) return x.map(noTests) as T;
  if (!x || typeof x !== 'object') return x;
  const o = Object.fromEntries(Object.entries(x).map(([k, v]) => [k, noTests(v)])) as Record<string, unknown>;
  const test = o.test as { kind: string; state?: string; not?: boolean } | undefined;
  if (o.kind === 'thing' && test?.kind === 'state') {
    const { test: _t, ...rest } = o;
    const add = (not: boolean) => [
      ...((o.filters as unknown[]) ?? []),
      { kind: 'state', state: test.state, not },
    ];
    // every …: no one that is not; any …: one that is; no …: none that is; a count: that many that are.
    if (o.quant === 'every') return { ...rest, quant: 'no', filters: add(!test.not) } as T;
    if (o.quant === 'any')
      return { ...rest, quant: undefined, article: 'a', plural: false, filters: add(!!test.not) } as T;
    if (o.quant === 'no') return { ...rest, plural: false, filters: add(!!test.not) } as T;
    return { ...rest, filters: add(!!test.not) } as T;
  }
  return o as T;
}

function lexStep(a: StepAction): string {
  const lx = noTests(a.lex!);
  if (a.verb === 'assert' && lx.check)
    return `${a.check ?? 'ensure'} ${modern(writeCheck({ ...lx.check, popped: undefined }))}`;
  const q = lx.query;
  const thing =
    q?.kind === 'of' && q.vtype === 'matches' && q.extra
      ? `${q.first ? 'the' : 'every'} ${q.extra.quote === 'regex' ? `/${q.extra.text}/` : q.extra.text} Match in ${modern(writeOperand(q.inside))}`
      : q
        ? modern(writeOperand(q))
        : lx.text;
  if (a.verb === 'drag' && lx.to) return `drag ${thing} to ${modern(writeOperand(lx.to))}`;
  const head = writeStep({ ...a, lex: undefined, target: { it: true }, noAction: undefined });
  return head.replace(/\bit$|\bit(?=\s)/, thing);
}

function writeSave(a: StepAction): string {
  const h = a.saveHow ?? {};
  if (h.mode === 'insert') return `insert ${V(a.value)} into ${V(a.saveAs)}`;
  if (h.mode === 'overwrite' || h.mode === 'set') return `set ${quote(a.saveAs ?? '')} to ${V(a.value)}`;
  const what = a.fromIt
    ? 'it'
    : a.lexValue !== undefined
      ? a.lexValue
      : a.target
        ? T(a.target)
        : `${V(a.value)}${a.saveType ? ` ${a.saveType}` : ''}`;
  const opts = [
    a.saveTo ? `to the ${a.saveTo}` : '',
    h.oneEntry ? 'kept whole' : '',
    h.constant ? 'kept constant' : '',
    h.secret ? 'kept secret' : '',
    h.linked ? 'kept per writer' : '',
    h.single ? 'kept single' : '',
    h.keep !== undefined
      ? h.whenFull === 'error'
        ? `keeping up to ${h.keep}`
        : `keeping the ${h.whenFull === 'ignore' ? 'first' : 'last'} ${h.keep}`
      : '',
    ...(h.ignore ?? []).map((r) => `keeping ${r} only`),
    ...(h.rules ?? []).map((r) => `requiring ${r}`),
  ].filter(Boolean);
  if (h.as)
    throw new NoWording(writeAction(a), 'a linked map is keyed by who wrote it; another key has no wording');
  return `save ${what}${opts.length ? ` ${opts.join(' ')}` : ''}${a.saveAs ? ` as ${quote(a.saveAs)}` : ''}`;
}

function writeGet(a: StepAction): string {
  const g = a.get;
  if (!g) return modern(writeAction(a));
  const from = g.from?.value !== undefined ? V(g.from.value) : g.from?.target ? T(g.from.target) : 'it';
  if (!g.items.length) return `get ${from}${a.saveAs ? ` as ${quote(a.saveAs)}` : ''}`;
  if (g.items.length > 1)
    throw new NoWording(writeAction(a), 'one get reads one kind of thing; write a step for each');
  const x = g.items[0];
  let thing: string;
  // `get "caseId" matching …`: the list was saved under its name, so it is a save now.
  const name = 'match' in x ? x.match : a.saveAs;
  if ('match' in x) thing = x.pattern !== undefined ? `every /${x.pattern}/ Match` : `every ${x.match} Match`;
  else if ('property' in x) thing = `every '**.${x.property}' Data`;
  else thing = `every '${x.query}' Data`;
  // `get` fetches without saving (held 02:08); a name keeps it: save.
  const verb = name ? 'save' : 'get';
  return `${verb} ${thing} in ${from}${name ? ` as ${quote(name)}` : ''}`;
}

function writeAssert(a: StepAction): string {
  const mode = a.check ?? 'ensure';
  const not = a.not ? ' not' : '';
  if (a.expect === 'url' || a.expect === 'title') {
    const op =
      a.op === 'contains'
        ? 'contains'
        : a.op === 'starts'
          ? 'starts with'
          : a.op === 'ends'
            ? 'ends with'
            : a.op === 'matches'
              ? 'contains'
              : 'is';
    return `${mode} the ${a.expect} ${a.not ? (op === 'is' ? 'is not' : `does not ${op.replace(/s( |$)/, '$1')}`) : op} ${V(a.value)}`;
  }
  // The article agrees with the word right after it (`a "too long" error`, `an "is required" error`).
  const art = (next: string) => (/^["'`]?[aeiou]/i.test(next) ? 'an' : 'a');
  // A part of `the Item of …` or `the Parent of …` goes after the whole, in parentheses.
  const owner = (t: StepAction['target']) => {
    const w = T(t);
    return /^the (Item|Parent) of /.test(w) ? `(${w})` : w;
  };
  if (a.expect === 'marker') {
    const next = a.value !== undefined ? V(a.value) : (a.marker ?? '');
    return `${mode} ${T(a.target)} has ${a.not ? 'no' : art(next)}${a.value !== undefined ? ` ${V(a.value)}` : ''} ${a.marker}`;
  }
  if (a.expect === 'attribute') {
    if (a.value === undefined)
      return `${mode} ${T(a.target)} has ${a.not ? 'no' : art(a.attr ?? '')} ${quote(a.attr ?? '')} attribute`;
    return `${mode} ${owner(a.target)} ${quote(a.attr ?? '')} attribute is${not} ${V(a.value)}`;
  }
  if (a.tense === 'new') {
    // `has appeared`, `has become` (dropped 21:21): what holds now; the before is a check of its own.
    const now = { ...a, tense: undefined };
    return writeAssert(now);
  }
  if (a.expect === 'none' && a.target) return `${mode} no ${T(a.target).replace(/^the /, '')} exists`;
  if (a.expect === 'dialog')
    return `${mode} the Dialog ${a.op === 'contains' ? 'contains' : 'is'} ${V(a.value)}`;
  if (a.expect === 'resolved') return `${mode} ${V(a.subject)} is${not} resolved`;
  return modern(writeAction(a)).replace(/^ensure there is no (.*)$/, 'ensure no $1 exists');
}

/** The verb of a written step in its form after a named actor (`clicks`). */
function toS(step: string): string {
  const m = /^(verify |try )?([a-z-]+)([\s\S]*)$/.exec(step);
  if (!m) return step;
  const [, mode, verb, rest] = m;
  if (verb === 'ensure') return `${mode ?? ''}ensures${rest}`;
  const s = /(s|x|z|ch|sh)$/.test(verb)
    ? `${verb}es`
    : /[^aeiou]y$/.test(verb)
      ? `${verb.slice(0, -1)}ies`
      : `${verb}s`;
  return `${mode ?? ''}${s}${rest}`;
}

function writeGroup(a: StepAction): string {
  const xs = a.group ?? [];
  const head = a.wrap
    ? `${a.wrap.ifItFails === 'soft' ? 'verify' : 'try'}${a.wrap.as ? ` as ${quote(a.wrap.as)}` : ''}:`
    : a.window !== undefined
      ? `in the last ${duration(a.window)},`
      : '';
  const body = writeLine(xs);
  return head ? `${head} ${body}` : body;
}

/** A plan's actions as one line of the grammar. */
export function writeLine(given: StepAction[], raw?: Plan['raw'], original?: StepAction[]): string {
  // A line read whole and left as it was is written back as typed.
  if (
    raw &&
    original &&
    raw.phrases.length === 1 &&
    !raw.joins.length &&
    JSON.stringify(given) === JSON.stringify(original)
  )
    return raw.phrases[0];
  // An opener's time window is carried by each check after it (`within`), which writes it.
  const actions = given.filter((x) => !(x.verb === 'group' && !x.group?.length && x.window !== undefined));
  if (actions.length !== given.length) raw = undefined;
  const typed = raw && raw.phrases.length === actions.length ? raw : undefined;
  let out = '';
  actions.forEach((a, i) => {
    const same = typed && original?.[i] && JSON.stringify(original[i]) === JSON.stringify(a);
    const text =
      same && typed ? typed.phrases[i] : a.verb === 'custom' ? (typed?.phrases[i] ?? '') : writeStep(a);
    const prev = actions[i - 1];
    const join = a.gesture
      ? ' -> '
      : a.chained
        ? '; '
        : prev?.verb === 'else'
          ? ' '
          : prev?.verb === 'repeat'
            ? prev.each?.colon || prev.endsColon
              ? ': '
              : prev.loop?.kind === 'until'
                ? ' then '
                : ', '
            : prev?.verb === 'context'
              ? prev.endsColon === false
                ? ': '
                : ', '
              : prev?.verb === 'if' || prev?.verb === 'elseif'
                ? ' then '
                : a.verb === 'else' || a.verb === 'elseif'
                  ? ', '
                  : ', then ';
    // A joiner the person chose (the blocks' join dropdown) is kept; otherwise the one the plan says.
    if (i) out += raw?.joins?.[i - 1] ?? (same ? typed?.joins[i - 1] : undefined) ?? join;
    out += text;
  });
  if (actions[actions.length - 1]?.endsColon && !out.trimEnd().endsWith(':')) out += ':';
  return out;
}

/** The writer's name for what it cannot write (for a migration's list). */
export const noWording = (e: unknown): e is NoWording => e instanceof NoWording;

/** For the tests: a description written as the grammar writes it. */
export const writeThing = (d: Description): string => writeTarget(d);
