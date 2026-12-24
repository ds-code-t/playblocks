// Zero-setup configuration: defaults inside the Library, merged with the project.
export { detectBrowsers, type FoundBrowser } from './browsers.ts';
export { cdpPort, defaultConfig } from './defaults.ts';
export { deepMerge, mergeLayers } from './merge.ts';
export { ops } from './ops.ts';
export { buildConfig, defineConfig, showConfig } from './project.ts';
export { runTests, summarize, type TestOptions, type TestSummary } from './runner.ts';
export { runSuite } from './suite.ts';
export { openWorkbenchLaunch, setWorkbenchLaunch, type WorkbenchLaunch, workbenchLaunch } from './launch.ts';
export {
  chooseCertificate,
  chooseProxy,
  type DoctorLine,
  NETWORK_DEFAULTS,
  type NetworkSettings,
  networkDoctor,
  networkEnv,
  networkRootCause,
  playwrightProxy,
  callProxy,
  machineEntriesDiffer,
} from './network.ts';
export { loadSystemPac, readSystemProxy } from './sysproxy.ts';
