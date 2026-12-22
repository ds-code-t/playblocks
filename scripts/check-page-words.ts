// The page-words check (npm run check:page-words): a page script holds no literal list of the
// grammar's words, no table the program serves the page, and no colour value.
//
// A menu, a filter or a pattern in a page script that lists words of the grammar is a second copy
// of the grammar, and it drifts: a word the grammar gains is missing from it, and a word the grammar
// refuses stays offered. A page script asks the program for the words instead (`phrases.schema`: the
// words by kind, the claims, the forms, the save places …). Rules:
//  1. The grammar's words are every written form of every word the shipped grammar defines, each
//     with the kind of its word (a state, a verb, a mode word, a save option …), read from the
//     program. Element types and value types are not counted: every script names them one at a time.
//  2. A list is quoted text written side by side in a page script (`src/**/site/*.js`, not
//     `vendor/`): the strings of an array (a `Set` is made from one), together with the strings of the
//     arrays inside it (the rows of a dropdown); the quoted keys of an object; the alternatives of a
//     regular expression, of the whole pattern and of each group in it (a pattern given to `RegExp`
//     as text too); and one string cut into pieces with `split`.
//  3. A list fails when two or more different words in it are words of one kind. One word of the
//     grammar among other text, or words of different kinds (`['cancel', 'discard', 'save']`: one
//     verb among button names), is not a list of the grammar's words. A word is compared as written,
//     capitals kept, the spaces around it dropped.
//  4. A word that is also a value of JSON (`true`, `false`, `null`) is not counted: a script that
//     writes it reads or writes data.
// What is not text is not looked at: a name of the code (a property or a method written without
// quotes) is the script's own, and a comparison or a choice between two strings is logic, not a list.
//
// The Workbench's own tables (its blocks, styles, commands and tutorials) are the program's, served
// to the page as `tables.js` (src/workbench/tables.ts). A page script that sets one of the names
// that script sets, lists two or more commands by their ids or two or more blocks of the table of
// structures by their types (which blocks have a part is the table's: a page script asks it), or
// holds the text of a row of a served table (a block's help, a style's meaning, a tutorial's step …)
// keeps a copy of it, and fails. So does one that lists two or more codes of a table the schema serves
// (what a whenever row watches for, what a repeat block's slot may be): what a code takes, its words and
// its example are the table's.
//
// Meaning, not paint: the program names the colour roles and the role sheet (roles.css) holds the
// colour of each. A colour value in a page script fails: a hex colour (`#5b80a5`, `#fff`), a colour
// function (`rgb(…)`, `hsl(…)` …), and a colour named where a colour goes (`fill="white"`,
// `{ stroke: 'red' }`). A block's colour (`setColour(…)`, `colour: …`) is asked of the role sheet
// where it is given, whatever it goes through: a hue, a name, a variable and a table of a script's
// own fail there.
//
// What a step calls an element is the program's to say (`frames.pick`): a page script that turns roles
// into element types, in an object (`{ button: 'Button', link: 'Link' }`) or in a function that gives
// two or more types' names, names elements by itself, and fails.
//
// What is asked of an index about business entities is asked in one file, which the page loads
// (src/dashboard/entities.ts at `lib/dashboard/entities.js`): a page script whose SQL reads the table
// `entities` asks a second time, and fails. The one search (src/dashboard/site/search.js, which Node
// loads too) keeps its filter by an entity.
//
// Usage: node scripts/check-page-words.ts [root]. Exits non-zero and lists each copy it found.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import ts from 'typescript';
import { categoryList, getCategory } from '../src/element-types/index.ts';
import { REPEAT_SLOTS, stepEngine, WHENEVER_ON } from '../src/steps/index.ts';
import { pageTables } from '../src/workbench/tables.ts';

/** One list of the grammar's words in a page script. */
interface WordList {
  file: string;
  line: number;
  /** What holds the list: an array, the keys of an object, a pattern, a string cut by split. */
  how: string;
  kind: string;
  words: string[];
}

/** Kinds whose words are names every script writes one at a time. */
const NAMES = new Set(['type', 'valuetype', 'member']);

/** Every written form of the shipped grammar's words, each with the kinds of the words it is a form of. */
export function grammarWordKinds(): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>();
  for (const f of stepEngine(join(import.meta.dirname, '..'), ['default']).compiled.forms) {
    if (NAMES.has(f.kind) || isJsonValue(f.text)) continue;
    let kinds = out.get(f.text);
    if (!kinds) out.set(f.text, (kinds = new Set()));
    kinds.add(f.kind);
  }
  return out;
}

function isJsonValue(text: string): boolean {
  try {
    JSON.parse(text);
    return true;
  } catch {
    return false;
  }
}

/** The page scripts Git knows under root: the .js files of every site folder under src, vendored code left out. */
function pageScripts(root: string): string[] {
  return execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', 'src'], {
    cwd: root,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  })
    .split('\n')
    .map((f) => f.trim())
    .filter((f) => /\/site\/[^/]+\.js$/.test(f) && !f.includes('/vendor/') && existsSync(join(root, f)));
}

/**
 * The lists of alternatives in a regular expression's source: the whole pattern cut at its `|`, and
 * each group in it likewise, however deep. An alternative is kept as the plain text it matches when
 * it is plain text (`reveal\.(open|close)` gives `open`, `close`).
 */
function alternatives(source: string): string[][] {
  const out: string[][] = [];
  const cut = (s: string) => {
    const alts: string[] = [];
    const groups: string[] = [];
    let depth = 0;
    let inClass = false;
    let start = 0;
    let groupAt = -1;
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      if (c === '\\') i++;
      else if (inClass) inClass = c !== ']';
      else if (c === '[') inClass = true;
      else if (c === '(') {
        if (depth++ === 0) groupAt = i;
      } else if (c === ')') {
        if (--depth === 0) groups.push(s.slice(groupAt + 1, i));
      } else if (c === '|' && depth === 0) {
        alts.push(s.slice(start, i));
        start = i + 1;
      }
    }
    alts.push(s.slice(start));
    if (alts.length > 1) out.push(alts.map(plainText));
    // What a group holds, without the mark that says what kind of group it is.
    for (const g of groups) cut(g.replace(/^\?(?:[:=!]|<[=!]|<\w+>)/, ''));
  };
  cut(source);
  return out;
}

/** An alternative as the text it matches: anchors and word edges dropped, an escaped space or mark as itself. */
function plainText(alt: string): string {
  return alt
    .replace(/\\s[+*]?| \+/g, ' ')
    .replace(/\\b|[\^$]/g, '')
    .replace(/\\([.\-/])/g, '$1')
    .trim();
}

/** The text of a string written with no parts worked out (a quoted string, a plain template). */
function textOf(n: ts.Node): string | undefined {
  return ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n) ? n.text : undefined;
}

/** The source of a regular expression literal, without its slashes and flags. */
function patternOf(n: ts.RegularExpressionLiteral): string {
  return n.text.slice(1, n.text.lastIndexOf('/'));
}

/** Every list of the grammar's words in one page script's text, by the rules above. */
function wordListsIn(file: string, text: string, words: Map<string, Set<string>>): WordList[] {
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  const out: WordList[] = [];
  const judge = (at: ts.Node, how: string, texts: string[]) => {
    const byKind = new Map<string, Set<string>>();
    for (const raw of texts) {
      const t = raw.trim();
      for (const kind of words.get(t) ?? []) {
        let found = byKind.get(kind);
        if (!found) byKind.set(kind, (found = new Set()));
        found.add(t);
      }
    }
    for (const [kind, found] of byKind)
      if (found.size > 1)
        out.push({
          file,
          line: sf.getLineAndCharacterOfPosition(at.getStart(sf)).line + 1,
          how,
          kind,
          words: [...found],
        });
  };
  const visit = (n: ts.Node) => {
    if (ts.isArrayLiteralExpression(n)) {
      const texts: string[] = [];
      for (const el of n.elements) {
        const own = textOf(el);
        if (own !== undefined) texts.push(own);
        else if (ts.isArrayLiteralExpression(el))
          for (const cell of el.elements) {
            const t = textOf(cell);
            if (t !== undefined) texts.push(t);
          }
      }
      judge(n, 'an array', texts);
    } else if (ts.isObjectLiteralExpression(n)) {
      judge(
        n,
        'the keys of an object',
        n.properties.flatMap((p) => (p.name && ts.isStringLiteral(p.name) ? [p.name.text] : [])),
      );
    } else if (ts.isRegularExpressionLiteral(n)) {
      for (const alts of alternatives(patternOf(n))) judge(n, 'a pattern', alts);
    } else if (ts.isCallExpression(n) || ts.isNewExpression(n)) {
      const first = n.arguments?.[0];
      if (ts.isIdentifier(n.expression) && n.expression.text === 'RegExp' && first) {
        const pattern = textOf(first);
        if (pattern !== undefined) for (const alts of alternatives(pattern)) judge(n, 'a pattern', alts);
      } else if (ts.isPropertyAccessExpression(n.expression) && n.expression.name.text === 'split' && first) {
        const whole = textOf(n.expression.expression);
        const by = ts.isRegularExpressionLiteral(first) ? new RegExp(patternOf(first)) : textOf(first);
        if (whole !== undefined && by !== undefined) judge(n, 'a string cut by split', whole.split(by));
      }
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return out;
}

/** Every list of the grammar's words in the page scripts under root. */
export function pageWordLists(root: string, words = grammarWordKinds()): WordList[] {
  return pageScripts(root).flatMap((f) => wordListsIn(f, readFileSync(join(root, f), 'utf8'), words));
}

/** One colour value, or one copy of a served table, in a page script. */
interface Found {
  file: string;
  line: number;
  what: string;
}

/**
 * Page scripts whose colours are still to move to the role sheet, each an open item in
 * docs/open-items.md ("Bugs"). The check fails when one of them holds no colour any more, so this
 * list only shrinks.
 */
const COLOURS_TO_MOVE: string[] = [];

/** A hex colour: six or eight digits, or three or four that are not a word (`#fff`, `#0af`, not `#add`). */
const HEX = /#([0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})(?![\w-])/gi;
const isHexColour = (digits: string): boolean =>
  digits.length >= 6 || /\d/.test(digits) || new Set(digits.toLowerCase()).size === 1;
const COLOUR_FUNCTION = /\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch)\(/gi;
/** A colour named where a colour goes, in text: an attribute or a style property. */
const NAMED_IN_TEXT =
  /(?:^|[\s;{"'])(fill|stroke|stop-color|flood-color|lighting-color|color|background(?:-color)?|(?:border|outline)(?:-[a-z]+)?-color)\s*[:=]\s*["']?([a-z]+)\b/gi;
/** The properties and attributes whose value is a colour, as code names them. */
const COLOUR_NAMES = new Set([
  'fill',
  'stroke',
  'stop-color',
  'color',
  'background',
  'backgroundColor',
  'background-color',
  'borderColor',
  'outlineColor',
]);
/** Values a colour place takes that are not a colour of their own. */
const NOT_A_COLOUR = new Set([
  'none',
  'currentcolor',
  'transparent',
  'inherit',
  'initial',
  'unset',
  'var',
  'url',
  'auto',
]);
const isNamedColour = (v: string): boolean => /^[a-z]+$/i.test(v) && !NOT_A_COLOUR.has(v.toLowerCase());

/** The text pieces of a script's strings and templates, each with where it starts. */
function texts(sf: ts.SourceFile): { text: string; at: ts.Node }[] {
  const out: { text: string; at: ts.Node }[] = [];
  const visit = (n: ts.Node) => {
    if (
      ts.isStringLiteral(n) ||
      ts.isNoSubstitutionTemplateLiteral(n) ||
      ts.isTemplateHead(n) ||
      ts.isTemplateMiddle(n) ||
      ts.isTemplateTail(n)
    )
      out.push({ text: n.text, at: n });
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return out;
}

/** Whether a block's colour is a role's, asked for where it is given: `pbRole('test')`, `pbRole.ofBlock(type)`, `role('test')`, `roleOf(type)`. */
function isRole(n: ts.Expression): boolean {
  if (ts.isParenthesizedExpression(n)) return isRole(n.expression);
  if (ts.isConditionalExpression(n)) return isRole(n.whenTrue) && isRole(n.whenFalse);
  return (
    ts.isCallExpression(n) &&
    /^(?:window\.)?(?:pbRole(?:\.ofBlock)?|role|roleOf)$/.test(n.expression.getText())
  );
}
/** What a block's colour that is no role is, for the finding. */
const notARole = (n: ts.Expression): string =>
  ts.isNumericLiteral(n)
    ? `the Blockly hue ${n.text}`
    : `the block colour ${n.getText()}, no role of the sheet`;

const nameOf = (n: ts.PropertyName | ts.Expression): string | undefined =>
  ts.isIdentifier(n) || ts.isStringLiteral(n) ? n.text : undefined;

/** Every colour value in one page script's text, by the rules above. */
export function colourValuesIn(file: string, text: string): Found[] {
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  const out: Found[] = [];
  const at = (n: ts.Node, what: string) =>
    out.push({ file, line: sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1, what });
  for (const t of texts(sf)) {
    for (const m of t.text.matchAll(HEX)) if (isHexColour(m[1])) at(t.at, `the colour ${m[0]}`);
    for (const m of t.text.matchAll(COLOUR_FUNCTION)) at(t.at, `the colour function ${m[0]}…)`);
    for (const m of t.text.matchAll(NAMED_IN_TEXT))
      if (isNamedColour(m[2])) at(t.at, `the colour "${m[2]}" for ${m[1]}`);
  }
  const visit = (n: ts.Node) => {
    // A block's colour: setColour(…), or its definition's `colour`.
    if (
      ts.isCallExpression(n) &&
      ts.isPropertyAccessExpression(n.expression) &&
      n.expression.name.text === 'setColour' &&
      n.arguments[0] &&
      !isRole(n.arguments[0])
    )
      at(n, notARole(n.arguments[0]));
    if (ts.isPropertyAssignment(n)) {
      const name = nameOf(n.name);
      if (name === 'colour' && !isRole(n.initializer)) at(n, `${notARole(n.initializer)} for ${name}`);
      // A colour named in code: { fill: 'red' }.
      if (
        name &&
        COLOUR_NAMES.has(name) &&
        ts.isStringLiteral(n.initializer) &&
        isNamedColour(n.initializer.text)
      )
        at(n, `the colour "${n.initializer.text}" for ${name}`);
    }
    // el.setAttribute('fill', 'red'), el.style.color = 'red'.
    if (
      ts.isCallExpression(n) &&
      ts.isPropertyAccessExpression(n.expression) &&
      n.expression.name.text === 'setAttribute' &&
      n.arguments.length === 2 &&
      ts.isStringLiteral(n.arguments[0]) &&
      COLOUR_NAMES.has(n.arguments[0].text) &&
      ts.isStringLiteral(n.arguments[1]) &&
      isNamedColour(n.arguments[1].text)
    )
      at(n, `the colour "${n.arguments[1].text}" for ${n.arguments[0].text}`);
    if (
      ts.isBinaryExpression(n) &&
      n.operatorToken.kind === ts.SyntaxKind.EqualsToken &&
      ts.isPropertyAccessExpression(n.left) &&
      COLOUR_NAMES.has(n.left.name.text) &&
      ts.isStringLiteral(n.right) &&
      isNamedColour(n.right.text)
    )
      at(n, `the colour "${n.right.text}" for ${n.left.name.text}`);
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return out;
}

/** What the program serves the page: the names `tables.js` sets, the command ids, the blocks of the structures, and the texts of every row. */
interface ServedTables {
  names: Set<string>;
  commands: Set<string>;
  blocks: Set<string>;
  texts: Set<string>;
  /** The codes of the tables the schema serves, each table by what its codes are. */
  codes: Map<string, Set<string>>;
}

/** A text long enough to be a row's own writing, not a word every script may use. */
const ROW_TEXT = 40;

/** The tables as the program serves them, read from the script it serves. */
export function servedTables(script = pageTables()): ServedTables {
  const window: Record<string, unknown> = {};
  new Function('window', script)(window);
  const texts = new Set<string>();
  const walk = (v: unknown) => {
    if (typeof v === 'string') {
      if (v.length >= ROW_TEXT) texts.add(v);
    } else if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === 'object') Object.values(v).forEach(walk);
  };
  walk(window);
  const commands = (window.pbCommands as { id: string }[] | undefined) ?? [];
  const structures = (window.pbStructures as { block?: string }[] | undefined) ?? [];
  return {
    names: new Set(Object.keys(window)),
    commands: new Set(commands.map((c) => c.id)),
    blocks: new Set(structures.flatMap((x) => (x.block ? [x.block] : []))),
    texts,
    codes: new Map([
      ['moments of a whenever row', new Set<string>(WHENEVER_ON.map((x) => x.on))],
      ['slots of a repeat block', new Set<string>(REPEAT_SLOTS.map((x) => x.slot))],
    ]),
  };
}

/** Every copy of a served table in one page script's text. */
export function servedCopiesIn(file: string, text: string, served: ServedTables): Found[] {
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  const out: Found[] = [];
  const at = (n: ts.Node, what: string) =>
    out.push({ file, line: sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1, what });
  for (const t of texts(sf))
    if (served.texts.has(t.text.trim())) at(t.at, `the text of a served row ("${t.text.slice(0, 40)}…")`);
  const visit = (n: ts.Node) => {
    // window.pbCommands = …, globalThis.pbCommands = …
    if (
      ts.isBinaryExpression(n) &&
      n.operatorToken.kind === ts.SyntaxKind.EqualsToken &&
      ts.isPropertyAccessExpression(n.left) &&
      served.names.has(n.left.name.text)
    )
      at(n, `${n.left.name.text}, a table the program serves`);
    // Two or more ids of one served table: its command ids (also in a row: a call's arguments, an
    // object's values), or its blocks of the structures (as a list's own elements: a list of block
    // definitions, each naming its type, is no copy).
    const ids = (list: string[], own: string[] = list) => {
      const commands = new Set(list.filter((x) => served.commands.has(x)));
      const blocks = new Set(own.filter((x) => served.blocks.has(x)));
      for (const [what, all] of served.codes) {
        const codes = new Set(own.filter((x) => all.has(x)));
        if (codes.size > 1) return { found: codes, what };
      }
      return commands.size > 1
        ? { found: commands, what: 'command ids' }
        : { found: blocks, what: BLOCK_LIST };
    };
    if (ts.isArrayLiteralExpression(n)) {
      // An id as an element, or in an element's row: a call's arguments, an object's values.
      const row = (e: ts.Node): ts.Node[] =>
        ts.isCallExpression(e)
          ? [...e.arguments]
          : ts.isObjectLiteralExpression(e)
            ? e.properties.flatMap((p) => (ts.isPropertyAssignment(p) ? [p.initializer] : []))
            : [e];
      const texts = (list: ts.Node[]) => list.flatMap((e) => (textOf(e) !== undefined ? [textOf(e)!] : []));
      const { found, what } = ids(texts(n.elements.flatMap(row)), texts([...n.elements]));
      if (found.size > 1) at(n, `an array of ${found.size} ${what} (${[...found].join(', ')})`);
    } else if (ts.isObjectLiteralExpression(n)) {
      const { found, what } = ids(
        n.properties.flatMap((p) => (p.name && nameOf(p.name) ? [nameOf(p.name)!] : [])),
      );
      if (found.size > 1) at(n, `the keys of an object: ${found.size} ${what} (${[...found].join(', ')})`);
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return out;
}

/** Every element type's written name, and every role one is found by. */
function namesOfTypes(): { types: Set<string>; roles: Set<string> } {
  const forms = stepEngine(join(import.meta.dirname, '..'), ['default']).compiled.forms;
  return {
    types: new Set(forms.filter((f) => f.kind === 'type').map((f) => f.text)),
    roles: new Set(categoryList().flatMap((c) => getCategory(c.name)?.roles ?? [])),
  };
}

/** Where a page script names elements by their roles, or gives types' names, instead of asking. */
export function namersIn(file: string, text: string, known = namesOfTypes()): Found[] {
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  const out: Found[] = [];
  const say = (at: ts.Node, what: string) =>
    out.push({ file, line: sf.getLineAndCharacterOfPosition(at.getStart(sf)).line + 1, what });
  const typeIn = (n: ts.Node | undefined): string[] => {
    if (!n) return [];
    if (ts.isParenthesizedExpression(n)) return typeIn(n.expression);
    if (ts.isConditionalExpression(n)) return [...typeIn(n.whenTrue), ...typeIn(n.whenFalse)];
    const t = textOf(n);
    return t !== undefined && known.types.has(t) ? [t] : [];
  };
  /** The types' names a function gives back, those of the functions in it left out. */
  const given = (n: ts.Node, body: ts.Node): string[] => {
    if (n !== body && ts.isFunctionLike(n)) return [];
    const own = ts.isReturnStatement(n) ? typeIn(n.expression) : [];
    const inside: string[] = [];
    ts.forEachChild(n, (c) => {
      inside.push(...given(c, body));
    });
    return [...own, ...inside];
  };
  const visit = (n: ts.Node) => {
    if (ts.isObjectLiteralExpression(n)) {
      const pairs = n.properties.filter(
        (p) =>
          ts.isPropertyAssignment(p) &&
          (ts.isIdentifier(p.name) || ts.isStringLiteral(p.name)) &&
          known.roles.has(p.name.text) &&
          typeIn(p.initializer).length,
      );
      if (pairs.length > 1)
        say(n, `roles as element types (${pairs.map((p) => p.name!.getText(sf)).join(', ')})`);
    } else if (ts.isFunctionLike(n) && 'body' in n && n.body) {
      const body = n.body as ts.Node;
      const names = new Set(ts.isBlock(body) ? given(body, body) : typeIn(body));
      if (names.size > 1) say(n, `a function that gives element types' names (${[...names].join(', ')})`);
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return out;
}

/** The one search, a page script that Node loads too: it filters runs by an entity. */
const SEARCH = 'src/dashboard/site/search.js';
/** The table named after FROM or JOIN, first or in a list (`FROM runs r, entities e`). */
const READS_ENTITIES =
  /\b(?:from|join)\s+(?:["'`[]?\w+["'`\]]?(?:\s+(?:as\s+)?\w+)?\s*,\s*)*["'`[]?entities\b/i;

/**
 * The texts a script puts together, each whole: a string, a template with a blank for what is filled
 * in, or pieces joined with `+`.
 */
function wholeTexts(sf: ts.SourceFile): { text: string; at: ts.Node }[] {
  const out: { text: string; at: ts.Node }[] = [];
  /** A text's words; undefined for what is no text of the script's own. */
  const words = (n: ts.Expression): string | undefined => {
    if (ts.isParenthesizedExpression(n)) return words(n.expression);
    if (ts.isStringLiteralLike(n)) return n.text;
    if (ts.isTemplateExpression(n))
      return n.head.text + n.templateSpans.map((s) => (words(s.expression) ?? ' ') + s.literal.text).join('');
    if (!ts.isBinaryExpression(n) || n.operatorToken.kind !== ts.SyntaxKind.PlusToken) return undefined;
    const [a, b] = [words(n.left), words(n.right)];
    return a === undefined && b === undefined ? undefined : `${a ?? ' '}${b ?? ' '}`;
  };
  const visit = (n: ts.Node, within: boolean) => {
    const text = ts.isExpression(n) ? words(n) : undefined;
    if (text !== undefined && !within) out.push({ text, at: n });
    ts.forEachChild(n, (c) => visit(c, within && text !== undefined ? true : text !== undefined));
  };
  visit(sf, false);
  return out;
}

/** Where a page script asks an index about business entities by itself. */
export function entityQuestionsIn(file: string, text: string): Found[] {
  if (file === SEARCH) return [];
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  return wholeTexts(sf)
    .filter((t) => READS_ENTITIES.test(t.text))
    .map((t) => ({
      file,
      line: sf.getLineAndCharacterOfPosition(t.at.getStart(sf)).line + 1,
      what: 'SQL over the entities: ask src/dashboard/entities.ts (lib/dashboard/entities.js)',
    }));
}

/** What a list of blocks of the table of structures is called in a finding. */
const BLOCK_LIST = 'blocks of the structures';

/**
 * The page scripts that still list blocks of the structures by their types, each an open item. The
 * list only shrinks.
 */
const BLOCK_LISTS_TO_MOVE: string[] = [];

/** Every colour value and every copy of a served table in the page scripts under root. */
export function pageCopies(
  root: string,
  served = servedTables(),
  toMove = COLOURS_TO_MOVE,
  listsToMove = BLOCK_LISTS_TO_MOVE,
): Found[] {
  const out: Found[] = [];
  const known = namesOfTypes();
  for (const f of pageScripts(root)) {
    const text = readFileSync(join(root, f), 'utf8');
    out.push(...namersIn(f, text, known), ...entityQuestionsIn(f, text));
    const copies = servedCopiesIn(f, text, served);
    const lists = copies.filter((c) => c.what.includes(BLOCK_LIST));
    out.push(...copies.filter((c) => !listsToMove.includes(f) || !lists.includes(c)));
    if (listsToMove.includes(f) && !lists.length)
      out.push({
        file: f,
        line: 1,
        what: 'no list of blocks of the structures any more: take it off BLOCK_LISTS_TO_MOVE and its open item',
      });
    const colours = colourValuesIn(f, text);
    if (!toMove.includes(f)) out.push(...colours);
    else if (!colours.length)
      out.push({
        file: f,
        line: 1,
        what: 'no colour value any more: take it off COLOURS_TO_MOVE and its open item',
      });
  }
  return out;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const root = resolve(process.argv[2] ?? join(import.meta.dirname, '..'));
  const found = pageWordLists(root);
  const copies = pageCopies(root);
  for (const l of found)
    console.error(
      `  ${l.file}:${l.line}: ${l.how} lists ${l.words.length} ${l.kind} words of the grammar (${l.words.join(', ')})`,
    );
  for (const c of copies) console.error(`  ${c.file}:${c.line}: ${c.what}`);
  if (found.length)
    console.error(
      `page-words check: ${found.length} list(s) of the grammar's words in page scripts: ask the program for them (phrases.schema)`,
    );
  if (copies.length)
    console.error(
      `page-words check: ${copies.length} colour value(s), served table(s) or question(s) in page scripts: a colour is a role of roles.css (pbRole), a table is served by the program (tables.js), a question about entities is in src/dashboard/entities.ts`,
    );
  if (found.length || copies.length) process.exit(1);
  console.log(
    "page-words check ok: no page script lists the grammar's words, a served table or a colour value",
  );
}
