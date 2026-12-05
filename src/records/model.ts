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
  git?: { commit: string; branch: string; dirty: boolean; diffFile?: string; root: string };
  versions: { node: string; playwright?: string; playblocks?: string };
  config: Record<string, unknown>;
  counts?: Record<string, number>;
  rerunOf?: string;
  /** The project library entry for this launch, when the library is on. */
  library?: { commit?: string; versioned?: boolean; error?: string };
  /** What the publish block sent, and where (2026-12-05): each target, when, and how it went. */
  publish?: { to: string; level: string; ok: boolean; ms: number; error?: string }[];
  /**
   * Milliseconds the runner spent on its own bookkeeping (round 10, R10-4): reading Git, opening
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
  /** Hash of the project step definition (defineStep) that ran it, when one did. */
  def?: string;
  path: string;
  title: string;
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
}

/** How a test touched an entity: read it, wrote it, or only mentioned it. */
/**
 * How a test used an entity. read, write and mention are the business-entity uses; created,
 * reused, modified and closed are the tracked map's roles (2026-12-04), said outright by a step.
 */
export type EntityUse = 'read' | 'write' | 'mention' | 'created' | 'reused' | 'modified' | 'closed';

export interface EntityRecord {
  kind: string;
  id: string;
  use?: EntityUse;
  attrs?: Record<string, unknown>;
  step: string;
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
  steps: StepRecord[];
  errors: ErrorRecord[];
  entities: EntityRecord[];
  logs: { at: number; msg: string; level?: string; step: string }[];
  events: Record<string, unknown>[];
  attachments: { name: string; file?: string; type: string }[];
  trace?: string;
  parent?: string;
  rerunOf?: string;
  tags: string[];
}
