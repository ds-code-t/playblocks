// The error and warning signs of eight icon sets, as Chrome draws them in the sets' own colours, are
// found at the sizes a page has them, and nothing else that is red or yellow is taken for one.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type Browser, chromium } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { ICON_REFS } from '../snapshot/index.ts';
import { decodePicture } from './shots.ts';
import { SIGN_NAMES, signsIn } from './signs.ts';

const CELL = 48;
/** Filled signs, as sets draw them beside their outlines: a cross and an exclamation mark left out of a red ground. */
const FILLED = {
  cross:
    '<svg viewBox="0 0 16 16"><path d="M16 8A8 8 0 1 1 0 8a8 8 0 0 1 16 0M5.4 4.6a.5.5 0 1 0-.8.8L7.3 8l-2.7 2.6a.5.5 0 0 0 .8.8L8 8.7l2.6 2.7a.5.5 0 0 0 .8-.8L8.7 8l2.7-2.6a.5.5 0 0 0-.8-.8L8 7.3z"/></svg>',
  octagon:
    '<svg viewBox="0 0 24 24"><path d="M15.7 3H8.3L3 8.3v7.4L8.3 21h7.4l5.3-5.3V8.3zM12 17.3a1.3 1.3 0 1 1 0-2.6 1.3 1.3 0 0 1 0 2.6m1-4.3h-2V7h2z"/></svg>',
};

/** Each drawing in a cell of its own, `size` pixels large, and the cells in which a sign is found. */
async function found(
  browser: Browser,
  name: string,
  cells: { html: string; size: number; colour: string; ground?: string }[],
  dots = 1,
): Promise<number[]> {
  const page = await browser.newPage({
    viewport: { width: 20 * CELL, height: Math.ceil(cells.length / 20) * CELL },
    deviceScaleFactor: dots,
  });
  await page.setContent(
    `<style>body{margin:0}div{position:absolute;width:${CELL}px;height:${CELL}px;box-sizing:border-box;padding:8.3px 8px}svg{display:block;fill:currentColor}svg[fill=none]{fill:none}</style>${cells
      .map(
        ({ html, size, colour, ground }, i) =>
          `<div style="left:${(i % 20) * CELL}px;top:${Math.floor(i / 20) * CELL}px;color:${colour};background:${ground ?? '#fff'};font:bold ${size}px/1 Arial">${html
            .replace('<svg ', `<svg width="${size}" height="${size}" `)
            .replaceAll('#000', 'currentColor')}</div>`,
      )
      .join('')}`,
  );
  const picture = decodePicture(await page.screenshot());
  await page.close();
  const at = CELL * dots;
  return [
    ...new Set(
      signsIn(picture, name).map(({ box }) => Math.floor(box[1] / at) * 20 + Math.floor(box[0] / at)),
    ),
  ].sort((a, b) => a - b);
}

test("the icon sets' error and warning signs are found at any size, and nothing else is", async (t) => {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  t.after(() => browser.close());
  const red = ['#d32f2f', '#dc3545', '#ff4d4f', '#da1e28'];
  const yellow = ['#ed6c02', '#ffc107', '#faad14', '#f1c21b'];
  const grounds = ['#fff', '#fdeded', '#121212'];
  const drawn = (kind: string) => ICON_REFS[kind]!.map(([lib, html]) => ({ lib, html }));
  const all = (icons: { html: string }[], colours: string[], sizes: number[]) =>
    icons.flatMap(({ html }, k) =>
      sizes.map((size, i) => ({
        html,
        size,
        colour: colours[(k + i) % colours.length]!,
        ground: grounds[(k + i) % grounds.length]!,
      })),
    );
  const filled = Object.values(FILLED).map((html) => ({ html }));
  const errors = [...drawn('error'), ...drawn('warning'), ...filled];
  const sizes = [18, 24, 32];
  for (const [name, cells] of [
    ['error-icon', all(errors, red, sizes)],
    ['warning-icon', all(drawn('warning'), yellow, sizes)],
  ] as const)
    for (const dots of [1, 2])
      assert.deepEqual(
        await found(browser, name, cells, dots),
        cells.map((_, i) => i),
        `${name}, ${dots} dots a pixel`,
      );
  // A count in a red circle, letters, other icons, a sign of another colour or of none.
  const badge = (words: string, size: number) =>
    `<span style="display:block;width:${size}px;height:${size}px;border-radius:50%;background:currentColor"><b style="display:block;color:#fff;text-align:center;font:bold ${Math.round(size * 0.62)}px/${size}px Arial">${words}</b></span>`;
  const others = [
    'info',
    'help',
    'success',
    'delete',
    'close',
    'bell',
    'user',
    'calendar',
    'heart',
    'stop',
    'settings',
  ];
  for (const [name, colours, wrong] of [
    ['error-icon', red, '#ffc107'],
    ['warning-icon', yellow, '#d32f2f'],
  ] as const) {
    const cells = [
      ...all(others.flatMap(drawn), [...colours], [16, 20, 24]),
      ...[...'0123456789iAO', '12', '9+'].flatMap((w) =>
        [16, 18, 20, 24].map((size, i) => ({ html: badge(w, size), size, colour: colours[i]! })),
      ),
      ...[...'AOQ08!@&%'].flatMap((w) => [16, 24].map((size) => ({ html: w, size, colour: colours[0]! }))),
      ...all(errors, [wrong, '#5f6368'], [20]),
    ];
    for (const dots of [1, 2])
      assert.deepEqual(await found(browser, name, cells, dots), [], `${name}, ${dots}`);
  }
  assert.deepEqual(SIGN_NAMES, ['error-icon', 'warning-icon']);
});
