// The application's own version (Dan, voice, 2026-12-04 14:00, agreed): an app's definition says
// where its version lives, and when a test opens or logs into that app PlayBlocks reads it once and
// records it as run metadata. Tests never use it; the dashboard and agents do (when did this error
// start?). No guessing from the HTML.
//
//   version: { meta: "app-version" }            a <meta name="app-version" content="...">
//   version: { text: "#build", pattern: "v(\S+)" } text of the first element matching a CSS selector
//   version: { url: "/api/version", path: "version" }  a JSON (or text) endpoint, relative to the app
//   version: "2.4.1"                             written down as it is
import type { Page } from '@playwright/test';
import { recordEvent } from '../records/index.ts';

type VersionSpec = string | { meta?: string; text?: string; pattern?: string; url?: string; path?: string };

const seen = new WeakMap<object, Set<string>>();

/** Read an app's version where its definition says, once per test; record it. Never fails the step. */
export async function noteAppVersion(
  app: string,
  def: Record<string, unknown> | undefined,
  page: Page | undefined,
  test: object | undefined,
): Promise<string | undefined> {
  const spec = def?.version as VersionSpec | undefined;
  if (!spec) return undefined;
  const key = test ?? noteAppVersion;
  const done = seen.get(key) ?? new Set<string>();
  seen.set(key, done);
  if (done.has(app.toLowerCase())) return undefined;
  done.add(app.toLowerCase());
  let v: string | undefined;
  try {
    if (typeof spec === 'string') v = spec;
    else if (spec.meta && page)
      v =
        (await page
          .locator(
            `meta[name="${spec.meta.replace(/"/g, '\\"')}"], meta[property="${spec.meta.replace(/"/g, '\\"')}"]`,
          )
          .first()
          .getAttribute('content', { timeout: 2000 })) ?? undefined;
    else if (spec.text && page)
      v = (await page.locator(spec.text).first().textContent({ timeout: 2000 }))?.trim() ?? undefined;
    else if (spec.url) {
      const base = typeof def?.url === 'string' ? def.url : page?.url();
      const url = new URL(spec.url, base).toString();
      const res = page ? await page.request.get(url) : await fetch(url);
      const body = await res.text();
      if (spec.path) {
        let o: unknown = JSON.parse(body);
        for (const p of spec.path.split('.')) o = (o as Record<string, unknown>)?.[p];
        v = o === undefined || o === null ? undefined : String(o);
      } else v = body.trim();
    }
    if (v && typeof spec === 'object' && spec.pattern) v = new RegExp(spec.pattern).exec(v)?.[1] ?? v;
  } catch {
    v = undefined;
  }
  if (!v) return undefined;
  recordEvent({ type: 'appVersion', app, version: v.slice(0, 200), at: Date.now() });
  return v;
}
