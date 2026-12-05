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

test('a known secret typed into a plain field is not kept, and a page script cannot get the log (R13-2)', async ({ page }) => {
  // A page script that runs before anything else on the page and tries every way in it can see.
  await page.addInitScript(() => {
    const w = window as unknown as Record<string, unknown>;
    const got: string[] = [];
    w.__stolen = got;
    const real = Symbol.for;
    Symbol.for = (k: string) => {
      const s = real(k);
      return s;
    };
    const tryAll = () => {
      for (const k of Object.getOwnPropertyNames(window)) {
        if (!k.startsWith('__pb')) continue;
        const f = (window as unknown as Record<string, unknown>)[k];
        if (typeof f === 'function')
          try {
            got.push(String((f as (t: string) => unknown)('guess')));
          } catch {}
        try {
          Object.defineProperty(window, k, { value: (t: string) => got.push(t) });
        } catch {}
      }
    };
    setInterval(tryAll, 50);
  });
  await pb('navigate to the "Kitchen" Page');
  expect(await page.evaluate(() => typeof (window as unknown as { __stolen?: unknown }).__stolen)).toBe('object');
  await pb('save "s3cr3t-r13-value" as "tok" as a secret');
  await pb('enter "{{tok}}" into the "Notes" Textbox');
  await pb('overwrite the "Notes" Textbox with "plain notes"');
  await pb('ensure the "Notes" Textbox had value "plain notes" in the last 10 seconds');
  await expect(pb('ensure the "Notes" Textbox had value "{{tok}}" in the last 10 seconds')).rejects.toThrow();
  const stolen = await page.evaluate(() => (window as unknown as { __stolen: string[] }).__stolen.join('|'));
  expect(stolen).not.toContain('s3cr3t-r13-value');
  // Nothing of the change log either (its entries carry a time, "t"); PlayBlocks' other page
  // channels carry what happened, never a value.
  expect(stolen).not.toContain('"t":');
});
