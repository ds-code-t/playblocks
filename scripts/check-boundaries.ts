// Module boundary check. See docs/design.md "Package layout".
// Rules:
//  1. A file may import another module only through that module's index.ts (or a file the
//     module lists under "entries" in modules.json).
//  2. A module may import only the modules it declares in src/modules.json.
//  3. A library module may never import a workbench module.
//  4. Declared module dependencies must not form a cycle.
// Test files (*.test.ts, *.e2e.ts) follow rule 1 only.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

export interface ModuleInfo {
  side: 'library' | 'workbench';
  deps: string[];
  /** Extra public files besides index.ts: light entry points that skip the module's heavy imports. */
  entries?: string[];
}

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

export function checkBoundaries(srcDir: string): string[] {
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
  return problems;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const dir = resolve(process.argv[2] ?? 'src');
  const problems = checkBoundaries(dir);
  if (problems.length) {
    console.error(`boundary check failed (${problems.length}):\n  ${problems.join('\n  ')}`);
    process.exit(1);
  }
  console.log('boundary check ok');
}
