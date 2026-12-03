// Windows UI Automation driver behind the driver interface, with swappable backends.
import { RecordedUiaBackend, type UiaBackend } from './backend.ts';
import { PowerShellUiaBackend } from './powershell.ts';

export {
  type InputCall,
  type MouseButton,
  RecordedUiaBackend,
  type UiaBackend,
  type WindowTarget,
} from './backend.ts';
export { graphemes, WindowsDriver } from './driver.ts';
export { PowerShellUiaBackend, SCRIPT, sendKeysChord, sendKeysText } from './powershell.ts';
export { type ConvertResult, type UiaNode, uiaToMarkup } from './uia.ts';

/** The backend to use: a recorded fixture when PLAYBLOCKS_UIA_FIXTURE is set, else PowerShell. */
export function defaultBackend(env = process.env): UiaBackend {
  if (env.PLAYBLOCKS_UIA_FIXTURE) return RecordedUiaBackend.fromFile(env.PLAYBLOCKS_UIA_FIXTURE);
  return new PowerShellUiaBackend();
}
