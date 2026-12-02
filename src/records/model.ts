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
  git?: { commit: string; branch: string; dirty: boolean; diffFile?: string; root: string };
  versions: { node: string; playwright?: string; playblocks?: string };
  config: Record<string, unknown>;
  counts?: Record<string, number>;
  rerunOf?: string;
}

export interface StepRecord {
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

export interface EntityRecord {
  kind: string;
  id: string;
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
