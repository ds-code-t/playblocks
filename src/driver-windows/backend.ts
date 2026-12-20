// UI Automation backends behind one interface. The driver never knows which one it uses.
import { readFileSync } from 'node:fs';
import { hostname } from 'node:os';
import { programFor, type TargetOs } from '../paths/index.ts';
import { PbError } from '../registry/index.ts';
import type { UiaNode } from './uia.ts';

export interface WindowTarget {
  /** Process to launch, e.g. "notepad.exe". */
  app?: string;
  /** Window title (exact or starting text). */
  window?: string;
  pid?: number;
  /** The desktop itself: the taskbar (and Start, once opened from it). */
  desktop?: boolean;
  /** Arguments for the launched app (the embedded web graft's DevTools port, C11). */
  args?: string[];
  /** Environment for the launched app only (WebView2's browser arguments, C11). */
  env?: Record<string, string>;
}

export type MouseButton = 'left' | 'right';

export interface UiaBackend {
  readonly name: string;
  /**
   * Whether an element's id names the live element while it lives (UI Automation's runtime id), so
   * its ref stays the same from one snapshot to the next. A reader whose ids are its place in the
   * tree (a path of child indexes, as the Mac and Linux helpers give) leaves it out: a place can hold
   * another element after a change.
   */
  readonly liveIds?: boolean;
  /** Launch or attach; returns the window's root runtime id. */
  attach(target: WindowTarget): Promise<{ pid: number; root: string }>;
  /** Dump the window's tree. */
  tree(root: string): Promise<UiaNode>;
  click(x: number, y: number, opts?: { button?: MouseButton; count?: number }): Promise<void>;
  move(x: number, y: number): Promise<void>;
  /** Press the left button at one point, move to another in small steps, let go. */
  drag?(x1: number, y1: number, x2: number, y2: number, corner?: { x: number; y: number }): Promise<void>;
  wheel(x: number, y: number, dx: number, dy: number): Promise<void>;
  /** Type text as keystrokes; `slow` (0 to 3) spaces them further. */
  type(text: string, opts?: { slow?: number }): Promise<void>;
  /** The element's current value (Value pattern), or null when it has none. */
  value?(runtimeId: string): Promise<string | null>;
  /** Press a key or chord, e.g. "Enter", "Control+A". */
  keys(chord: string): Promise<void>;
  /** Control tier: set a value through the Value pattern. */
  setValue(runtimeId: string, value: string): Promise<void>;
  focus(runtimeId: string): Promise<void>;
  resize(root: string, width: number, height: number): Promise<void>;
  screenshot(rect: [number, number, number, number]): Promise<Buffer>;
  /** Words read from the screen by the system's OCR, when the backend has it. */
  ocr?(
    rect: [number, number, number, number],
  ): Promise<{ text: string; line: string; rect: [number, number, number, number] }[]>;
  /** End the session: close the window only when the session launched it. */
  close(root: string, opts?: { launched?: boolean }): Promise<void>;
  /** Paste text as a person does: clipboard, Ctrl+V, the person's clipboard put back. */
  /**
   * Paste text (clipboard, Ctrl+V). `landed` resolves once the text is in the field; the person's
   * clipboard (every format) is given back after it, also when it throws.
   */
  paste?(text: string, landed?: () => Promise<void>): Promise<void>;
  /** Bring the window to the front (restoring it when minimized). */
  front?(): Promise<void>;
  /** Whether the element has the keyboard focus now. */
  hasFocus?(runtimeId: string): Promise<boolean>;
  /**
   * Read the program's main window again (a fresh Notepad is attached through a window it replaces at
   * once, so the tree keeps only the tab strip). The process's main window, else its largest visible
   * top-level window; `changed` when it is not the attached one, which it then becomes.
   */
  mainWindow?(): Promise<{ root: string; changed: boolean }>;
  /** The window's DPI, how the helper measures (0 unaware, 1 system, 2 per monitor), the visible screen. */
  windowInfo?(): Promise<WindowInfo>;
  /** The window's own picture (PrintWindow, full content), scaled to w x h: the boxes' pixels. */
  windowShot?(w: number, h: number): Promise<Buffer>;
  /**
   * Draw shapes over the window in a see-through, always-on-top, click-through window that follows
   * it and never takes the focus; an empty list closes it.
   */
  overlay?(shapes: OverlayShape[]): Promise<void>;
}

/** One shape of the desktop overlay, its box relative to the window (no box: the top right corner). */
export interface OverlayShape {
  kind: string;
  box?: [number, number, number, number];
  text?: string;
}

/** The window's scale facts, for the snapshot's frame and meta. */
export interface WindowInfo {
  dpi: number;
  /** The helper's DPI awareness: 0 unaware, 1 system aware, 2 per-monitor aware (-1 unknown). */
  aware: number;
  /** The system DPI (what a system-aware helper measures in). */
  systemDpi?: number;
  /** The visible screen's work area (no taskbar) of the window's monitor, in the boxes' pixels. */
  screen?: [number, number, number, number];
}

/** A recorded call, for tests. */
interface InputCall {
  fn: string;
  args: unknown[];
}

/**
 * Replays recorded UI Automation trees and records input. Each call to tree()
 * returns the next recorded state (the last one repeats). Runs on any OS.
 */
export class RecordedUiaBackend implements UiaBackend {
  readonly name = 'recorded';
  readonly liveIds: boolean = true;
  readonly calls: InputCall[] = [];
  readonly states: UiaNode[];
  #i = 0;
  /** Advance to the next state after each input call instead of after each tree() call. */
  readonly advanceOnInput: boolean;

  constructor(states: UiaNode[], opts: { advanceOnInput?: boolean } = {}) {
    if (!states.length) throw new PbError('E_INPUT', 'no recorded states');
    this.states = states;
    this.advanceOnInput = opts.advanceOnInput ?? true;
  }

  static fromFile(file: string): RecordedUiaBackend {
    const data = JSON.parse(readFileSync(file, 'utf8')) as UiaNode | { states: UiaNode[] };
    return new RecordedUiaBackend('states' in data ? data.states : [data]);
  }

  #rec(fn: string, ...args: unknown[]): Promise<void> {
    this.calls.push({ fn, args });
    if (this.advanceOnInput && this.#i < this.states.length - 1) this.#i++;
    return Promise.resolve();
  }

  /** Answer an app start as if it ended in a window that was already open. */
  preexisting = false;
  async attach(t: WindowTarget) {
    this.calls.push({ fn: 'attach', args: [t] });
    return { pid: 4242, root: this.states[0].runtimeId, ...(this.preexisting ? { preexisting: true } : {}) };
  }
  async tree(): Promise<UiaNode> {
    return structuredClone(this.states[this.#i]);
  }
  /** What the overlay was asked to draw, newest last (no input, so the state does not advance). */
  readonly overlays: OverlayShape[][] = [];
  overlay(shapes: OverlayShape[]) {
    this.overlays.push(shapes);
    this.calls.push({ fn: 'overlay', args: [shapes] });
    return Promise.resolve();
  }
  click(x: number, y: number, opts?: { button?: MouseButton; count?: number }) {
    return this.#rec('click', x, y, opts ?? {});
  }
  move(x: number, y: number) {
    this.calls.push({ fn: 'move', args: [x, y] });
    return Promise.resolve();
  }
  drag(x1: number, y1: number, x2: number, y2: number, corner?: { x: number; y: number }) {
    return corner ? this.#rec('drag', x1, y1, x2, y2, corner) : this.#rec('drag', x1, y1, x2, y2);
  }
  wheel(x: number, y: number, dx: number, dy: number) {
    return this.#rec('wheel', x, y, dx, dy);
  }
  type(text: string) {
    return this.#rec('type', text);
  }
  keys(chord: string) {
    return this.#rec('keys', chord);
  }
  setValue(id: string, value: string) {
    return this.#rec('setValue', id, value);
  }
  focus(id: string) {
    this.calls.push({ fn: 'focus', args: [id] });
    return Promise.resolve();
  }
  resize(root: string, w: number, h: number) {
    return this.#rec('resize', root, w, h);
  }
  async screenshot(): Promise<Buffer> {
    // 1x1 transparent PNG.
    return Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
      'base64',
    );
  }
  async paste(text: string, landed?: () => Promise<void>) {
    await this.#rec('paste', text);
    try {
      await landed?.();
    } finally {
      this.calls.push({ fn: 'pasteDone', args: [] });
    }
  }
  close(root: string, opts: { launched?: boolean } = {}) {
    this.calls.push({ fn: opts.launched ? 'close' : 'detach', args: [root] });
    return Promise.resolve();
  }
}

/**
 * The target with its app checked for the computer it opens on (`os`): a name or a link passes as
 * it is, a path must be an absolute path of that OS (the shared path utility's rule and message).
 */
export function checkedTarget(t: WindowTarget, os: TargetOs): WindowTarget {
  return t.app ? { ...t, app: programFor(t.app, { os, machine: hostname() }) } : t;
}
