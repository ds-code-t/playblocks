// Reusable step sentences: grammar and parser. A sentence becomes a plan: phrases (for
// phrase rows in the editor) and actions (what runs).
import { type Description, formatDescription, parseDescription, tokenize } from '../describe/index.ts';
import { PbError } from '../registry/index.ts';

export type Verb =
  | 'navigate'
  | 'click'
  | 'dblclick'
  | 'rightclick'
  | 'hover'
  | 'enter'
  | 'overwrite'
  | 'clear'
  | 'select'
  | 'check'
  | 'uncheck'
  | 'press'
  | 'scroll'
  | 'attach'
  | 'wait'
  | 'assert'
  | 'save'
  | 'custom';

export type Target = Description | { it: true };

export interface StepAction {
  verb: Verb;
  target?: Target;
  /** Text, URL, option, key, or file (may contain {{...}}). */
  value?: string;
  /** ensure = hard check, verify = soft check. */
  check?: 'ensure' | 'verify';
  /** What is checked: visible, hidden, enabled, disabled, checked, unchecked, focused, contains, text, value, title, url. */
  expect?: string;
  /** contains or is, for title and URL checks. */
  op?: 'is' | 'contains';
  saveAs?: string;
  direction?: 'up' | 'down';
  amount?: number;
  ms?: number;
  gone?: boolean;
  /** For custom steps: the regex groups. */
  args?: string[];
  custom?: string;
}

export interface Phrase {
  kind: 'action' | 'target' | 'value' | 'context' | 'joiner' | 'check';
  text: string;
}

export interface Plan {
  sentence: string;
  actions: StepAction[];
  phrases: Phrase[];
}

export interface CustomStep {
  name: string;
  pattern: RegExp;
}

const custom: CustomStep[] = [];

/** Register a project sentence. The pattern must match a whole phrase. */
export function registerSentence(name: string, pattern: RegExp): void {
  custom.push({ name, pattern: new RegExp(`^(?:${pattern.source})$`, pattern.flags.replace('g', '')) });
}

const Q = String.raw`"((?:\\.|[^"\\])*)"`;
const unq = (s: string) => s.replace(/\\(.)/g, '$1');

/** Split a sentence into phrases at ", then", " then", " and then", and " and <verb>" outside quotes. */
export function splitPhrases(sentence: string): string[] {
  const parts: string[] = [];
  let cur = '';
  const toks = tokenize(sentence);
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i];
    const w = t.quoted ? '' : t.text.toLowerCase().replace(/,$/, '');
    const next = toks[i + 1];
    const nw = next && !next.quoted ? next.text.toLowerCase() : '';
    const isVerb = (x: string) => VERB_WORDS.has(x);
    if (!t.quoted && (w === 'then' || (w === 'and' && (nw === 'then' || isVerb(nw))))) {
      if (w === 'and' && nw === 'then') i++;
      parts.push(cur.trim().replace(/,$/, ''));
      cur = '';
      continue;
    }
    cur += `${t.quoted ? JSON.stringify(t.text) : t.text} `;
  }
  if (cur.trim()) parts.push(cur.trim().replace(/,$/, ''));
  return parts.filter(Boolean);
}

const VERB_WORDS = new Set([
  'navigate',
  'go',
  'open',
  'visit',
  'click',
  'double',
  'double-click',
  'right',
  'right-click',
  'hover',
  'enter',
  'type',
  'overwrite',
  'clear',
  'select',
  'check',
  'uncheck',
  'press',
  'scroll',
  'attach',
  'wait',
  'ensure',
  'verify',
  'save',
]);

function target(src: string): Target {
  return /^it$/i.test(src.trim()) ? { it: true } : parseDescription(src);
}

function phraseOf(a: StepAction, raw: string): Phrase[] {
  const p: Phrase[] = [];
  const t = (x?: Target) => (x ? ('it' in x ? 'it' : formatDescription(x)) : '');
  const v = (x?: string) => JSON.stringify(x ?? '');
  switch (a.verb) {
    case 'navigate':
      return [
        { kind: 'action', text: 'navigate to' },
        { kind: 'value', text: v(a.value) },
      ];
    case 'enter':
      return [
        { kind: 'action', text: 'enter' },
        { kind: 'value', text: v(a.value) },
        { kind: 'joiner', text: 'into' },
        { kind: 'target', text: t(a.target) },
      ];
    case 'overwrite':
      return [
        { kind: 'action', text: 'overwrite' },
        { kind: 'target', text: t(a.target) },
        { kind: 'joiner', text: 'with' },
        { kind: 'value', text: v(a.value) },
      ];
    case 'select':
      return [
        { kind: 'action', text: 'select' },
        { kind: 'value', text: v(a.value) },
        { kind: 'joiner', text: 'from' },
        { kind: 'target', text: t(a.target) },
      ];
    case 'attach':
      return [
        { kind: 'action', text: 'attach' },
        { kind: 'value', text: v(a.value) },
        { kind: 'joiner', text: 'to' },
        { kind: 'target', text: t(a.target) },
      ];
    case 'press':
      p.push({ kind: 'action', text: 'press' }, { kind: 'value', text: v(a.value) });
      if (a.target) p.push({ kind: 'joiner', text: 'on' }, { kind: 'target', text: t(a.target) });
      return p;
    case 'save':
      return [
        { kind: 'action', text: 'save' },
        a.target ? { kind: 'target', text: t(a.target) } : { kind: 'value', text: v(a.value) },
        { kind: 'joiner', text: 'as' },
        { kind: 'value', text: v(a.saveAs) },
      ];
    case 'assert': {
      const what =
        a.expect === 'title' || a.expect === 'url'
          ? [
              { kind: 'target' as const, text: `the ${a.expect === 'url' ? 'URL' : 'title'}` },
              { kind: 'check' as const, text: `${a.op} ${v(a.value)}` },
            ]
          : [
              { kind: 'target' as const, text: t(a.target) },
              {
                kind: 'check' as const,
                text:
                  a.value !== undefined
                    ? `${a.expect === 'contains' ? 'contains' : a.expect === 'value' ? 'has value' : 'has text'} ${v(a.value)}`
                    : `is ${a.expect}`,
              },
            ];
      return [{ kind: 'action', text: a.check! }, ...what];
    }
    case 'scroll':
      if (a.target)
        return [
          { kind: 'action', text: 'scroll to' },
          { kind: 'target', text: t(a.target) },
        ];
      return [
        { kind: 'action', text: `scroll ${a.direction}` },
        { kind: 'value', text: `by ${a.amount}` },
      ];
    case 'wait':
      if (a.ms !== undefined)
        return [
          { kind: 'action', text: 'wait' },
          { kind: 'value', text: `${a.ms / 1000} seconds` },
        ];
      return [
        { kind: 'action', text: 'wait for' },
        { kind: 'target', text: t(a.target) },
        ...(a.gone ? [{ kind: 'check' as const, text: 'to disappear' }] : []),
      ];
    case 'custom':
      return [{ kind: 'action', text: raw }];
    default: {
      const words: Record<string, string> = {
        click: 'click',
        dblclick: 'double click',
        rightclick: 'right click',
        hover: 'hover over',
        clear: 'clear',
        check: 'check',
        uncheck: 'uncheck',
      };
      p.push({ kind: 'action', text: words[a.verb] ?? a.verb });
      if (a.target) p.push({ kind: 'target', text: t(a.target) });
      return p;
    }
  }
}

function parsePhrase(raw: string): StepAction {
  const s = raw.trim();
  for (const c of custom) {
    const m = c.pattern.exec(s);
    if (m)
      return { verb: 'custom', custom: c.name, args: m.slice(1).map((x) => (x === undefined ? x : unq(x))) };
  }
  let m: RegExpExecArray | null;
  if ((m = new RegExp(`^(?:navigate to|go to|open|visit)\\s+${Q}$`, 'i').exec(s)))
    return { verb: 'navigate', value: unq(m[1]) };
  if ((m = /^(double[ -]click|right[ -]click|click)(?:\s+on)?\s+(.+)$/i.exec(s))) {
    const v = m[1].toLowerCase().startsWith('double')
      ? 'dblclick'
      : m[1].toLowerCase().startsWith('right')
        ? 'rightclick'
        : 'click';
    return { verb: v, target: target(m[2]) };
  }
  if ((m = /^hover(?:\s+over)?\s+(.+)$/i.exec(s))) return { verb: 'hover', target: target(m[1]) };
  if ((m = new RegExp(`^(?:enter|type)\\s+${Q}\\s+(?:into|in)\\s+(.+)$`, 'i').exec(s)))
    return { verb: 'enter', value: unq(m[1]), target: target(m[2]) };
  if ((m = new RegExp(`^overwrite\\s+(.+?)\\s+with\\s+${Q}$`, 'i').exec(s)))
    return { verb: 'overwrite', target: target(m[1]), value: unq(m[2]) };
  if ((m = /^clear\s+(.+)$/i.exec(s))) return { verb: 'clear', target: target(m[1]) };
  if ((m = new RegExp(`^select\\s+${Q}\\s+(?:from|in)\\s+(.+)$`, 'i').exec(s)))
    return { verb: 'select', value: unq(m[1]), target: target(m[2]) };
  if ((m = /^(check|uncheck)\s+(.+)$/i.exec(s)))
    return { verb: m[1].toLowerCase() as 'check', target: target(m[2]) };
  if ((m = new RegExp(`^press\\s+${Q}(?:\\s+(?:on|in)\\s+(.+))?$`, 'i').exec(s))) {
    return { verb: 'press', value: unq(m[1]), ...(m[2] ? { target: target(m[2]) } : {}) };
  }
  if ((m = /^scroll\s+(up|down)(?:\s+by\s+(\d+))?$/i.exec(s))) {
    return { verb: 'scroll', direction: m[1].toLowerCase() as 'up', amount: m[2] ? Number(m[2]) : 600 };
  }
  if ((m = /^scroll\s+to\s+(.+)$/i.exec(s))) return { verb: 'scroll', target: target(m[1]) };
  if ((m = new RegExp(`^attach\\s+${Q}\\s+to\\s+(.+)$`, 'i').exec(s)))
    return { verb: 'attach', value: unq(m[1]), target: target(m[2]) };
  if ((m = /^wait(?:\s+for)?\s+(\d+(?:\.\d+)?)\s*(ms|milliseconds?|s|secs?|seconds?)$/i.exec(s))) {
    return { verb: 'wait', ms: Number(m[1]) * (/^m/i.test(m[2]) ? 1 : 1000) };
  }
  if ((m = /^wait\s+for\s+(.+?)(\s+to\s+(?:disappear|be hidden|go away))?$/i.exec(s))) {
    return { verb: 'wait', target: target(m[1]), gone: !!m[2] };
  }
  if (
    (m = new RegExp(
      `^(ensure|verify)\\s+the\\s+(?:page\\s+)?(title|url)\\s+(is|contains)\\s+${Q}$`,
      'i',
    ).exec(s))
  ) {
    return {
      verb: 'assert',
      check: m[1].toLowerCase() as 'ensure',
      expect: m[2].toLowerCase(),
      op: m[3].toLowerCase() as 'is',
      value: unq(m[4]),
    };
  }
  if (
    (m = new RegExp(`^(ensure|verify)\\s+(.+?)\\s+(contains|has text|has value|is)\\s+${Q}$`, 'i').exec(s))
  ) {
    const kind = m[3].toLowerCase();
    return {
      verb: 'assert',
      check: m[1].toLowerCase() as 'ensure',
      target: target(m[2]),
      expect: kind === 'contains' ? 'contains' : kind === 'has value' ? 'value' : 'text',
      value: unq(m[4]),
    };
  }
  if (
    (m =
      /^(ensure|verify)\s+(.+?)\s+(?:is\s+)?(visible|shown|hidden|enabled|disabled|checked|unchecked|focused)$/i.exec(
        s,
      ))
  ) {
    const e = m[3].toLowerCase() === 'shown' ? 'visible' : m[3].toLowerCase();
    return { verb: 'assert', check: m[1].toLowerCase() as 'ensure', target: target(m[2]), expect: e };
  }
  if ((m = new RegExp(`^save\\s+${Q}\\s+as\\s+${Q}$`, 'i').exec(s)))
    return { verb: 'save', value: unq(m[1]), saveAs: unq(m[2]) };
  if ((m = new RegExp(`^save\\s+(.+?)\\s+as\\s+${Q}$`, 'i').exec(s)))
    return { verb: 'save', target: target(m[1]), saveAs: unq(m[2]) };
  throw new PbError('E_INPUT', `cannot read step "${s}"`, {
    fix: 'start with an action: navigate to, click, enter, select, check, press, scroll, attach, wait, ensure, verify, save',
  });
}

/** Parse a whole sentence (one or more chained phrases). */
export function parseSentence(sentence: string): Plan {
  const parts = splitPhrases(sentence);
  if (!parts.length) throw new PbError('E_INPUT', 'empty step');
  const actions: StepAction[] = [];
  const phrases: Phrase[] = [];
  parts.forEach((raw, i) => {
    const a = parsePhrase(raw);
    if (a.target && 'it' in a.target && !actions.some((x) => x.target)) {
      throw new PbError('E_INPUT', `"it" in "${raw}" has nothing to refer to`, {
        fix: 'name the element first',
      });
    }
    actions.push(a);
    if (i) phrases.push({ kind: 'joiner', text: 'then' });
    phrases.push(...phraseOf(a, raw));
  });
  return { sentence, actions, phrases };
}

/**
 * The phrase table: one example of every sentence form the grammar reads, by verb. The
 * Workbench phrase editor offers these; a test checks that each one parses.
 */
export const PHRASES: { verb: string; example: string }[] = [
  { verb: 'navigate', example: 'navigate to "https://example.com"' },
  { verb: 'click', example: 'click the "Save" Button' },
  { verb: 'dblclick', example: 'double click the "Row 1" Cell' },
  { verb: 'rightclick', example: 'right click the "File" Link' },
  { verb: 'hover', example: 'hover over the "Menu" Button' },
  { verb: 'enter', example: 'enter "text" into the "Name" Textbox' },
  { verb: 'overwrite', example: 'overwrite the "Name" Textbox with "text"' },
  { verb: 'clear', example: 'clear the "Name" Textbox' },
  { verb: 'select', example: 'select "Large" from the "Size" Dropdown' },
  { verb: 'check', example: 'check the "Agree" Checkbox' },
  { verb: 'uncheck', example: 'uncheck the "Agree" Checkbox' },
  { verb: 'press', example: 'press "Enter"' },
  { verb: 'press', example: 'press "Enter" on the "Search" Textbox' },
  { verb: 'scroll', example: 'scroll down by 600' },
  { verb: 'scroll', example: 'scroll to the "Footer" Heading' },
  { verb: 'attach', example: 'attach "file.pdf" to the "Upload" Button' },
  { verb: 'wait', example: 'wait 2 seconds' },
  { verb: 'wait', example: 'wait for the "Saved" Text' },
  { verb: 'wait', example: 'wait for the "Loading" Text to disappear' },
  { verb: 'assert', example: 'ensure the "Save" Button is visible' },
  { verb: 'assert', example: 'verify the "Total" Text contains "12"' },
  { verb: 'assert', example: 'ensure the "Total" Text has text "$12.50"' },
  { verb: 'assert', example: 'ensure the "Name" Textbox has value "Ada"' },
  { verb: 'assert', example: 'ensure the title is "Shop"' },
  { verb: 'assert', example: 'verify the URL contains "/cart"' },
  { verb: 'save', example: 'save the "Total" Text as "total"' },
  { verb: 'save', example: 'save "Ada" as "name"' },
];

/** The phrase table plus the project's own sentences (defineStep patterns). */
export function phraseTable(): { verb: string; example: string; custom?: boolean }[] {
  return [
    ...PHRASES,
    ...custom.map((c) => ({ verb: 'custom', example: c.name.replace(/^custom:/, ''), custom: true })),
  ];
}

/** Join phrase rows back into one sentence. */
export function joinPhrases(phrases: Phrase[]): string {
  return phrases
    .map((p) => p.text.trim())
    .filter(Boolean)
    .join(' ')
    .replace(/\s+then\s+/g, ', then ');
}
