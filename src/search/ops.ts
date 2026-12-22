// The search tools: find (tier 1), narrow (tier 2), exact (tier 3), and
// the analysis on demand. Thin layers over core.ts; every reply is lines with pointers, its size and
// the exact next call (reply rules shared with the log tools).
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  compareGrids,
  entryLine,
  gridOf,
  readLog,
  shotFile,
  VISUAL_DEFAULTS,
  listLaunches,
  inRun,
  ptrOf,
  resultsDir,
  runOf,
  SIGN_NAMES,
  signsIn,
} from '../records/index.ts';
import { reply } from '../record-tools/index.ts';
import { defineOp, type OpDef, PbError } from '../registry/index.ts';
import { learnStructure, query, type Snapshot } from '../snapshot/index.ts';
import {
  everything,
  holderOf,
  itemsIn,
  pictureImage,
  scopeOf,
  snapshotFiles,
  snapshotOf,
} from './adapters.ts';
import { type Box, cropImg, hitLines, matcherOf, matchesInImage, searchText } from '../search-core/index.ts';

const tags = { input: ['control'], view: ['full'], on: ['cli', 'mcp', 'gui'], effect: 'read' } as const;

const findOp = defineOp({
  name: 'search.find',
  group: 'look',
  guide: { layer: 'look', rank: 1, next: '`search_narrow` on the pointer it returns' },
  summary:
    'Start here to look for anything: search text anywhere (logs, deep logs, what was on screen, snapshots, pictures by their text); only counts and pointers with a few words. Then narrow inside a pointer',
  example: 'npx playblocks search.find "Out of stock" --run r42',
  tags,
  params: {
    q: {
      type: 'string',
      required: true,
      pos: 0,
      desc: 'words (any case, accents and punctuation folded), "exact case", \'any case\', or /regex/',
    },
    run: { type: 'string', desc: 'only this test attempt (r1a2b)' },
    launch: { type: 'string', desc: 'a launch (default: the newest)' },
    in: { type: 'string', desc: 'only these sources: log, deep, screen, snapshot, ocr, net, console' },
    tok: { type: 'number', default: 600, desc: 'reply budget in tokens' },
  },
  async run(i: { q: string; run?: string; launch?: string; in?: string; tok: number }, ctx) {
    const results = resultsDir(ctx.cwd);
    const items = everything(ctx.cwd, {
      ...(i.run ? { run: runOf(results, i.run) } : {}),
      ...(i.launch ? { launch: i.launch } : {}),
      ...(i.in ? { in: i.in.split(',').map((x) => x.trim()) } : {}),
    });
    const r = searchText(items, i.q);
    const first = r.hits[0]?.ptr;
    return reply(
      hitLines(r, i.q),
      i.tok,
      first ? `search.narrow ${holderOf(first)} --q ${JSON.stringify(i.q)}` : undefined,
    );
  },
});

const narrowOp = defineOp({
  name: 'search.narrow',
  group: 'look',
  guide: { layer: 'look', rank: 2, next: '`search_exact` when you need a field, a role or a box' },
  summary:
    'Search inside one pointer: a test (r1a2b), a step (r1a2b/st9), an entry and what is inside it (r1a2b/e12), a span (r1a2b/e10..e40), a time range (r1a2b/t1000..5000), a snapshot or a node (snap:<key>/n12), a picture region (img:<id>@x,y,w,h)',
  tags,
  params: {
    ptr: { type: 'string', required: true, pos: 0 },
    q: { type: 'string', desc: 'text to look for there (omit: list what is there)' },
    category: { type: 'string', desc: 'error, network, console, signal, call or pw' },
    from: { type: 'number', desc: 'ms from the start, with the run pointer' },
    to: { type: 'number' },
    sentence: { type: 'string', desc: 'only the step this sentence reads as, matched by its key hash' },
    tok: { type: 'number', default: 800 },
  },
  async run(
    i: {
      ptr: string;
      q?: string;
      category?: string;
      from?: number;
      to?: number;
      sentence?: string;
      tok: number;
    },
    ctx,
  ) {
    let ptr = i.ptr;
    if ((i.from !== undefined || i.to !== undefined) && !/^t\d/.test(inRun(ptr).at ?? ''))
      ptr = `${inRun(ptr).run}/t${i.from ?? 0}..${i.to ?? 86_400_000}`;
    const s = scopeOf(ctx.cwd, ptr, runOf);
    let items = itemsIn(ctx.cwd, s);
    if (i.sentence || i.category) {
      const { readLog } = await import('../records/index.ts');
      const { categoryTokens, entryInCategory, stepIndexes } = await import('../record-tools/index.ts');
      const results = resultsDir(ctx.cwd);
      const run = runOf(results, inRun(ptr).run);
      const log = readLog(join(results, run.id));
      const steps = i.sentence ? stepIndexes(log, i.sentence) : undefined;
      const tokens = i.category ? categoryTokens(i.category) : undefined;
      const ids = new Set(
        log
          .filter((e) => (steps ? e.st !== undefined && steps.has(e.st) : true))
          .filter((e) => (tokens ? entryInCategory(e, tokens) : true))
          .map((e) => `${ptrOf(run)}/e${e.id}`),
      );
      items = items.filter((item) => ids.has(item.ptr.split('@')[0]));
    }
    if (!i.q)
      return reply(
        [
          `${items.length} lines in ${i.ptr}`,
          ...items.map(
            (l) => `${l.ptr} ${l.kind ?? ''}${l.note ? `, ${l.note}` : ''}: ${l.text.slice(0, 140)}`,
          ),
        ],
        i.tok,
        `search.exact ${i.ptr} --q <query>`,
      );
    const h = searchText(items, i.q);
    return reply(
      hitLines(h, i.q),
      i.tok,
      h.hits[0] ? `search.exact ${h.hits[0].ptr} --q <query>` : undefined,
    );
  },
});

/** Log fields as a query: k=error lvl=warn src=net st=3 text="..." */
function fieldFilter(q: string): (e: import('../records/index.ts').Entry) => boolean {
  const parts = [...q.matchAll(/(\w+)\s*(=|~)\s*("[^"]*"|'[^']*'|\S+)/g)];
  if (!parts.length)
    throw new PbError('E_INPUT', `"${q}" has no fields`, {
      possibleCause:
        'the filter may be written in another form (k=error lvl=warn src=net st=3 ms>500 text~"declined")',
    });
  return (e) =>
    parts.every(([, k, op, raw]) => {
      const v = raw.replace(/^["']|["']$/g, '');
      const have = String(
        (e as unknown as Record<string, unknown>)[k === 'text' ? 'msg' : k] ?? (k === 'lvl' ? 'info' : ''),
      );
      return op === '~' ? matcherOf(v)(have) !== undefined : have === v;
    });
}

const exactOp = defineOp({
  name: 'search.exact',
  group: 'look',
  guide: { layer: 'look', rank: 3, next: 'the call the pointer names (`log_get`, `snap`, or `shots_get`)' },
  summary:
    'The source\'s own matcher inside a pointer: a composite query in a snapshot (css=, xpath=, role=, a description), log fields in a test or span (k=error src=net text~"..."), or in a picture region a sign at any size (template:error-icon, template:warning-icon), a template (template:<PNG file>) or a change against another picture (change:img:<id>)',
  tags,
  params: {
    ptr: { type: 'string', required: true, pos: 0 },
    q: { type: 'string', required: true },
    box: { type: 'string', desc: 'x,y,w,h: only this region of a picture' },
    min: { type: 'number', desc: 'lowest score to keep (0 to 1)' },
    tok: { type: 'number', default: 800 },
  },
  async run(i: { ptr: string; q: string; box?: string; min?: number; tok: number }, ctx) {
    const s = scopeOf(ctx.cwd, i.ptr, runOf);
    const results = resultsDir(ctx.cwd);
    if (s.kind === 'snapshot' || s.kind === 'node') {
      const snap: Snapshot = snapshotOf(s.snapFile!);
      const under = s.node ? snap.node(s.node) : undefined;
      const hits = query(snap, i.q, { mode: 'full' }).filter(
        (m) => !under || m.ref === under.ref || snap.ancestors(snap.node(m.ref)).includes(under),
      );
      return reply(
        [
          `${hits.length} match${hits.length === 1 ? '' : 'es'} for ${i.q} in ${i.ptr}`,
          ...hits.map(
            (m) =>
              `snap:${s.snapKey}/${m.ref} ${m.role} "${m.name}" ${m.level}${m.box ? ` @${[m.box.x, m.box.y, m.box.w, m.box.h].map(Math.round).join(',')}` : ''}`,
          ),
        ],
        i.tok,
      );
    }
    if (s.kind === 'picture') {
      const p = pictureImage(findPicture(results, s.img!));
      const box: Box = s.box ?? [0, 0, p.width, p.height];
      const tm = /^template:(.+)$/.exec(i.q);
      if (tm) {
        const sign = SIGN_NAMES.includes(tm[1]);
        const t = !sign && existsSync(tm[1]) ? pictureImage(tm[1]) : undefined;
        if (!sign && !t)
          throw new PbError('E_NOT_FOUND', `no template "${tm[1]}"`, {
            possibleCause: `the template name may be misspelt (${SIGN_NAMES.map((n) => `template:${n}`).join(', ')}, or a PNG file)`,
          });
        let region = box;
        if (i.box) {
          const parts = i.box.split(',').map(Number);
          if (parts.length !== 4 || parts.some((n) => Number.isNaN(n)))
            throw new PbError('E_INPUT', `"${i.box}" is not x,y,w,h`, {
              possibleCause: 'the box may be four numbers separated by commas',
            });
          region = parts as Box;
        }
        const hits = t
          ? matchesInImage(p, t, [region], i.min)
          : signsIn(p, tm[1], [region], i.min);
        return reply(
          hits.length
            ? hits.map((h) => `found at img:${s.img}@${h.box.join(',')} (${Math.round(h.score * 100)}%)`)
            : [`not found in img:${s.img}@${region.join(',')}`],
          i.tok,
        );
      }
      const ch = /^change:(?:img:)?([0-9a-f]{12})$/.exec(i.q);
      if (ch) {
        const area = cropImg(p, box);
        const other = cropImg(pictureImage(findPicture(results, ch[1])), box);
        const c = compareGrids(gridOf(other), gridOf(area), area, VISUAL_DEFAULTS);
        return reply(
          [
            `changed ${Math.round(c.chg * 1000) / 10}% in img:${s.img}@${box.join(',')}${c.boxes.length ? ` at ${JSON.stringify(c.boxes.map((b) => [b[0] + box[0], b[1] + box[1], b[2], b[3]]))}` : ''}`,
          ],
          i.tok,
        );
      }
      throw new PbError('E_INPUT', `"${i.q}" is not a picture query`, {
        possibleCause:
          'the query may be written in another form (template:<name or file>, or change:img:<id>)',
      });
    }
    const keep = fieldFilter(i.q);
    const ids = new Set(
      itemsIn(ctx.cwd, s)
        .map((l) => /\/e(\d+)$/.exec(l.ptr)?.[1])
        .filter(Boolean)
        .map(Number),
    );
    const log = readLog(join(results, s.run!.id)).filter((e) => ids.has(e.id) && keep(e));
    return reply(
      [
        `${log.length} entr${log.length === 1 ? 'y' : 'ies'} for ${i.q}`,
        ...log.map((e) => entryLine(e, ptrOf(s.run!))),
      ],
      i.tok,
      log[0] ? `log.get ${ptrOf(s.run!)}/e${log[0].id} --around 2` : undefined,
    );
  },
});

function findPicture(results: string, id: string): string {
  for (const l of listLaunches(results)) {
    const f = shotFile(join(results, l.id), id);
    if (f) return f;
  }
  throw new PbError('E_NOT_FOUND', `no picture img:${id}`);
}

const analyzeRunOp = defineOp({
  name: 'analyze.run',
  group: 'look',
  summary:
    'The analysis after a test (classic, no neural net): template changes by the three rules (new template, count above the baseline, unseen pair), slow steps, failure group, visual changes; information, never an alert',
  tags,
  params: { run: { type: 'string', required: true, pos: 0 }, tok: { type: 'number', default: 600 } },
  async run(i: { run: string; tok: number }, ctx) {
    const results = resultsDir(ctx.cwd);
    const r = runOf(results, i.run);
    const f = join(results, r.id, 'analysis.json');
    if (!existsSync(f)) return reply([`no analysis for ${ptrOf(r)} (its record holds none)`], i.tok);
    const a = JSON.parse(readFileSync(f, 'utf8'));
    const lines = [
      `${ptrOf(r)} against ${a.baselineRuns?.length ?? 0} earlier pass${a.baselineRuns?.length === 1 ? '' : 'es'}`,
    ];
    for (const c of a.changes ?? []) lines.push(`  ${c.rule}: ${c.what}`);
    for (const s of a.slow ?? []) lines.push(`  slow: ${s}`);
    if (a.visualDiff?.length) lines.push(`  looks different at steps ${a.visualDiff.join(', ')}`);
    if (a.spans)
      lines.push(
        `  agree ${a.spans.agree.map((x: number[]) => x.join('-')).join(', ') || 'nowhere'}; diverge ${a.spans.differ.join(', ') || 'nowhere'}`,
      );
    return reply(lines, i.tok, `runs.diff ${ptrOf(r)}`);
  },
});

const analyzeStructureOp = defineOp({
  name: 'analyze.structure',
  group: 'look',
  summary:
    "Across earlier snapshots of an app: its repeating structures (groups, items, sections) and which attributes are stable or not, from the profile builder's structure code; information only",
  tags,
  params: {
    snaps: { type: 'string', desc: 'snapshot keys or files, comma-separated (default: every kept snapshot)' },
    env: { type: 'string', default: 'local', desc: 'the environment they came from' },
    tok: { type: 'number', default: 800 },
  },
  async run(i: { snaps?: string; env: string; tok: number }, ctx) {
    const results = resultsDir(ctx.cwd);
    const known = snapshotFiles(ctx.cwd, results);
    const pick = i.snaps
      ? i.snaps
          .split(',')
          .map((x) => x.trim())
          .map((x) => known.find((k) => k.key === x.replace(/^snap:/, ''))?.file ?? x)
      : known.map((k) => k.file);
    if (!pick.length)
      return reply(["no snapshots kept yet (agents' session snapshots, failures' composites)"], i.tok);
    const f = learnStructure(pick.map((file) => ({ snap: snapshotOf(file), env: i.env })));
    const lines = [`${pick.length} snapshot${pick.length > 1 ? 's' : ''}`];
    for (const a of f.attributes.slice(0, 15))
      lines.push(
        `  attribute ${a.key}: ${a.verdict} (${a.why}; unique ${Math.round(a.unique * 100)}%, stable ${Math.round(a.stable * 100)}%)`,
      );
    for (const g of f.groups.slice(0, 10)) lines.push(`  group ${g.item} ×${g.items} in ${g.container}`);
    for (const s of f.sections.slice(0, 10)) lines.push(`  section "${s.label}" (${s.tag})`);
    return reply(lines, i.tok);
  },
});

export const ops: OpDef[] = [findOp, narrowOp, exactOp, analyzeRunOp, analyzeStructureOp];
