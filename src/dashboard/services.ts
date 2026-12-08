// The services list and the dashboard's Services page (Dan, 2026-12-03, locked at 22:11 to 22:14;
// Phase 59). The list is a plain data file (data/services.yaml) that people edit and agents fill:
// `services.harvest` proposes entries from the project's service calls and from every server the
// tests talked to in their run records. The Services page shows each service, the tests that use
// it, when its health check last passed and failed, and servers seen in runs but not listed.
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type * as YAMLTypes from 'yaml';
import {
  checkService,
  definitionEffect,
  HEALTH_SPEC,
  listDefinitions,
  readServices,
  SERVICES_FILE,
  type Service,
} from '../calls/index.ts';
import { listRecords, resultsDir } from '../record-tools/index.ts';
import { defineOp, type OpDef, PbError, lazyModule } from '../registry/index.ts';

// Loaded on first use: importing PlayBlocks stays light (round 10, R10-4).
const YAML = lazyModule<typeof YAMLTypes>('yaml');

/** The address part a service is known by: scheme, host and port. */
export function originOf(u: string | undefined): string | undefined {
  if (!u) return undefined;
  try {
    const url = new URL(u);
    if (!url.host || ['data:', 'about:', 'blob:', 'chrome:', 'chrome-extension:'].includes(url.protocol))
      return undefined;
    return `${url.protocol}//${url.host}`;
  } catch {
    return undefined;
  }
}

interface Seen {
  origin: string;
  tests: Set<string>;
  requests: number;
}

/** Servers the tests talked to, from the watch rows in the newest run records. */
export function seenServers(results: string, max = 300): Map<string, Seen> {
  const out = new Map<string, Seen>();
  for (const r of listRecords(results).slice(0, max)) {
    const w = r.attachments?.find((a) => a.name === 'watch.ndjson' && a.file);
    if (!w) continue;
    const file = join(results, r.id, w.file!);
    if (!existsSync(file)) continue;
    for (const line of readFileSync(file, 'utf8').split('\n')) {
      if (!line.includes('"net"') || !line.includes('"request"')) continue;
      let row: { kind?: string; sub?: string; url?: string };
      try {
        row = JSON.parse(line);
      } catch {
        continue;
      }
      const o = row.kind === 'net' && row.sub === 'request' ? originOf(row.url) : undefined;
      if (!o) continue;
      const s = out.get(o) ?? { origin: o, tests: new Set(), requests: 0 };
      s.tests.add(r.test.title);
      s.requests++;
      out.set(o, s);
    }
  }
  return out;
}

export interface Proposal extends Service {
  listed: boolean;
  /** How many tests talked to it in the newest runs. */
  tests: number;
  from: ('calls' | 'runs')[];
}

/** Entries for the services list: from the service calls and from the servers seen in runs. */
export function harvestServices(cwd: string): Proposal[] {
  const listed = readServices(cwd);
  const listedOrigins = new Map(listed.map((s) => [originOf(s.address) ?? s.address ?? s.name, s.name]));
  const byOrigin = new Map<string, Proposal>();
  const nameFor = (o: string) => {
    try {
      return new URL(o).host;
    } catch {
      return o;
    }
  };
  for (const d of listDefinitions(cwd)) {
    const o = originOf(typeof d.endpoint === 'string' ? d.endpoint : undefined);
    if (!o) continue;
    const p = byOrigin.get(o) ?? {
      name: nameFor(o),
      address: o,
      calls: [],
      listed: false,
      tests: 0,
      from: [],
    };
    // Only calls that read can be health checks.
    if (definitionEffect(d) === 'read') p.calls = [...(p.calls ?? []), d.name];
    if (!p.from.includes('calls')) p.from.push('calls');
    byOrigin.set(o, p);
  }
  for (const [o, s] of seenServers(resultsDir(cwd))) {
    const p = byOrigin.get(o) ?? {
      name: nameFor(o),
      address: o,
      calls: [],
      listed: false,
      tests: 0,
      from: [],
    };
    p.tests = s.tests.size;
    if (!p.from.includes('runs')) p.from.push('runs');
    byOrigin.set(o, p);
  }
  return [...byOrigin.values()]
    .map((p) => {
      const name = listedOrigins.get(p.address!);
      return {
        ...p,
        ...(name ? { name, listed: true } : {}),
        ...(p.calls?.length ? {} : { calls: undefined }),
      };
    })
    .sort((a, b) => Number(a.listed) - Number(b.listed) || b.tests - a.tests);
}

/** Add entries to data/services.yaml, keeping what is there (and its comments). */
export function addServices(cwd: string, add: Service[]): string[] {
  const file = join(cwd, SERVICES_FILE);
  mkdirSync(dirname(file), { recursive: true });
  const doc = existsSync(file)
    ? YAML.parseDocument(readFileSync(file, 'utf8'))
    : YAML.parseDocument(
        "# The services this project's tests depend on (PlayBlocks). Edit freely: add, remove, rename.\n# Each: address (checked as reachable), calls (service calls in calls/ that only read), notes.\n{}\n",
      );
  const names: string[] = [];
  for (const s of add) {
    let name = s.name;
    for (let i = 2; doc.has(name); i++) name = `${s.name}-${i}`;
    const { name: _n, ...rest } = s;
    const clean = Object.fromEntries(
      Object.entries(rest).filter(([, v]) => v !== undefined && !(Array.isArray(v) && !v.length)),
    );
    doc.set(name, doc.createNode(clean));
    names.push(name);
  }
  writeFileSync(file, doc.toString({ lineWidth: 0 }));
  return names;
}

export interface ServiceStatus extends Service {
  /** The newest health results, newest first. */
  history: { at: string; status: string; ms?: number; run: string; test: string }[];
  lastPassed?: string;
  lastFailed?: string;
  /** Tests that used it (by its calls, or by talking to its address). */
  tests: string[];
}

/** What the Services page shows: every listed service with its results, and servers seen but not listed. */
export function servicesStatus(
  cwd: string,
  results = resultsDir(cwd),
): {
  services: ServiceStatus[];
  unlisted: { address: string; tests: number }[];
  file: string;
} {
  const services = readServices(cwd);
  const seen = seenServers(results);
  const records = listRecords(results).slice(0, 500);
  const out: ServiceStatus[] = services.map((s) => {
    const history: ServiceStatus['history'] = [];
    const tests = new Set<string>(seen.get(originOf(s.address) ?? '')?.tests ?? []);
    for (const r of records) {
      for (const e of r.entities ?? [])
        if (e.kind === 'service' && e.id === s.name)
          history.push({
            at: r.startedAt,
            status: String((e.attrs as { status?: string } | undefined)?.status ?? 'unknown'),
            ms: (e.attrs as { ms?: number } | undefined)?.ms,
            run: r.id,
            test: r.test.title,
          });
      const calls = (r.events ?? []).filter((ev) => ev.type === 'call').map((ev) => String(ev.name));
      if (s.calls?.some((c) => calls.includes(c))) tests.add(r.test.title);
    }
    history.sort((a, b) => (a.at < b.at ? 1 : -1));
    return {
      ...s,
      history: history.slice(0, 20),
      lastPassed: history.find((h) => h.status === 'up')?.at,
      lastFailed: history.find((h) => h.status === 'down')?.at,
      tests: [...tests].sort(),
    };
  });
  const listed = new Set(services.map((s) => originOf(s.address)).filter(Boolean));
  const unlisted = [...seen.values()]
    .filter((s) => !listed.has(s.origin))
    .map((s) => ({ address: s.origin, tests: s.tests.size }))
    .sort((a, b) => b.tests - a.tests);
  return { services: out, unlisted, file: SERVICES_FILE.replaceAll('\\', '/') };
}

/** services.json beside index.db, for the dashboard's Services page (a static site has no server to ask). */
export function writeServicesJson(results: string, outDir: string): void {
  try {
    const cwd = dirname(results);
    writeFileSync(join(outDir, 'services.json'), JSON.stringify(servicesStatus(cwd, results)));
  } catch {
    // A broken services file must not stop the dashboard; the page says the list is missing.
    writeFileSync(join(outDir, 'services.json'), JSON.stringify({ services: [], unlisted: [], error: true }));
  }
}

const READ = { input: ['control'], view: ['full'], on: ['cli', 'mcp', 'gui'], effect: 'read' } as const;
const WRITE = { ...READ, effect: 'write' } as const;

export const servicesListOp = defineOp({
  name: 'services.list',
  summary: `The services the tests depend on (${SERVICES_FILE}), with their health history, the tests that use each, and servers seen in runs but not listed`,
  tags: READ,
  run: (_i, ctx) => servicesStatus(ctx.cwd),
});

export const servicesHarvestOp = defineOp({
  name: 'services.harvest',
  summary: `Propose entries for ${SERVICES_FILE} from the service calls and from every server the tests talked to; --write adds the ones not listed yet`,
  tags: WRITE,
  params: {
    write: { type: 'boolean', desc: `add every proposal not listed yet to ${SERVICES_FILE}` },
    only: { type: 'strings', desc: 'with --write: only these addresses or names' },
  },
  run(i: { write?: boolean; only?: string[] }, ctx) {
    const all = harvestServices(ctx.cwd);
    if (!i.write) return all;
    const pick = all.filter(
      (p) => !p.listed && (!i.only?.length || i.only.includes(p.name) || i.only.includes(p.address ?? '')),
    );
    const added = addServices(
      ctx.cwd,
      pick.map((p) => ({ name: p.name, address: p.address, calls: p.calls })),
    );
    return { file: SERVICES_FILE, added };
  },
});

export const servicesCheckOp = defineOp({
  name: 'services.check',
  summary:
    "Check services now (their address and their read-only calls), without a test run: the Services page's Rerun",
  tags: READ,
  params: { name: { type: 'strings', pos: 0, desc: 'services to check (all when none)' } },
  async run(i: { name?: string[] }, ctx) {
    const list = readServices(ctx.cwd).filter((s) => !i.name?.length || i.name.includes(s.name));
    if (!list.length)
      throw new PbError(
        'E_NOT_FOUND',
        i.name?.length
          ? `no service ${i.name.join(', ')} in ${SERVICES_FILE}`
          : `${SERVICES_FILE} lists no services`,
        {
          possibleCause:
            'the services may not be listed yet (playblocks services harvest --write lists them)',
        },
      );
    return Promise.all(list.map((s) => checkService(s, ctx.cwd)));
  },
});

export const servicesInitOp = defineOp({
  name: 'services.init',
  summary: `Start the standard service health test: tests/health.spec.ts, and ${SERVICES_FILE} from the harvest when it is missing`,
  tags: WRITE,
  params: { dir: { type: 'string', default: 'tests', desc: 'the folder for health.spec.ts' } },
  run(i: { dir: string }, ctx) {
    const out: Record<string, unknown> = {};
    if (!existsSync(join(ctx.cwd, SERVICES_FILE))) {
      const props = harvestServices(ctx.cwd);
      out.services = addServices(
        ctx.cwd,
        props.map((p) => ({ name: p.name, address: p.address, calls: p.calls })),
      );
    }
    const spec = join(ctx.cwd, i.dir, 'health.spec.ts');
    if (existsSync(spec)) out.spec = `${i.dir}/health.spec.ts (kept: it exists)`;
    else {
      mkdirSync(dirname(spec), { recursive: true });
      writeFileSync(spec, HEALTH_SPEC);
      out.spec = `${i.dir}/health.spec.ts`;
    }
    return out;
  },
});

export const servicesOps: OpDef[] = [servicesListOp, servicesHarvestOp, servicesCheckOp, servicesInitOp];
