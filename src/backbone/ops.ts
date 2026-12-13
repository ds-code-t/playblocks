// The backbone's commands: `npx playblocks grammar.prove`, `grammar.lookup`, `grammar.read`,
// `grammar.templates`. They read the shipped definitions and change nothing.
import { defineOp, type OpDef } from '../registry/index.ts';
import { DEFINITIONS } from './definitions.ts';
import { read, show } from './engine.ts';
import { type Hit, indexOf, lookup, makesOf } from './lookup.ts';
import { engineFor, prove } from './prove.ts';

const READ = {
  input: ['human', 'control'],
  view: ['human', 'full'],
  on: ['cli', 'mcp', 'gui'],
  effect: 'read',
} as const;

/** One line a person can read for each thing found. */
function brief(h: Hit): string {
  switch (h.is) {
    case 'word': {
      const forms = h.forms
        .map((f) => `${f.role} "${f.text}"${f.tags ? ` (${f.tags.join(', ')})` : ''}`)
        .join(', ');
      const fills = h.fills.map((f) => f.id).join(', ');
      const open = h.open.map((f) => f.id).join(', ');
      return [
        `"${h.text}": the ${h.role} form of the ${h.kind} "${h.key}" (${h.layer}; ${h.job})`,
        `where: ${h.where}`,
        `forms: ${forms}`,
        fills ? `fills: ${fills}` : '',
        open ? `open to its kind: ${open}` : '',
        h.fixed ? `fixed: ${h.fixed}` : '',
        h.note ?? '',
      ]
        .filter(Boolean)
        .join(' · ');
    }
    case 'fixed word':
      return `"${h.text}": a fixed word of the grammar${h.what ? `. ${h.what}` : ''} · in: ${h.templates.map((t) => t.id).join(', ')}`;
    case 'template':
      return `${h.template.id}: a template that makes ${h.template.makes} · ${h.template.pattern} · ${h.template.what}${h.template.example ? ` · e.g. ${h.template.example}` : ''}${h.words.length ? ` · filled by: ${h.words.map((w) => w.key).join(', ')}` : ''}`;
    case 'family':
      return `${h.id}: a family of templates (${h.templates.map((t) => t.id).join(', ')}) · filled by: ${h.words.join(', ')}`;
    case 'kind':
      return `${h.id}: a kind of word (${h.layer}; ${h.job}) · forms: ${h.roles.map((r) => r.id).join(', ')} · words: ${h.words.join(', ')}`;
    case 'slot':
      return `${h.name}: built by ${h.madeBy.map((t) => t.id).join(', ')}${h.usedIn.length ? ` · taken by: ${h.usedIn.join(', ')}` : ''}`;
    case 'lexeme':
      return `${h.name}: ${h.what} e.g. ${h.example}`;
    case 'joiner class':
      return `${h.name}: a joiner class · ${h.what} (${h.begins.join(', ')})`;
  }
}

export const grammarProve = defineOp({
  name: 'grammar.prove',
  summary:
    'Prove the grammar backbone: build the parser from the templates and words and report every conflict, naming the words or templates that collide; answers from the proof kept in Git when no definition changed',
  tags: READ,
  params: {
    force: { type: 'boolean', desc: 'build and check even when the kept proof has the same hash' },
    tables: {
      type: 'string',
      enum: ['lalr', 'lr1'],
      desc: 'which tables to build: lalr (default, small) or lr1 (the exact ones, much larger)',
    },
  },
  run: (i: { force?: boolean; tables?: 'lalr' | 'lr1' }) => {
    const r = prove(DEFINITIONS, { force: i.force, mode: i.tables });
    return {
      ok: r.ok,
      proved: r.ok
        ? `every line has at most one reading (${r.from === 'stored' ? 'the proof kept in Git has this hash' : `built now, ${r.counts.states} states, no conflict`})`
        : `${r.problems.length + r.examples.problems.length} problems`,
      hash: r.hash,
      from: r.from,
      stored: r.stored,
      mode: r.mode,
      counts: r.counts,
      examples: `${r.examples.read} of ${r.examples.of} read; ${r.examples.refused} of ${r.examples.refusedOf} refused as they should be`,
      problems: [...r.problems, ...r.examples.problems],
    };
  },
});

export const grammarLookup = defineOp({
  name: 'grammar.lookup',
  summary:
    'Look up any word, form, alias, fixed word, mark, template, family, kind or slot of the grammar backbone: what it is, its forms, and the templates it fills',
  tags: READ,
  params: {
    word: {
      type: 'string',
      required: true,
      pos: 0,
      desc: 'what to look up, e.g. contains, "more than", then, claimverb, relation, Claim',
    },
  },
  run: (i: { word: string }) => {
    const a = lookup(i.word, indexOf());
    return {
      query: a.query,
      found: a.hits.length,
      brief: a.hits.length
        ? a.hits.map(brief)
        : [`nothing is called "${a.query}"${a.near.length ? `; close: ${a.near.join(', ')}` : ''}`],
      hits: a.hits,
      near: a.near,
    };
  },
});

export const grammarRead = defineOp({
  name: 'grammar.read',
  summary:
    'Read one line with the grammar backbone: its one reading, or where it stops and what could stand there',
  tags: READ,
  params: {
    line: { type: 'string', required: true, pos: 0, desc: 'the line to read' },
  },
  run: (i: { line: string }) => {
    const r = read(engineFor(), i.line);
    if (!r.ok)
      return {
        ok: false,
        at: r.at,
        stopsAt: i.line.slice(r.at, r.at + 24),
        message: r.message,
        couldBe: r.expected,
      };
    return { ok: true, shown: show(r.reading), needsBefore: r.needsBefore, reading: r.reading };
  },
});

export const grammarTemplates = defineOp({
  name: 'grammar.templates',
  summary:
    'List the templates of the grammar backbone, all or those that make one thing or are filled by one kind',
  tags: READ,
  params: {
    makes: { type: 'string', desc: 'only the templates that make this (Claim, Filter, Action …)' },
    kind: { type: 'string', desc: 'only the templates the words of this kind fill' },
  },
  run: (i: { makes?: string; kind?: string }) => {
    const ts = DEFINITIONS.templates.filter(
      (t) =>
        (!i.makes ||
          makesOf(t).some((m) => m.toLowerCase() === i.makes?.toLowerCase()) ||
          t.makes.replace('@', '').toLowerCase() === i.makes.toLowerCase()) &&
        (!i.kind || t.boundTo === i.kind),
    );
    return {
      count: ts.length,
      templates: ts.map((t) => ({
        id: t.id,
        makes: t.makes,
        pattern: t.pattern,
        what: t.what,
        example: t.example,
        family: t.family,
        filledBy: t.boundTo,
      })),
    };
  },
});

export const ops: OpDef[] = [grammarProve, grammarLookup, grammarRead, grammarTemplates];
