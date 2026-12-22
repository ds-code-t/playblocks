// Services of a project's own. What a service is (its own reporting tool, say) is a definition in a
// profile, `define('service', 'tracker', { fields: … })`: fields with a type, a description, a
// default, and whether a field is secret (and, for a health check, its address and calls). The root
// profile's are in force everywhere; a named profile's are where it is. Values are ordinary inherited settings
// (`serviceValues: { <key>: { ... } }`) set on the root profile or any block below; a secret field
// is never written in a file: it comes from the environment variable its definition names, and is
// masked everywhere. The project's own reporter or hook code reads the merged values with
// serviceSettings('<key>'). The ReportPortal block is one such service, shipped with PlayBlocks (its
// definition is built in; its values keep their own key, reportPortal).
import { PbError } from '../registry/index.ts';
import { addSecret } from '../template/index.ts';
import { currentSettings, onCheckServices } from '../settings/index.ts';
import { chainTo, heldOf, profileFolders } from './profilefiles.ts';

interface SettingsField {
  type: 'text' | 'number' | 'boolean' | string[];
  help?: string;
  default?: unknown;
  /** Secret: read only from the environment variable `env`, masked everywhere. */
  secret?: boolean;
  env?: string;
}

/** What a service is, as its definition says: its fields, and what its health check asks of it. */
export interface ServiceDef {
  /** Its name for people. */
  name?: string;
  about?: string;
  /** How its values are set. */
  example?: string;
  fields?: Record<string, SettingsField>;
  address?: string;
  calls?: string[];
}

interface SettingsBlockDef extends ServiceDef {
  key: string;
  name: string;
  fields: Record<string, SettingsField>;
  builtIn?: boolean;
  /** The profile that defines it (default: the root profile) and its file; none for a built-in one. */
  profile?: string;
  file?: string;
}

/** The ReportPortal block, as a definition like any other. */
export const REPORTPORTAL: SettingsBlockDef = {
  key: 'reportPortal',
  name: 'ReportPortal',
  builtIn: true,
  about:
    'Results to a ReportPortal server through its own Playwright agent: pictures as ordinary attachments and a link back to the run in the dashboard. Its values are the setting reportPortal.',
  example: "reportPortal: { endpoint: 'https://rp.example.com/api/v1', project: 'shop', launch: 'nightly' }",
  fields: {
    endpoint: { type: 'text', help: 'The server, for example https://rp.example.com/api/v1' },
    project: { type: 'text', help: 'The ReportPortal project' },
    launch: { type: 'text', help: 'The launch name' },
    apiKey: {
      type: 'text',
      secret: true,
      env: 'RP_API_KEY',
      help: 'The API key (from the environment only)',
    },
  },
};

const envName = (key: string, field: string) =>
  `PLAYBLOCKS_${key}_${field}`
    .replace(/([a-z])([A-Z])/g, '$1_$2')
    .replace(/\W+/g, '_')
    .toUpperCase();

/** What else is wrong with a service's definition, beside its parts. */
export function serviceProblem(key: string, parts: Record<string, unknown> | 'off'): string | undefined {
  if (key === REPORTPORTAL.key)
    return `${key} is shipped with PlayBlocks; the project's service has a key of its own`;
  if (parts === 'off') return undefined;
  if (!/^[A-Za-z][\w-]*$/.test(key))
    return `not a service key: ${key} (letters, digits, dashes and underscores)`;
  if (parts.above === undefined && !['fields', 'address', 'calls'].some((k) => parts[k] !== undefined))
    return 'it says no fields, and no address or calls for a health check';
  for (const [n, f] of Object.entries((parts.fields ?? {}) as Record<string, unknown>))
    if (!f || typeof f !== 'object' || !('type' in f)) return `its field ${n} is { type, help, default }`;
  return undefined;
}

/**
 * Every service with fields that the profiles define (those of the chains given, or of every profile),
 * and the built-in ones. A service is defined once: a key two profiles of a chain define is the
 * innermost one's.
 */
export function settingsBlocks(cwd = process.cwd(), profiles?: string[]): SettingsBlockDef[] {
  const out: SettingsBlockDef[] = [REPORTPORTAL];
  for (const name of profiles ?? profileFolders(cwd))
    for (const { key, parts, profile, own } of heldOf(cwd, chainTo(cwd, name), 'service')) {
      const had = out.findIndex((x) => x.key === key);
      if (!parts?.fields) {
        if (had > 0) out.splice(had, 1);
        continue;
      }
      const { fields: given, ...more } = parts as ServiceDef;
      const fields = structuredClone(given!);
      for (const [n, fd] of Object.entries(fields)) if (fd.secret) fd.env ??= envName(key, n);
      const def: SettingsBlockDef = { ...more, key, name: more.name ?? key, fields, profile, file: own.file };
      if (had > 0) out[had] = def;
      else if (had < 0) out.push(def);
    }
  return out;
}

/** A secret field written as a value is refused: secrets live only in the environment. */
export function checkServices(v: unknown, where: string, cwd = process.cwd()): void {
  if (v === null || typeof v !== 'object' || Array.isArray(v))
    throw new PbError(
      'E_INPUT',
      `setting "serviceValues" in ${where} is a map: { <service key>: { <field>: value } }`,
    );
  let defs: SettingsBlockDef[] = [];
  try {
    defs = settingsBlocks(cwd);
  } catch {}
  for (const [k, vals] of Object.entries(v as Record<string, unknown>)) {
    if (vals === null || typeof vals !== 'object' || Array.isArray(vals))
      throw new PbError('E_INPUT', `serviceValues.${k} in ${where} is a map of fields`);
    const def = defs.find((d) => d.key === k);
    for (const f of Object.keys(vals as object))
      if (def?.fields[f]?.secret)
        throw new PbError('E_INPUT', `serviceValues.${k}.${f} is secret: it is never written in a file`, {
          possibleCause: `this may be because the environment variable ${def.fields[f].env} is not set`,
        });
  }
}

/** A service's values here: defaults, then the inherited settings, then secrets from the environment. */
export function serviceSettings(key: string, cwd = process.cwd()): Record<string, unknown> {
  // The services of the profiles in force: the root profile and each level of the one switched on.
  let profile: string | undefined;
  try {
    profile = currentSettings().profile;
  } catch {}
  const def = settingsBlocks(cwd, [profile ?? '']).find((d) => d.key === key);
  if (!def)
    throw new PbError('E_NOT_FOUND', `no service "${key}" in the profiles in force`, {
      possibleCause: `the service may not be defined yet (define('service', '${key}', { fields: { ... } }) in a file of a profile, profiles/default for the project)`,
    });
  const out: Record<string, unknown> = {};
  for (const [n, f] of Object.entries(def.fields))
    if (f.default !== undefined && !f.secret) out[n] = f.default;
  let set: Record<string, unknown> = {};
  try {
    set = currentSettings().serviceValues?.[key] ?? {};
  } catch {}
  Object.assign(out, set);
  for (const [n, f] of Object.entries(def.fields)) {
    if (!f.secret) continue;
    const v = process.env[f.env ?? envName(key, n)];
    if (v) {
      addSecret(v);
      out[n] = v;
    }
  }
  return out;
}

onCheckServices((v, where) => checkServices(v, where));
