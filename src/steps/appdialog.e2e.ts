// A desktop app's modal confirmation answered from a test, both ways: the answer reaches the
// dialog in the app (not a browser page), the dialog closes, and the app acts on the answer. Runs
// only on Windows with an interactive desktop; it opens and closes its own small Windows Forms app.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { test } from 'node:test';
import { freshProject } from '../../scripts/testkit.ts';
import { runTests } from '../config/index.ts';

// A Delete button asks "Delete it?" with OK and Cancel; the Status label shows what the app got.
// The dialog is a window of its own in the app's tree: gone means it no longer exists there.
const APP = `using System; using System.Drawing; using System.Windows.Forms;
public class ConfirmApp : Form {
  [STAThread] public static void Main() { Application.EnableVisualStyles(); Application.Run(new ConfirmApp()); }
  public ConfirmApp() {
    Text = "PlayBlocks Confirm App"; ClientSize = new Size(480, 320);
    var status = new Label { Name = "Status", AccessibleName = "Status", Text = "Ready", Location = new Point(16, 60), Width = 280 };
    var del = new Button { Text = "Delete", Location = new Point(16, 16), Width = 90 };
    del.Click += (s, e) => {
      var r = MessageBox.Show(this, "Delete it?", "Confirm", MessageBoxButtons.OKCancel);
      status.Text = r == DialogResult.OK ? "Deleted" : "Kept";
    };
    Controls.Add(del); Controls.Add(status);
  }
}
`;

const SPEC = `import { pb, test } from 'playblocks';
// Desktop tests are slower than page tests, as in the demo's 45-windows-apps: the desktop helper
// compiles once per version, and opening the app has its own 15 s deadline inside this.
test.setTimeout(60_000);
test('a confirmation answered both ways', async () => {
  await pb('open the "Confirm App" App');
  // The answer in the same sentence as the click that opens the dialog.
  await pb('click the "Delete" Button, then dismiss the Dialog');
  await pb('ensure the Dialog does not exist, then ensure the "Status" Text is "Kept"');
  await pb('click the "Delete" Button, then accept the Dialog');
  await pb('ensure the Dialog does not exist, then ensure the "Status" Text is "Deleted"');
  // A dialog that is open already is answered on its own.
  await pb('click the "Delete" Button');
  await pb('ensure the Dialog exists');
  await pb('dismiss the Dialog');
  await pb('ensure the Dialog does not exist, then ensure the "Status" Text is "Kept"');
  await pb('click the "Delete" Button');
  await pb('ensure the Dialog exists');
  await pb('accept the Dialog');
  await pb('ensure the Dialog does not exist, then ensure the "Status" Text is "Deleted"');
  await pb('close the App');
});
`;

test('a Windows app: its modal confirmation is answered both ways and closes', async (t) => {
  if (process.platform !== 'win32') return t.skip('a Windows Forms app');
  if (process.env.PLAYBLOCKS_NO_DESKTOP === '1') return t.skip('needs an interactive desktop');
  const dir = freshProject(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    'tests/confirm.spec.ts': SPEC,
    'app/ConfirmApp.cs': APP,
    'data/apps/confirm-app.yaml': 'program: app/PbConfirmApp.exe\nwindow: PlayBlocks Confirm App\n',
  });
  // A window the run leaves open (a failed step) is closed: the program is this test's own.
  t.after(() => {
    spawnSync('taskkill.exe', ['/F', '/IM', 'PbConfirmApp.exe'], { encoding: 'utf8' });
  });
  const c = spawnSync(
    'powershell.exe',
    [
      '-NoProfile',
      '-Command',
      `Add-Type -Path '${join(dir, 'app', 'ConfirmApp.cs')}' -OutputAssembly '${join(dir, 'app', 'PbConfirmApp.exe')}' -OutputType WindowsApplication -ReferencedAssemblies System.Windows.Forms,System.Drawing`,
    ],
    { encoding: 'utf8' },
  );
  assert.equal(c.status, 0, `the app did not compile: ${c.stderr || c.stdout}`);
  const s = await runTests(dir, {});
  assert.equal(s.failed, 0);
  assert.equal(s.passed, 1);
});
