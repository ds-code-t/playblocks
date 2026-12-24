// A paste as a person gives it. DevTools can put a text into what has the focus, and tells the page of
// typed text alone: a page that takes a pasted code apart over its boxes, that wants no paste in a field or
// writes one its own way listens for the paste itself. A real one takes the text from the computer's
// clipboard, which is the person's and is shared by every test that runs there. So the page is told of
// the paste, of the input it is about to be and of the one it was, by the events a real one gives, with the text
// in them, from an isolated world, and the text goes in there as Chrome puts a pasted one in, but only where the
// page leaves that to the browser.
import type { Frame, Page, Request } from '@playwright/test';
import { PbError } from '../registry/index.ts';
import { type Focused, focused } from './held.ts';

/**
 * What became of a paste: the browser put the text in; the page did something with it itself, which another text
 * in one of its fields tells (`filled`) or anything else there (`taken`); the page took it and nothing there says
 * what it did (`kept`); or nothing that has the focus takes a text (`nowhere`).
 */
type Became = 'in' | 'filled' | 'taken' | 'kept' | 'nowhere';

/** What stands in a text that the browser writes a way of its own: a line's end, a tab, two spaces. */
const WRITTEN = /[\t\r\n]| {2}/;

/**
 * Paste into the element that has the focus, by the page's security `rules` (one of them broken is told to the
 * page). It runs in an isolated world (serialized: nothing outside it is used).
 */
async function paste(this: Element, text: string, rules: string): Promise<{ became: Became; page: string }> {
  /** The longest a page that takes the paste itself is waited for to do something with it (ms). */
  const DOES_IN = 1000;
  /** From how many lines on a text area is written at once where the browser would write it line by line. */
  const LONG = 500;
  // All that a script could write the text to: round the field, a closed shadow root of its own too, and under
  // it, in the page's own frames as well.
  const roots: (Document | ShadowRoot)[] = [];
  const add = (root: Document | ShadowRoot): void => {
    if (roots.includes(root)) return;
    roots.push(root);
    for (const el of root.querySelectorAll('*')) if (el.shadowRoot) add(el.shadowRoot);
    for (const el of root.querySelectorAll('iframe, frame, object')) {
      const inner = (el as HTMLIFrameElement).contentDocument;
      if (inner) add(inner);
    }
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
      ...('documentElement' in root ? [root.URL, root.documentElement?.innerHTML] : [root.innerHTML]),
      ...root.querySelectorAll(':checked'),
    ]);
  const had = { fields: fields(), rest: rest() };
  const same = (a: unknown[], b: unknown[]) => a.length === b.length && a.every((v, i) => v === b[i]);
  const page = document.URL;
  /** The page has its time to do something with the paste; `none` where it did not. */
  const doneBy = async (none: Became) => {
    for (const end = performance.now() + DOES_IN; ; await new Promise((ok) => setTimeout(ok, 40))) {
      if (!same(fields(), had.fields)) return { became: 'filled' as const, page };
      if (!same(rest(), had.rest)) return { became: 'taken' as const, page };
      if (performance.now() > end) return { became: none, page };
    }
  };

  // A field hears of its paste itself. In a text that is edited the element round the caret does, a cell or a
  // paragraph, and what is round it from there.
  const field = this instanceof HTMLInputElement || this instanceof HTMLTextAreaElement ? this : undefined;
  const around = this.getRootNode() as Document & { getSelection?(): Selection | null };
  const selection = around.getSelection?.() ?? document.getSelection();
  let caret: Node | null = null;
  if (!field && selection?.rangeCount) {
    const { startContainer, startOffset } = selection.getRangeAt(0);
    caret = startContainer.childNodes[startOffset] ?? startContainer;
    while (caret.firstChild) caret = caret.firstChild;
    if (!(caret instanceof Element) || caret !== startContainer) caret = caret.parentElement;
  }
  const at = caret instanceof Element && this.contains(caret) ? caret : this;
  const edited = getComputedStyle(at).getPropertyValue('-webkit-user-modify');
  const plain = !!field || edited === 'read-write-plaintext-only';
  const takes = field
    ? !field.readOnly && /^(text|search|tel|url|email|password|number|textarea)$/.test(field.type)
    : edited.startsWith('read-write');
  const clipboardData = new DataTransfer();
  clipboardData.setData('text/plain', text);
  const told = { bubbles: true, cancelable: true, composed: true };
  const how = { inputType: 'insertFromPaste', dataTransfer: plain ? null : clipboardData, ...told };
  const stopped = (e: Event) => !at.dispatchEvent(e);
  /**
   * The browser's older word of a text to come, which React goes by. One made by a script leaves no shadow root, so
   * what is round each is told anew.
   */
  const textStopped = () => {
    let any = false;
    for (let el: Element | undefined = at; el; ) {
      const e = document.createEvent('TextEvent') as TextEvent;
      e.initTextEvent('textInput', true, true, window, plain ? text : '');
      if (!el.dispatchEvent(e)) any = true;
      const root: Node = el.getRootNode();
      el = root instanceof ShadowRoot ? root.host : undefined;
    }
    return any;
  };
  if (
    stopped(new ClipboardEvent('paste', { clipboardData, ...told })) ||
    (takes &&
      (stopped(new InputEvent('beforeinput', { ...how, data: plain ? text : null })) || textStopped()))
  )
    return doneBy('kept');
  if (!takes) return doneBy('nowhere');

  const lines = text.split(/\r\n?|\n/);
  /** Put the text in where the caret is, by the browser's own editing. */
  const putIn = (): void => {
    const strict = rules.includes('require-trusted-types-for');
    const listed = /(?<!-)trusted-types(?!-)/.test(rules);
    // A page that takes no markup from a script (Trusted Types) takes it by a policy, one of this world's own,
    // which it hears nothing of; but not where it lists its policies.
    const { trustedTypes } = window as unknown as {
      trustedTypes?: {
        createPolicy(name: string, of: object): { createHTML(html: string): string };
      };
    };
    const policy =
      strict && !listed
        ? trustedTypes?.createPolicy('playblocks', { createHTML: (html: string) => html })
        : undefined;
    const put = (as: 'insertText' | 'insertHTML', what: string) => document.execCommand(as, false, what);
    const written = (of: Element[]) => {
      const html = of.map((el) => (of.length > 1 ? el.outerHTML : el.innerHTML)).join('');
      put('insertHTML', policy ? policy.createHTML(html) : html);
    };
    if (!(lines.length > 1 || (!plain && /\t| {2}/.test(text)))) return void put('insertText', text);
    if (strict && !policy) {
      // Line by line takes a time that grows with the square of them. The last of it is put in as the rest would
      // be, so that the page hears of a change as the field is left.
      const all = lines.join('\n');
      if (!(field instanceof HTMLTextAreaElement) || lines.length < LONG || field.maxLength >= 0)
        return void put('insertText', text);
      const last = all.length - (lines.at(-1)!.length || 1);
      field.setRangeText(all.slice(0, last), field.selectionStart, field.selectionEnd, 'end');
      return void put('insertText', all.slice(last));
    }
    /** The end of a text that ends with a line's end, as the browser marks it: what stands there goes on in a line of its own. */
    const ends = () => {
      const br = document.createElement('br');
      br.className = 'Apple-interchange-newline';
      return br;
    };
    if (plain || /^(pre|break-spaces)/.test(getComputedStyle(at).whiteSpace)) {
      // A line's end is a letter of the text there.
      const all = document.createElement('p');
      all.append(lines.join('\n'), ...(lines.at(-1) ? [] : [ends()]));
      written([all]);
      return;
    }
    // Each line is a block of its own there, like the one the caret is in, in the letters it is in (bold). A cell
    // of a table is none outside its table.
    const styles = !/\b(?:style|default)-src/.test(rules);
    const inline: Element[] = [];
    let block: Element | null = at;
    for (; block && block !== this; block = block.parentElement)
      if (/^(inline|contents)/.test(getComputedStyle(block).display)) inline.unshift(block);
      else break;
    const like = block && block !== this && !/^(td|th|caption)$/.test(block.localName) ? block : undefined;
    written(
      lines.map((line, i) => {
        if (i && i === lines.length - 1 && !line) return ends();
        const own = like ? (like.cloneNode(false) as Element) : document.createElement('div');
        let into = own;
        for (const el of inline) into = into.appendChild(el.cloneNode(false) as Element);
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
        return own;
      }),
    );
  };

  // The browser tells of what a script puts in as of typed text, for each line where it goes in line by line. The
  // page hears of one input, which was a paste.
  let typed: string | null = null;
  const hold = (e: Event) => {
    if (!e.isTrusted) return;
    e.stopImmediatePropagation();
    typed = (e as InputEvent).data;
  };
  const from = field?.selectionStart;
  const before = field?.value;
  addEventListener('input', hold, true);
  try {
    putIn();
  } finally {
    removeEventListener('input', hold, true);
  }
  let data: string | undefined | null;
  if (!field) data = plain ? lines.join('\n') : null;
  else if (typeof from === 'number') data = field.value.slice(from, field.selectionStart!);
  // A number's field and an address' say nothing of their caret.
  else if (field.value !== before) data = typed ?? lines.join(' ');
  this.dispatchEvent(new InputEvent('input', { ...how, cancelable: false, data: data || null }));
  return { became: 'in', page };
}

/** The security rules of the page round an element, asked from outside: the page would hear of a try. */
async function rulesOf({ cdp, frame }: Focused): Promise<string> {
  const { status } = await cdp.send('Network.getSecurityIsolationStatus', { frameId: frame });
  return (status.csp ?? []).map((c) => c.effectiveDirectives).join('; ');
}

/**
 * Hear what a page sends out from now on: `took` says whether it went on with a text there. That is another page in
 * the place of the whole one or of its frame at an address, a new tab, or a request that says the text: any other
 * may be the page's own.
 */
function hearOut(page: Page, text: string): { took(address: string): boolean; done(): void } {
  const context = page.context();
  const asked: { url: string; body: string; goes: boolean; within?: string }[] = [];
  let tab = false;
  const request = (r: Request) => {
    let frame: Frame | undefined;
    try {
      frame = r.frame();
    } catch {
      // A tab that is being opened has none yet.
    }
    const goes = r.isNavigationRequest();
    if (frame ? frame.page() !== page : !goes) return;
    const within = frame && frame !== page.mainFrame() ? frame.url() : undefined;
    asked.push({ url: r.url(), body: r.postData() ?? '', goes, within });
  };
  const popup = () => {
    tab = true;
  };
  context.on('request', request);
  page.on('popup', popup);
  /** A text as it is sent, without the ways an address and JSON write some of its signs. */
  const plainly = (sent: string) => {
    const signs = sent
      .replaceAll('+', ' ')
      .replace(/\\(?:u([\da-f]{4})|.)/gi, (_, code) =>
        code ? String.fromCharCode(Number.parseInt(code, 16)) : ' ',
      );
    try {
      return decodeURIComponent(signs);
    } catch {
      return signs;
    }
  };
  return {
    took(address) {
      if (tab) return true;
      // Its first words do, one after another, and none a part of a longer one.
      const words = text.match(/[\p{L}\p{N}]+/gu)?.slice(0, 20);
      const says =
        words && new RegExp(`(?<![\\p{L}\\p{N}])${words.join('[^\\p{L}\\p{N}]*')}(?![\\p{L}\\p{N}])`, 'iu');
      return asked.some(
        ({ url, body, goes, within }) =>
          (goes && (within === undefined || within === address)) ||
          (says ? says.test(plainly(url)) || says.test(plainly(body)) : body.includes(text)),
      );
    },
    done() {
      context.off('request', request);
      page.off('popup', popup);
    },
  };
}

/**
 * Paste a text into what has the focus. False where nothing of the page has it, and in a browser without
 * DevTools: nothing was given. A text that went nowhere is an error, and so is one that the page took itself where
 * nothing says what it did with it. `filled` hears that the page wrote it into its fields itself.
 */
export async function pasteText(page: Page, text: string, filled?: () => void): Promise<boolean> {
  const at = await focused(page);
  if (!at) return false;
  // Where they cannot be told, no markup is given.
  const rules = WRITTEN.test(text)
    ? await rulesOf(at).catch(() => 'require-trusted-types-for; trusted-types')
    : '';
  const out = hearOut(page, text);
  const { said } = await at.ask(paste, text, rules).finally(out.done);
  if (said?.became === 'filled') filled?.();
  const lost = said?.became === 'kept' || said?.became === 'nowhere';
  if (!text || !lost || out.took(said.page)) return true;
  if (said.became === 'nowhere')
    throw new PbError('E_STATE', 'nothing takes a text where the focus is: nothing of the text went in', {
      possibleCause:
        'the field may be read only, or the focus may be on something that is no field (`paste … into …` names one)',
    });
  throw new PbError('E_STATE', 'the page took the paste itself, and nothing on it changed in a second', {
    possibleCause:
      'this may be because a script of the page wants no paste in that field (`enter` types the text), its mask takes no such text, or it did something with it that does not show, or shows later',
  });
}
