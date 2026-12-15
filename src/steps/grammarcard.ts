// The grammar at a glance, for agents (Dan, voice, 2026-12-14 4:41 to 4:43 PM, locked 4:44 PM):
// grammar.card is the whole language in a few KB, read once and kept by its version code;
// grammar.suggest turns rough words into the exact words and sentence shapes that fit. Both are
// lookup aids built from the grammar in force (shipped, project and profile words). They never read
// or run a step: steps are read only by the grammar engine.
import { createHash } from 'node:crypto';
import { defineOp, type OpContext } from '../registry/index.ts';
import { DEFINITIONS } from '../backbone/index.ts';
import { profileChain, stepDefinitions } from './core.ts';
import { profileNames } from './profiles.ts';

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

/** One word as it stands in the project: what kind it is, and every place that defines or removes it. */
export interface DefinedWord {
  word: string;
  kind: string;
  /** Where it is defined: "PlayBlocks", "project", or "profile <name>". */
  from: string[];
  /** Profiles that remove it. */
  removedIn?: string[];
}

/**
 * Every word defined anywhere in the project, in one flat list: PlayBlocks' own, the project's
 * grammar file, and every profile's. The one place to ask what words exist; nothing else keeps a list.
 */
export function definedWords(cwd: string): DefinedWord[] {
  const id = (w: { key: string; kind: string }) => `${w.kind}\u0000${w.key}`;
  const out = new Map<string, DefinedWord>();
  const keysOf = (ws: { key: string; kind: string }[]) => new Set(ws.map(id));
  const shipped = DEFINITIONS.words;
  for (const w of shipped) out.set(id(w), { word: w.key, kind: w.kind, from: ['PlayBlocks'] });
  const seen = (chain: string[]) => stepDefinitions(cwd, chain).words;
  const chains: { label: string; chain: string[]; parent: string[] | undefined }[] = [
    { label: 'project', chain: ['default'], parent: undefined },
    ...profileNames(cwd)
      .filter((n) => n !== 'default')
      .map((n) => {
        const parts = n.split('/');
        const chain = ['default', ...parts.map((_, i) => parts.slice(0, i + 1).join('/'))];
        return { label: `profile ${n}`, chain, parent: chain.slice(0, -1) };
      }),
  ];
  for (const c of chains) {
    const now = seen(c.chain);
    const before = c.parent ? keysOf(seen(c.parent)) : keysOf(shipped);
    for (const w of now)
      if (!before.has(id(w))) {
        const e = out.get(id(w)) ?? { word: w.key, kind: w.kind, from: [] };
        e.from.push(c.label);
        out.set(id(w), e);
      }
    const after = keysOf(now);
    for (const k of before)
      if (!after.has(k) && out.has(k)) {
        const e = out.get(k)!;
        e.removedIn = [...(e.removedIn ?? []), c.label];
      }
  }
  return [...out.values()].sort((a, b) => a.word.localeCompare(b.word) || a.kind.localeCompare(b.kind));
}

export const grammarWords = defineOp({
  name: 'grammar.words',
  summary:
    "Every word defined anywhere in the project, in one flat list: PlayBlocks' own, the project's grammar file and every profile's, each with its kind and where it is defined or removed. The one place to ask what words exist",
  tags: READ,
  params: {
    kind: { type: 'string', desc: 'only words of this kind (verb, type, state, …)' },
    from: { type: 'string', desc: 'only words defined here: PlayBlocks, project, or a profile name' },
    find: { type: 'string', desc: 'only words containing this text' },
    plain: { type: 'boolean', desc: 'just the words, one string each' },
  },
  run(i: { kind?: string; from?: string; find?: string; plain?: boolean }, ctx) {
    const cwd = (ctx as OpContext).cwd;
    let words = definedWords(cwd);
    if (i.kind) words = words.filter((w) => w.kind === i.kind);
    if (i.from) {
      const f = i.from.toLowerCase();
      words = words.filter((w) =>
        w.from.some((x) => x.toLowerCase() === f || x.toLowerCase() === `profile ${f}`),
      );
    }
    if (i.find) words = words.filter((w) => w.word.toLowerCase().includes(i.find!.toLowerCase()));
    const kinds = stepDefinitions(cwd, ['default']).kinds.map((k) => ({
      key: k.id,
      layer: k.layer,
      job: k.job,
    }));
    return i.plain
      ? { count: words.length, words: words.map((w) => w.word) }
      : { count: words.length, kinds, words };
  },
});

export const grammarCardOps = [grammarCard, grammarSuggest, grammarWords];
