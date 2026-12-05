import type { SnapshotFile } from './model.ts';

/** What a frozen page (`freezePage`) holds that a snapshot needs. */
export interface FrozenLike {
  html: string;
  url?: string;
  title?: string;
  viewport?: { width: number; height: number };
}

/**
 * A frozen page as a snapshot (the "frozen snapshot", composite deep test 2026-12-05): every
 * query, outline and level works on it. Pages frozen with their window size carry boxes and get
 * the human view; older ones are read without geometry.
 */
export function fromFrozen(f: FrozenLike): SnapshotFile {
  return {
    v: 1,
    kind: 'browser',
    viewport: f.viewport ?? { width: 1280, height: 720 },
    html: f.viewport ? f.html : f.html.replace(/ data-pb-box="[^"]*"/g, ''),
    meta: { url: f.url, title: f.title },
  };
}
