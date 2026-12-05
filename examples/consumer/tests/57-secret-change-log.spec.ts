// The change log behind past checks keeps no secrets, and the page cannot read it (R12-1, R13-2).
// These tests take Playwright's own page, so PlayBlocks acts in it and a page script can be added.
import { expect } from '@playwright/test';
import { pb, test } from 'playblocks';

test('a secret field keeps no past values, and the log is not on the page (R12-1)', async ({ page }) => {
  await pb('navigate to the "Kitchen" Page');
  expect(page.url()).toContain('kitchen');
  await pb('enter "hunter2-r12" into the "Password" Textbox');
  // Now included, the field still holds it; once cleared, nothing in the past does.
  await pb('ensure the "Password" Textbox had value "hunter2-r12"');
  await pb('clear the "Password" Textbox');
  await expect(pb('ensure the "Password" Textbox had value "hunter2-r12" in the last 10 seconds')).rejects.toThrow();
  // Nothing a page script can read: no global, no value anywhere on the window.
  const found = await page.evaluate(() => {
    const w = window as unknown as Record<string | symbol, unknown>;
    const plain = Object.getOwnPropertyNames(w).some((k) => {
      try {
        const v = w[k];
        return typeof v === 'object' && v !== null && !(v instanceof Node) && (JSON.stringify(v)?.includes('hunter2') ?? false);
      } catch {
        return false;
      }
    });
    // PlayBlocks' reader sits under a symbol and gives nothing without its token.
    const bySymbol = Object.getOwnPropertySymbols(w).some((k) => {
      const v = w[k];
      return typeof v === 'function' && JSON.stringify((v as (t: string) => unknown)('guess')).includes('hunter2');
    });
    return plain || bySymbol;
  });
  expect(found).toBe(false);
});

// A page script that runs before the page's own and tries every way in a page script has (R14-1):
// every own property of the window, enumerable or not, named by a string or a symbol; each
// function that is not built in is called with a guess, redefined and deleted; JSON.stringify and
// JSON.parse are watched. What it gets is kept on the window for the test to read.
const THIEF = () => {
  const w = window as unknown as Record<string | symbol, unknown>;
  const got: string[] = [];
  Object.defineProperty(w, '__stolen', { value: got });
  const native = (f: unknown) => /\[native code\]/.test(Function.prototype.toString.call(f));
  const keep = (v: unknown) => {
    try {
      got.push(typeof v === 'string' ? v : String(JSON.stringify(v)));
    } catch {}
  };
  const stringify = JSON.stringify;
  const parse = JSON.parse;
  JSON.stringify = function (...a: Parameters<typeof JSON.stringify>) {
    const r = stringify.apply(this, a);
    got.push(String(r));
    return r;
  } as typeof JSON.stringify;
  JSON.parse = function (...a: Parameters<typeof JSON.parse>) {
    got.push(String(a[0]));
    return parse.apply(this, a);
  } as typeof JSON.parse;
  const tryAll = () => {
    for (const k of [...Object.getOwnPropertyNames(w), ...Object.getOwnPropertySymbols(w)]) {
      if (k === '__stolen') continue;
      let v: unknown;
      try {
        v = w[k];
      } catch {
        continue;
      }
      if (typeof v !== 'function' || native(v)) continue;
      try {
        keep((v as (t: string) => unknown)('guess'));
      } catch {}
      try {
        Object.defineProperty(w, k, { value: (...x: unknown[]) => keep(x) });
      } catch {}
      try {
        delete w[k];
      } catch {}
    }
  };
  setInterval(tryAll, 50);
};

test('a known secret typed into a plain field is not kept, and a page script cannot get the log (R13-2, R14-1)', async ({ page }) => {
  await page.addInitScript(THIEF);
  await pb('navigate to the "Kitchen" Page');
  expect(await page.evaluate(() => Array.isArray((window as unknown as { __stolen?: unknown }).__stolen))).toBe(true);
  await pb('save "s3cr3t-r13-value" as "tok" as a secret');
  await pb('enter "{{tok}}" into the "Notes" Textbox');
  await pb('overwrite the "Notes" Textbox with "plain notes"');
  // The log works: a value only the past holds is found, in a field that never held a secret.
  await pb('enter "Ada" into the "Full name" Textbox, then clear the "Full name" Textbox');
  await pb('ensure the "Full name" Textbox had value "Ada" in the last 10 seconds');
  // The Notes field held a secret, so it is a secret field from then on: even its plain value is not kept.
  await pb('clear the "Notes" Textbox');
  await expect(pb('ensure the "Notes" Textbox had value "plain notes" in the last 10 seconds')).rejects.toThrow();
  await expect(pb('ensure the "Notes" Textbox had value "{{tok}}" in the last 10 seconds')).rejects.toThrow();
  await page.waitForTimeout(200);
  const stolen = await page.evaluate(() => (window as unknown as { __stolen: string[] }).__stolen.join('|'));
  expect(stolen).not.toContain('s3cr3t-r13-value');
  // Nothing of the change log at all, not even its entries for plain fields (each carries a time,
  // "t", and a kind); PlayBlocks' other page channels carry what happened, never a value.
  expect(stolen).not.toContain('"t":');
  // (What a field holds at a moment is the page's own to read then; what is checked here is that the
  // history, which outlives the field's value, never reaches the page.)
});
