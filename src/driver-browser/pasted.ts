// A paste as a person gives it. DevTools can put a text into what has the focus, and tells the page of
// typed text alone: a page that takes a pasted code apart over its boxes, that wants no paste in a field or
// writes one its own way listens for the paste itself. A real one takes the text from the computer's
// clipboard, which is the person's and is shared by every test that runs there. So the page is told of
// the paste, and of the input it is about to be, by the events a real one gives, with the text in them, from an
// isolated world, and the text goes in there as Chrome puts a pasted one in, but only where the page leaves
// that to the browser.
import type { Page } from '@playwright/test';
import { PbError } from '../registry/index.ts';
import { type Focused, focused } from './held.ts';

/**
 * What became of a paste: the browser put the text in; the page did something with it itself, which another text
 * in one of its fields tells (`filled`) or anything else there (`taken`); or it did nothing.
 */
type Became = 'in' | 'filled' | 'taken' | 'out';

/** What stands in a text that the browser writes a way of its own: a line's end, a tab, two spaces. */
const WRITTEN = /[\t\r\n]| {2}/;

/**
 * Paste into the element that has the focus, by the page's security `rules` (one of them broken is told to the
 * page). It runs in an isolated world (serialized: nothing outside it is used).
 */
async function paste(this: Element, text: string, rules: string): Promise<Became> {
  /** The longest a page that takes the paste itself is waited for to do something with it (ms). */
  const DOES_IN = 1000;
  // All that a script could write the text to: round the field, a closed shadow root of its own too, and under it.
  const roots: (Document | ShadowRoot)[] = [];
  const add = (root: Document | ShadowRoot): void => {
    if (roots.includes(root)) return;
    roots.push(root);
    for (const el of root.querySelectorAll('*')) if (el.shadowRoot) add(el.shadowRoot);
  };
  for (let root = this.getRootNode(); ; root = (root as ShadowRoot).host.getRootNode()) {
    add(root as Document | ShadowRoot);
    if (!(root instanceof ShadowRoot)) break;
  }
  try {
    for (let w: Window = window; w !== w.parent; w = w.parent) add(w.parent.document);
  } catch {
    // A page of another site round this one.
  }
  const fields = () =>
    roots.flatMap((root) =>
      Array.from(root.querySelectorAll('input, textarea, select'), (f) => (f as HTMLInputElement).value),
    );
  const rest = () =>
    roots.flatMap((root) => [
      root.activeElement,
      ('documentElement' in root ? root.documentElement : root)?.innerHTML,
    ]);
  const had = { fields: fields(), rest: rest() };
  const same = (a: unknown[], b: unknown[]) => a.length === b.length && a.every((v, i) => v === b[i]);
  const clipboardData = new DataTransfer();
  clipboardData.setData('text/plain', text);
  const told = { bubbles: true, cancelable: true, composed: true };
  const field = this instanceof HTMLInputElement || this instanceof HTMLTextAreaElement;
  const plain =
    field || getComputedStyle(this).getPropertyValue('-webkit-user-modify') === 'read-write-plaintext-only';
  const writable = field ? !this.readOnly && !this.disabled : (this as HTMLElement).isContentEditable;
  const stopped = (e: Event) => !this.dispatchEvent(e);
  if (
    stopped(new ClipboardEvent('paste', { clipboardData, ...told })) ||
    (writable &&
      stopped(
        new InputEvent('beforeinput', {
          inputType: 'insertFromPaste',
          data: plain ? text : null,
          dataTransfer: plain ? null : clipboardData,
          ...told,
        }),
      ))
  ) {
    for (const end = performance.now() + DOES_IN; ; await new Promise((ok) => setTimeout(ok, 40))) {
      if (!same(fields(), had.fields)) return 'filled';
      if (!same(rest(), had.rest)) return 'taken';
      if (performance.now() > end) return 'out';
    }
  }

  const put = (how: 'insertText' | 'insertHTML', what: string) => document.execCommand(how, false, what);
  const root = this.getRootNode() as Document & { getSelection?(): Selection | null };
  const caret = (root.getSelection?.() ?? document.getSelection())?.anchorNode;
  const at = caret instanceof Element ? caret : (caret?.parentElement ?? this);
  const lines = text.split(/\r\n?|\n/);
  const written = (of: Element[]) =>
    put('insertHTML', of.map((el) => (of.length > 1 ? el.outerHTML : el.innerHTML)).join(''));
  const kept = plain || /^(pre|break-spaces)/.test(getComputedStyle(at).whiteSpace);
  // A page may take no markup from a script (Trusted Types), or no style in it.
  if (rules.includes('require-trusted-types-for') || !(lines.length > 1 || (!plain && /\t| {2}/.test(text))))
    put('insertText', text);
  else if (kept) {
    // A line's end is a letter of the text there; the last one shows only with something after it.
    const all = document.createElement('p');
    all.append(lines.join('\n'), ...(lines.at(-1) ? [] : [document.createElement('br')]));
    written([all]);
  } else {
    // Each line is a block of its own there, like the one the caret is in, in the letters it is in (bold).
    const styles = !/\b(?:style|default)-src/.test(rules);
    const inline: Element[] = [];
    let block: Element | null = at;
    for (; block && block !== this; block = block.parentElement)
      if (/^(inline|contents)/.test(getComputedStyle(block).display)) inline.unshift(block);
      else break;
    written(
      lines.map((line) => {
        const own = block && block !== this ? block.cloneNode(false) : document.createElement('div');
        let into = own;
        for (const el of inline) into = into.appendChild(el.cloneNode(false));
        for (const part of line.split(/(\t+)/)) {
          if (styles && part.startsWith('\t')) {
            const tab = into.appendChild(document.createElement('span'));
            tab.setAttribute('style', 'white-space:pre');
            tab.textContent = part;
          } else
            into.appendChild(
              new Text(
                part
                  .replace(/ {2}/g, '\u00a0 ')
                  .replace(/(?<=\u00a0 ) /g, '\u00a0')
                  .replace(/^ | $/g, '\u00a0'),
              ),
            );
        }
        if (!line) into.appendChild(document.createElement('br'));
        return own as Element;
      }),
    );
  }
  return 'in';
}

/** The security rules of the page round an element, asked from outside: the page would hear of a try. */
async function rulesOf({ cdp, frame }: Focused): Promise<string> {
  const { status } = await cdp.send('Network.getSecurityIsolationStatus', { frameId: frame });
  return (status.csp ?? []).map((c) => c.effectiveDirectives).join('; ');
}

/**
 * Paste a text into what has the focus. False where nothing of the page has it, and in a browser without
 * DevTools: nothing was given. A page that keeps the text out is an error: nothing of it is anywhere. `filled`
 * hears that the page wrote it into its fields itself.
 */
export async function pasteText(page: Page, text: string, filled?: () => void): Promise<boolean> {
  const at = await focused(page);
  if (!at) return false;
  // Where they cannot be told, no markup is given.
  const rules = WRITTEN.test(text) ? await rulesOf(at).catch(() => 'require-trusted-types-for') : '';
  const { said } = await at.ask(paste, text, rules);
  if (said === 'out' && text)
    throw new PbError('E_STATE', 'the page keeps a paste out there: nothing of the text went in', {
      possibleCause:
        'this may be because a script of the page wants no paste in that field (`enter` types the text), or its mask takes no such text',
    });
  if (said === 'filled') filled?.();
  return true;
}
