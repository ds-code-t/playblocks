// The dashboard: an index built from run records, and one static web app that runs
// locally or on GitHub Pages.
export {
  buildIndex,
  type IndexStats,
  LIGHT_ERROR_LINES,
  lightenIndex,
  RUN_FILES_DIR,
  RUN_TABLES,
  runFile,
  SCHEMA,
  SCHEMA_VERSION,
  updateIndex,
} from './indexer.ts';
export { type DashboardMountOptions, dashboardMount } from './mount.ts';
export { ops } from './ops.ts';
export { failureKey, overlapGroups } from './query.ts';
export {
  buildSite,
  recordsSignature,
  sendFile,
  type ServeOptions,
  SITE_DIR,
  serveDashboard,
  staticServer,
} from './site.ts';
