// The Linux desktop backend (Phase 64): AT-SPI through a Python helper, behind the same backend
// interface as Windows' UI Automation, so the same desktop driver drives Linux apps.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { HelperBackend, type HelperSpec } from '../driver-windows/index.ts';
import { type AtspiNode, atspiToUia } from './atspi.ts';

export { type AtspiNode, atspiToUia } from './atspi.ts';

let python: string | undefined;

/**
 * A Python that has AT-SPI's bindings (python3-gi and gir1.2-atspi-2.0): PLAYBLOCKS_PYTHON, else
 * the system's python3, else a versioned one (a Python installed beside the system's often lacks gi).
 */
export function atspiPython(env = process.env): string {
  if (python) return python;
  const tries = [
    env.PLAYBLOCKS_PYTHON,
    '/usr/bin/python3',
    'python3',
    '/usr/bin/python3.13',
    '/usr/bin/python3.12',
    '/usr/bin/python3.11',
  ].filter(Boolean) as string[];
  for (const p of tries) {
    const r = spawnSync(
      p,
      ['-c', "import gi; gi.require_version('Atspi', '2.0'); from gi.repository import Atspi"],
      {
        timeout: 10_000,
      },
    );
    if (r.status === 0) return (python = p);
  }
  return (python = tries[0] ?? 'python3');
}

export const ATSPI_SPEC: HelperSpec = {
  name: 'atspi',
  platform: 'linux',
  command: () => atspiPython(),
  args: (script) => ['-u', script],
  script: readFileSync(join(import.meta.dirname, 'helper.py'), 'utf8'),
  ext: '.py',
  map: (raw) => atspiToUia(raw as AtspiNode),
  missing:
    'AT-SPI for Python or an X display may be missing (the Linux desktop needs both: sudo apt install python3-gi gir1.2-atspi-2.0 at-spi2-core xdotool imagemagick; see docs/desktop-linux.md)',
};

export function atspiBackend(): HelperBackend {
  return new HelperBackend(ATSPI_SPEC);
}
