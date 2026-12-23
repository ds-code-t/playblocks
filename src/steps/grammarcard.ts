// The grammar at a glance, for agents, read from the registry of definitions (src/steps/defs.ts):
// grammar.card is the whole language in a few KB, read once and kept by its version code;
// grammar.suggest turns rough words into the exact words and sentence shapes that fit, from each
// word's name, forms and explanation; grammar.words is the registry itself. They are lookup aids:
// they never read or run a step, which only the grammar engine does.
import { createHash } from 'node:crypto';
import { defineOp, kindId, later, type OpContext, type Registry, SURFACES } from '../registry/index.ts';
import { customStepsWritten, plainFill, slotsAlone } from '../backbone/index.ts';
import { customForms, profileChain, stepDefinitions, stepEngine } from './core.ts';
import { CUSTOM_STEP } from './customstep.ts';
import {
  definitionsAnywhere,
  definitionsHere,
  definitionsInForce,
  filterEntries,
  kindsHere,
} from './defs.ts';
import { mapReferences } from '../template/index.ts';

const READ = {
  input: ['control', 'human'],
  view: ['full'],
  on: ['cli', 'mcp', 'gui'],
  effect: 'read',
} as const;

/** Word kinds too big to list whole on the card: a count and a few, the rest by lookup. */
const BIG = new Set(['type', 'valuetype']);

/** The version code of the grammar in force: changes when any word, template or profile word does. */
function grammarVersion(cwd: string, chain = profileChain()): string {
  const d = stepDefinitions(cwd, chain);
  return createHash('sha256')
    .update(JSON.stringify([d.templates, d.words, d.members, customForms(cwd)]))
    .digest('hex')
    .slice(0, 12);
}

const grammarCard = defineOp({
  name: 'grammar.card',
  group: 'grammar',
  summary:
    'The whole step language in a few KB, from the registry of definitions in force (shipped, project and profile words): the step shapes with an example each, the custom steps of the project, every word kind with its words, how many of each other kind there are, and a version code. Read it once and keep it; read it again only when the version code changes',
  example: 'npx playblocks grammar.card --since 3f2a9c1b7d4e',
  tags: READ,
  params: {
    full: { type: 'boolean', desc: 'list every element type and value type too (much longer)' },
    since: {
      type: 'string',
      desc: 'the version code you hold: the reply is only "same" when nothing changed',
    },
  },
  run(i: { full?: boolean; since?: string }, ctx) {
    const c = ctx as OpContext;
    const chain = profileChain();
    const version = grammarVersion(c.cwd, chain);
    if (i.since && i.since === version) return { version, same: true };
    const reg = c.services.registry as Registry | undefined;
    const entries = definitionsHere(c.cwd, chain.at(-1), { ops: reg ? reg.list(SURFACES.agent) : [] });
    const d = stepDefinitions(c.cwd, chain);
    const words: Record<string, string | string[]> = {};
    for (const k of d.kinds) {
      const list = entries.filter((e) => e.kind === k.id).map((e) => e.key);
      if (!list.length) continue;
      words[k.id] =
        BIG.has(k.id) && !i.full
          ? `${list.length}: ${list.slice(0, 12).join(', ')} … (grammar.words --kind ${k.id})`
          : list;
    }
    const wordKinds = new Set(d.kinds.map((k) => k.id));
    const others: Record<string, number> = {};
    for (const e of entries)
      if (!wordKinds.has(e.kind) && !['template', 'word kind', CUSTOM_STEP].includes(e.kind))
        others[e.kind] = (others[e.kind] ?? 0) + 1;
    const steps = entries.filter(
      (e) => e.kind === 'template' && d.templates.find((t) => t.id === e.key)?.makes === 'Step',
    );
    const own = customForms(c.cwd);
    return {
      version,
      profiles: chain,
      steps: steps.map((e) => ({
        shape: d.templates.find((t) => t.id === e.key)!.pattern,
        example: e.example,
      })),
      // The project's own steps, by their words and slots, each with a line that writes it.
      ...(own.length
        ? { customSteps: own.map(({ name, line, about }) => ({ step: name, example: line, about })) }
        : {}),
      words,
      also: others,
      more: 'grammar.words --kind <kind> [--find <text>]; grammar.lookup <word|kind|template>; grammar.suggest <rough words>; grammar.read <line>',
    };
  },
});

const tokens = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/[\s-]+/)
    .filter((t) => t.length > 1);
const STOP = new Set([
  'the',
  'to',
  'of',
  'and',
  'it',
  'is',
  'an',
  'need',
  'want',
  'do',
  'on',
  'in',
  'for',
  'my',
  'some',
  'something',
  'thing',
  'until',
  'what',
  'how',
  'that',
  'this',
  'with',
  'when',
]);

const grammarSuggest = defineOp({
  name: 'grammar.suggest',
  group: 'grammar',
  summary:
    'Rough words in ("double click", "I need to wait"), the exact words of the grammar in force and the step shapes that fit out, ranked from the registry of definitions: each word\'s key, its forms and aliases, and what it is (its explanation), each with its example; a writing aid that never reads a step',
  example: 'npx playblocks grammar.suggest "wait until the spinner is gone"',
  tags: READ,
  params: {
    text: { type: 'string', required: true, pos: 0, desc: 'what you want to say, in your own words' },
    kind: { type: 'string', desc: 'only words of this kind (verb, state, relation, adverb …)' },
    limit: { type: 'number', default: 8 },
  },
  async run(i: { text: string; kind?: string; limit?: number }, ctx) {
    const c = ctx as OpContext;
    const chain = profileChain();
    const d = stepDefinitions(c.cwd, chain);
    const wordKinds = new Set(d.kinds.map((k) => k.id));
    const entries = definitionsHere(c.cwd, chain.at(-1)).filter(
      (e) => wordKinds.has(e.kind) || e.kind === CUSTOM_STEP,
    );
    const want = tokens(i.text).filter((t) => !STOP.has(t));
    const phrase = i.text.toLowerCase().trim();
    const kind = i.kind ? kindId(i.kind) : undefined;
    const hits = (text: string) => {
      const t = tokens(text);
      return want.filter((w) =>
        t.some((x) => x === w || (w.length > 3 && x.length > 3 && (x.startsWith(w) || w.startsWith(x)))),
      ).length;
    };
    const ranked: { word: string; kind: string; points: number; why: string[]; example: string }[] = [];
    for (const e of entries) {
      if (kind && e.kind !== kind) continue;
      const w = [...d.words, ...(d.members ?? [])].find((x) => x.key === e.key && x.kind === e.kind);
      const names = [e.key, ...Object.values(w?.forms ?? {}), ...(w?.aliases ?? []).map((a) => a.text)];
      const why: string[] = [];
      let points = 0;
      if (names.some((n) => n.toLowerCase() === phrase)) {
        points += 10;
        why.push('the word itself');
      }
      const byName = Math.max(...names.map(hits));
      if (byName) {
        points += 3 * byName;
        why.push('its name or a form');
      }
      const byAbout = hits(e.about);
      if (byAbout) {
        points += byAbout;
        why.push('what it is');
      }
      if (points) ranked.push({ word: e.key, kind: e.kind, points, why, example: e.example });
    }
    ranked.sort((a, b) => b.points - a.points || a.word.localeCompare(b.word));
    const words = ranked
      .slice(0, i.limit ?? 8)
      .map((s) => ({ word: s.word, kind: s.kind, why: s.why.join('; '), example: s.example }));
    // The step shapes whose example uses one of those words.
    const top = new Set(words.map((w) => w.word));
    const shapes = d.templates
      .filter((t) => t.example && tokens(t.example).some((x) => top.has(x)))
      .slice(0, 4)
      .map((t) => ({ template: t.id, shape: t.pattern, example: t.example }));
    return { words, ...(shapes.length ? { shapes } : {}), next: 'grammar.read "<your line>" checks it' };
  },
});

const grammarWords = defineOp({
  name: 'grammar.words',
  group: 'grammar',
  summary:
    'Every definition of the program, from the one registry: words, templates, word kinds, element types, value types, states, settings, signals, triggers, services, secret fields and operations, each with what it is, an example and where it is defined (PlayBlocks, the project, a profile) or removed. Everything defined anywhere, or with --here what is in force for a profile. The one place to ask what exists',
  example: 'npx playblocks grammar.words --kind verb --find click',
  tags: READ,
  params: {
    kind: {
      type: 'string',
      desc: 'only entries of this kind (verb, element type, value type, state, template, setting, operation, …)',
    },
    from: { type: 'string', desc: 'only entries defined here: PlayBlocks, project, or a profile name' },
    find: { type: 'string', desc: 'only entries whose key contains this text' },
    here: {
      type: 'boolean',
      desc: "only what is in force (for --profile, or the setting's profile), each key once",
    },
    profile: {
      type: 'string',
      desc: "with --here: the profile (Pega/Claims); the project's default otherwise",
    },
    layers: {
      type: 'boolean',
      desc: "with --here: each entry's where lists every layer of the chain that defines it, innermost (the one in force) first",
    },
    plain: { type: 'boolean', desc: 'just the keys' },
  },
  async run(
    i: {
      kind?: string;
      from?: string;
      find?: string;
      here?: boolean;
      profile?: string;
      layers?: boolean;
      plain?: boolean;
    },
    ctx,
  ) {
    const c = ctx as OpContext;
    const reg = c.services.registry as Registry | undefined;
    const ops = reg ? reg.list(SURFACES.agent) : [];
    try {
      (await later(() => import('./profiles.ts'))).needDefinitions(c.cwd);
    } catch {}
    const here = i.profile || profileChain().slice(-1)[0];
    const all =
      i.here || i.profile
        ? i.layers
          ? definitionsInForce(c.cwd, here, { ops }).map(({ entry, layers }) => ({ ...entry, where: layers }))
          : definitionsHere(c.cwd, here, { ops })
        : definitionsAnywhere(c.cwd, { ops });
    const entries = filterEntries(all, i);
    if (i.plain) return { count: entries.length, keys: entries.map((e) => e.key) };
    // Every kind in force, each with the name people say for it and, for a kind of words, its layer.
    const kinds = kindsHere(c.cwd).map((k) => ({
      key: k.id,
      ...(k.layer ? { layer: k.layer } : {}),
      about: k.about,
      ...(k.said ? { name: k.said } : {}),
    }));
    return { count: entries.length, ...(i.kind ? {} : { kinds }), entries };
  },
});

const grammarExplain = defineOp({
  name: 'grammar.explain',
  group: 'grammar',
  summary:
    "Each word of a line with what it is and an example, from the registry of definitions in force: what Block info and a block's hover show. It looks the words up and never reads or runs the step",
  example: 'npx playblocks grammar.explain \'verify the "Total" Text loosely contains "40"\'',
  tags: READ,
  params: {
    text: { type: 'string', required: true, pos: 0, desc: 'a line, or a part of one' },
  },
  run(i: { text: string }, ctx) {
    const c = ctx as OpContext;
    const chain = profileChain();
    const engine = stepEngine(c.cwd, chain);
    const { ownsNext } = engine;
    const { lexicon, capitals, members } = engine.compiled;
    const entries = new Map(definitionsHere(c.cwd, chain.at(-1)).map((e) => [`${e.kind}\u0000${e.key}`, e]));
    // The words outside quotes, patterns and references, each looked up by its longest spelling: a member
    // where one stands (after a possessive, `its`, `their` and `whose`), else the word it is.
    const plain = mapReferences(
      slotsAlone(i.text, (step, k) => plainFill(engine, step, k)),
      () => ' ',
    ).replace(/"(?:[^"\\]|\\.)*"|(?<![\w})])'[^']*'|\/(?:[^/\\]|\\.)+\//g, ' ');
    const ws = plain.match(/[A-Za-z][\w-]*|(?<=\w)'s?(?![\w-])/g) ?? [];
    // A custom step is one piece, whatever words it is made of; what fills its slots is the line's own.
    const own = customForms(c.cwd);
    const words: { text: string; word: string; kind: string; about: string; example: string }[] =
      customStepsWritten(i.text).flatMap((key) => {
        const s = own.find((x) => x.key === key);
        return s ? [{ text: key, word: s.name, kind: CUSTOM_STEP, about: s.about, example: s.line }] : [];
      });
    for (let k = 0; k < ws.length; ) {
      let hit: { text: string; info: { key: string; kind: string } } | undefined;
      for (let n = Math.min(5, ws.length - k); n >= 1 && !hit; n--) {
        const text = ws.slice(k, k + n).join(' ');
        const before = ws[k - 1] ?? '';
        const owned = before.startsWith("'") || ownsNext.has(lexicon.get(before)?.term ?? '');
        const e = (owned && members.get(text)) || (lexicon.get(text.toLowerCase()) ?? capitals.get(text));
        if (e?.info) hit = { text, info: e.info };
      }
      if (!hit) {
        k++;
        continue;
      }
      k += hit.text.split(' ').length;
      const e = entries.get(`${hit.info.kind}\u0000${hit.info.key}`);
      if (e && !words.some((w) => w.word === e.key && w.kind === e.kind))
        words.push({ text: hit.text, word: e.key, kind: e.kind, about: e.about, example: e.example });
    }
    return { words };
  },
});

export const grammarCardOps = [grammarCard, grammarSuggest, grammarWords, grammarExplain];
