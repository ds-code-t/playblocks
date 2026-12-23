// The kinds of operand a query is made of, defined once: what each is called, how it is written
// (its prefix), what it costs to run, and whether it needs a saved snapshot. The live page's engine
// (src/steps/pagequery.ts), the snapshot's (src/snapshot/select.ts) and the Workbench's query blocks
// (through phrases.schema) all read this table; each engine reads an operand's value its own way.
import type { Cost } from './eval.ts';
import { tokenize } from './parse.ts';

interface OperandKind {
  /** Its id: what the engines and the blocks call it. */
  kind: string;
  /** Its plain name, for people. */
  label: string;
  /** How it is written in front of its value ('' for an element description). */
  prefix: string;
  /** What marks an operand of this kind (the first kind that matches is the one). */
  pattern: RegExp;
  /** How dear it is to run: inside an AND, cheaper operands run first. */
  cost: Cost;
  /** Only a saved snapshot (with its screenshot) can run it; a live page takes one first. */
  snapshot?: true;
  about: string;
  example: string;
}

export const OPERANDS: OperandKind[] = [
  {
    kind: 'desc',
    label: 'element',
    prefix: '',
    pattern: /^(?!)/,
    cost: 'index',
    about: 'An element described as a step describes it: its type, its words, its states.',
    example: 'the "Save" Button',
  },
  {
    kind: 'role',
    label: 'role',
    prefix: 'role=',
    pattern: /^role=/,
    cost: 'index',
    about: 'An accessibility role, with its name when given (name*= for part of it).',
    example: 'role=button[name="Save"]',
  },
  {
    kind: 'text',
    label: 'text',
    prefix: 'text=',
    pattern: /^text=/,
    cost: 'index',
    about: 'The smallest element holding the text; quoted, the whole text exactly.',
    example: 'text="Order placed"',
  },
  {
    kind: 'css',
    label: 'css',
    prefix: 'css=',
    pattern: /^css[=:]/,
    cost: 'dom',
    about: 'A CSS selector.',
    example: 'css=.btn-primary',
  },
  {
    kind: 'xpath',
    label: 'xpath',
    prefix: 'xpath=',
    pattern: /^(xpath[13]?=|\(*\/)/,
    cost: 'dom',
    about: 'An XPath (xpath1= or xpath3= to choose the engine; XPath 3 runs on a snapshot).',
    example: 'xpath=//table//tr[2]',
  },
  {
    kind: 'fg',
    label: 'text colour',
    prefix: 'fg~',
    pattern: /^fg~/i,
    cost: 'style',
    about: 'Text drawn in a colour, within a colour distance (default 10).',
    example: 'fg~#d32f2f<12',
  },
  {
    kind: 'bg',
    label: 'background',
    prefix: 'bg~',
    pattern: /^bg~/i,
    cost: 'style',
    about: 'A background colour, within a colour distance (default 10).',
    example: 'bg~yellow',
  },
  {
    kind: 'image',
    label: 'image',
    prefix: 'image=',
    pattern: /^image=/i,
    cost: 'pixels',
    snapshot: true,
    about: 'Where a picture shows on the screen, at a likeness from 0 to 1.',
    example: 'image=icons/save.png@0.8',
  },
  {
    kind: 'paint',
    label: 'painted',
    prefix: 'paint~',
    pattern: /^paint~/i,
    cost: 'pixels',
    snapshot: true,
    about: 'An element whose pixels are mostly a colour (a share, default 30%).',
    example: 'paint~#d32f2f<10>40%',
  },
  {
    kind: 'severity',
    label: 'severity',
    prefix: 'severity=',
    pattern: /^severity=/i,
    cost: 'index',
    about: 'A message by how serious it is: error, warning, info or success.',
    example: 'severity=error',
  },
  {
    kind: 'words',
    label: "a type's words",
    prefix: 'words=',
    pattern: /^words=/,
    cost: 'index',
    about: "The elements of a type that the quoted words reach by the type's routes.",
    example: 'words=Textbox:"Email"',
  },
  {
    kind: 'ref',
    label: 'a snapshot ref',
    prefix: 'ref=',
    pattern: /^ref=/,
    cost: 'index',
    snapshot: true,
    about: 'One element of a saved snapshot, by its ref.',
    example: 'ref=e12',
  },
  {
    kind: 'builtin',
    label: 'a built-in meaning',
    prefix: 'builtin:',
    pattern: /^builtin:/,
    cost: 'index',
    about: "A state's built-in meaning, in a type's state slot.",
    example: 'builtin:pickable',
  },
  {
    kind: 'named',
    label: 'named',
    prefix: '@',
    pattern: /^@[\w.-]+$/,
    cost: 'index',
    about: 'A named selector, its query written once (selector()).',
    example: '@SaveButton',
  },
];

const DESC = OPERANDS[0];

/** The kind of an operand: the first whose pattern matches, else an element description. */
export function operandKind(src: string): OperandKind {
  const s = src.trim();
  return OPERANDS.find((k) => k.pattern.test(s)) ?? DESC;
}

/**
 * Whether a text that may be a CSS selector or a query is written as a query: it has an operand of a
 * kind, or an operator, outside the brackets and quotes of a selector.
 */
export function looksLikeQuery(text: string): boolean {
  try {
    return tokenize(text).some((t) => t.t !== 'operand' || operandKind(t.src) !== DESC);
  } catch {
    // Its brackets or quotes do not close, so where an operator stands cannot be told.
    return operandKind(text) !== DESC;
  }
}
