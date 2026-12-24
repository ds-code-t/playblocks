// Module boundary check. The rules are in src/modules.json.
// Rules:
//  1. A file may import another module only through that module's index.ts (or a file the
//     module lists under "entries" in modules.json).
//  2. A module may import only the modules it declares in src/modules.json.
//  3. A library module may never import a workbench module.
//  4. Declared module dependencies must not form a cycle.
//  5. A shared utility (a module with "shared" in modules.json) is the one place its job is done:
//     no other module writes its own copy (each of its "copies" is a piece of code that does that
//     job by hand, or a pattern of one). `sharedUtilitiesPage` lists the shared utilities
//     (docs/reference/shared-utilities.md).
//  6. One reader: the grammar module (`backbone`) is the only reader of a sentence or a thing. A
//     function anywhere else that takes a text and gives back a reading (the backbone's own, or one
//     bound for running: a description, an operand, a thing, a check, a plan, a target) takes it from
//     the grammar: it calls the backbone's reader, or a function that does, or the reader the grammar
//     hands in (`thingReader`), and what is handed in is such a function.
//  7. One place for what a project defines: a definition is a file in a profile's folder, whatever its
//     kind. Only `steps/profilefiles.ts` looks through the folder of profiles; every other reader asks
//     it (`profileFolders`, `definitionsOf`, `layersOf`). No kind has a file of its own beside them
//     (`grammar.json`, `attention.json`).
//  8. A library module loads what it needs later through `later` (`src/registry/lazy.ts`): Node keeps what
//     ran as a module was first asked for as long as the module lives, so a bare `import(…)` in a test keeps
//     that test and its page in the worker's memory.
// Test files (*.test.ts, *.e2e.ts) follow rule 1 only.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

interface ModuleInfo {
  side: 'library' | 'workbench';
  deps: string[];
  /** Extra public files besides index.ts: light entry points that skip the module's heavy imports. */
  entries?: string[];
  /** A shared utility: what it is the one place for, and the hand-written copies it rules out. */
  shared?: { about: string; copies?: Copy[] };
}
/** A hand-written copy: the piece of code it holds, or, where it may be spelt many ways, a pattern and what it is in words. */
type Copy = string | { is: string; pattern: string; flags?: string };
const said = (c: Copy): string => (typeof c === 'string' ? c : c.is);

const IMPORT_RE =
  /(?:import|export)\s[^'"]*?from\s*['"]([^'"]+)['"]|import\s*\(\s*['"]([^'"]+)['"]\s*\)|import\s+['"]([^'"]+)['"]/g;

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name === 'fixtures' || name === 'node_modules' || name === 'vendor') continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(ts|mts|js|mjs)$/.test(name)) out.push(p);
  }
  return out;
}

/** Module name owning a file, or '$root' for files directly under src. */
function owner(srcDir: string, file: string): string {
  const rel = relative(srcDir, file).split(sep);
  return rel.length === 1 ? '$root' : rel[0];
}

/**
 * Files that still hold a copy of a shared utility because another build owns them, each with the
 * utility's module. The check lets that copy be until the file is switched, and fails once the file
 * holds none, so its entry goes in the commit that switches it (the open item under "Bugs" says which).
 */
const COPIES_TO_MOVE: Record<string, string> = {};

/**
 * What is written like a copy and is none: it reads what a program wrote in one fixed form, never what
 * a person writes, or cuts what holds no secret of an app. Each by the file and the piece of the line; a
 * piece no line holds any more goes.
 */
const NO_COPIES: Record<string, string[]> = {
  // What a run's record holds, read once the run is over: every secret of the run is masked in it before it is cut.
  'dashboard/indexer.ts': [
    "String(h.m ?? '').slice(0, 200)",
    'String(e.msg).slice(0, 200)',
    'Date.parse(r.startedAt)',
  ],
  // When a row of a page came, a time PlayBlocks wrote: ISO, in UTC.
  'records/reporter.ts': ['Date.parse(t)'],
  'record-tools/pages.ts': ['t.slice(0, TEXT_LENGTH)'],
  'record-tools/logtools.ts': [
    'expand ? text : text.slice(0, 600)',
    ".summary?.line ?? r.errors[0]?.msg ?? '').slice(0, 120)}`",
    '${comp.head.slice(0, 160)}`',
    '${x.msg.slice(0, 100)}',
    '${page.text.slice(0, 600)}`',
    '${page.beyond.slice(0, 200)}`',
  ],
  'search/ops.ts': ['${l.text.slice(0, 140)}`'],
  // How a secret begins, as it is told by hashes and looked for.
  'records/told.ts': ['hashSecret(words.slice(0, n))', '#beginnings.has(words.slice(0, n))'],
  'template/masking.ts': [
    'words.slice(0, LEAST_CUT)',
    'begins(words.slice(0, n))',
    'letters.slice(0, LEAST_GROUP)',
    'said.slice(0, LEAST_GROUP)',
  ],
  'template/edges.ts': ['text.slice(0, room)', 'said.slice(0, FEW)'],
  // The most a page sends of an element, which is masked where it is kept, and cut short after.
  'workbench/ops.ts': ['a.value.slice(0, 5000)', 'v.slice(0, 5000)'],
  // What Chrome says of its own protocol, of a trace and of a page's styles; a certificate's number.
  'agent/protocol.ts': ['`${t.slice(0, n - 1)}…`'],
  'agent/trace.ts': ['`${text.slice(0, 1990)}…`'],
  'agent/devtools.ts': ['`${text.slice(0, 1790)}…`'],
  'remote/client.ts': ['${fp.slice(0, 23)}..., expected ${want.slice(0, 23)}...'],
  // A name in a line of an outline, whose page is masked before it is read; a cut one is found again by its start.
  'snapshot/clickable.ts': ["`${words.slice(0, most).replace(/[\\uD800-\\uDBFF]$/, '')}…`"],
  // The project's own files, as its editor shows them.
  'workbench/spec.ts': ['`${first.slice(0, 57)}…`'],
  'workbench/specread.ts': ['`${one.slice(0, n - 1)}…`'],
  'workbench/defsops.ts': ['`${s.slice(0, 79)}…`'],
  // A time PlayBlocks or Playwright put in a record: ISO, in UTC.
  'agent/ops.ts': ['Date.parse(String(rows[0].at))', 'Date.parse(String(at))'],
  'config/runner.ts': ['Date.parse(x.startTime)', 'Date.parse(report.stats.startTime)'],
  'dashboard/admin.ts': ['Date.parse(e.at)'],
  'dashboard/triage.ts': ['Date.parse(firstFail.startedAt)', 'Date.parse(r.startedAt)'],
  'record-tools/trial.ts': ['Date.parse(meta.startedAt)'],
  'records/entries.ts': ['Date.parse(w.at)'],
  'records/export.ts': ['Date.parse(run.startedAt)', 'Date.parse(r.startedAt)'],
  'records/prune.ts': ['Date.parse(l.startedAt)'],
  'sandbox/sandbox.ts': ['Date.parse(m.createdAt)'],
  // A time, and an entry masked in the line above, which says how much of it was cut.
  'data/ledger.ts': ['Date.parse(e.at)', '`${t.slice(0, LONGEST)}… (cut: '],
  // A time as code counts it: milliseconds.
  'dashboard/fakerecords.ts': ['new Date(t)', 'new Date(startMs)'],
  'dashboard/query.ts': ['new Date(ms)'],
  'steps/health.ts': ['new Date(t0)'],
  'steps/run.ts': ["if (typeof v === 'number') return new Date(v)"],
  'steps/runrecover.ts': ['new Date(last)'],
  'steps/savedasked.ts': ['new Date(t)', 'Date.parse(was.at)'],
  'steps/tense.ts': ['new Date(t)'],
  'steps/watching.ts': ['Date.parse(at)'],
  'template/times.ts': ['return onCalendar(new Date(v))'],
  // A length as the browser worked it out (`12px`), and one a drawing says.
  'driver-browser/domsnap.ts': [
    "Number.parseFloat(st['font-size'])",
    "Number.parseFloat(st['border-left-width'])",
  ],
  'driver/clip.ts': ['? Number.parseFloat(x) : 0'],
  'watch/stood.ts': [
    ".split(',').map(Number.parseFloat)",
    '(v: string): number => Number.parseFloat(v) || 0',
  ],
  // How long a style's moves take, as the browser worked it out (`0.3s, 1s`).
  'watch/observer.ts': [
    'Number.parseFloat(t) * (/\\dms$/.test(t.trim()) ? 1 : 1000) || 0',
    "rounds.split(',').map(Number.parseFloat)",
  ],
  'driver-browser/inpage.ts': [
    'Number.parseFloat(css.getPropertyValue(name))',
    'Number.parseFloat(own.getPropertyValue(`padding-${side}`))',
  ],
  'snapshot/raster.ts': ["Number.parseFloat(inherited(p, 'stroke-width') ?? '')"],
  'workbench/overlay.ts': [
    'Number.parseFloat(css.paddingLeft)',
    'Number.parseFloat(css.paddingTop)',
    // The most it sends of an element, as above.
    'a.value.slice(0, 5000)',
    'v.slice(0, 5000)',
  ],
  // The size of a screen, as the system's own tool prints it, and where a slider of a page stands.
  'remote/facts.ts': ['width: +m[2], height: +m[3]', 'width: +m[1]', 'height: +m[2],'],
  'steps/recording.ts': ['show(+at.value)'],
  // A number as code writes it: on a command line, in an environment variable, in an expression.
  'cli/args.ts': ['.test(nextArg)'],
  'settings/kinds.ts': ["f.kind === 'number'"],
  'template/reference.ts': ["return 'number'"],
};

/** Each line of a text that holds a copy. */
function linesHolding(text: string, copy: Copy): string[] {
  const re = typeof copy === 'string' ? undefined : new RegExp(copy.pattern, copy.flags);
  return text.split('\n').filter((line) => (re ? re.test(line) : line.includes(copy as string)));
}

export function checkBoundaries(
  srcDir: string,
  copiesToMove = COPIES_TO_MOVE,
  noCopies = NO_COPIES,
): string[] {
  const problems: string[] = [];
  const manifestPath = join(srcDir, 'modules.json');
  if (!existsSync(manifestPath)) return [`missing ${manifestPath}`];
  const modules = JSON.parse(readFileSync(manifestPath, 'utf8')) as Record<string, ModuleInfo>;

  for (const [name, info] of Object.entries(modules)) {
    if (name !== '$root' && !existsSync(join(srcDir, name, 'index.ts')))
      problems.push(`${name}: missing index.ts`);
    for (const dep of info.deps) {
      const target = modules[dep];
      if (!target) problems.push(`${name}: declares unknown module "${dep}"`);
      else if (info.side === 'library' && target.side === 'workbench')
        problems.push(`${name}: library module declares workbench module "${dep}"`);
    }
  }

  // Cycle detection over declared deps.
  const state = new Map<string, 1 | 2>();
  const visit = (m: string, path: string[]): void => {
    if (state.get(m) === 2) return;
    if (state.get(m) === 1) {
      problems.push(`dependency cycle: ${[...path, m].join(' -> ')}`);
      return;
    }
    state.set(m, 1);
    for (const d of modules[m]?.deps ?? []) visit(d, [...path, m]);
    state.set(m, 2);
  };
  for (const m of Object.keys(modules)) visit(m, []);

  for (const file of walk(srcDir)) {
    const from = owner(srcDir, file);
    if (from !== '$root' && !modules[from]) {
      problems.push(`${relative(srcDir, file)}: module "${from}" is not listed in modules.json`);
      continue;
    }
    const text = readFileSync(file, 'utf8');
    // Browser code (.js served to a page) cannot import a module: the rule is for TypeScript.
    if (file.endsWith('.ts') && !/\.(test|e2e)\.ts$/.test(file)) {
      const rel = relative(srcDir, file).split(sep).join('/');
      const fine = noCopies[rel] ?? [];
      for (const piece of fine)
        if (!text.includes(piece)) problems.push(`${rel}: holds no ${piece} any more: take it off NO_COPIES`);
      for (const [name, info] of Object.entries(modules)) {
        const copies = (info.shared?.copies ?? []).filter(
          (c) =>
            from !== name &&
            linesHolding(text, c).some((line) => !fine.some((piece) => line.includes(piece))),
        );
        if (copiesToMove[rel] === name) {
          if (!copies.length)
            problems.push(
              `${rel}: no copy of what the shared utility "${name}" does any more: take it off COPIES_TO_MOVE and its open item`,
            );
          continue;
        }
        for (const copy of copies)
          problems.push(
            `${rel}: does by hand what the shared utility "${name}" does (${said(copy)}); use ${name}/index.ts`,
          );
      }
    }
    for (const m of text.matchAll(IMPORT_RE)) {
      const spec = m[1] ?? m[2] ?? m[3];
      if (!spec?.startsWith('.')) continue;
      const target = resolve(dirname(file), spec);
      if (!target.startsWith(srcDir + sep)) continue;
      const to = owner(srcDir, target);
      if (to === from) continue;
      const where = `${relative(srcDir, file)} -> ${spec}`;
      if (to === '$root') {
        problems.push(`${where}: modules may not import the package root`);
        continue;
      }
      const rel = relative(join(srcDir, to), target);
      const extra = modules[to]?.entries ?? [];
      if (rel !== 'index.ts' && rel !== 'index.js' && rel !== 'index' && !extra.includes(rel)) {
        problems.push(`${where}: imports internals of "${to}"; use ${to}/index.ts`);
      }
      // Tests may use any module (through its index) to set up their scenario.
      if (/\.(test|e2e)\.ts$/.test(file)) continue;
      const declared = modules[from]?.deps ?? [];
      if (!declared.includes(to))
        problems.push(`${where}: "${from}" does not declare a dependency on "${to}"`);
      if (modules[from]?.side === 'library' && modules[to]?.side === 'workbench')
        problems.push(`${where}: library module imports workbench module "${to}"`);
    }
  }
  problems.push(...secondReaders(srcDir), ...secondStores(srcDir), ...bareLoads(srcDir, modules));
  return problems;
}

/** A module loaded by itself: not the import of a type, nor one a text writes out. */
const LOADS = /(?<!later\(\s*\(\) => )(?<!typeof )(?<![\w.])import\((?!\$)[^)]*\)(?!\s*(?:\.[A-Z]|\[))/;

/** Rule 8: a library module that loads another by itself, in whatever test asks first. */
const bareLoads = (srcDir: string, modules: Record<string, ModuleInfo>): string[] =>
  walk(srcDir)
    .filter((f) => modules[owner(srcDir, f)]?.side === 'library' && /(?<!\.(?:test|e2e))\.ts$/.test(f))
    .filter((f) => LOADS.test(readFileSync(f, 'utf8').replace(/^\s*(?:\/\/|\*|\/\*).*$/gm, '')))
    .map((f) => {
      const file = relative(srcDir, f).split(sep).join('/');
      return `${file}: loads a module by itself; later(() => import('…')) of registry/index.ts keeps no test in memory`;
    });

/** The one file that looks through the folder of profiles. */
const PROFILE_READER = 'steps/profilefiles.ts';
const LOOKS_THROUGH =
  /\b(?:readdir|opendir|glob|walk)\w*\((?:[^;=\n]*[^\w.])?(?:['"`]profiles['"`/]|PROFILES_DIR\b)/;
const STORES = /['"`/](grammar\.json|attention\.json|\w*\.?selectors\.(?:ya?ml|json))\b/;

/** Rule 7: a file that looks through the folder of profiles by itself, or names a store of one kind. */
function secondStores(srcDir: string): string[] {
  return walk(srcDir)
    .filter((f) => !/\.(test|e2e)\.ts$/.test(f))
    .flatMap((f) => {
      const file = relative(srcDir, f).split(sep).join('/');
      const text = readFileSync(f, 'utf8');
      const store = STORES.exec(text);
      return [
        ...(file !== PROFILE_READER && LOOKS_THROUGH.test(text)
          ? [`${file}: looks through the folder of profiles by itself; ask ${PROFILE_READER}`]
          : []),
        ...(store
          ? [
              `${file}: names ${store[1]}, a store of one kind; what a project defines is a definition in a profile's folder`,
            ]
          : []),
      ];
    });
}

/** The module that reads: the grammar. Its reader's names, as the module exports them. */
const GRAMMAR = 'backbone';
const GRAMMAR_READERS = ['read', 'readAs', 'readThing'];
/**
 * What a reading is called, read or bound: a function from text to one of these is a reader, and so is
 * one that gives it under another name (`readingNames`).
 */
const READING = ['Reading', 'ReadingNode', 'Description', 'Operand', 'Thing', 'Check', 'Plan', 'Target'];
/** The slot through which the grammar's reader reaches a module below the grammar's binder. */
const HANDED = ['thingReader'];

const naming = (names: Iterable<string>) => new RegExp(`\\b(${[...names].join('|')})\\b`);

/**
 * The names each file calls a reading by: the types' own, a type made of one (`type Found = Thing |
 * undefined`, `interface Found extends Thing`), here or in a file it is imported from, and any of
 * them imported under another name (`import type { Description as D }`).
 */
function readingNames(texts: Map<string, string>): (file: string) => RegExp {
  const everywhere = new Set(READING);
  const here = new Map([...texts.keys()].map((f) => [f, new Set<string>()]));
  let more = true;
  while (more) {
    more = false;
    for (const [file, text] of texts) {
      const own = here.get(file)!;
      const known = () => naming([...everywhere, ...own]);
      const add = (to: Set<string>, name: string) => {
        if (everywhere.has(name) || to.has(name)) return;
        to.add(name);
        more = true;
      };
      for (const m of text.matchAll(/\bimport\s+(?:type\s+)?\{([^}]*)\}/g))
        for (const [, from, to] of m[1].matchAll(/(\w+)\s+as\s+(\w+)/g)) if (known().test(from)) add(own, to);
      // What a type holds in a field of its own is not what it is.
      for (const m of text.matchAll(/^[ \t]*(export\s+)?type\s+(\w+)(?:<[^=]*>)?\s*=\s*([^;]+);/gm))
        if (known().test(m[3].replace(/\{[^{}]*\}/g, ''))) add(m[1] ? everywhere : own, m[2]);
      for (const m of text.matchAll(
        /^[ \t]*(export\s+)?interface\s+(\w+)(?:<[^{]*>)?\s+extends\s+([^{]+)\{/gm,
      ))
        if (known().test(m[3])) add(m[1] ? everywhere : own, m[2]);
    }
  }
  return (file) => naming([...everywhere, ...here.get(file)!]);
}

/**
 * Rule 6: every function from text to a reading, outside the grammar module, with what it calls.
 * A function is grounded when its body calls the grammar's reader or a grounded function; the rest
 * are second readers.
 */
function secondReaders(srcDir: string): string[] {
  const found: { file: string; name: string; body: string }[] = [];
  const handedIn: { file: string; name: string }[] = [];
  const decl =
    /^[ \t]*(?:export\s+)?(?:async\s+)?function\s+(\w+)\s*(?:<[^>]*>)?\(([^)]*)\)\s*:\s*([^{]+)\{|^[ \t]*(?:export\s+)?const\s+(\w+)\s*=\s*(?:async\s*)?\(([^)]*)\)\s*:\s*([^=]+)=>/gm;
  const texts = new Map(
    walk(srcDir)
      .filter((f) => f.endsWith('.ts') && !/\.(test|e2e)\.ts$/.test(f) && owner(srcDir, f) !== GRAMMAR)
      .map((f) => [f, readFileSync(f, 'utf8')]),
  );
  const namesIn = readingNames(texts);
  for (const [file, text] of texts) {
    const reading = namesIn(file);
    for (const m of text.matchAll(decl)) {
      const name = m[1] ?? m[4];
      const params = m[2] ?? m[5];
      const returns = m[3] ?? m[6];
      if (!/^\s*\w+\??\s*:\s*string\b/.test(params) || !reading.test(returns)) continue;
      // The body: up to the next declaration that starts a line.
      const start = (m.index ?? 0) + m[0].length;
      const next = /\n(?:export |function |const |async function |\/\*\*|\/\/ -)/.exec(text.slice(start));
      found.push({ file, name, body: text.slice(start, next ? start + next.index : undefined) });
    }
    for (const m of text.matchAll(/\buse(\w*)Reader\(\s*(\w+)\s*\)/g)) handedIn.push({ file, name: m[2] });
  }
  const calls = (body: string, names: string[]) => names.some((n) => new RegExp(`\\b${n}\\s*\\(`).test(body));
  const grounded = new Set<string>();
  let more = true;
  while (more) {
    more = false;
    for (const f of found)
      if (!grounded.has(f.name) && calls(f.body, [...GRAMMAR_READERS, ...HANDED, ...grounded])) {
        grounded.add(f.name);
        more = true;
      }
  }
  return [
    ...found
      .filter((f) => !grounded.has(f.name))
      .map(
        (f) =>
          `${relative(srcDir, f.file)}: ${f.name} reads a text into a reading without the grammar; read it with ${GRAMMAR}/index.ts (${GRAMMAR_READERS.join(', ')})`,
      ),
    ...handedIn
      .filter((h) => !grounded.has(h.name))
      .map(
        (h) =>
          `${relative(srcDir, h.file)}: hands in ${h.name} as the reader of a thing, which does not read with ${GRAMMAR}/index.ts`,
      ),
  ];
}

/** The shared utilities page, from modules.json and each module's public names. */
export function sharedUtilitiesPage(srcDir: string): string {
  const modules = JSON.parse(readFileSync(join(srcDir, 'modules.json'), 'utf8')) as Record<
    string,
    ModuleInfo
  >;
  const lines = [
    '# Shared utilities',
    '',
    'Generated from `src/modules.json` (`npm run backbone`); do not edit by hand. Each is the one place its job is done: use it, and never write a copy of it in another module (`npm run check:boundaries` finds the known copies). A new shared utility is a module with `shared` in `src/modules.json`.',
    '',
  ];
  for (const [name, info] of Object.entries(modules).sort(([a], [b]) => a.localeCompare(b))) {
    if (!info.shared) continue;
    const index = readFileSync(join(srcDir, name, 'index.ts'), 'utf8');
    const names = [
      ...new Set(
        [
          ...[...index.matchAll(/^export (?:async )?(?:function|const|class|type|interface) (\w+)/gm)].map(
            (m) => m[1],
          ),
          ...[...index.matchAll(/^export (?:type )?\{([^}]*)\}/gm)].flatMap((m) =>
            m[1]
              .split(',')
              .map((n) =>
                n
                  .replace(/^\s*type\s+/, '')
                  .replace(/^.*\bas\s+/, '')
                  .trim(),
              )
              .filter(Boolean),
          ),
        ].sort((a, b) => a.localeCompare(b)),
      ),
    ];
    lines.push(`## \`${name}\` (\`src/${name}/index.ts\`)`, '', info.shared.about, '');
    if (names.length) lines.push(`Public names: ${names.map((n) => `\`${n}\``).join(', ')}.`, '');
    if (info.shared.copies?.length)
      lines.push(
        `Never by hand: ${info.shared.copies.map((c) => (typeof c === 'string' ? `\`${c}\`` : c.is)).join(', ')}.`,
        '',
      );
  }
  return `${lines.join('\n').trimEnd()}\n`;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const dir = resolve(process.argv[2] ?? 'src');
  const problems = checkBoundaries(dir);
  if (problems.length) {
    console.error(`boundary check failed (${problems.length}):\n  ${problems.join('\n  ')}`);
    if (problems.some((p) => p.includes('does by hand')))
      console.error(
        'A line that reads what a program wrote is listed in NO_COPIES (scripts/check-boundaries.ts).',
      );
    process.exit(1);
  }
  console.log('boundary check ok');
}
