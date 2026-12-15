// Windows backend: the PlayBlocks Windows helper (src/win-helper), one long-lived process per
// session, using UI Automation for the tree and patterns, MSAA and window text as second
// opinions, and SendInput for human-tier input. JSON lines over stdio.
import {
  type ChildProcessWithoutNullStreams,
  type SpawnOptionsWithoutStdio,
  spawn,
  spawnSync,
} from 'node:child_process';
import { existsSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { PbError } from '../registry/index.ts';
import {
  asciiJson,
  helperExe,
  helperSpawnOptions,
  missingHelper,
  startFailure,
} from '../win-helper/index.ts';
import {
  checkedTarget,
  type MouseButton,
  type OverlayShape,
  type UiaBackend,
  type WindowInfo,
  type WindowTarget,
} from './backend.ts';
import type { UiaNode } from './uia.ts';

/** A word read by OCR: its text, its line, and its box in screen pixels. */
export interface OcrWord {
  text: string;
  line: string;
  rect: [number, number, number, number];
}

/**
 * The overlay's shapes for the helper: one line each, tab-separated kind, x, y, w, h (-1 with no
 * box) and text (tabs and line breaks in the text become spaces).
 */
export function overlaySpec(shapes: OverlayShape[]): string {
  const clean = (t: string) => t.replace(/[\t\r\n]+/g, ' ').trim();
  return shapes
    .map((s) =>
      [
        clean(s.kind),
        ...(s.box ?? [-1, -1, 0, 0]).map((n) => String(Math.round(n))),
        clean(s.text ?? ''),
      ].join('\t'),
    )
    .join('\n');
}

/** Text for SendKeys: special characters wrapped in braces. */
export function sendKeysText(text: string): string {
  return text.replace(/[+^%~(){}[\]]/g, (c) => `{${c}}`).replace(/\n/g, '{ENTER}');
}

const KEY_NAMES: Record<string, string> = {
  enter: '{ENTER}',
  return: '{ENTER}',
  escape: '{ESC}',
  esc: '{ESC}',
  tab: '{TAB}',
  backspace: '{BACKSPACE}',
  delete: '{DELETE}',
  home: '{HOME}',
  end: '{END}',
  pageup: '{PGUP}',
  pagedown: '{PGDN}',
  arrowup: '{UP}',
  arrowdown: '{DOWN}',
  arrowleft: '{LEFT}',
  arrowright: '{RIGHT}',
  up: '{UP}',
  down: '{DOWN}',
  left: '{LEFT}',
  right: '{RIGHT}',
  space: ' ',
  insert: '{INSERT}',
  printscreen: '{PRTSC}',
  pause: '{BREAK}',
  pgup: '{PGUP}',
  pgdn: '{PGDN}',
  del: '{DELETE}',
};

const LOCK_KEYS: Record<string, number> = { capslock: 0x14, numlock: 0x90, scrolllock: 0x91 };

/** "Control+Shift+S" -> "^+s", "Enter" -> "{ENTER}", "F5" -> "{F5}". */
export function sendKeysChord(chord: string): string {
  const parts = chord.split('+');
  const key = parts.pop()!;
  const mods = parts
    .map((m) => ({ control: '^', ctrl: '^', shift: '+', alt: '%' })[m.toLowerCase()] ?? '')
    .join('');
  const named =
    KEY_NAMES[key.toLowerCase()] ?? (/^f\d{1,2}$/i.test(key) ? `{${key.toUpperCase()}}` : undefined);
  // A one-character key types that character; an unknown key name is an error (CapsLock used to be
  // typed as the letters "capslock").
  if (!named && [...key].length !== 1)
    throw new PbError('E_INPUT', `unknown key "${key}"`, {
      candidates: [...Object.keys(KEY_NAMES), ...Object.keys(LOCK_KEYS), 'F1-F24', 'a single character'],
    });
  const k = named ?? sendKeysText(key.toLowerCase());
  return mods + k;
}

/** How the backend starts the helper; tests pass a fake that speaks the same JSON lines. */
export type HelperSpawn = (
  cmd: string,
  args: string[],
  opts: SpawnOptionsWithoutStdio,
) => ChildProcessWithoutNullStreams;

/** Per-command time limits in ms: long enough for a slow app, short enough not to hang a session. */
export function requestTimeout(cmd: string, args: Record<string, unknown> = {}): number {
  if (cmd === 'attach' || cmd === 'tree') return 120_000;
  if (cmd === 'ocr' || cmd === 'ocrfile') return 60_000;
  if (cmd === 'text' || cmd === 'paste') return 30_000 + 200 * String(args.text ?? '').length;
  return 30_000;
}

export class WinHelperBackend implements UiaBackend {
  readonly name = 'windows';
  #proc?: ChildProcessWithoutNullStreams;
  #id = 0;
  #waiting = new Map<number, { res: (v: unknown) => void; rej: (e: Error) => void; timer: NodeJS.Timeout }>();
  #spawn: HelperSpawn;
  #platform: string;
  #timeout: typeof requestTimeout;
  /** Set once a window is attached: a helper that dies after that cannot carry on. */
  #attached = false;
  #dead?: PbError;
  /** The attached window's process, to close a launched window when the helper is gone. */
  #pid?: number;
  #closePid: (pid: number) => void;
  #file?: string;

  constructor(
    opts: {
      spawn?: HelperSpawn;
      platform?: string;
      timeout?: typeof requestTimeout;
      closePid?: (pid: number) => void;
      /** The helper program (tests give a stand-in). */
      file?: string;
    } = {},
  ) {
    this.#spawn = opts.spawn ?? ((c, a, o) => spawn(c, a, o));
    // Without /F: the program is asked to close its windows, as clicking X would.
    this.#closePid =
      opts.closePid ??
      ((pid) => {
        spawnSync('taskkill.exe', ['/PID', String(pid)], { windowsHide: true, timeout: 5000 });
      });
    this.#platform = opts.platform ?? process.platform;
    this.#timeout = opts.timeout ?? requestTimeout;
    this.#file = opts.file;
  }

  #fail(e: PbError): void {
    for (const w of this.#waiting.values()) {
      clearTimeout(w.timer);
      w.rej(e);
    }
    this.#waiting.clear();
  }

  /** The helper is gone: every waiting call fails, and an attached session is dead. */
  #lost(e: PbError, proc: ChildProcessWithoutNullStreams): void {
    if (this.#proc !== proc) return;
    this.#proc = undefined;
    if (this.#attached)
      this.#dead = new PbError('E_STATE', 'the desktop helper stopped; start the session again', {
        possibleCause:
          'the helper may have crashed or been ended (session stop, then session start; input never goes to an unchecked window)',
      });
    this.#fail(e);
  }

  #start(): ChildProcessWithoutNullStreams {
    if (this.#proc) return this.#proc;
    if (this.#platform !== 'win32') throw new PbError('E_UNSUPPORTED', 'the Windows driver needs Windows');
    const file = this.#file ?? helperExe();
    if (!this.#file && !existsSync(file)) throw missingHelper(file);
    const proc = this.#spawn(file, [], helperSpawnOptions());
    createInterface({ input: proc.stdout }).on('line', (line) => {
      let m: { id: number; ok: boolean; result?: unknown; error?: string };
      try {
        m = JSON.parse(line);
      } catch {
        return;
      }
      const w = this.#waiting.get(m.id);
      this.#waiting.delete(m.id);
      if (!w) return;
      clearTimeout(w.timer);
      if (m.ok) w.res(m.result);
      else w.rej(new PbError('E_STATE', `UI Automation: ${m.error}`));
    });
    proc.on('error', (e: NodeJS.ErrnoException) => this.#lost(startFailure(e.code, e.message, file), proc));
    proc.stdin.on('error', (e) =>
      this.#lost(new PbError('E_IO', `UI Automation helper: ${e.message}`), proc),
    );
    proc.on('exit', () => this.#lost(new PbError('E_IO', 'UI Automation helper exited'), proc));
    this.#proc = proc;
    return proc;
  }

  request<T = unknown>(cmd: string, args: Record<string, unknown> = {}): Promise<T> {
    if (this.#dead) return Promise.reject(this.#dead);
    let proc: ChildProcessWithoutNullStreams;
    try {
      proc = this.#start();
    } catch (e) {
      return Promise.reject(e);
    }
    const id = ++this.#id;
    return new Promise<T>((res, rej) => {
      // A UI Automation call that never returns (a modal owned by another thread) would hang
      // every later call: kill the helper and fail them all with the command's name.
      const timer = setTimeout(
        () => {
          this.#lost(
            new PbError('E_TIMEOUT', `UI Automation "${cmd}" did not answer; the helper was stopped`),
            proc,
          );
          proc.kill();
        },
        this.#timeout(cmd, args),
      );
      this.#waiting.set(id, { res: res as (v: unknown) => void, rej, timer });
      proc.stdin.write(`${asciiJson({ id, cmd, args })}\n`);
    });
  }

  async attach(t: WindowTarget) {
    const r = await this.request<{ pid: number; root: string; found?: string; ms?: number }>('attach', {
      ...checkedTarget(t, 'windows'),
    });
    this.#attached = true;
    this.#pid = r?.pid || undefined;
    return r;
  }
  tree(root: string) {
    return this.request<UiaNode>('tree', { root });
  }
  async click(x: number, y: number, o: { button?: MouseButton; count?: number } = {}) {
    await this.request('click', { x, y, button: o.button ?? 'left', count: o.count ?? 1 });
  }
  async move(x: number, y: number) {
    await this.request('move', { x, y });
  }
  async drag(x1: number, y1: number, x2: number, y2: number, corner?: { x: number; y: number }) {
    await this.request('drag', { x1, y1, x2, y2, ...(corner ? { cx: corner.x, cy: corner.y } : {}) });
  }
  async wheel(x: number, y: number, dx: number, dy: number) {
    await this.request('wheel', { x, y, dx, dy });
  }
  async type(text: string, opts: { slow?: number } = {}) {
    await this.request('text', { text, slow: opts.slow ?? 0 });
  }
  async value(id: string) {
    return this.request<string | null>('value', { id });
  }
  async hasFocus(id: string) {
    return this.request<boolean>('hasFocus', { id });
  }
  async front() {
    await this.request('front', {});
  }
  async keys(chord: string) {
    // The lock keys go as real key presses: SendKeys restores their state after sending.
    const lock = LOCK_KEYS[chord.trim().toLowerCase()];
    if (lock) await this.request('tap', { vk: lock });
    else await this.request('keys', { keys: sendKeysChord(chord) });
  }
  async setValue(id: string, value: string) {
    await this.request('setValue', { id, value });
  }
  async focus(id: string) {
    await this.request('focus', { id });
  }
  async resize(root: string, width: number, height: number) {
    await this.request('resize', { root, width, height });
  }
  /** Words read from the screen by Windows' own OCR, best effort. */
  async ocr(r: [number, number, number, number]): Promise<OcrWord[]> {
    return this.request<OcrWord[]>('ocr', { x: r[0], y: r[1], w: r[2], h: r[3] });
  }
  /** Words in a picture file. A box is x,y,w,h inside the picture. No window is attached. */
  async ocrFile(file: string, box?: [number, number, number, number]): Promise<OcrWord[]> {
    return this.request<OcrWord[]>('ocrfile', {
      file,
      ...(box ? { x: box[0], y: box[1], w: box[2], h: box[3] } : {}),
    });
  }
  async screenshot(r: [number, number, number, number]) {
    return Buffer.from(
      await this.request<string>('screenshot', { x: r[0], y: r[1], w: r[2], h: r[3] }),
      'base64',
    );
  }
  /** Re-read the program's main window (Casita retest, round 3: a fresh Notepad's first window was replaced). */
  async mainWindow() {
    return this.request<{ root: string; changed: boolean }>('mainwindow', {});
  }
  async windowInfo() {
    return this.request<WindowInfo>('windowinfo', {});
  }
  /** Batch 13, G154: draw the overlay over the window, or (no shapes) take it away. */
  async overlay(shapes: OverlayShape[]) {
    await this.request('overlay', { spec: overlaySpec(shapes) });
  }
  async windowShot(w: number, h: number) {
    return Buffer.from(await this.request<string>('windowshot', { w, h }), 'base64');
  }
  async paste(text: string, landed?: () => Promise<void>) {
    await this.request('paste', { text });
    try {
      await landed?.();
    } finally {
      // The person's clipboard comes back once the text has landed (or the paste failed).
      await this.request('pasteDone', {}).catch(() => {});
    }
  }
  /** Close the window only when the session launched it; always end the helper, killing a stuck one. */
  /** Stop a helper that never attached to a window (a one-shot picture read). */
  end(): void {
    const proc = this.#proc;
    this.#proc = undefined;
    proc?.kill();
  }

  async close(root: string, opts: { launched?: boolean } = {}) {
    const proc = this.#proc;
    if (opts.launched && proc && !this.#dead) {
      const timer = new Promise((r) => setTimeout(r, 5000).unref?.());
      await Promise.race([this.request('close', { root }).catch(() => {}), timer]);
    } else if (opts.launched && this.#pid && (this.#dead || !proc)) {
      // The helper is gone: close the window the session launched through its process.
      try {
        this.#closePid(this.#pid);
      } catch {
        // already gone
      }
    }
    this.#attached = false;
    this.#dead = undefined;
    this.#pid = undefined;
    if (!proc) return;
    proc.stdin.end();
    const exited = new Promise<void>((r) => proc.once('exit', () => r()));
    const t = setTimeout(() => proc.kill(), 2000);
    t.unref?.();
    await Promise.race([exited, new Promise((r) => setTimeout(r, 2500).unref?.())]);
    clearTimeout(t);
    if (this.#proc === proc) this.#proc = undefined;
  }
}
