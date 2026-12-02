// Windows UI Automation driver behind the shared driver interface.
import type { Action, Driver, WaitCondition } from '../driver/index.ts';
import { PbError } from '../registry/index.ts';
import type { RevealAction, SnapshotFile } from '../snapshot/index.ts';
import type { UiaBackend, WindowTarget } from './backend.ts';
import { type ConvertResult, type UiaNode, uiaToMarkup } from './uia.ts';

export class WindowsDriver implements Driver {
  readonly kind = 'desktop' as const;
  readonly backend: UiaBackend;
  readonly target: WindowTarget;
  root = '';
  pid = 0;
  #last?: ConvertResult;
  #tree?: UiaNode;
  timeout = 10_000;

  constructor(backend: UiaBackend, target: WindowTarget) {
    this.backend = backend;
    this.target = target;
  }

  async attach(): Promise<this> {
    const r = await this.backend.attach(this.target);
    this.root = r.root;
    this.pid = r.pid;
    return this;
  }

  async snapshot(): Promise<SnapshotFile> {
    if (!this.root) await this.attach();
    const tree = await this.backend.tree(this.root);
    this.#tree = tree;
    const c = uiaToMarkup(tree);
    this.#last = c;
    return {
      v: 1,
      kind: 'desktop',
      viewport: c.viewport,
      html: c.html,
      meta: {
        title: tree.name,
        app: this.target.app ?? this.target.window,
        capturedAt: new Date().toISOString(),
      },
    };
  }

  /** Count elements whose native path matches (exact, or prefix with a trailing *). */
  async find(locator: string): Promise<number> {
    if (!this.#last) await this.snapshot();
    const html = this.#last!.html;
    const paths = [...html.matchAll(/data-pb-path="([^"]*)"/g)].map((m) =>
      m[1]
        .replace(/&#39;|&apos;/g, "'")
        .replace(/&quot;/g, '"')
        .replace(/&amp;/g, '&'),
    );
    return locator.endsWith('*')
      ? paths.filter((p) => p.startsWith(locator.slice(0, -1))).length
      : paths.filter((p) => p === locator).length;
  }

  #center(ref: string): [number, number] {
    const r = this.#last?.rects.get(ref);
    if (!r)
      throw new PbError('E_STALE_REF', `element ${ref} has no position`, { fix: 'take a new snapshot' });
    return [Math.round(r[0] + r[2] / 2), Math.round(r[1] + r[3] / 2)];
  }

  #rid(ref: string): string {
    const id = this.#last?.refs.get(ref);
    if (!id) throw new PbError('E_STALE_REF', `unknown ref "${ref}"`, { fix: 'take a new snapshot' });
    return id;
  }

  #node(ref: string): UiaNode | undefined {
    const rid = this.#last?.refs.get(ref);
    const walk = (n: UiaNode): UiaNode | undefined =>
      n.runtimeId === rid ? n : n.children?.map(walk).find(Boolean);
    return this.#tree && rid ? walk(this.#tree) : undefined;
  }

  /**
   * Where to click an element. A minimized window (or one restored since the snapshot) has no
   * usable positions: bring it to the front and read the element's position again, by its
   * runtime id, without changing the refs of the agent's snapshot.
   */
  async #point(ref: string): Promise<[number, number]> {
    const usable = (r?: [number, number, number, number]) =>
      !!r && r.every(Number.isFinite) && r[2] > 0 && r[3] > 0 && r[0] > -10_000 && r[1] > -10_000;
    const r = this.#last?.rects.get(ref);
    if (usable(r)) return [Math.round(r![0] + r![2] / 2), Math.round(r![1] + r![3] / 2)];
    const rid = this.#rid(ref);
    await this.backend.front?.();
    const walk = (n: UiaNode): UiaNode | undefined =>
      n.runtimeId === rid ? n : n.children?.map(walk).find(Boolean);
    const now = walk(await this.backend.tree(this.root))?.rect;
    if (!usable(now))
      throw new PbError('E_STATE', `element ${ref} is not on screen`, {
        fix: 'it may be hidden or its window minimized; take a new snapshot',
      });
    return [Math.round(now![0] + now![2] / 2), Math.round(now![1] + now![3] / 2)];
  }

  /**
   * Type text and check that the element got exactly that text. A busy app can drop keys or
   * read Shift late (R1b, R1c in the Windows HCR run), so the value is read back after typing.
   * The text goes in large chunks at full speed while the read-back matches (most text arrives
   * whole); when it does not, wrong or missing characters are removed with Backspace and the rest
   * is typed in smaller, slower chunks, speeding up again after a clean chunk. If the text still
   * does not arrive, act fails and says how much did. Elements with no readable value (a
   * calculator display) are typed into unchecked.
   */
  async #typeChecked(rid: string, text: string): Promise<void> {
    const b = this.backend;
    const norm = (v: string | null) => (v ?? '').replace(/\r/g, '');
    const first = b.value ? await b.value(rid).catch(() => null) : null;
    if (first === null || first === undefined) return b.type(text);
    const before = norm(first);
    const want = norm(text);
    const read = async () => norm(await b.value!(rid));
    // Where the typed text sits in the value: after `head` and before `tail` of what was there
    // (a selection that typing replaced is neither).
    let head: number | undefined;
    let tail = 0;
    const middle = (v: string): string | undefined => {
      if (head === undefined) {
        let p = 0;
        while (p < before.length && p < v.length && before[p] === v[p]) p++;
        let q = 0;
        while (
          q < before.length - p &&
          q < v.length - p &&
          before[before.length - 1 - q] === v[v.length - 1 - q]
        )
          q++;
        head = p;
        tail = q;
      }
      if (!v.startsWith(before.slice(0, head)) || !v.endsWith(before.slice(before.length - tail)))
        return undefined;
      return v.slice(head, v.length - tail);
    };
    let done = 0;
    let size = 1000;
    let slow = 0;
    let retries = 0;
    while (done < want.length) {
      const chunk = want.slice(done, done + size);
      await b.type(chunk, { slow });
      const goal = want.slice(0, done + chunk.length);
      // Wait for the app: until the text is right, or the value holds still for 500 ms.
      const end = Date.now() + 1500 + 20 * chunk.length * (slow + 1);
      let mid = middle(await read());
      let last = mid;
      let still = Date.now();
      while (mid !== goal && Date.now() < end && Date.now() - still < 500) {
        await new Promise((r) => setTimeout(r, 30));
        mid = middle(await read());
        if (mid !== last) {
          last = mid;
          still = Date.now();
        }
      }
      if (mid === goal) {
        done = goal.length;
        // A clean chunk: speed up again.
        size = Math.min(1000, size * 2);
        slow = Math.max(0, slow - 1);
        retries = 0;
        continue;
      }
      if (mid === undefined)
        throw new PbError('E_STATE', 'the field changed in a way typing does not explain', {
          fix: 'check what else changed it; take a new snapshot',
        });
      let k = 0;
      while (k < mid.length && k < goal.length && mid[k] === goal[k]) k++;
      if (++retries > 6)
        throw new PbError(
          'E_STATE',
          `typed text did not arrive: ${k} of ${want.length} characters are right (the field has ${JSON.stringify(mid.length > 80 ? `${mid.slice(0, 80)}...` : mid)})`,
          { fix: 'the app may be busy or change what is typed; try again or type less at a time' },
        );
      if (mid.length > k) await b.type('\b'.repeat(mid.length - k), { slow: 1 });
      done = k;
      size = Math.max(8, Math.floor(size / 4));
      slow = Math.min(3, slow + 1);
    }
  }

  async act(ref: string, a: Action): Promise<void> {
    const b = this.backend;
    if (a.name === 'press' && ref === 'page') return b.keys(a.key ?? 'Enter');
    if (a.name === 'type' && a.text === undefined)
      throw new PbError('E_INPUT', 'type needs the text to type', { fix: 'add --text "..."' });
    const [x, y] = await this.#point(ref);
    // Clicking an element that already has the keyboard focus would move the caret or drop
    // a selection (Ctrl+A then Delete), so keys go straight to it.
    const focused =
      (a.name === 'type' || a.name === 'press') &&
      (b.hasFocus ? await b.hasFocus(this.#rid(ref)).catch(() => false) : this.#node(ref)?.focused === true);
    switch (a.name) {
      case 'click':
        return b.click(x, y);
      case 'dblclick':
        return b.click(x, y, { count: 2 });
      case 'rightclick':
        return b.click(x, y, { button: 'right' });
      case 'hover':
        return b.move(x, y);
      case 'focus':
        return b.focus(this.#rid(ref));
      case 'type':
        if (!focused) await b.click(x, y);
        return this.#typeChecked(this.#rid(ref), a.text ?? '');
      case 'clear':
        await b.click(x, y);
        await b.keys('Control+A');
        return b.keys('Backspace');
      case 'fill':
        return b.setValue(this.#rid(ref), a.text ?? '');
      case 'press':
        if (!focused) await b.click(x, y);
        return b.keys(a.key ?? 'Enter');
      case 'check':
      case 'uncheck': {
        const on = this.#node(ref)?.toggle === 'On';
        if (on !== (a.name === 'check')) await b.click(x, y);
        return;
      }
      case 'select': {
        // Open the list the way a person would, then click the option by name.
        await b.click(x, y);
        const snap = uiaToMarkup(await b.tree(this.root));
        const want = (a.values ?? [a.text ?? ''])[0];
        const ref2 = [
          ...snap.html.matchAll(/data-pb-id="(n\d+)"[^>]*role="option"[^>]*aria-label="([^"]*)"/g),
        ].find((m) => m[2] === want)?.[1];
        if (!ref2) throw new PbError('E_NOT_FOUND', `no option "${want}"`);
        const r = snap.rects.get(ref2)!;
        return b.click(Math.round(r[0] + r[2] / 2), Math.round(r[1] + r[3] / 2));
      }
      case 'scroll':
        return b.wheel(x, y, a.dx ?? 0, a.dy ?? 300);
      case 'upload':
        throw new PbError(
          'E_UNSUPPORTED',
          'upload is a browser action; type the path into the file dialog instead',
        );
      default:
        throw new PbError('E_INPUT', `unknown action "${(a as Action).name}"`);
    }
  }

  async reveal(steps: RevealAction[]): Promise<void> {
    const b = this.backend;
    for (const s of steps) {
      if (s.action === 'scroll') {
        const [x, y] = s.target === 'page' ? this.#center('n0') : this.#center(s.target);
        await b.wheel(x, y, s.dx ?? 0, s.dy ?? 0);
      } else if (s.action === 'expand' || s.action === 'open') {
        const [x, y] = this.#center(s.target);
        await b.click(x, y);
      } else if (s.action === 'resize') {
        await b.resize(this.root, s.width ?? 1280, s.height ?? 720);
      } else if (s.action === 'dismiss') {
        await b.keys('Escape');
      }
    }
  }

  async wait(c: WaitCondition, timeoutMs = this.timeout): Promise<void> {
    if ('ms' in c) {
      await new Promise((r) => setTimeout(r, c.ms));
      return;
    }
    if ('load' in c) {
      await new Promise((r) => setTimeout(r, 200));
      return;
    }
    const end = Date.now() + timeoutMs;
    for (;;) {
      const html = (await this.snapshot()).html;
      const found = html.includes(c.text);
      if (found !== !!c.gone) return;
      if (Date.now() > end)
        throw new PbError('E_TIMEOUT', `text "${c.text}" did not ${c.gone ? 'disappear' : 'appear'}`);
      await new Promise((r) => setTimeout(r, 250));
    }
  }

  async screenshot(): Promise<Buffer> {
    const r = this.#tree?.rect ?? (await this.backend.tree(this.root)).rect;
    if (!r) throw new PbError('E_STATE', 'the window has no position');
    return this.backend.screenshot(r);
  }

  close(): Promise<void> {
    return this.backend.close(this.root);
  }
}
