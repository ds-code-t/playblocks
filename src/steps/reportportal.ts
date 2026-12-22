// The ReportPortal block: results stream live to a ReportPortal server
// through its official Playwright agent (@reportportal/agent-js-playwright, Apache-2.0), which the
// project installs itself (an optional peer dependency). PlayBlocks wraps the agent as a reporter
// of its own, always in the default config and idle while the setting is off, so that it can:
//  - read the setting (inherited, PLAYBLOCKS_REPORT_PORTAL_* one part at a time) and the launch name;
//  - take the API key from a secret by name only, and mask it in everything the agent prints;
//  - decide which pictures go (the failure's, and the step before it when the grid says it differs;
//    or every one; or none), each distinct picture once per launch, a repeat as a line of text.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { inspect } from 'node:util';
import type {
  FullConfig,
  FullResult,
  Reporter,
  Suite,
  TestCase,
  TestResult,
  TestStep,
} from '@playwright/test/reporter';
import {
  type PictureIn,
  type PictureMode,
  type PictureOut,
  PicturePolicy,
  runPointer,
} from '../records/index.ts';
import { addSecret, readSecret } from '../template/index.ts';
import { RP_PICTURES_ANNOTATION } from './rpannotation.ts';
import { rootOf } from './runsetup.ts';
import { launchNameOf, neededSetting, type ReportPortalSetting, runSettings } from '../settings/index.ts';

const RP_AGENT = '@reportportal/agent-js-playwright';
const RP_KEY_SECRET = 'reportPortalApiKey';

/** What the agent is given, or why the block is off for this run. */
export function agentConfig(
  rp: ReportPortalSetting,
  o: { launchName: string },
  read: (name: string) => string | undefined = readSecret,
): { config: Record<string, unknown> } | { problem: string } {
  if (!rp.endpoint) return { problem: 'reportPortal.endpoint is not set' };
  if (!rp.project) return { problem: 'reportPortal.project is not set' };
  const secret = rp.apiKeySecret ?? RP_KEY_SECRET;
  const apiKey = read(secret);
  if (!apiKey && !rp.oauth)
    return {
      problem: `the secret "${secret}" that holds the API key is not set (PLAYBLOCKS_SECRET_${secret.replace(/([a-z0-9])([A-Z])/g, '$1_$2').toUpperCase()}, or a secret provider)`,
    };
  const { pictures: _p, apiKeySecret: _s, analytics: _a, ...rest } = rp;
  return {
    config: {
      ...rest,
      ...(apiKey ? { apiKey } : {}),
      launch: rp.launch ?? o.launchName,
      includeTestSteps: rp.includeTestSteps ?? true,
    },
  };
}

/** The agent's reporter, as far as PlayBlocks uses it. */
interface Agent {
  onBegin?(config: FullConfig, suite: Suite): void;
  onTestBegin?(test: TestCase, result: TestResult): void;
  onStepBegin?(test: TestCase, result: TestResult, step: TestStep): void;
  onStepEnd?(test: TestCase, result: TestResult, step: TestStep): Promise<void> | void;
  onTestEnd?(test: TestCase, result: TestResult): Promise<void> | void;
  onStdOut?(chunk: string | Buffer, test?: TestCase, result?: TestResult): void;
  onStdErr?(chunk: string | Buffer, test?: TestCase, result?: TestResult): void;
  onEnd?(result: FullResult): Promise<void> | void;
  sendTestItemLog(log: { message: string; level?: string }, test: TestCase): void;
}

/** Load the agent from the project first, then from beside PlayBlocks; undefined when not installed. */
function loadAgent(root: string): (new (config: Record<string, unknown>) => Agent) | undefined {
  for (const from of [join(root, 'package.json'), import.meta.filename]) {
    try {
      const m = createRequire(from)(RP_AGENT) as Record<string, unknown>;
      return (m.RPReporter ?? m.default) as new (
        config: Record<string, unknown>,
      ) => Agent;
    } catch {
      // the next place
    }
  }
  return undefined;
}

type Attachment = TestResult['attachments'][number];

function bytesOf(a: Attachment): Uint8Array | undefined {
  try {
    return a.body ?? (a.path ? readFileSync(a.path) : undefined);
  } catch {
    return undefined;
  }
}

const keyOf = (a: Attachment) => `${a.name}|${a.path ?? a.body?.length ?? ''}`;
const isPic = (a: Attachment) => /^image\/(png|jpeg)$/.test(a.contentType);

export default class ReportPortalBlock implements Reporter {
  #root?: string;
  #agent?: Agent;
  #policy?: PicturePolicy;
  #steps = true;
  /** Per test: the pictures already decided at a step (not decided again at the test's end). */
  #seen = new Map<string, Set<string>>();
  #unmask?: () => void;

  constructor(o: { rootDir?: string } = {}) {
    this.#root = o.rootDir;
  }

  printsToStdio(): boolean {
    return false;
  }

  onBegin(config: FullConfig, suite: Suite): void {
    const root = this.#root ?? rootOf(config);
    let rp: ReportPortalSetting;
    let launchName: string;
    try {
      const set = neededSetting('reportPortal', root);
      if (set === 'off') return;
      rp = set;
      const s = runSettings(root);
      launchName = process.env.PLAYBLOCKS_LAUNCH_NAME ?? launchNameOf(root, s);
      this.#policy = new PicturePolicy(rp.pictures ?? 'failure', s.visual);
    } catch (e) {
      console.log(`PlayBlocks ReportPortal is off for this run: ${(e as Error).message.split('\n')[0]}`);
      return;
    }
    const plan = agentConfig(rp, { launchName });
    if ('problem' in plan) {
      console.log(`PlayBlocks ReportPortal is off for this run: ${plan.problem}`);
      return;
    }
    const Agent = loadAgent(root);
    if (!Agent) {
      console.log(
        `PlayBlocks ReportPortal is off for this run: ${RP_AGENT} is not installed (npm install --save-dev ${RP_AGENT})`,
      );
      return;
    }
    // The agent's client reports usage to Google Analytics unless told not to: PlayBlocks tells it
    // not to, unless the block says analytics: true.
    if (rp.analytics !== true) process.env.REPORTPORTAL_CLIENT_JS_NO_ANALYTICS ??= 'true';
    const key = plan.config.apiKey as string | undefined;
    if (key) {
      addSecret(key);
      this.#unmask = maskConsole(key);
    }
    this.#steps = plan.config.includeTestSteps !== false;
    this.#agent = new Agent(plan.config);
    this.#agent.onBegin?.(config, suite);
  }

  onTestBegin(test: TestCase, result: TestResult): void {
    this.#agent?.onTestBegin?.(test, result);
  }

  onStepBegin(test: TestCase, result: TestResult, step: TestStep): void {
    if (step.category === 'test.step') this.#agent?.onStepBegin?.(test, result, step);
  }

  /**
   * Only the test's own steps (PlayBlocks' phrases, flows and blocks) become items: Playwright's
   * calls, fixtures, hooks and attach steps stay in the trace (a run of two tests sent 160 items).
   */
  async onStepEnd(test: TestCase, result: TestResult, step: TestStep): Promise<void> {
    const agent = this.#agent;
    if (!agent || step.category !== 'test.step') return;
    const seen = this.#seen.get(test.id) ?? new Set<string>();
    this.#seen.set(test.id, seen);
    // Whatever the agent sends with a step it would send again at the test's end (under another name).
    for (const a of step.attachments ?? []) if (!isPic(a)) seen.add(keyOf(a));
    if (!this.#steps || !step.attachments?.some(isPic)) return agent.onStepEnd?.(test, result, step);
    const fresh = step.attachments.filter((a) => isPic(a) && !seen.has(keyOf(a)));
    for (const a of fresh) seen.add(keyOf(a));
    const kept = this.#apply(test, fresh, !!step.error, false);
    // The step's own view of its attachments, without changing Playwright's object (other
    // reporters, PlayBlocks' run records among them, see the same step).
    const others = step.attachments.filter((a) => !isPic(a));
    const view = Object.create(step, { attachments: { value: [...others, ...kept] } }) as TestStep;
    return agent.onStepEnd?.(test, result, view);
  }

  async onTestEnd(test: TestCase, result: TestResult): Promise<void> {
    const agent = this.#agent;
    if (!agent) return;
    const seen = this.#seen.get(test.id) ?? new Set<string>();
    this.#seen.delete(test.id);
    const pics = result.attachments.filter((a) => isPic(a) && !seen.has(keyOf(a)));
    const others = result.attachments.filter((a) => !isPic(a) && !seen.has(keyOf(a)));
    const failed = result.status !== 'passed' && result.status !== 'skipped';
    // Step pictures first (they are the "step before"), then the failure's own pictures.
    const steps = pics.filter((a) => a.name.startsWith('after: '));
    const rest = pics.filter((a) => !a.name.startsWith('after: '));
    const kept = [
      ...this.#apply(test, steps, false, false, result),
      ...this.#apply(test, rest, failed, true, result),
    ];
    // ReportPortal gets nothing special: ordinary
    // pictures, and on a failure a pointer back to the whole run in PlayBlocks.
    const run = runPointer(test.id, result.retry);
    if (failed)
      agent.sendTestItemLog?.(
        {
          message: `PlayBlocks: the whole run (flipbook, timeline, log) is run ${run} in the PlayBlocks dashboard; agents: playblocks runs summary --run ${run}`,
        },
        test,
      );
    // What was decided or sent at a step stays out (the agent would send it again).
    const view = Object.create(result, { attachments: { value: [...others, ...kept] } }) as TestResult;
    return agent.onTestEnd?.(test, view);
  }

  /** Run the policy; text lines go to the item now (the step or test is still open). */
  #apply(
    test: TestCase,
    list: Attachment[],
    failed: boolean,
    atEnd: boolean,
    result?: TestResult,
  ): Attachment[] {
    const ins: PictureIn[] = [];
    for (const a of list) {
      const bytes = bytesOf(a);
      if (bytes) ins.push({ name: a.name, contentType: a.contentType, bytes });
    }
    // The test's own choice (its settings or a block's), else the run's.
    const own = [
      ...((result as { annotations?: TestCase['annotations'] } | undefined)?.annotations ?? []),
      ...test.annotations,
    ].find((a) => a.type === RP_PICTURES_ANNOTATION)?.description as PictureMode | undefined;
    const outs: PictureOut[] = this.#policy!.decide(
      { id: test.id, title: test.title },
      ins,
      failed,
      atEnd,
      own,
    );
    const kept: Attachment[] = [];
    for (const o of outs) {
      if ('text' in o) this.#agent!.sendTestItemLog({ message: o.text }, test);
      else if ('send' in o)
        kept.push({
          name: o.as ?? o.send.name,
          contentType: o.send.contentType,
          body: Buffer.from(o.send.bytes),
        });
    }
    return kept;
  }

  onStdOut(chunk: string | Buffer, test?: TestCase, result?: TestResult): void {
    this.#agent?.onStdOut?.(chunk, test, result);
  }

  onStdErr(chunk: string | Buffer, test?: TestCase, result?: TestResult): void {
    this.#agent?.onStdErr?.(chunk, test, result);
  }

  async onEnd(result: FullResult): Promise<void> {
    if (!this.#agent) return;
    try {
      await this.#agent.onEnd?.(result);
      console.log(`PlayBlocks ReportPortal: ${this.#policy?.sent ?? 0} distinct pictures sent, each once`);
    } finally {
      this.#unmask?.();
      this.#agent = undefined;
    }
  }
}

/**
 * Mask the key in everything printed while the agent runs: its client prints request errors whole
 * (console.dir of an HTTP error carries the Authorization header). Returns the undo.
 */
export function maskConsole(key: string): () => void {
  const names = ['log', 'info', 'warn', 'error', 'debug', 'dir'] as const;
  const kept = names.map((n) => [n, console[n]] as const);
  const clean = (v: unknown) => {
    const text = typeof v === 'string' ? v : inspect(v, { depth: 6 });
    return text.includes(key) ? text.split(key).join('******') : v;
  };
  for (const [n, f] of kept)
    (console as unknown as Record<string, unknown>)[n] = (...args: unknown[]) =>
      (f as (...a: unknown[]) => void).apply(console, args.map(clean));
  return () => {
    for (const [n, f] of kept) (console as unknown as Record<string, unknown>)[n] = f;
  };
}
