// Windows UI Automation driver behind the driver interface, with swappable backends.
import { RecordedUiaBackend, type UiaBackend } from './backend.ts';
import { WinHelperBackend } from './winbackend.ts';

export {
  type InputCall,
  type MouseButton,
  type OverlayShape,
  RecordedUiaBackend,
  type UiaBackend,
  type WindowInfo,
  type WindowTarget,
} from './backend.ts';
export { graphemes, WindowsDriver, WindowsDriver as DesktopDriver } from './driver.ts';
export { HelperBackend, type HelperSpec } from './helper.ts';
export { overlaySpec, sendKeysChord, sendKeysText, WinHelperBackend } from './winbackend.ts';
export { type ConvertResult, type UiaNode, uiaToMarkup } from './uia.ts';

/** The backend to use: a recorded fixture when PLAYBLOCKS_UIA_FIXTURE is set, else the Windows helper. */
export function defaultBackend(env = process.env): UiaBackend {
  if (env.PLAYBLOCKS_UIA_FIXTURE) return RecordedUiaBackend.fromFile(env.PLAYBLOCKS_UIA_FIXTURE);
  return new WinHelperBackend();
}
export { chromiumApp, freePort, graftPlan } from './graftplan.ts';
