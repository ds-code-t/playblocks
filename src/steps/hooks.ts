// What runs before and after each phrase and each step: the whenever rows on those moments (a
// block's own rows, whenever a phrase ends, …), and PlayBlocks' default rows, each named and
// switched on or off by name: the screenshot after each page interaction and the page kept before
// each element action (on), wait for loading, the accessibility snapshot, the audit snapshot and
// pause (off). They work where the phrase does: in a desktop app the picture and what is kept are of its
// window, a row's line runs there, and what only a page has (the two snapshots) is left out.
// Every item carries three tags (`TAG_AXES` in the registry):
//   where it can run: everywhere (plain Playwright) or Workbench only;
//   its impact: passive (only watches) or active (part of the test);
//   its level: how far it reaches into the app, checked against the level in force for steps.
// Anything Workbench only is passive. On a plain run a Workbench-only item is skipped quietly and
// noted once in the test's record. A passive item never fails a test (its failure, a refusal by its
// level too, is noted); an active one (a row's step) fails like any step, unless its own mode word
// softens it.
import { AsyncLocalStorage } from 'node:async_hooks';
import type { Page, TestInfo } from '@playwright/test';
import { recordEvent } from '../records/index.ts';
import { sourceLevel } from '../snapshot/index.ts';
import { type Impact, type Level, mayRun, PbError, type Where } from '../registry/index.ts';
import { defineBuiltIn } from '../template/index.ts';
import { fires, mayFire } from './triggers.ts';
import { auditSnapshot } from './auditblock.ts';
import {
  currentSettings,
  type HookItem,
  type HookMoment,
  reachOf,
  rowsInForce,
  timelineOf,
} from '../settings/index.ts';

/** "workbench" for every run the Workbench starts (sandbox or not); "plain" for everything else. */
export function runKind(): 'workbench' | 'plain' {
  return process.env.PLAYBLOCKS_RUN_KIND === 'workbench' || process.env.PLAYBLOCKS_SANDBOX
    ? 'workbench'
    : 'plain';
}

interface HookKind {
  where: Where;
  impact: Impact;
  level: Level;
  summary: string;
}

/**
 * The built-in items. A `step` or `run` item (a sentence) is everywhere and active, and its own
 * phrases are checked against the level as they run.
 */
export const HOOK_CATALOG: Record<string, HookKind> = {
  screenshot: {
    where: 'everywhere',
    impact: 'passive',
    level: sourceLevel('pixels'),
    summary:
      'a screenshot of the visible page, or of the app\'s window (caption: its name; default "after: <phrase>")',
  },
  'keep page': {
    where: 'everywhere',
    impact: 'passive',
    level: sourceLevel('frame-drawing'),
    summary:
      "the page, or the app's window, kept in the run record as a frame, for picture mode (before element actions)",
  },
  'accessibility snapshot': {
    where: 'everywhere',
    impact: 'passive',
    level: sourceLevel('locators'),
    summary: 'the page as a screen reader sees it, attached as text',
  },
  'wait for loading': {
    where: 'everywhere',
    impact: 'active',
    // It runs a line, whose phrase is held to its own level.
    level: 'outside',
    summary: 'wait for loading to finish (the Loading category)',
  },
  'audit snapshot': {
    where: 'workbench',
    impact: 'passive',
    level: 'anything',
    summary:
      "a Lighthouse snapshot of the page as it stands (categories), in the test's audit report; Workbench runs only",
  },
  pause: {
    where: 'workbench',
    impact: 'passive',
    level: 'outside',
    summary: 'stop here like a breakpoint until Continue; Workbench runs only',
  },
};

/** The tags of an item, whatever it is. */
export function hookKind(item: HookItem): HookKind {
  if (item.step)
    return {
      where: 'everywhere',
      impact: 'active',
      level: 'outside',
      summary: 'runs a sentence like any step',
    };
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
  word?: string;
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
  /** The page the hook is about; none in an app. */
  page?: Page;
  ti?: TestInfo;
  /** The phrase's verb group, for `when.kinds`. */
  kinds: Set<'page' | 'element' | 'check' | 'wait'>;
  screenshot(caption: string): Promise<boolean>;
  keepPage(): Promise<void>;
  /** Run a line; `names`, what given lines named for it. */
  sentence(
    text: string,
    ifItFails: 'stop' | 'soft' | 'ignore',
    title: string,
    names?: Record<string, unknown>,
  ): Promise<unknown>;
  pause(): Promise<void>;
}

const current = new AsyncLocalStorage<HookInfo>();

// {{$HOOK}}: the hook running now (null outside a hook). Never cached: each hook has its own.
defineBuiltIn('HOOK', 'live', () => current.getStore() ?? null, {
  cache: 0,
  example: 'moment',
  about:
    'The hook running now, null outside a hook: its moment, whether it is on a phrase or a step, and the word, phrase and sentence it runs around.',
});

/** True while a hook runs: a hook's own steps trigger no hooks. */
function inHook(): boolean {
  return current.getStore() !== undefined;
}

function applies(item: HookItem, info: HookInfo, kit: HookKit): boolean {
  const w = item.when;
  if (w?.position && w.position !== 'any') {
    if (w.position === 'first' && !info.first) return false;
    if (w.position === 'last' && !info.last) return false;
    if (w.position === 'only' && !info.only) return false;
  }
  if (w?.verbs?.length && !(info.word && w.verbs.includes(info.word))) return false;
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
function hookItems(moment: HookMoment): [string, HookItem][] {
  const items = rowsInForce(currentSettings()).hooks[moment] ?? {};
  const list = Object.entries(items).filter((e): e is [string, HookItem] => e[1] !== 'off');
  return moment.startsWith('after') ? list.reverse() : list;
}

/** Run the hooks of one moment. Gives back nothing; an active item's failure is thrown (unless softened). */
export async function runHooks(moment: HookMoment, info: HookInfo, kit: HookKit): Promise<void> {
  if (inHook()) return;
  const list = hookItems(moment);
  if (!list.length) return;
  for (const [name, item] of list) {
    if (!applies(item, info, kit) || !mayFire(kit.ti, name, item)) continue;
    fires(kit.ti, name);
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
      try {
        mayRun(`the hook item "${name}"`, kind.level, reachOf('steps'));
        await runItem(name, item, info, kit);
      } catch (e) {
        const message = (e as Error).message;
        if (kind.impact === 'passive') {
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
 * A trigger's action: the same items as a hook's (a sentence, a flow, a built-in
 * item), titled "trigger: <name>". Hooks and triggers share this machinery.
 */
export async function runTriggerItem(name: string, item: HookItem, kit: HookKit): Promise<void> {
  if (item.step) {
    await kit.sentence(item.step, 'stop', `trigger: ${name}`, item.names);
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
  if (item.step) {
    await kit.sentence(item.step, 'stop', `${info.moment}: ${name}`, item.names);
    return;
  }
  const label = info.phrase ?? info.sentence ?? '';
  switch (item.do) {
    case 'screenshot': {
      await kit.screenshot(`${info.moment.startsWith('before') ? 'before' : 'after'}: ${label}`);
      return;
    }
    case 'keep page':
      await kit.keepPage();
      return;
    case 'accessibility snapshot': {
      if (!kit.page || !kit.ti || kit.page.isClosed?.()) return;
      const text = await kit.page.locator('body').ariaSnapshot({ timeout: 3000 });
      await kit.ti.attach(`accessibility: ${label}`, { body: text, contentType: 'text/yaml' });
      return;
    }
    case 'wait for loading':
      await kit.sentence('wait for the Loading', 'stop', `${info.moment}: ${name}`);
      return;
    case 'audit snapshot':
      if (kit.page && kit.ti) await auditSnapshot(kit.ti, kit.page, `${info.moment}: ${label}`);
      return;
    case 'pause':
      await kit.pause();
      return;
  }
}

/** A deep log entry for each hook that runs (timeline.logDepth: deep). */
function deepHook(moment: string, name: string): void {
  try {
    if (timelineOf(currentSettings()).logDepth === 'normal') return;
    recordEvent({ type: 'deep', kind: 'hook', msg: `${moment}: ${name}` });
  } catch {}
}
