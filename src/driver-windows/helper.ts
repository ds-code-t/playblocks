// A desktop backend that talks to a helper process over one JSON request per line (Phase 64): the
// Mac backend (JXA, the macOS accessibility API) and the Linux backend (Python, AT-SPI) use it.
// The helper answers the same commands as the Windows helper, with the tree in its own
// platform's terms; `map` turns that tree into the UI Automation shape every desktop driver reads,
// so the Windows driver class drives all three platforms.
import { type ChildProcessWithoutNullStreams, spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { PbError } from '../registry/index.ts';
import { osOf } from '../paths/index.ts';
import { checkedTarget, type MouseButton, type UiaBackend, type WindowTarget } from './backend.ts';
import type { HelperSpawn } from './winbackend.ts';
import type { UiaNode } from './uia.ts';

export interface HelperSpec {
  /** The backend's name (jxa, atspi). */
  name: string;
  /** The platform it runs on (darwin, linux). */
  platform: string;
  /** The helper program and its arguments, given the script's path. */
  command: () => string;
  args: (script: string) => string[];
  /** The helper script and its file extension. */
  script: string;
  ext: string;
  /** The tree as the helper dumps it, into the UI Automation shape. */
  map: (raw: unknown) => UiaNode;
  /** What to say when the helper cannot start. */
  missing: string;
}

const timeoutFor = (cmd: string, args: Record<string, unknown>): number =>
  cmd === 'attach' || cmd === 'tree'
    ? 120_000
    : cmd === 'text'
      ? 30_000 + 200 * String(args.text ?? '').length
      : 30_000;

export class HelperBackend implements UiaBackend {
  readonly name: string;
  readonly spec: HelperSpec;
  #proc?: ChildProcessWithoutNullStreams;
  #id = 0;
  #waiting = new Map<number, { res: (v: unknown) => void; rej: (e: Error) => void; timer: NodeJS.Timeout }>();
  #spawn: HelperSpawn;
  #platform: string;
  #dead?: PbError;
  #attached = false;

  constructor(spec: HelperSpec, opts: { spawn?: HelperSpawn; platform?: string } = {}) {
    this.spec = spec;
    this.name = spec.name;
    this.#spawn = opts.spawn ?? ((c, a, o) => spawn(c, a, o));
    this.#platform = opts.platform ?? process.platform;
  }

  #fail(e: Error): void {
    for (const w of this.#waiting.values()) {
      clearTimeout(w.timer);
      w.rej(e);
    }
    this.#waiting.clear();
  }

  #lost(e: PbError, proc: ChildProcessWithoutNullStreams): void {
    if (this.#proc !== proc) return;
    this.#proc = undefined;
    if (this.#attached)
      this.#dead = new PbError('E_STATE', 'the desktop helper stopped; start the session again');
    this.#fail(e);
  }

  #start(): ChildProcessWithoutNullStreams {
    if (this.#proc) return this.#proc;
    if (this.#platform !== this.spec.platform)
      throw new PbError('E_UNSUPPORTED', `the ${this.spec.name} desktop backend needs ${this.spec.platform}`);
    const dir = join(tmpdir(), 'playblocks');
    mkdirSync(dir, { recursive: true });
    const file = join(dir, `desktop-${this.spec.name}${this.spec.ext}`);
    writeFileSync(file, this.spec.script);
    const proc = this.#spawn(this.spec.command(), this.spec.args(file), { stdio: 'pipe', windowsHide: true });
    let err = '';
    proc.stderr.on('data', (d: Buffer) => {
      err = (err + d.toString()).slice(-2000);
    });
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
      else w.rej(new PbError('E_STATE', `${this.spec.name}: ${m.error}`));
    });
    proc.on('error', (e: NodeJS.ErrnoException) =>
      this.#lost(
        e.code === 'ENOENT'
          ? new PbError('E_UNSUPPORTED', this.spec.missing)
          : new PbError('E_IO', `${this.spec.name} helper: ${e.message}`),
        proc,
      ),
    );
    proc.stdin.on('error', (e) =>
      this.#lost(new PbError('E_IO', `${this.spec.name} helper: ${e.message}`), proc),
    );
    proc.on('exit', () =>
      this.#lost(
        new PbError(
          'E_IO',
          `the ${this.spec.name} helper exited${err.trim() ? `: ${err.trim().split('\n').at(-1)}` : ''}`,
          {
            possibleCause: this.spec.missing,
          },
        ),
        proc,
      ),
    );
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
      const timer = setTimeout(
        () => {
          this.#lost(
            new PbError('E_TIMEOUT', `${this.spec.name} "${cmd}" did not answer; the helper was stopped`),
            proc,
          );
          proc.kill();
        },
        timeoutFor(cmd, args),
      );
      this.#waiting.set(id, { res: res as (v: unknown) => void, rej, timer });
      proc.stdin.write(`${JSON.stringify({ id, cmd, args })}\n`);
    });
  }

  async attach(t: WindowTarget) {
    const r = await this.request<{ pid: number; root: string }>('attach', {
      ...checkedTarget(t, osOf(this.spec.platform)),
    });
    this.#attached = true;
    return r;
  }
  async tree(root: string) {
    return this.spec.map(await this.request('tree', { root }));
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
  async type(text: string) {
    await this.request('text', { text });
  }
  value(id: string) {
    return this.request<string | null>('value', { id });
  }
  hasFocus(id: string) {
    return this.request<boolean>('hasFocus', { id });
  }
  async front() {
    await this.request('front', {});
  }
  /** A key or chord as written by the driver: "Enter", "Control+A", "Shift+Tab". */
  async keys(chord: string) {
    await this.request('keys', { keys: chord });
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
  async screenshot(r: [number, number, number, number]) {
    return Buffer.from(
      await this.request<string>('screenshot', { x: r[0], y: r[1], w: r[2], h: r[3] }),
      'base64',
    );
  }
  async close(root: string, opts: { launched?: boolean } = {}) {
    const proc = this.#proc;
    if (opts.launched && proc && !this.#dead)
      await Promise.race([
        this.request('close', { root }).catch(() => {}),
        new Promise((r) => setTimeout(r, 5000).unref?.()),
      ]);
    this.#attached = false;
    this.#dead = undefined;
    if (!proc) return;
    proc.stdin.end();
    const t = setTimeout(() => proc.kill(), 2000);
    t.unref?.();
    await Promise.race([
      new Promise<void>((r) => proc.once('exit', () => r())),
      new Promise((r) => setTimeout(r, 2500).unref?.()),
    ]);
  }
}
