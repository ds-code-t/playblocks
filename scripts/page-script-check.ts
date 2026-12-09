// The page-script pattern check (B10-3 held with a guard, Dan, 2026-12-08 10:06 to 10:08; lexicon
// row 12): every regular expression written inside a page script that is a template string (text
// sent to the page, where `\s` written once in the source arrives as a plain `s`) is checked at build
// time: no escape lost or doubled, every pattern compiles, and every pattern runs on sample strings
// with Unicode and escaping (non-breaking and zero-width spaces, emoji and other astral characters,
// right-to-left text, backslashes and quotes inside attribute values). It never runs during a run.
import { readFileSync } from 'node:fs';

/** One page script found in a source file: its raw text and the text the page receives. */
export interface PageScript {
  file: string;
  line: number;
  raw: string;
  cooked: string;
}

/** Strings a pattern must survive (B10-3's list). */
export const SAMPLES = [
  'plain words',
  'two  spaces\tand a tab',
  'non\u00a0breaking',
  'zero\u200bwidth\u200cjoin\u200d',
  'emoji 😀 and 𝒳 astral 🇺🇸',
  'right to left: \u05e9\u05dc\u05d5\u05dd \u0645\u0631\u062d\u0628\u0627',
  'back\\slash and \\s written',
  'quotes: "double" \'single\' `back`',
  'attr="a \\"quoted\\" value"',
  'label-1 label-2\nlabel-3',
  '',
];

/** The template literals in a source text, raw (as written) with where they start. */
export function templateLiterals(src: string): { raw: string; at: number }[] {
  const out: { raw: string; at: number }[] = [];
  // A small scanner: strings, comments and regex literals outside templates are skipped; inside a
  // template, `${ … }` nests (with templates inside it).
  const scanTemplate = (i: number): number => {
    // i is just after the opening backtick; returns the index after the closing one.
    for (let j = i; j < src.length; j++) {
      const c = src[j];
      if (c === '\\') {
        j++;
        continue;
      }
      if (c === '`') return j + 1;
      if (c === '$' && src[j + 1] === '{') j = scanCode(j + 2, '}') - 1;
    }
    return src.length;
  };
  const scanCode = (i: number, close?: string): number => {
    let depth = 0;
    let prev = '(';
    for (let j = i; j < src.length; j++) {
      const c = src[j];
      if (/\s/.test(c)) continue;
      // A regex literal where an expression may start: skipped whole (its quotes are not strings).
      if (
        c === '/' &&
        src[j + 1] !== '/' &&
        src[j + 1] !== '*' &&
        (/[(,=:[!&|?{};+\-*%<>~^]/.test(prev) || prev === 'kw')
      ) {
        let k = j + 1;
        let cls = false;
        for (; k < src.length && src[k] !== '\n'; k++) {
          const d = src[k];
          if (d === '\\') {
            k++;
            continue;
          }
          if (d === '[') cls = true;
          else if (d === ']') cls = false;
          else if (d === '/' && !cls) break;
        }
        if (src[k] === '/') {
          j = k + /^[a-z]*/.exec(src.slice(k + 1))![0].length;
          prev = 'w';
          continue;
        }
      }
      if (/[\w$]/.test(c)) {
        const w = /^[\w$]+/.exec(src.slice(j))![0];
        j += w.length - 1;
        prev = ['return', 'typeof', 'of', 'in', 'case', 'else', 'do', 'void', 'yield', 'await'].includes(w)
          ? 'kw'
          : 'w';
        continue;
      }
      prev = c;
      if (c === '/' && src[j + 1] === '/') {
        j = src.indexOf('\n', j);
        if (j < 0) return src.length;
        continue;
      }
      if (c === '/' && src[j + 1] === '*') {
        j = src.indexOf('*/', j + 2) + 1;
        if (j <= 0) return src.length;
        continue;
      }
      if (c === '"' || c === "'") {
        for (j++; j < src.length && src[j] !== c; j++) if (src[j] === '\\') j++;
        continue;
      }
      if (c === '`') {
        const end = scanTemplate(j + 1);
        if (close === undefined) out.push({ raw: src.slice(j + 1, end - 1), at: j });
        j = end - 1;
        continue;
      }
      if (close && (c === '{' || c === '(' || c === '[')) depth++;
      if (close && (c === '}' || c === ')' || c === ']')) {
        if (depth === 0 && c === close) return j + 1;
        depth--;
      }
    }
    return src.length;
  };
  scanCode(0);
  return out;
}

/** The text a template's static parts give the page (each `${…}` stands in as the name `__pb`). */
export function cook(raw: string): string {
  let out = '';
  for (let j = 0; j < raw.length; j++) {
    if (raw[j] === '$' && raw[j + 1] === '{') {
      let depth = 1;
      let k = j + 2;
      for (; k < raw.length && depth; k++) {
        if (raw[k] === '{') depth++;
        else if (raw[k] === '}') depth--;
      }
      out += '__pb';
      j = k - 1;
      continue;
    }
    out += raw[j];
  }
  return new Function(`return \`${out}\`;`)() as string;
}

/** The page scripts in a file: template strings that run in the page (they touch document or window). */
export function pageScriptsIn(file: string): PageScript[] {
  const src = readFileSync(file, 'utf8');
  return templateLiterals(src)
    .filter((t) => t.raw.length > 200 && /\b(document|window)\./.test(t.raw) && /=>|function\b/.test(t.raw))
    .map((t) => ({
      file,
      line: src.slice(0, t.at).split('\n').length,
      raw: t.raw,
      cooked: cook(t.raw),
    }));
}

/** The regular expression literals in JavaScript text (strings and comments skipped). */
export function regexLiterals(js: string): { source: string; flags: string }[] {
  const out: { source: string; flags: string }[] = [];
  let prev = '';
  for (let j = 0; j < js.length; j++) {
    const c = js[j];
    if (/\s/.test(c)) continue;
    if (c === '/' && js[j + 1] === '/') {
      j = js.indexOf('\n', j);
      if (j < 0) break;
      continue;
    }
    if (c === '/' && js[j + 1] === '*') {
      j = js.indexOf('*/', j + 2) + 1;
      if (j <= 0) break;
      continue;
    }
    if (c === '"' || c === "'" || c === '`') {
      for (j++; j < js.length && js[j] !== c; j++) if (js[j] === '\\') j++;
      prev = c;
      continue;
    }
    // A slash starts a regex where an expression may start.
    if (
      c === '/' &&
      (prev === '' ||
        /[(,=:[!&|?{};+\-*%<>~^]/.test(prev) ||
        /\b(return|typeof|of|in)$/.test(js.slice(Math.max(0, j - 7), j).trimEnd()))
    ) {
      let k = j + 1;
      let cls = false;
      for (; k < js.length; k++) {
        const d = js[k];
        if (d === '\\') {
          k++;
          continue;
        }
        if (d === '\n') break;
        if (d === '[') cls = true;
        else if (d === ']') cls = false;
        else if (d === '/' && !cls) break;
      }
      if (js[k] === '/') {
        const flags = /^[a-z]*/.exec(js.slice(k + 1))![0];
        out.push({ source: js.slice(j + 1, k), flags });
        j = k + flags.length;
        prev = '/';
        continue;
      }
    }
    prev = /[\w$]/.test(c) ? 'w' : c;
    if (prev === 'w') {
      // a whole word: `return /x/` is a regex, `a / b` is not
      const w = /^[\w$]+/.exec(js.slice(j))![0];
      j += w.length - 1;
      prev = ['return', 'typeof', 'of', 'in', 'case'].includes(w) ? '(' : 'w';
    }
  }
  return out;
}

/** What is wrong with one page script: lost or doubled escapes, patterns that do not compile or throw. */
export function checkPageScript(p: PageScript): string[] {
  const where = `${p.file}:${p.line}`;
  const bad: string[] = [];
  // A lost escape: one backslash before a regex escape letter in the raw template (it reaches the
  // page as the bare letter, or `\b` as a backspace).
  for (const m of p.raw.matchAll(/(\\+)([sdwbSDWBpPu.])/g)) {
    if (m[1].length % 2 === 1 && !(m[2] === 'u' && /^[0-9a-fA-F{]/.test(p.raw[m.index! + m[0].length] ?? '')))
      bad.push(
        `${where}: "${m[0]}" in a template string reaches the page as "${m[2]}" (write "\\\\${m[2]}")`,
      );
  }
  // An HTML page carries its scripts in <script> tags; a module script is checked for patterns only.
  const bodies = /^\s*</.test(p.cooked)
    ? [...p.cooked.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)].map((m) => ({
        js: m[2],
        module: /type=["']?module/i.test(m[1]),
      }))
    : [{ js: p.cooked, module: /^\s*import\s/m.test(p.cooked) }];
  for (const b of bodies) {
    if (b.module) continue;
    try {
      new Function(b.js);
    } catch (e) {
      bad.push(`${where}: the page script does not compile: ${(e as Error).message}`);
    }
  }
  if (bad.length) return bad;
  for (const r of bodies.flatMap((b) => regexLiterals(b.js))) {
    let re: RegExp;
    try {
      re = new RegExp(r.source, r.flags);
    } catch (e) {
      bad.push(`${where}: /${r.source}/${r.flags} does not compile: ${(e as Error).message}`);
      continue;
    }
    // A doubled escape: a literal backslash before an escape letter is almost never meant.
    if (/(^|[^\\])\\\\[sdwb]/.test(r.source))
      bad.push(`${where}: /${r.source}/ matches a backslash and a letter (an escape doubled?)`);
    for (const s of SAMPLES) {
      try {
        re.lastIndex = 0;
        re.test(s);
        s.split(re);
        s.replace(re, '');
      } catch (e) {
        bad.push(`${where}: /${r.source}/${r.flags} throws on ${JSON.stringify(s)}: ${(e as Error).message}`);
      }
    }
  }
  return bad;
}
