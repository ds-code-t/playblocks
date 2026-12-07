// The coverage report (batch 5, item 14, G117; Dan, 2026-12-07 01:03 to 02:00, locked; research
// docs/research/coverage-reports.md and coverage-report-agent-instructions.md). A consumer project's
// agent makes it (the guide page "coverage-report", then `playblocks report coverage`): this gathers
// the structured part from the profile builder's catalog maps (profiles/<App>/catalog-map.yaml),
// the profiles' own definitions and the snapshots the maps were made from, scrubs every app word
// into numbered placeholders, and refuses to write a report that still holds anything that looks
// like a URL, a host, an e-mail, an address, a long number, a word from the project's deny list or
// a word seen as page text. The person reads both files and posts them by hand to a "Coverage
// report" issue on the PlayBlocks repository; nothing is uploaded from here.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import type * as YAMLTypes from 'yaml';
import { catalogVersion, categoryNames, countMarkers, PACKS, packsOn, ROUTES } from '../describe/index.ts';
import { lazyModule, PbError } from '../registry/index.ts';
import { loadSnapshot, type CatalogMap } from '../snapshot/index.ts';
import { profileNames, PROFILES_DIR, readProfileFolder } from './profiles.ts';

const YAML = lazyModule<typeof YAMLTypes>('yaml');

/** Words a report may keep: PlayBlocks' own vocabulary, markup and ARIA words, platform prefixes. */
const BASE_VOCAB = `
a an and or not the of in on at to by for with from as is are be no yes any all none
css xpath role roles query variants variant usual keep when unless name names words routes route
type types aria label labelled labelledby describedby controls data class id title alt href src
html body div span button input select option textarea table thead tbody tr td th row rows cell cells
column columns header headers grid gridcell rowheader columnheader list listitem item items ul ol li
link links form field fields textbox checkbox radio combobox listbox menu menuitem menubar tab tabs
tablist tabpanel panel dialog alertdialog alert status region section heading nav navigation main
banner footer img image icon icons svg path use symbol canvas iframe frame frames shadow root
custom element elements text value values placeholder hidden visible checked selected expanded
disabled readonly required invalid first last nth child children parent above below beside left
right top bottom before after near inside contains starts ends matches has have count
pill pills badge chip tag card toast tooltip banner error warning info success severity
open close more less add remove delete edit save cancel search filter sort menu hamburger chevron
x widget w container wrapper group layout content body page screen
`;

/** Public platform and library prefixes PlayBlocks already knows (research list). */
const PLATFORM_WORDS = [
  'px',
  'py',
  'pz',
  'pi',
  'slds',
  'mat',
  'mdc',
  'ag',
  'k',
  'dx',
  'ant',
  'mui',
  'oj',
  'sap',
  'ui5',
  'sn',
  'ms',
  'fa',
  'bi',
  'lightning',
  'force',
  'pega',
  'kendo',
];

function vocabulary(): Set<string> {
  const v = new Set(BASE_VOCAB.split(/\s+/).filter(Boolean));
  for (const n of categoryNames()) for (const w of n.split(/\s+/)) v.add(w.toLowerCase());
  for (const r of ROUTES) for (const w of r.split(/\s+/)) v.add(w);
  for (const w of PLATFORM_WORDS) v.add(w);
  for (const p of Object.values(PACKS)) for (const x of p.prefixes ?? []) v.add(x.toLowerCase());
  return v;
}

/**
 * The scrubber: every word that is not PlayBlocks' own vocabulary or a platform prefix becomes a
 * numbered placeholder (`w1`, `w2`, the same word the same placeholder), camel-case and
 * kebab-case split; numbers of five digits or more become `N`. What it replaced is counted.
 */
export class Scrubber {
  readonly map = new Map<string, string>();
  numbers = 0;
  private readonly vocab = vocabulary();

  word(w: string): string {
    const l = w.toLowerCase();
    if (this.vocab.has(l) || /^w\d+$/.test(l)) return w;
    let p = this.map.get(l);
    if (!p) {
      p = `w${this.map.size + 1}`;
      this.map.set(l, p);
    }
    return p;
  }

  text(s: string): string {
    return s
      .replace(/[A-Za-z]+/g, (run) =>
        // Split camel case, keep each part's own case pattern for readability.
        run
          .split(/(?<=[a-z])(?=[A-Z])/)
          .map((part) => this.word(part))
          .join(''),
      )
      .replace(/(?<![w\d])\d{5,}/g, () => {
        this.numbers++;
        return 'N';
      });
  }

  value(v: unknown): unknown {
    if (typeof v === 'string') return this.text(v);
    if (Array.isArray(v)) return v.map((x) => this.value(x));
    if (v && typeof v === 'object')
      return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, this.value(x)]));
    return v;
  }
}

/** What the refusing check finds in a report's text (empty: it may be written). */
export function refusals(text: string, deny: string[], pageWords: Set<string>): string[] {
  const out: string[] = [];
  const checks: [RegExp, string][] = [
    [/\bhttps?:\/\/\S+|\bwww\.\S+/i, 'a URL'],
    [/\b[\w.+-]+@[\w-]+\.[\w.-]+\b/, 'an e-mail address'],
    [/\b\d{1,3}(\.\d{1,3}){3}\b/, 'an IP address'],
    [/\b[a-z0-9-]+\.(com|net|org|io|local|corp|internal|lan|dev|app|cloud)\b/i, 'a host name'],
    [/\d{5,}/, 'a number with more than four digits'],
    [/[A-Za-z]:\\|\/(home|Users|var|opt|srv)\//, 'a file path'],
  ];
  for (const [re, what] of checks) {
    const m = re.exec(text);
    if (m) out.push(`${what}: "${m[0]}"`);
  }
  const words = new Set((text.toLowerCase().match(/[a-z]{2,}/g) ?? []).map((w) => w));
  for (const d of deny) {
    const parts = d.toLowerCase().match(/[a-z0-9]+/g) ?? [];
    if (parts.length && parts.every((p) => words.has(p) || text.toLowerCase().includes(p)))
      out.push(`a name from the deny list: "${d}"`);
  }
  for (const w of words) if (pageWords.has(w)) out.push(`a word seen as page text: "${w}"`);
  return out;
}

const range = (n: number) =>
  n < 1000 ? 'under 1k' : n < 10_000 ? '1k to 10k' : n < 100_000 ? '10k to 100k' : 'over 100k';

const RESULT: Record<string, string> = {
  default: 'default worked',
  overridden: 'needed override',
  unsure: 'unsure',
  'not present': 'not present',
};

export interface CoverageReport {
  dir: string;
  files: string[];
  removed: string[];
  refused?: string[];
}

/**
 * Make the report from the catalog maps of the given profiles (default: every profile folder with
 * a map). Writes coverage-report/coverage-report.yaml and notes.md unless the check refuses.
 */
export function makeCoverageReport(
  cwd: string,
  opts: { profiles?: string[]; deny?: string[]; out?: string; browsers?: string[] } = {},
): CoverageReport {
  const names = opts.profiles?.length
    ? opts.profiles
    : profileNames(cwd).filter((n) => existsSync(join(cwd, PROFILES_DIR, n, 'catalog-map.yaml')));
  if (!names.length)
    throw new PbError('E_NOT_FOUND', 'no catalog map to report on', {
      possibleCause:
        'no profile has a catalog map yet (playblocks profile map <App> <snapshots...> makes one)',
    });
  const denyFile = join(cwd, 'coverage-deny.txt');
  const deny = [
    ...(opts.deny ?? []),
    ...(existsSync(denyFile)
      ? readFileSync(denyFile, 'utf8')
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter((l) => l && !l.startsWith('#'))
      : []),
  ];
  const scrub = new Scrubber();
  const pageWords = new Set<string>();
  const vocab = vocabulary();
  const coverage = new Map<string, { result: string; screens: number }>();
  const overrides: Record<string, unknown>[] = [];
  const newTypes: Record<string, unknown>[] = [];
  const icons: Record<string, unknown>[] = [];
  const problems: { id: number; summary: string; note: number }[] = [];
  const platformCounts: Record<string, Record<string, number>> = {};
  const env = {
    frames: new Set<string>(),
    shadow: new Set<string>(),
    canvas: false,
    virtual: false,
    sizes: [] as number[],
  };
  for (const name of names) {
    const mapFile = join(cwd, PROFILES_DIR, name, 'catalog-map.yaml');
    if (!existsSync(mapFile))
      throw new PbError('E_NOT_FOUND', `profile "${name}" has no catalog map`, {
        possibleCause: `the catalog was never mapped onto ${name} (playblocks profile map ${name} <snapshots...>)`,
      });
    const map = YAML.parse(readFileSync(mapFile, 'utf8')) as CatalogMap & { snapshots?: string[] };
    for (const f of map.snapshots ?? []) {
      let snap: ReturnType<typeof loadSnapshot>;
      try {
        snap = loadSnapshot(f, cwd);
      } catch {
        continue;
      }
      env.sizes.push(snap.nodes.length);
      for (const n of snap.nodes) {
        if (n.el.childElementCount) continue;
        for (const w of (n.el.textContent ?? '').toLowerCase().match(/[a-z]{4,}/g) ?? [])
          if (!vocab.has(w)) pageWords.add(w);
      }
      const doc = snap.doc as unknown as Document;
      if (doc.querySelector('iframe, frame')) env.frames.add('same-origin or unknown');
      if (doc.querySelector('canvas')) env.canvas = true;
      if (doc.querySelector('[aria-rowcount]')) {
        const g = doc.querySelector('[aria-rowcount]')!;
        if (Number(g.getAttribute('aria-rowcount')) > g.querySelectorAll('[role=row], tr').length)
          env.virtual = true;
      }
      const raw = (() => {
        try {
          return readFileSync(join(cwd, f), 'utf8');
        } catch {
          return '';
        }
      })();
      if (/shadowrootmode/.test(raw)) env.shadow.add(/data-pb-was=\\?"closed/.test(raw) ? 'closed' : 'open');
      const counts = countMarkers(
        doc,
        Object.fromEntries(Object.entries(PACKS).map(([k, p]) => [k, { markers: p.markers }])) as never,
      ) as Record<string, Record<string, number>>;
      for (const [pack, c] of Object.entries(counts))
        for (const [m, k] of Object.entries(c)) {
          platformCounts[pack] ??= {};
          platformCounts[pack][m] = (platformCounts[pack][m] ?? 0) + k;
        }
    }
    for (const t of map.types) {
      const had = coverage.get(t.type);
      // Over several apps the strongest result wins: needed override, unsure, default, not present.
      const rank = ['not present', 'default worked', 'unsure', 'needed override'];
      const r = RESULT[t.status] ?? 'unsure';
      if (!had || rank.indexOf(r) > rank.indexOf(had.result))
        coverage.set(t.type, { result: r, screens: t.screens });
      if (t.status === 'overridden' || t.status === 'unsure') {
        const folder = readProfileFolder(cwd, name);
        const own = folder?.types[Object.keys(folder.types).find((k) => k.toLowerCase() === t.type) ?? ''];
        const a = t.agree;
        overrides.push({
          type: t.type,
          builtOn: t.type,
          change: own ? scrub.value(own.def) : 'defined in the project',
          evidence:
            a && t.elements
              ? `seen on ${t.screens} screen(s); the override and the built-in agree on ${a.both} element(s), the built-in alone finds ${a.onlyBuiltIn}, the override alone ${a.onlyOverride}`
              : 'not compared',
        });
        if (a && (a.onlyBuiltIn || a.onlyOverride)) {
          problems.push({
            id: problems.length + 1,
            summary: `the built-in ${t.type} type ${a.onlyBuiltIn ? 'matched elements the app does not count as one' : 'missed elements of this kind'}`,
            note: problems.length + 1,
          });
        }
      }
    }
    for (const p of map.proposed ?? [])
      newTypes.push({
        name: scrub.text(p.name),
        builtOn: p.builtOn,
        definition: scrub.text(p.query),
        evidence: `seen on ${p.screens} screen(s)`,
      });
    const folder = readProfileFolder(cwd, name);
    for (const [type, t] of Object.entries(folder?.types ?? {}))
      for (const fp of (t.def.fingerprints as string[] | undefined) ?? [])
        icons.push({ fingerprint: fp, meaning: type });
  }
  const on = packsOn(platformCounts, {});
  const largest = Math.max(0, ...env.sizes);
  const report = {
    playblocks: catalogVersion(),
    date: new Date().toISOString().slice(0, 10),
    platforms: on.length ? on.map((k) => PACKS[k].label.replace(/\s*\(.*\)$/, '')) : ['none detected'],
    browsers: opts.browsers ?? ['chromium'],
    environment: {
      frames: env.frames.size ? 'present' : 'none',
      shadowRoots: env.shadow.size === 2 ? 'both' : env.shadow.size ? [...env.shadow][0] : 'none',
      canvas: env.canvas ? 'yes' : 'no',
      virtualScrolling: env.virtual ? 'yes' : 'no',
      pageSize: `${range(largest)} elements`,
    },
    coverage: [...coverage.entries()]
      .filter(([, c]) => c.result !== 'not present')
      .map(([type, c]) => ({
        type,
        result: c.result,
        ...(problems.find((p) => p.summary.includes(` ${type} `))
          ? { problem: problems.find((p) => p.summary.includes(` ${type} `))!.id }
          : {}),
      })),
    notPresent: [...coverage.entries()].filter(([, c]) => c.result === 'not present').map(([t]) => t),
    overrides,
    newTypes,
    icons,
    problems,
  };
  const removed = [
    `${scrub.map.size} word(s) of the app's own (class names, ids, attribute values) replaced with placeholders w1 to w${scrub.map.size}`,
    ...(scrub.numbers ? [`${scrub.numbers} long number(s) replaced with N`] : []),
    'no page text, values, URLs, host names, screenshots or markup are included',
  ];
  const head = `# PlayBlocks coverage report (made by playblocks report coverage; read it all before posting).\n# Removed: ${removed.join('; ')}.\n`;
  const yamlText = head + YAML.stringify(report);
  const notes = `# Notes for the coverage report\n\nOne numbered section per problem in coverage-report.yaml, in plain words: what the pattern is, what PlayBlocks did, what it should do. A generic skeleton (a few lines of textbook HTML written from scratch with generic words) only where it truly helps; never markup, text or names from the application. See the agents' guide, "coverage-report".\n\n${problems.map((p) => `## ${p.id}. ${p.summary}\n\n(Describe the pattern generically here.)\n`).join('\n')}`;
  // Page words are looked for in what came from the app (its definitions, proposed types, icons),
  // not in the report's own fixed wording.
  const fromApp = YAML.stringify({ overrides, newTypes, icons });
  const refused = [
    ...new Set([
      ...refusals(yamlText, deny, new Set()),
      ...refusals(notes, deny, new Set()),
      ...refusals(fromApp, [], pageWords),
    ]),
  ];
  const dir = join(cwd, opts.out ?? 'coverage-report');
  if (refused.length) return { dir: relative(cwd, dir).replaceAll('\\', '/'), files: [], removed, refused };
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'coverage-report.yaml'), yamlText);
  writeFileSync(join(dir, 'notes.md'), notes);
  return {
    dir: relative(cwd, dir).replaceAll('\\', '/'),
    files: ['coverage-report.yaml', 'notes.md'].map((f) => relative(cwd, join(dir, f)).replaceAll('\\', '/')),
    removed,
  };
}
