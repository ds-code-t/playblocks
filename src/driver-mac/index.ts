// The Mac desktop backend (Phase 64): the macOS accessibility API through a JavaScript for
// Automation helper (osascript), behind the same backend interface as Windows' UI Automation.
// Built and checked against recorded trees; not yet run on a real Mac (docs/desktop-mac.md).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { HelperBackend, type HelperSpec } from '../driver-windows/index.ts';
import { type AxNode, axToUia } from './ax.ts';

export { type AxNode, axToUia } from './ax.ts';

export const JXA_SPEC: HelperSpec = {
  name: 'jxa',
  platform: 'darwin',
  command: () => '/usr/bin/osascript',
  args: (script) => ['-l', 'JavaScript', script],
  script: readFileSync(join(import.meta.dirname, 'helper.jxa'), 'utf8'),
  ext: '.jxa',
  map: (raw) => axToUia(raw as AxNode),
  missing:
    'osascript or the Accessibility permission may be missing for the program running PlayBlocks (the Mac desktop needs both; for the program running PlayBlocks System Settings > Privacy & Security > Accessibility; see docs/desktop-mac.md)',
};

export function jxaBackend(): HelperBackend {
  return new HelperBackend(JXA_SPEC);
}
