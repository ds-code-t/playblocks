// The grammar at a glance, for agents:
// grammar.card is the whole language in a few KB, read once and kept by its version code;
// grammar.suggest turns rough words into the exact words and sentence shapes that fit. Both are
// lookup aids built from the grammar in force (shipped, project and profile words). They never read
// or run a step: steps are read only by the grammar engine.
import { createHash } from 'node:crypto';
import {
  DEF_KINDS,
  defineOp,
  KIND_NAMES,
  type OpContext,
  type Registry,
  SURFACES,
} from '../registry/index.ts';
import { profileChain, stepDefinitions } from './core.ts';
import { definitionsAnywhere, definitionsHere, filterEntries } from './defs.ts';

const READ = {
  input: ['control', 'human'],
  view: ['full'],
  on: ['cli', 'mcp', 'gui'],
  effect: 'read',
} as const;

/** Word kinds too big to list whole on the card: a count and a few, the rest by lookup. */
const BIG = new Set(['type', 'valuetype']);

/** The version code of the grammar in force: changes when any word, template or profile word does. */
export function grammarVersion(cwd: string, chain = profileChain()): string {
  const d = stepDefinitions(cwd, chain);
  return createHash('sha256')
    .update(JSON.stringify([d.templates, d.words]))
    .digest('hex')
    .slice(0, 12);
}

export const grammarCard = defineOp({
  name: 'grammar.card',
  summary:
    'The whole step language in a few KB, from the grammar in force (shipped, project and profile words): the step shapes, every word kind with its words, and a version code. Read it once and keep it; read it again only when the version code changes',
  tags: READ,
  params: {
    full: { type: 'boolean', desc: 'list every element type and value type too (much longer)' },
    since: {
      type: 'string',
      desc: 'the version code you hold: the reply is only "same" when nothing changed',
    },
  },
  run(i: { full?: boolean; since?: string }, ctx) {
    const chain = profileChain();
    const version = grammarVersion((ctx as OpContext).cwd, chain);
    if (i.since && i.since === version) return { version, same: true };
    const d = stepDefinitions((ctx as OpContext).cwd, chain);
    const byKind = new Map<string, string[]>();
    for (const w of d.words) byKind.set(w.kind, [...(byKind.get(w.kind) ?? []), w.key]);
    const words: Record<string, string | string[]> = {};
    for (const k of d.kinds) {
      const list = byKind.get(k.id);
      if (!list?.length) continue;
      words[k.id] =
        BIG.has(k.id) && !i.full
          ? `${list.length}: ${list.slice(0, 12).join(', ')} … (words.list, grammar.lookup ${k.id})`
          : list;
    }
    return {
      version,
      profiles: chain,
      steps: d.templates
        .filter((t) => t.makes === 'Step')
        .map((t) => ({ shape: t.pattern, example: t.example })),
      words,
      more: 'grammar.lookup <word|kind|template>; grammar.suggest <rough words>; grammar.read <line>; wb.blocks (block kinds)',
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
]);

export const grammarSuggest = defineOp({
  name: 'grammar.suggest',
  summary:
    'Rough words in ("double click", "I need to wait"), the exact words of the grammar in force and the step shapes that fit out, ranked, from the words, their forms and aliases, the retired spellings and the inventory notes; a writing aid that never reads a step',
  tags: READ,
  params: {
    text: { type: 'string', required: true, pos: 0, desc: 'what you want to say, in your own words' },
    kind: { type: 'string', desc: 'only words of this kind (verb, state, relation, adverb …)' },
    limit: { type: 'number', default: 8 },
  },
  async run(i: { text: string; kind?: string; limit?: number }, ctx) {
    const d = stepDefinitions((ctx as OpContext).cwd);
    const want = tokens(i.text).filter((t) => !STOP.has(t));
    const phrase = i.text.toLowerCase().trim();
    const score = new Map<string, { word: string; kind: string; points: number; why: string[] }>();
    const add = (word: string, kind: string, points: number, why: string) => {
      if (i.kind && kind !== i.kind) return;
      const k = `${kind}:${word}`;
      const s = score.get(k) ?? { word, kind, points: 0, why: [] };
      s.points += points;
      if (!s.why.includes(why)) s.why.push(why);
      score.set(k, s);
    };
    const hits = (text: string) => {
      const t = tokens(text);
      return want.filter((w) =>
        t.some((x) => x === w || (w.length > 3 && x.length > 3 && (x.startsWith(w) || w.startsWith(x)))),
      ).length;
    };
    for (const w of d.words) {
      const names = [w.key, ...Object.values(w.forms ?? {}), ...(w.aliases ?? []).map((a) => a.text)];
      if (names.some((n) => n.toLowerCase() === phrase)) add(w.key, w.kind, 10, 'the word itself');
      const n = Math.max(...names.map(hits));
      if (n) add(w.key, w.kind, 3 * n, 'its name or a form');
    }
    const ranked = [...score.values()].sort((a, b) => b.points - a.points || a.word.localeCompare(b.word));
    const words = ranked
      .slice(0, i.limit ?? 8)
      .map((s) => ({ word: s.word, kind: s.kind, why: s.why.join('; ') }));
    // The step shapes whose example uses one of those words.
    const top = new Set(words.map((w) => w.word));
    const shapes = d.templates
      .filter((t) => t.example && tokens(t.example).some((x) => top.has(x)))
      .slice(0, 4)
      .map((t) => ({ template: t.id, shape: t.pattern, example: t.example }));
    return { words, ...(shapes.length ? { shapes } : {}), next: 'grammar.read "<your line>" checks it' };
  },
});

export const grammarWords = defineOp({
  name: 'grammar.words',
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
    plain: { type: 'boolean', desc: 'just the keys' },
  },
  async run(
    i: { kind?: string; from?: string; find?: string; here?: boolean; profile?: string; plain?: boolean },
    ctx,
  ) {
    const c = ctx as OpContext;
    const reg = c.services.registry as Registry | undefined;
    const ops = reg ? reg.list(SURFACES.agent) : [];
    try {
      await (await import('./session.ts')).loadSelectorFiles(c.cwd);
    } catch {}
    const all =
      i.here || i.profile
        ? definitionsHere(c.cwd, i.profile || profileChain().slice(-1)[0], { ops })
        : definitionsAnywhere(c.cwd, { ops });
    const entries = filterEntries(all, i);
    if (i.plain) return { count: entries.length, keys: entries.map((e) => e.key) };
    const wordKinds = stepDefinitions(c.cwd, ['default']).kinds.map((k) => ({
      key: k.id,
      layer: k.layer,
      about: k.about,
    }));
    const kinds = [
      ...wordKinds.map((k) => (KIND_NAMES[k.key] ? { ...k, name: KIND_NAMES[k.key] } : k)),
      ...DEF_KINDS.filter((k) => !wordKinds.some((w) => w.key === k.id)).map((k) => ({
        key: k.id,
        about: k.about,
      })),
    ];
    return { count: entries.length, ...(i.kind ? {} : { kinds }), entries };
  },
});

export const grammarCardOps = [grammarCard, grammarSuggest, grammarWords];
