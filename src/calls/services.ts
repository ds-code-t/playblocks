// Services. The services a project's tests depend on are listed in a plain data file,
// `data/services.yaml`, kept in Git and edited by hand or by agents (`services.harvest` proposes
// entries). The standard health test checks each one (`checkServices()`), recording a `service`
// entity per service, which the dashboard's Services page reads. Checks only read: a service call
// that writes is refused.
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { step } from '../data/index.ts';
import { entity } from '../records/index.ts';
import { hasReference, resolve } from '../template/index.ts';
import { ofProfiles, PbError, type ProfileDefinition } from '../registry/index.ts';
import { call, definitionEffect, getDefinition } from './call.ts';

export interface Service {
  name: string;
  /** Where it lives (a base URL, a host): checked as reachable when it is http(s). */
  address?: string;
  /** Service calls (in calls/) that check it; they must only read. */
  calls?: string[];
  notes?: string;
}

/** Where a project lists its services, as a person writes it; file access joins it onto the project folder. */
export const SERVICES_FILE = 'data/services.yaml';

/** The project's services, in the order written. */
export function readServices(cwd = process.cwd()): Service[] {
  const file = join(cwd, SERVICES_FILE);
  // The profiles in force may hold health checks too: the project's file wins by name.
  if (!existsSync(file)) return [...profileServices()];
  // The YAML reader loads only when a project has a services file.
  const YAML = createRequire(import.meta.url)('yaml') as typeof import('yaml');
  const doc = (YAML.parse(readFileSync(file, 'utf8')) ?? {}) as Record<string, Omit<Service, 'name'>>;
  if (typeof doc !== 'object' || Array.isArray(doc))
    throw new PbError('E_INPUT', `${SERVICES_FILE} is a map of services by name`);
  const own = Object.entries(doc).map(([name, s]) => ({ name, ...(s ?? {}) }));
  return [...own, ...profileServices().filter((p) => !own.some((o) => o.name === p.name))];
}

/** The health checks of the profiles in force: a service's address and calls; one defined by its fields alone has none. */
const profileServices = ofProfiles(
  'service',
  (defs: readonly ProfileDefinition<Omit<Service, 'name'>>[]): Service[] =>
    defs.flatMap(({ key, parts }) => (parts?.address || parts?.calls ? [{ name: key, ...parts }] : [])),
);

interface CheckResult {
  name: string;
  ok: boolean;
  ms: number;
  checks: { what: string; ok: boolean; status?: number; error?: string; ms: number }[];
}

/** Check one service: its address answers, and each of its calls answers without an error. */
export async function checkService(s: Service, cwd = process.cwd()): Promise<CheckResult> {
  const t0 = Date.now();
  const checks: CheckResult['checks'] = [];
  // An address may hold references ({{env:PORT}}), resolved when checked.
  const address = s.address && hasReference(s.address) ? String(resolve(s.address) ?? '') : s.address;
  if (address && /^https?:\/\//i.test(address)) {
    const t = Date.now();
    try {
      const r = await fetch(address, { method: 'GET', signal: AbortSignal.timeout(10_000) });
      // Any answer below 500 means the service is there (a 404 or a 401 still answers).
      checks.push({ what: address, ok: r.status < 500, status: r.status, ms: Date.now() - t });
    } catch (e) {
      checks.push({ what: address, ok: false, error: (e as Error).message, ms: Date.now() - t });
    }
  }
  for (const name of s.calls ?? []) {
    const t = Date.now();
    try {
      if (definitionEffect(getDefinition(name, cwd)) === 'write')
        throw new PbError('E_INPUT', `the call "${name}" writes; a health check only reads`);
      // A health probe follows the same rule as any flow: a call whose templates stay unfilled
      // fails here, naming them, rather than going out as written.
      const r = await call(name, {}, { cwd, readOnly: true });
      const ok = !r.error && (r.status === undefined || (r.status > 0 && r.status < 400));
      checks.push({
        what: `call ${name}`,
        ok,
        ...(r.status !== undefined ? { status: r.status } : {}),
        ...(r.error ? { error: String(r.error) } : {}),
        ms: Date.now() - t,
      });
    } catch (e) {
      checks.push({ what: `call ${name}`, ok: false, error: (e as Error).message, ms: Date.now() - t });
    }
  }
  return { name: s.name, ok: checks.every((c) => c.ok), ms: Date.now() - t0, checks };
}

type Extra = () => unknown | Promise<unknown>;

/**
 * The standard health test's body: check every service in data/services.yaml (and any extra checks
 * given in code), each as its own step with a `service` entity, then fail once, naming every service
 * that is down. All services are checked even when one is down.
 */
export async function checkServices(
  extra: Record<string, Extra> = {},
  opts: { cwd?: string; only?: string[] } = {},
): Promise<CheckResult[]> {
  const cwd = opts.cwd ?? process.cwd();
  const listed = readServices(cwd).filter((s) => !opts.only || opts.only.includes(s.name));
  if (!listed.length && !Object.keys(extra).length)
    throw new PbError('E_NOT_FOUND', `no services to check: ${SERVICES_FILE} is missing or empty`, {
      possibleCause:
        'the services may not be listed yet (playblocks services harvest --write lists the ones your tests use)',
    });
  const results: CheckResult[] = [];
  for (const s of listed)
    results.push(
      await step(`service: ${s.name}`, async () => {
        const r = await checkService(s, cwd);
        entity('service', s.name, { status: r.ok ? 'up' : 'down', ms: r.ms, checks: r.checks }, 'read');
        return r;
      }),
    );
  for (const [name, fn] of Object.entries(extra))
    results.push(
      await step(`service: ${name}`, async () => {
        const t0 = Date.now();
        let error: string | undefined;
        try {
          await fn();
        } catch (e) {
          error = (e as Error).message;
        }
        const r = {
          name,
          ok: !error,
          ms: Date.now() - t0,
          checks: [{ what: 'custom check', ok: !error, ...(error ? { error } : {}), ms: Date.now() - t0 }],
        };
        entity('service', name, { status: r.ok ? 'up' : 'down', ms: r.ms, checks: r.checks }, 'read');
        return r;
      }),
    );
  const down = results.filter((r) => !r.ok);
  if (down.length)
    throw new PbError(
      'E_ASSERT',
      `services down: ${down
        .map(
          (d) =>
            `${d.name} (${d.checks.find((c) => !c.ok)?.error ?? `status ${d.checks.find((c) => !c.ok)?.status}`})`,
        )
        .join('; ')}`,
    );
  return results;
}

/** The standard health test, as the starter writes it. */
export const HEALTH_SPEC = `// The service health test (PlayBlocks' standard shape): it checks every service listed in
// data/services.yaml (and any extra checks below), one step and one "service" entity each, and fails
// once naming every service that is down. The dashboard's Services page reads its results.
// Run it alone (npx playwright test --grep @health) or first in the regression.
import { checkServices, test } from 'playblocks';

test('service health @health', async () => {
  await checkServices({
    // 'search': async () => { /* a check of your own, for something a service call can't reach */ },
  });
});
`;
