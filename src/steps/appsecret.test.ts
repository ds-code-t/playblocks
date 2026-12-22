// A secret given to an app's window: what the window makes of it is that secret, as it is on a page,
// and what goes into its password box is one, whoever wrote it.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { RecordedUiaBackend, WindowsDriver } from '../driver-windows/index.ts';
import { addSecret, maskText } from '../template/index.ts';
import { driverHost, runOnDriver } from './ondriver.ts';

type Node = RecordedUiaBackend['states'][number];

/** A window whose fields write what is typed into them their own way, the first as it is left too. */
class Licence extends RecordedUiaBackend {
  readonly #fields: { name: string; value: string; password?: boolean }[] = [
    { name: 'Key', value: '' },
    { name: 'Name', value: '' },
    { name: 'Password', value: '', password: true },
  ];
  readonly #writes: (typed: string) => string;
  readonly #left: (value: string) => string;
  #at = 0;

  constructor(writes: (typed: string) => string, left = (value: string) => value) {
    super([{ type: 'Window', name: 'Licence', runtimeId: '1', rect: [0, 0, 400, 300] }]);
    this.#writes = writes;
    this.#left = left;
  }

  override async tree(): Promise<Node> {
    const [window] = this.states;
    return {
      ...window,
      children: this.#fields.map(({ name, value, password }, i) => ({
        type: 'Edit',
        name,
        runtimeId: `1.${i}`,
        rect: [10, 10 + 40 * i, 200, 24],
        focused: i === this.#at,
        // An app never tells what stands in a password box.
        ...(password ? { password } : { value }),
      })),
    };
  }

  override async click(_x: number, y: number): Promise<void> {
    const was = this.#fields[this.#at];
    was.value = this.#left(was.value);
    this.#at = Math.floor(y / 40);
  }

  override async type(text: string): Promise<void> {
    const field = this.#fields[this.#at];
    field.value = this.#at ? field.value + text : this.#writes(text);
  }
}

const inWindow = async (window: Licence) => {
  const d = await new WindowsDriver(window, { app: 'licence.exe' }).attach();
  const host = driverHost(d);
  return (line: string) => runOnDriver(host, line, { timeout: 500 });
};
const FOURS = (t: string) =>
  t
    .replace(/\W/g, '')
    .replace(/(.{4})(?=.)/g, '$1 ')
    .toUpperCase();

test("what an app's field makes of a secret typed into it is that secret", async () => {
  addSecret('gb82wren12345698');
  const run = await inWindow(new Licence(FOURS));
  await run('enter "gb82wren12345698" into the "Key" Textbox');
  assert.equal(maskText('your key GB82 WREN 1234 5698 is in use'), 'your key ****** is in use');
  await run('ensure the "Key" Textbox is "GB82 WREN 1234 5698"');
});

test('what it writes only as it is left is that secret too, though no letter of it shows which', async () => {
  addSecret('4929002233445432');
  const run = await inWindow(
    new Licence(
      (t) => t,
      (v) => (v ? `ends in ${v.slice(-4)}` : v),
    ),
  );
  await run('enter "4929002233445432" into the "Key" Textbox');
  await run('enter "Ada" into the "Name" Textbox');
  // Seen at the next look at the window.
  await run('ensure the "Name" Textbox is "Ada"');
  assert.equal(maskText('Card ends in 5432, Ada'), 'Card ******, Ada');
});

test("a plain value typed into an app's password box is a secret from before its first letter", async () => {
  const window = new Licence((t) => t);
  const run = await inWindow(window);
  await run('enter "a plain name" into the "Name" Textbox');
  assert.equal(maskText('a plain name'), 'a plain name');
  let before = '';
  const type = window.type.bind(window);
  window.type = async (text) => {
    before = maskText('it is kestrel-moon');
    await type(text);
  };
  await run('enter "kestrel-moon" into the "Password" Textbox');
  assert.equal(before, 'it is ******');
});
