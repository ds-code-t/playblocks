// Real Linux apps as contexts (Phase 64; the twin of 45-windows-apps): gedit through AT-SPI. Runs on
// Linux with an X display, the accessibility bus and gedit (docs/desktop-linux.md); skipped elsewhere.
import { execFileSync } from 'node:child_process';
import { pb, test } from 'playblocks';

const ready = (() => {
  if (process.platform !== 'linux' || !process.env.DISPLAY || !process.env.DBUS_SESSION_BUS_ADDRESS) return false;
  try {
    execFileSync('which', ['gedit'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
})();

test.skip(!ready, 'needs Linux with an X display, the accessibility bus and gedit (docs/desktop-linux.md)');

test('gedit: type in it, use its menu, read $APP, close it', async () => {
  await pb('open the "Text Editor" App');
  await pb('ensure "{{$APP.program}}" is "gedit"');
  await pb('type "Grüße — naïve café"');
  await pb('ensure the 1st Textbox has value "Grüße — naïve café"');
  await pb('click the 1st "Menu" Button, then ensure the "Save As…" Button is visible, then press "Escape"');
  await pb('close the App, then ensure "{{$count($APPS)}}" is "0"');
});
