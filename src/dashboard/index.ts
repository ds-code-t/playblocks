// The dashboard: an index built from run records, and one static web app that runs
// locally or on GitHub Pages.
export { buildIndex, type IndexStats, SCHEMA } from './indexer.ts';
export { ops } from './ops.ts';
export {
  buildSite,
  recordsSignature,
  type ServeOptions,
  SITE_DIR,
  serveDashboard,
  staticServer,
} from './site.ts';
