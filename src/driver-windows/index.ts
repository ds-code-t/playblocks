// Windows UI Automation driver behind the driver interface, with swappable backends.
import { RecordedUiaBackend, type UiaBackend } from './backend.ts';
import { WinHelperBackend } from './winbackend.ts';

export {
  type MouseButton,
  RecordedUiaBackend,
  type UiaBackend,
  type WindowInfo,
  type WindowTarget,
} from './backend.ts';
export { graphemes, WindowsDriver } from './driver.ts';
export { HelperBackend, type HelperSpec } from './helper.ts';
export { sendKeysChord, sendKeysText, WinHelperBackend } from './winbackend.ts';
export { type UiaNode, uiaToMarkup } from './uia.ts';

/** The backend to use: a recorded fixture when PLAYBLOCKS_UIA_FIXTURE is set, else the Windows helper. */
export function defaultBackend(env = process.env): UiaBackend {
  if (env.PLAYBLOCKS_UIA_FIXTURE) return RecordedUiaBackend.fromFile(env.PLAYBLOCKS_UIA_FIXTURE);
  return new WinHelperBackend();
}
export { chromiumApp, freePort, graftPlan } from './graftplan.ts';
