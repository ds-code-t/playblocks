// Windows UI Automation driver behind the driver interface, with swappable backends.
import { RecordedUiaBackend, type UiaBackend } from './backend.ts';
import { PowerShellUiaBackend } from './powershell.ts';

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
export { overlaySpec, PowerShellUiaBackend, SCRIPT, sendKeysChord, sendKeysText } from './powershell.ts';
export { type ConvertResult, type UiaNode, uiaToMarkup } from './uia.ts';

/** The backend to use: a recorded fixture when PLAYBLOCKS_UIA_FIXTURE is set, else PowerShell. */
export function defaultBackend(env = process.env): UiaBackend {
  if (env.PLAYBLOCKS_UIA_FIXTURE) return RecordedUiaBackend.fromFile(env.PLAYBLOCKS_UIA_FIXTURE);
  return new PowerShellUiaBackend();
}
export { chromiumApp, freePort, graftPlan } from './graftplan.ts';
