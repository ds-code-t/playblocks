// Hooks before and after each phrase and each step (Dan, 2026-12-03, locked at 21:24;
// docs/proposals/diagnosis-hooks-audit.md). A hook is a cascading setting like the waits: empty by
// default except two built-in items (the screenshot after each page interaction, the frozen page
// before each element action). Every item carries two flags (AGENTS.md principle 17):
//   where it can run: everywhere (plain Playwright) or Workbench only;
//   whether it affects the test: passive (only watches) or active (part of the test).
// Anything Workbench only is passive. On a plain run a Workbench-only item is skipped quietly and
// noted once in the test's record. A passive item from a hook never fails a test (its failure is
// noted); an active one fails like any step, unless its ifItFails says otherwise.
import { AsyncLocalStorage } from 'node:async_hooks';
import type { Page, TestInfo } from '@playwright/test';
import { recordEvent } from '../records/index.ts';
import { PbError } from '../registry/index.ts';
import { defineBuiltIn, refreshReserved, resolve, truthy } from '../template/index.ts';
import { auditSnapshot } from './auditblock.ts';
import { currentSettings, type HookItem, type HookMoment } from './settings.ts';

/** "workbench" for every run the Workbench starts (sandbox or not); "plain" for everything else. */
export function runKind(): 'workbench' | 'plain' {
  return process.env.PLAYBLOCKS_RUN_KIND === 'workbench' || process.env.PLAYBLOCKS_SANDBOX
    ? 'workbench'
    : 'plain';
}

export interface HookKind {
  where: 'everywhere' | 'workbench';
  effect: 'passive' | 'active';
  summary: string;
}

/** The built-in items. A `step` or `run` item (a sentence) is everywhere and active. */
export const HOOK_CATALOG: Record<string, HookKind> = {
  screenshot: {
    where: 'everywhere',
    effect: 'passive',
    summary: 'a screenshot of the visible page (caption: its name; default "after: <phrase>")',
  },
  'freeze page': {
    where: 'everywhere',
    effect: 'passive',
    summary: 'a frozen page for picture mode (before element actions)',
  },
  'accessibility snapshot': {
    where: 'everywhere',
    effect: 'passive',
    summary: 'the page as a screen reader sees it, attached as text',
  },
  log: { where: 'everywhere', effect: 'passive', summary: 'a log line (message, with {{ }} references)' },
  'wait for loading': {
    where: 'everywhere',
    effect: 'active',
    summary: 'wait for loading to finish (the Loading category)',
  },
  wait: { where: 'everywhere', effect: 'active', summary: 'wait a number of ms (ms)' },
  'audit snapshot': {
    where: 'workbench',
    effect: 'passive',
    summary:
      "a Lighthouse snapshot of the page as it stands (categories), in the test's audit report; Workbench runs only",
  },
  pause: {
    where: 'workbench',
    effect: 'passive',
    summary: 'stop here like a breakpoint until Continue; Workbench runs only',
  },
};

/** The two flags of an item, whatever it is. */
export function hookKind(item: HookItem): HookKind {
  if (item.step || item.run)
    return { where: 'everywhere', effect: 'active', summary: 'runs a sentence like any step' };
  const k = item.do ? HOOK_CATALOG[item.do] : undefined;
  if (!k)
    throw new PbError('E_INPUT', `no built-in hook item "${item.do}"`, {
      candidates: Object.keys(HOOK_CATALOG),
      possibleCause: 'this may be because do: names no built-in item (a sentence goes in step: "...")',
    });
  return k;
}

/** What a hook knows about where it runs: {{$HOOK.first}}, {{$HOOK.status}}, ... */
export interface HookInfo {
  moment: HookMoment;
  kind: 'phrase' | 'step';
  index?: number;
  count?: number;
  first?: boolean;
  last?: boolean;
  only?: boolean;
  verb?: string;
  phrase?: string;
  sentence?: string;
  depth?: number;
  name?: string;
  status?: string;
  passed?: boolean;
  failed?: boolean;
  error?: { message: string; kind?: string };
  ms?: number;
  result?: unknown;
}

/** What the steps give the hooks to work with (kept here as an interface, so this file needs no runner). */
export interface HookKit {
  page?: Page;
  ti?: TestInfo;
  /** The phrase's verb group, for `when.kinds`. */
  kinds: Set<'page' | 'element' | 'check' | 'wait'>;
  screenshot(caption: string): Promise<boolean>;
  freeze(): Promise<void>;
  sentence(text: string, ifItFails: 'stop' | 'soft' | 'ignore', title: string): Promise<unknown>;
  pause(): Promise<void>;
}

const current = new AsyncLocalStorage<HookInfo>();

// {{$HOOK}}: the hook running now (null outside a hook). Never cached: each hook has its own.
defineBuiltIn('HOOK', 'live', () => current.getStore() ?? null, { cache: 0 });

/** True while a hook runs: a hook's own steps trigger no hooks. */
export function inHook(): boolean {
  return current.getStore() !== undefined;
}

function applies(item: HookItem, info: HookInfo, kit: HookKit): boolean {
  const w = item.when;
  if (w?.position && w.position !== 'any') {
    if (w.position === 'first' && !info.first) return false;
    if (w.position === 'last' && !info.last) return false;
    if (w.position === 'only' && !info.only) return false;
  }
  if (w?.verbs?.length && !(info.verb && w.verbs.includes(info.verb))) return false;
  if (w?.kinds?.length && !w.kinds.some((k) => kit.kinds.has(k))) return false;
  if (w?.status === 'failed' && !info.failed) return false;
  if (w?.status === 'passed' && info.passed === false) return false;
  return true;
}

const notedSkips = new WeakMap<TestInfo, Set<string>>();

function noteOnce(ti: TestInfo | undefined, key: string, ev: Parameters<typeof recordEvent>[0]): void {
  if (!ti) return;
  const seen = notedSkips.get(ti) ?? new Set<string>();
  notedSkips.set(ti, seen);
  if (seen.has(key)) return;
  seen.add(key);
  recordEvent(ev);
}

/** The items in force for a moment: before hooks in the order set, after hooks the other way round. */
export function hookItems(moment: HookMoment): [string, HookItem][] {
  const items = currentSettings().hooks[moment] ?? {};
  const list = Object.entries(items).filter((e): e is [string, HookItem] => e[1] !== 'off');
  return moment.startsWith('after') ? list.reverse() : list;
}

/** Run the hooks of one moment. Gives back nothing; an active item's failure is thrown (unless softened). */
export async function runHooks(moment: HookMoment, info: HookInfo, kit: HookKit): Promise<void> {
  if (inHook()) return;
  const list = hookItems(moment);
  if (!list.length) return;
  for (const [name, item] of list) {
    if (!applies(item, info, kit)) continue;
    deepHook(moment, name);
    const kind = hookKind(item);
    if (kind.where === 'workbench' && runKind() === 'plain') {
      noteOnce(kit.ti, `${moment}:${name}`, {
        type: 'hook',
        moment,
        name,
        status: 'skipped',
        reason: 'Workbench only; this is a plain run',
      });
      continue;
    }
    await current.run({ ...info, moment }, async () => {
      if (item.if !== undefined) {
        if (/\$[A-Z]/.test(item.if)) await refreshReserved(item.if, 0);
        if (!truthy(resolve(item.if))) return;
      }
      try {
        await runItem(name, item, info, kit);
      } catch (e) {
        const message = (e as Error).message;
        if (kind.effect === 'passive') {
          // A passive item from a hook is background evidence: its failure is noted, never thrown.
          recordEvent({ type: 'hook', moment, name, status: 'failed', message });
          return;
        }
        throw e;
      }
    });
  }
}

/**
 * A trigger's action (2026-12-04): the same items as a hook's (a sentence, a flow, a built-in
 * item), titled "trigger: <name>". Hooks and triggers share this machinery.
 */
export async function runTriggerItem(name: string, item: HookItem, kit: HookKit): Promise<void> {
  const how = item.ifItFails ?? 'stop';
  if (item.step || item.run) {
    await kit.sentence(item.step ?? `run "${item.run}"`, how, `trigger: ${name}`);
    return;
  }
  await current.run({ moment: 'afterPhrase', kind: 'phrase' } as HookInfo, () =>
    runItem(
      name,
      item,
      { moment: 'afterPhrase', kind: 'phrase', phrase: `trigger: ${name}` } as HookInfo,
      kit,
    ),
  );
}

async function runItem(name: string, item: HookItem, info: HookInfo, kit: HookKit): Promise<void> {
  const how = item.ifItFails ?? 'stop';
  if (item.step || item.run) {
    const text = item.step ?? `run "${item.run}"`;
    await kit.sentence(text, how, `${info.moment}: ${name}`);
    return;
  }
  const label = info.phrase ?? info.sentence ?? '';
  switch (item.do) {
    case 'screenshot': {
      const caption = item.caption
        ? `screenshot: ${String(resolve(item.caption))}`
        : `${info.moment.startsWith('before') ? 'before' : 'after'}: ${label}`;
      await kit.screenshot(caption);
      return;
    }
    case 'freeze page':
      await kit.freeze();
      return;
    case 'accessibility snapshot': {
      if (!kit.page || !kit.ti || kit.page.isClosed?.()) return;
      const text = await kit.page.locator('body').ariaSnapshot({ timeout: 3000 });
      await kit.ti.attach(`accessibility: ${label}`, { body: text, contentType: 'text/yaml' });
      return;
    }
    case 'log':
      recordEvent({ type: 'log', level: 'info', message: String(resolve(item.message ?? label)) });
      return;
    case 'wait for loading':
      await kit.sentence('wait for loading to finish', how, `${info.moment}: ${name}`);
      return;
    case 'wait':
      if (kit.page && item.ms) await kit.page.waitForTimeout(item.ms);
      return;
    case 'audit snapshot':
      if (kit.page && kit.ti)
        await auditSnapshot(kit.ti, kit.page, `${info.moment}: ${label}`, item.categories);
      return;
    case 'pause':
      await kit.pause();
      return;
  }
}

/** A deep log entry for each hook that runs (logDepth: deep). */
function deepHook(moment: string, name: string): void {
  try {
    if (currentSettings().logDepth === 'normal') return;
    recordEvent({ type: 'deep', kind: 'hook', msg: `${moment}: ${name}` });
  } catch {}
}
