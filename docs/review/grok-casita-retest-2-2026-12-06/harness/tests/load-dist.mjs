// Load PlayBlocks dist modules through the same path the package entry uses, so a driver
// factory set here is the one `open the "Code" App` calls.
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const entry = require.resolve('playblocks');
const dist = entry.slice(0, -'index.js'.length);

export function distHref(rel) {
  return pathToFileURL(dist + rel).href;
}

export function loadSteps() {
  return import(distHref('steps/index.js'));
}

export function loadDriver() {
  return import(distHref('driver-windows/index.js'));
}

export function loadGraft() {
  return import(distHref('steps/graft.js'));
}
