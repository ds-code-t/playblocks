// Settings that cascade (Dan, 2026-12-03, locked): PlayBlocks' defaults, then the project's
// global settings (playblocks.settings.yaml), then a test or flow, then any block with steps
// nested under it, then a single step. The nearest setting wins, and a block further in can set it
// back. A setting on a step applies to that step itself (its own phrases) and to everything nested
// under it, the way values saved to a step are seen by its nested steps: settings ride on the same
// scope chain.
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type * as YAMLTypes from 'yaml';
import { currentScope, type Scope } from '../data/index.ts';
import { PbError, lazyModule } from '../registry/index.ts';

// Loaded on first use: importing PlayBlocks stays light (round 10, R10-4).
const YAML = lazyModule<typeof YAMLTypes>('yaml');

/** When a joiner drops focus: never, only after text fields and text areas, or after any page interaction. */
export type FocusRule = 'never' | 'text' | 'any';

export interface Settings {
  /** The normal joiner's pause after a page interaction, in ms. */
  phrasePause: number;
  /** The chained joiner's pause, in ms (much shorter). */
  chainedPause: number;
  /** The pause between steps, in ms. */
  stepPause: number;
  /** How long a step waits for an element or a check before failing, in ms (unset: Playwright's). */
  waitTime?: number;
  /** How long an if, while or until condition looks before it counts as false, in ms. */
  conditionLook: number;
  /** Whether each joiner drops focus between phrases, and when. */
  focus: { normal: FocusRule; chained: FocusRule };
  /**
   * Hooks before and after each phrase and each step (Dan, 2026-12-03, locked at 21:24): named
   * items per moment. The screenshot after each page interaction and the frozen page before each
   * element action are two hooks on by default.
   */
  hooks: Hooks;
  /**
   * The failure recording (Dan, 2026-12-03, locked at 21:24; Phase 57): a rolling recording kept
   * while a test runs and saved into the diagnosis when it fails. Off everywhere by default.
   */
  diagnosis: DiagnosisLevel | DiagnosisSetting;
  /**
   * The audit toggle (Dan, 2026-12-03, locked at 21:24; Phase 58): a Lighthouse timespan from the
   * start of the block that switches it on to its end, covering everything nested; a nested block
   * can switch it off or start its own. Workbench runs only: nothing at all on plain runs.
   */
  audit: 'off' | 'on' | AuditSetting;
  /** How long live reserved objects ($BROWSERS, $BROWSER, a project's defineLive) are kept, in ms. */
  liveCache: number;
  /**
   * How long `accept/dismiss the next Dialog` waits for a desktop dialog after the phrase that
   * follows it, in ms (Dan, voice, 2026-12-04 17:30, locked: an ordinary setting, 3 s by default).
   */
  dialogWait: number;
  /** Overrides for one operating system (windows, mac, linux). */
  byOs?: Partial<Record<'windows' | 'mac' | 'linux', SettingsPatch>>;
  /** Overrides for one driver (browser, windows). */
  byDriver?: Partial<Record<'browser' | 'windows', SettingsPatch>>;
}

export type DiagnosisLevel = 'off' | 'light' | 'full';
export interface DiagnosisSetting {
  level: DiagnosisLevel;
  /** The short screen recording (on in full, off in light unless set). */
  screen?: boolean;
  /** How far back the recording reaches: "30 seconds" or ms. */
  window?: string | number;
}

/** The audit toggle's submenu: Lighthouse categories and the snapshot at the block's end (all on by default). */
export interface AuditSetting {
  categories?: ('performance' | 'accessibility' | 'best-practices' | 'seo')[];
  snapshot?: boolean;
}
export const AUDIT_CATEGORIES = ['performance', 'accessibility', 'best-practices', 'seo'] as const;

/** The four moments a hook can run at. */
export const HOOK_MOMENTS = ['beforePhrase', 'afterPhrase', 'beforeStep', 'afterStep'] as const;
export type HookMoment = (typeof HOOK_MOMENTS)[number];

/** One hook item: a built-in action (do), or a sentence to run (step, or run "<flow>"). */
export interface HookItem {
  do?: string;
  step?: string;
  run?: string;
  caption?: string;
  message?: string;
  ms?: number;
  categories?: string[];
  when?: {
    position?: 'first' | 'last' | 'only' | 'any';
    verbs?: string[];
    kinds?: ('page' | 'element' | 'check' | 'wait')[];
    status?: 'passed' | 'failed';
  };
  if?: string;
  ifItFails?: 'stop' | 'soft' | 'ignore';
}

/** Hooks by moment, each a map of named items; 'off' switches an inherited item off. */
export type Hooks = Partial<Record<HookMoment, Record<string, HookItem | 'off'>>>;
/** Hooks as a block sets them: also inherit: false to start a moment empty. */
export type HooksPatch = Partial<Record<HookMoment, Record<string, HookItem | 'off' | boolean>>>;

/** Part of the settings, as a project, test, flow, block or step sets them. */
export type SettingsPatch = Partial<Omit<Settings, 'focus' | 'hooks'>> & {
  focus?: Partial<Settings['focus']>;
  hooks?: HooksPatch;
};

export const SETTINGS_DEFAULTS: Settings = {
  phrasePause: 50,
  chainedPause: 0,
  stepPause: 0,
  conditionLook: 250,
  focus: { normal: 'text', chained: 'never' },
  hooks: {
    beforePhrase: { 'freeze page': { do: 'freeze page', when: { kinds: ['element'] } } },
    afterPhrase: { screenshot: { do: 'screenshot', when: { kinds: ['page'] } } },
  },
  diagnosis: 'off',
  audit: 'off',
  liveCache: 250,
  dialogWait: 3000,
};

export const SETTINGS_HELP: Record<string, string> = {
  phrasePause: 'The pause after a page interaction before the next phrase, with the normal joiner (ms).',
  chainedPause: 'The pause with the chained joiner ";" (ms); usually none.',
  stepPause: 'The pause between steps (ms).',
  waitTime: "How long a step waits for an element or a check before it fails (ms). Unset: Playwright's own.",
  conditionLook: 'How long an if, while or until condition looks before it counts as false (ms).',
  'focus.normal':
    'When the normal joiner drops focus between phrases: never, after text fields (text), or after any interaction (any).',
  'focus.chained': 'When the chained joiner drops focus: never (default), text, or any.',
  hooks:
    'Hooks before and after each phrase and each step, by name: built-in items (do: screenshot, freeze page, ...) or a sentence (step: ...). Name: off switches an inherited one off; inherit: false starts a moment empty. On by default: "screenshot" after each page interaction and "freeze page" before each element action.',
  diagnosis:
    "The failure recording, saved into the diagnosis when a test fails: off (default), light (slow frames, layout shifts, the accessibility view), or full (also the last seconds of the screen and Chrome's performance trace). Or { level, screen, window }. PLAYBLOCKS_DIAGNOSIS sets it for a whole run (CI included).",
  audit:
    'The audit toggle (Workbench runs only): on runs a Lighthouse audit from the start of this block to its end, covering everything nested; off here switches an inherited one off for this block. Or { categories, snapshot }: which categories (performance, accessibility, best-practices, seo; all by default) and whether to audit the page as it stands at the end (on by default; accessibility and SEO come only from that). Never readable by steps.',
  dialogWait:
    'How long "accept the next Dialog" (or dismiss) waits for a desktop dialog after the next phrase before leaving the answer for a later one (ms).',
  liveCache:
    'How long a live value ($BROWSERS, $BROWSER, a defineLive of the project) is kept before it is worked out again (ms; 0: always fresh).',
};

export const SETTINGS_FILE = 'playblocks.settings.yaml';

const marks = new WeakMap<Scope, SettingsPatch>();
let projectCache: { dir: string; mtime: number; value: SettingsPatch } | undefined;

/** The project's global settings (playblocks.settings.yaml in the project folder). */
export function projectSettings(dir = process.cwd()): SettingsPatch {
  const file = join(dir, SETTINGS_FILE);
  if (!existsSync(file)) return {};
  const { mtimeMs } = statSync(file);
  if (projectCache?.dir === dir && projectCache.mtime === mtimeMs) return projectCache.value;
  const value = check(YAML.parse(readFileSync(file, 'utf8')) ?? {}, SETTINGS_FILE);
  projectCache = { dir, mtime: mtimeMs, value };
  return value;
}

/** Write the project's global settings (the Workbench's settings panel). */
export function writeProjectSettings(patch: SettingsPatch, dir = process.cwd()): void {
  check(patch, SETTINGS_FILE);
  writeFileSync(join(dir, SETTINGS_FILE), YAML.stringify(patch));
  projectCache = undefined;
}

const KEYS = new Set([...Object.keys(SETTINGS_DEFAULTS), 'waitTime', 'byOs', 'byDriver']);
const RULES = ['never', 'text', 'any'];

function check(p: unknown, where: string): SettingsPatch {
  if (p === null || typeof p !== 'object' || Array.isArray(p))
    throw new PbError('E_INPUT', `settings in ${where} must be a map`);
  for (const [k, v] of Object.entries(p)) {
    if (!KEYS.has(k))
      throw new PbError('E_INPUT', `unknown setting "${k}" in ${where}`, { candidates: [...KEYS] });
    if (
      [
        'phrasePause',
        'chainedPause',
        'stepPause',
        'waitTime',
        'conditionLook',
        'liveCache',
        'dialogWait',
      ].includes(k) &&
      typeof v !== 'number'
    )
      throw new PbError('E_INPUT', `setting "${k}" in ${where} is a number of ms`);
    if (k === 'hooks') checkHooks(v, where);
    if (k === 'audit' && v !== 'on' && v !== 'off') {
      if (v === null || typeof v !== 'object' || Array.isArray(v))
        throw new PbError('E_INPUT', `setting "audit" in ${where} is on, off or { categories, snapshot }`);
      for (const c of (v as AuditSetting).categories ?? [])
        if (!(AUDIT_CATEGORIES as readonly string[]).includes(c))
          throw new PbError('E_INPUT', `no audit category "${c}" in ${where}`, {
            candidates: [...AUDIT_CATEGORIES],
          });
    }
    if (k === 'diagnosis') {
      const lv = typeof v === 'string' ? v : (v as DiagnosisSetting)?.level;
      if (!['off', 'light', 'full'].includes(lv as string))
        throw new PbError(
          'E_INPUT',
          `setting "diagnosis" in ${where} is off, light or full (or { level, screen, window })`,
        );
    }
    if (k === 'focus')
      for (const [j, r] of Object.entries(v as object))
        if (!['normal', 'chained'].includes(j) || !RULES.includes(r as string))
          throw new PbError('E_INPUT', `setting "focus.${j}" in ${where} is never, text or any`);
    if (k === 'byOs' || k === 'byDriver')
      for (const [j, sub] of Object.entries(v as object)) check(sub, `${where} ${k}.${j}`);
  }
  return p as SettingsPatch;
}

const HOOK_KEYS = new Set([
  'do',
  'step',
  'run',
  'caption',
  'message',
  'ms',
  'categories',
  'when',
  'if',
  'ifItFails',
]);

function checkHooks(v: unknown, where: string): void {
  if (v === null || typeof v !== 'object' || Array.isArray(v))
    throw new PbError('E_INPUT', `setting "hooks" in ${where} is a map of moments`);
  for (const [m, items] of Object.entries(v)) {
    if (!(HOOK_MOMENTS as readonly string[]).includes(m))
      throw new PbError('E_INPUT', `no hook moment "${m}" in ${where}`, { candidates: [...HOOK_MOMENTS] });
    if (items === null || typeof items !== 'object' || Array.isArray(items))
      throw new PbError('E_INPUT', `hooks.${m} in ${where} is a map of named items`);
    for (const [name, it] of Object.entries(items)) {
      if (name === 'inherit') {
        if (typeof it !== 'boolean')
          throw new PbError('E_INPUT', `hooks.${m}.inherit in ${where} is true or false`);
        continue;
      }
      if (it === 'off') continue;
      if (it === null || typeof it !== 'object' || Array.isArray(it))
        throw new PbError('E_INPUT', `hook "${name}" in ${where} is a map (do, step, when, ...) or off`);
      for (const k of Object.keys(it))
        if (!HOOK_KEYS.has(k))
          throw new PbError('E_INPUT', `hook "${name}" in ${where} has an unknown field "${k}"`, {
            candidates: [...HOOK_KEYS],
          });
      const item = it as HookItem;
      if (item.ifItFails && !['stop', 'soft', 'ignore'].includes(item.ifItFails))
        throw new PbError('E_INPUT', `hook "${name}" in ${where}: ifItFails is stop, soft or ignore`);
    }
  }
}

/** Merge hooks by name: a patch adds items, merges into an inherited item of the same name, switches one off, or starts a moment empty. */
export function mergeHooks(into: Hooks, p: HooksPatch | undefined): Hooks {
  if (!p) return into;
  const out: Hooks = { ...into };
  for (const m of HOOK_MOMENTS) {
    const patch = p[m];
    if (!patch) continue;
    const base: Record<string, HookItem | 'off'> = patch.inherit === false ? {} : { ...(into[m] ?? {}) };
    for (const [name, it] of Object.entries(patch)) {
      if (name === 'inherit') continue;
      if (it === 'off' || it === false) base[name] = 'off';
      else if (it && typeof it === 'object') {
        const had = base[name];
        base[name] = had && had !== 'off' ? { ...had, ...it } : { ...it };
      }
    }
    out[m] = base;
  }
  return out;
}

function merge(into: Settings, p: SettingsPatch | undefined): Settings {
  if (!p) return into;
  const { focus, byOs, byDriver, hooks, ...rest } = p;
  return {
    ...into,
    ...rest,
    hooks: mergeHooks(into.hooks, hooks),
    focus: { ...into.focus, ...(focus ?? {}) },
    ...(byOs ? { byOs: { ...into.byOs, ...byOs } } : {}),
    ...(byDriver ? { byDriver: { ...into.byDriver, ...byDriver } } : {}),
  } as Settings;
}

/** The settings a scope set itself (not inherited). */
export function ownSettings(scope: Scope): SettingsPatch | undefined {
  return marks.get(scope);
}

/** Set settings on a scope (a test, a flow, a block or a step); they apply to everything inside it. */
export function setSettings(scope: Scope, patch: SettingsPatch): void {
  const had = marks.get(scope);
  const { hooks, ...rest } = check(patch, 'a step');
  const merged = merge({ ...(had as Settings) } as Settings, rest) as SettingsPatch;
  // Two patches on one scope: hooks patches combine by name, keeping "inherit: false".
  const hp: HooksPatch = { ...(had?.hooks ?? {}) };
  for (const m of HOOK_MOMENTS) {
    const n = hooks?.[m];
    if (!n) continue;
    const into: Record<string, HookItem | 'off' | boolean> = n.inherit === false ? {} : { ...(hp[m] ?? {}) };
    for (const [name, it] of Object.entries(n)) {
      const had = into[name];
      into[name] = it && typeof it === 'object' && had && typeof had === 'object' ? { ...had, ...it } : it;
    }
    hp[m] = into;
  }
  if (Object.keys(hp).length) merged.hooks = hp;
  else delete merged.hooks;
  marks.set(scope, merged);
}

/** Set settings for the rest of the current test, flow or block: settings({ phrasePause: 200 }). */
export function settings(patch: SettingsPatch): void {
  setSettings(currentScope(), patch);
}

const osName = (): 'windows' | 'mac' | 'linux' =>
  process.platform === 'win32' ? 'windows' : process.platform === 'darwin' ? 'mac' : 'linux';

/** Where each value came from: default, project, or the scope (test, flow, block or step) that set it. */
export function settingsWithSources(
  scope: Scope = currentScope(),
  driver: 'browser' | 'windows' = 'browser',
): { settings: Settings; sources: Record<string, string> } {
  const chain: Scope[] = [];
  for (let s: Scope | undefined = scope; s; s = s.parent) chain.unshift(s);
  const sources: Record<string, string> = {};
  const note = (p: SettingsPatch | undefined, from: string) => {
    if (!p) return;
    for (const [k, v] of Object.entries(p)) {
      if (k === 'focus') for (const j of Object.keys(v as object)) sources[`focus.${j}`] = from;
      else if (k === 'hooks') {
        for (const [m, items] of Object.entries(v as object))
          for (const n of Object.keys(items as object))
            if (n !== 'inherit') sources[`hooks.${m}.${n}`] = from;
      } else if (k !== 'byOs' && k !== 'byDriver') sources[k] = from;
    }
  };
  for (const k of Object.keys(SETTINGS_DEFAULTS)) {
    if (k === 'focus') for (const j of ['normal', 'chained']) sources[`focus.${j}`] = 'default';
    else if (k === 'hooks') {
      for (const [m, items] of Object.entries(SETTINGS_DEFAULTS.hooks))
        for (const n of Object.keys(items ?? {})) sources[`hooks.${m}.${n}`] = 'default';
    } else sources[k] = 'default';
  }
  let s = merge(structuredClone(SETTINGS_DEFAULTS), undefined);
  const project = projectSettings();
  s = merge(s, project);
  note(project, 'project');
  // The failure recording for a whole run (CI included): PLAYBLOCKS_DIAGNOSIS=light|full.
  const diag = process.env.PLAYBLOCKS_DIAGNOSIS;
  if (diag === 'off' || diag === 'light' || diag === 'full') {
    s = merge(s, { diagnosis: diag });
    sources.diagnosis = 'PLAYBLOCKS_DIAGNOSIS';
  }
  // A Workbench run's own pace (the person's preference): the pause between steps, in ms.
  const pace = Number(process.env.PLAYBLOCKS_PACE);
  if (pace > 0) {
    s = merge(s, { stepPause: pace });
    sources.stepPause = 'your Workbench preferences';
  }
  for (const sc of chain) {
    const p = marks.get(sc);
    s = merge(s, p);
    note(p, `${sc.kind} "${sc.name}"`);
  }
  // The operating system's and the driver's own rules, from wherever they were set.
  const os = s.byOs?.[osName()];
  const dr = s.byDriver?.[driver];
  s = merge(s, os);
  note(os, `for ${osName()}`);
  s = merge(s, dr);
  note(dr, `for the ${driver} driver`);
  return { settings: s, sources };
}

/** The settings in force here. */
export function currentSettings(scope?: Scope, driver?: 'browser' | 'windows'): Settings {
  return settingsWithSources(scope, driver).settings;
}
