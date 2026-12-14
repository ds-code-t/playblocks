import { defineOp, type OpDef } from '../registry/index.ts';
import { checkInventory, FLAG_ORDER } from './check.ts';
import { codeWords } from './code.ts';
import { CATEGORIES, DROPPED, ENTRIES, OPEN, UNCOVERED } from './words.ts';
import { grammarCardOps } from './grammarcard.ts';

const READ = {
  input: ['human', 'control'],
  view: ['human', 'full'],
  on: ['cli', 'mcp', 'gui'],
  effect: 'read',
} as const;

export const grammarInventory = defineOp({
  name: 'grammar.inventory',
  summary:
    'The word inventory: every reserved word of the grammar with a meaning, by category, with its forms, similar words, opposite, status and where it was decided',
  tags: READ,
  params: {
    category: { type: 'string', desc: 'only this category' },
    layer: { type: 'string', desc: 'only this layer: structure, grammar or vocabulary' },
    word: { type: 'string', desc: 'only the entries with this written form' },
  },
  run: (i: { category?: string; layer?: string; word?: string }) => {
    const w = i.word?.trim().toLowerCase();
    const categories = CATEGORIES.filter(
      (c) => (!i.category || c.key === i.category) && (!i.layer || c.layer === i.layer),
    );
    const keys = new Set(categories.map((c) => c.key));
    const entries = ENTRIES.filter(
      (e) =>
        keys.has(e.category) &&
        (!w || e.key.toLowerCase() === w || e.forms.some((f) => f.text.toLowerCase() === w)),
    );
    const dropped = w ? DROPPED.filter((d) => d.text.toLowerCase().startsWith(w)) : DROPPED;
    const uncovered = w ? UNCOVERED.filter((u) => u.text.toLowerCase().includes(w)) : UNCOVERED;
    return { categories, entries, dropped, open: OPEN, uncovered };
  },
});

export const grammarCheck = defineOp({
  name: 'grammar.check',
  summary:
    'Check the word inventory: a category with one word, one spelling for two words, similar-word groups, opposites, dropped words still live, and the words the code reads against the inventory',
  tags: READ,
  params: { code: { type: 'boolean', desc: 'compare with the words the code reads (default true)' } },
  run: (i: { code?: boolean }) => {
    const flags = checkInventory(
      CATEGORIES,
      ENTRIES,
      DROPPED,
      i.code === false ? [] : codeWords(),
      UNCOVERED,
    );
    const counts = Object.fromEntries(FLAG_ORDER.map((k) => [k, flags.filter((f) => f.kind === k).length]));
    return { counts, flags };
  },
});

export const ops: OpDef[] = [grammarInventory, grammarCheck, ...grammarCardOps];
