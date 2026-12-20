// Desktop detection. A scan of the project's source says
// which tests control a desktop, so their desktop lease is taken when they start, in the machine's
// queue, rather than in the middle of the test. A test controls a desktop when its own steps open
// or use an app ("open the "Calculator" App", "in the "X" App, ...", "in the Root Context, ...", "close
// the App"), or when a flow it calls does (followed through flows called by
// name or by their variable). The scan only warns where it cannot know: a flow called by a
// templated name, or a name it cannot find, "may touch a desktop app through a called flow". A test
// that reaches a desktop step on a machine with no desktop reserved fails at once (remote.ts).
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { useDesktopNeed } from './remote.ts';
import { relativePosix } from '../paths/index.ts';
import { hasReference } from '../template/index.ts';
import { type StepCall, stepCalls } from '../spec-steps/index.ts';
import { carriesTag } from './core.ts';
import { parseSentence } from './grammar.ts';
import { allActions } from './bind.ts';

interface Part {
  direct: boolean;
  /** Flows it runs by name ("run "Fill the name"") or calls by variable (fillName(...)). */
  names: string[];
  idents: string[];
  /** Calls the scan cannot follow (templated names). */
  dynamic: string[];
}

interface FileScan {
  flows: { ident?: string; name: string; part: Part }[];
  tests: { title: string; part: Part }[];
}

const FLOW = /(?:export\s+)?(?:const|let)\s+(\w+)\s*=\s*flow\(\s*(['"`])(.*?)\2|\bflow\(\s*(['"`])(.*?)\4/g;
const TEST = /\btest(?:\.(?:only|skip|fixme|fail|slow))?\(\s*(['"`])(.*?)\1/g;

/**
 * What a flow's or a test's code does with desktops: its steps as the grammar reads them (an app
 * opened, closed or acted in, the Root Context), the flows they run by name, and the functions the
 * code calls (`openApp(…)` among them).
 */
function partOf(text: string, calls: StepCall[]): Part {
  const names: string[] = [];
  const dynamic: string[] = [];
  const idents = [...text.matchAll(/\b([A-Za-z_]\w*)\s*\(/g)].map((m) => m[1]);
  let direct = idents.includes('openApp');
  for (const c of calls) {
    if (c.sentence === undefined) continue;
    let actions: ReturnType<typeof allActions>;
    try {
      actions = allActions(parseSentence(c.sentence).actions);
    } catch {
      continue;
    }
    for (const a of actions) {
      if (a.kind === 'app' || a.app || a.inApp) direct = true;
      if (carriesTag('verb', a.word, 'runs') && a.value !== undefined) {
        const n = a.value.includes('>') ? a.value.split('>').pop()!.trim() : a.value;
        if (hasReference(n)) dynamic.push(n);
        else names.push(n);
      }
    }
  }
  return { direct, names, idents, dynamic };
}

/** Cut one file into its flows and tests (each up to the next flow or test). */
export function scanSource(text: string): FileScan {
  const marks: { at: number; kind: 'flow' | 'test'; ident?: string; name: string }[] = [];
  for (const m of text.matchAll(FLOW))
    marks.push({ at: m.index, kind: 'flow', ...(m[1] ? { ident: m[1] } : {}), name: m[3] ?? m[5] });
  for (const m of text.matchAll(TEST)) {
    // test.describe('...') is a group, not a test.
    if (/\btest\.describe/.test(text.slice(m.index, m.index + 14))) continue;
    marks.push({ at: m.index, kind: 'test', name: m[2] });
  }
  marks.sort((a, b) => a.at - b.at);
  const calls = stepCalls(text);
  const out: FileScan = { flows: [], tests: [] };
  marks.forEach((mk, i) => {
    const end = marks[i + 1]?.at ?? text.length;
    const body = text.slice(mk.at, end);
    const part = partOf(
      body,
      calls.filter((c) => c.start >= mk.at && c.start < end),
    );
    if (mk.kind === 'flow') out.flows.push({ ...(mk.ident ? { ident: mk.ident } : {}), name: mk.name, part });
    else out.tests.push({ title: mk.name, part });
  });
  return out;
}

const SKIP = new Set(['node_modules', '.git', 'playblocks-results', 'test-results', 'dist', '.playblocks']);

function sourceFiles(root: string, depth = 0): string[] {
  if (depth > 8) return [];
  let names: string[] = [];
  try {
    names = readdirSync(root);
  } catch {
    return [];
  }
  const out: string[] = [];
  for (const n of names) {
    if (SKIP.has(n) || n.startsWith('.')) continue;
    const p = join(root, n);
    let dir = false;
    try {
      dir = statSync(p).isDirectory();
    } catch {
      continue;
    }
    if (dir) out.push(...sourceFiles(p, depth + 1));
    else if (/\.[cm]?[jt]s$/.test(n) && !/\.d\.ts$/.test(n)) out.push(p);
  }
  return out;
}

interface ProjectScan {
  root: string;
  files: Map<string, FileScan>;
  byName: Map<string, Part>;
  byIdent: Map<string, Part>;
}

const cache = new Map<string, { at: number; scan: ProjectScan }>();

/** Scan a project (cached for a few seconds; one run reads it once per worker). */
export function scanProject(root: string = process.cwd()): ProjectScan {
  const key = resolve(root);
  const have = cache.get(key);
  if (have && Date.now() - have.at < 5000) return have.scan;
  const files = new Map<string, FileScan>();
  const byName = new Map<string, Part>();
  const byIdent = new Map<string, Part>();
  for (const f of sourceFiles(key)) {
    let text: string;
    try {
      text = readFileSync(f, 'utf8');
    } catch {
      continue;
    }
    if (!/\b(test|flow)\(/.test(text)) continue;
    const s = scanSource(text);
    files.set(f, s);
    for (const fl of s.flows) {
      byName.set(fl.name.toLowerCase(), fl.part);
      if (fl.ident) byIdent.set(fl.ident, fl.part);
    }
  }
  const scan = { root: key, files, byName, byIdent };
  cache.set(key, { at: Date.now(), scan });
  return scan;
}

/** Whether a part controls a desktop, following the flows it calls; what the scan could not follow. */
export function partNeeds(scan: ProjectScan, part: Part): { needs: boolean; may: string[] } {
  const seen = new Set<Part>();
  const may: string[] = [];
  const visit = (p: Part, via: string[]): boolean => {
    if (seen.has(p)) return false;
    seen.add(p);
    if (p.direct) return true;
    for (const d of p.dynamic) may.push(`run "${d}"${via.length ? ` (inside ${via.join(' > ')})` : ''}`);
    for (const n of p.names) {
      const f = scan.byName.get(n.toLowerCase());
      if (!f) {
        may.push(`run "${n}" (not found by the scan)${via.length ? ` inside ${via.join(' > ')}` : ''}`);
        continue;
      }
      if (visit(f, [...via, n])) return true;
    }
    for (const id of p.idents) {
      const f = scan.byIdent.get(id);
      if (f && visit(f, [...via, id])) return true;
    }
    return false;
  };
  const needs = visit(part, []);
  return { needs, may: needs ? [] : [...new Set(may)] };
}

/** What the scan says of one test (by its file and title). */
function testNeeds(file: string, title: string, root?: string): { needs: boolean; may: string[] } {
  const scan = scanProject(root ?? process.cwd());
  let fs = scan.files.get(resolve(file));
  if (!fs) {
    try {
      fs = scanSource(readFileSync(file, 'utf8'));
    } catch {
      return { needs: false, may: [] };
    }
  }
  const t = fs.tests.find((x) => x.title === title);
  return t ? partNeeds(scan, t.part) : { needs: false, may: [] };
}

/** Every test in the project: whether it controls a desktop, and the warnings (for the CLI and the Workbench). */
export function desktopReport(root: string = process.cwd()): {
  file: string;
  test: string;
  desktop: boolean;
  may: string[];
}[] {
  const scan = scanProject(root);
  const out: { file: string; test: string; desktop: boolean; may: string[] }[] = [];
  for (const [f, s] of scan.files)
    for (const t of s.tests) {
      const r = partNeeds(scan, t.part);
      out.push({
        file: relativePosix(scan.root, f),
        test: t.title,
        desktop: r.needs,
        may: r.may,
      });
    }
  return out;
}

useDesktopNeed((info) => testNeeds(info.file, info.title));
