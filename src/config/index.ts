// Zero-setup configuration: defaults inside the Library, merged with the project.
export { detectBrowsers, type FoundBrowser } from './browsers.ts';
export { cdpPort, defaultConfig, envConfig } from './defaults.ts';
export {
  deepMerge,
  flatten,
  isPlain,
  type Layer,
  mergeLayers,
  type Plain,
  type SourcedValue,
} from './merge.ts';
export { ops } from './ops.ts';
export {
  buildConfig,
  CONFIG_NAMES,
  defineConfig,
  findProjectConfig,
  loadProject,
  showConfig,
} from './project.ts';
export { runTests, summarize, type TestOptions, type TestSummary } from './runner.ts';
export { runSuite, type SuiteDefinition, suiteDefinition, suiteGrep } from './suite.ts';
export { setWorkbenchLaunch, type WorkbenchLaunch, workbenchLaunch } from './launch.ts';
