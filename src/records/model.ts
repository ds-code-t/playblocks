// Run record shapes. Records are the source of truth; indexes are derived.
import type { ErrorScope } from './events.ts';

export const RESULTS_DIR = 'playblocks-results';

export interface LaunchRecord {
  v: 1;
  id: string;
  startedAt: string;
  endedAt?: string;
  status?: string;
  rootDir: string;
  cwd: string;
  argv: string[];
  /** The suite this launch ran (playblocks suite.run). */
  suite?: string;
  /** The sandbox the launch ran in (sandbox.run). */
  sandbox?: string;
  git?: {
    commit: string;
    branch: string;
    dirty: boolean;
    diffFile?: string;
    /** The uncommitted changes hold a secret, and are kept without it. */
    diffMasked?: boolean;
    root: string;
  };
  versions: { node: string; playwright?: string; playblocks?: string };
  config: Record<string, unknown>;
  counts?: Record<string, number>;
  rerunOf?: string;
  /** The run's name (setting launchName; default the project's folder). */
  name?: string;
  /** Who started the run and where: the initiator (the computer that starts the run) and its user. */
  initiator?: { host: string; user: string; os: string };
  /** The process that wrote it: a later run on this machine marks a dead one interrupted. */
  pid?: number;
  /** A run that died before its end, found and closed by the next run on that machine. */
  interrupted?: boolean;
  /** The run's health checks (start, launch, end) and the run summary. */
  health?: { name: string; moment: string; level: string; says: string; at: string; ms: number }[];
  summary?: string;
  /** The launch summary: failed tests, failure groups by signature, signal counts. */
  overview?: {
    failed: string[];
    more?: number;
    groups: { sig: string; tests: number; first: string; msg: string }[];
    signals: Record<string, number>;
  };
  /** The project library entry for this launch, when the library is on. */
  library?: { commit?: string; versioned?: boolean; error?: string };
  /** What the publish block sent, and where: each target, when, and how it went. */
  publish?: { to: string; level: string; ok: boolean; ms: number; error?: string }[];
  /**
   * Milliseconds the runner spent on its own bookkeeping: reading Git, opening
   * the project library, recording the launch in it, and waiting for that at the end of the run.
   */
  timing?: { gitMs?: number; libraryOpenMs?: number; librarySnapshotMs?: number; endWaitMs?: number };
}

export interface StepRecord {
  /** Stable key: file, line, and sentence hash (stepId). Same step, same id, across runs. */
  id?: string;
  /** Spec file (relative, with /) and line of the step call. */
  file?: string;
  line?: number;
  /** Hash of the step title (the sentence for pb() steps). */
  hash?: string;
  /** Its titles as the reports show them, those of the hooks and fixtures around it too. */
  path: string;
  title: string;
  /** The number of the step around it. */
  in?: number;
  cat: string;
  start: number;
  ms: number;
  ok: boolean;
  err?: string;
}

export interface ErrorRecord {
  msg: string;
  scope: ErrorScope;
  loc?: string;
  step?: string;
  st?: number;
}

/** How a test touched an entity: read it, wrote it, or only mentioned it. */
/**
 * How a test used an entity. read, write and mention are the business-entity uses; created,
 * reused, modified and closed are the tracked map's roles, said outright by a step.
 */
type EntityUse = 'read' | 'write' | 'mention' | 'created' | 'reused' | 'modified' | 'closed';

export interface EntityRecord {
  kind: string;
  id: string;
  use?: EntityUse;
  attrs?: Record<string, unknown>;
  step: string;
  st?: number;
  at: number;
}

export interface RunRecord {
  v: 1;
  id: string;
  launch: string;
  test: { id: string; title: string; titlePath: string[]; file: string; line: number; project: string };
  retry: number;
  status: string;
  expected: string;
  ok: boolean;
  startedAt: string;
  ms: number;
  /**
   * In the order they began. A step's number is its place here, from 1, in the log (`st`) too; what a step
   * did says it as `st`, with the step's path as `step`.
   */
  steps: StepRecord[];
  errors: ErrorRecord[];
  entities: EntityRecord[];
  logs: { at: number; msg: string; level?: string; step: string; st?: number }[];
  events: Record<string, unknown>[];
  attachments: { name: string; file?: string; type: string }[];
  trace?: string;
  parent?: string;
  rerunOf?: string;
  tags: string[];
  /** Flags on its steps and conditions it ran under: a later failure names them. */
  flags?: { condition: string; detail: string; step?: string }[];
  /** The run's name, on every record (as in ReportPortal). */
  launchName?: string;
  /**
   * How much the run kept for after it (the setting timeline, as the test had it): light, onFailure
   * or dense. A difference between runs of different densities may be the capture's.
   */
  timeline?: string;
  /** Where the test ran: the machine's name, and whether it was this computer or a remote one. */
  machine?: { name: string; remote: boolean };
  /** The test summary: the failing step, first signs, visual notes, pointers. */
  summary?: Record<string, unknown>;
  /** What files the record has beside it (log.jsonl with its offset table, deep log, signals, analysis). */
  files?: Record<string, unknown>;
}
