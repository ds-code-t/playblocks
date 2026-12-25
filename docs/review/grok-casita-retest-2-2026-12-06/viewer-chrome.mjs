// Open a failure viewer in headed Chrome with a throwaway profile, at the OS scale.
// Counts boxes, clicks File, and measures whether each named control's ink sits in its box.
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const require = createRequire(pathToFileURL('C:/pb/gcc/retest2/repo/package.json'));
const { chromium } = require('@playwright/test');

const htmlPath = process.argv[2];
const userData = process.argv[3];
const outDir = process.argv[4];
if (!htmlPath || !userData || !outDir) {
  console.error('usage: viewer-chrome.mjs <html> <userDataDir> <outDir>');
  process.exit(2);
}

function chromePids(dir) {
  try {
    return execFileSync(
      'powershell.exe',
      ['-NoProfile', '-File', 'C:\\pb\\gcc\\scratch\\chrome-pids.ps1', '-Needle', dir],
      { encoding: 'utf8' },
    )
      .split(/\s+/)
      .map((s) => s.trim())
      .filter(Boolean);
  } catch {
    return [];
  }
}

const context = await chromium.launchPersistentContext(userData, {
  channel: 'chrome',
  headless: false,
  viewport: null,
  args: ['--window-size=1400,980'],
});
try {
  const pids = chromePids(userData);
  console.log('CHROME_PIDS=' + (pids.join(',') || 'none'));
  writeFileSync(`${outDir}/chrome-pids.txt`, pids.join('\n') + '\n');
  const page = context.pages()[0] ?? (await context.newPage());
  await page.goto(pathToFileURL(htmlPath).href);
  await page.waitForSelector('#stage img');
  await page.waitForFunction(() => {
    const img = document.querySelector('#stage img');
    return img && img.complete && img.naturalWidth > 0;
  });
  const info = await page.evaluate(() => {
    const stage = document.querySelector('#stage');
    const img = document.querySelector('#stage img');
    const sr = stage.getBoundingClientRect();
    const boxes = [...document.querySelectorAll('#stage .b')].map((b) => {
      const i = JSON.parse(b.dataset.i);
      const r = b.getBoundingClientRect();
      return {
        ref: i.ref,
        role: i.role,
        name: i.name,
        level: i.level,
        states: i.states,
        left: b.style.left,
        top: b.style.top,
        width: b.style.width,
        height: b.style.height,
        x: r.left - sr.left,
        y: r.top - sr.top,
        w: r.width,
        h: r.height,
      };
    });
    return {
      title: document.title,
      dpr: window.devicePixelRatio,
      screenX: window.screenX,
      screenY: window.screenY,
      innerWidth: window.innerWidth,
      innerHeight: window.innerHeight,
      screenWidth: screen.width,
      screenHeight: screen.height,
      availLeft: screen.availLeft,
      availTop: screen.availTop,
      stage: {
        w: stage.style.width,
        h: stage.style.height,
        cw: stage.clientWidth,
        ch: stage.clientHeight,
      },
      image: { w: img.naturalWidth, h: img.naturalHeight },
      boxes,
    };
  });
  const measure = await page.evaluate(() => {
    const stage = document.querySelector('#stage');
    const img = document.querySelector('#stage img');
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(img, 0, 0);
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    const sx = img.naturalWidth / stage.clientWidth;
    const sy = img.naturalHeight / stage.clientHeight;
    const boxes = [...document.querySelectorAll('#stage .b')].map((b) => {
      const i = JSON.parse(b.dataset.i);
      return {
        ref: i.ref,
        role: i.role,
        name: i.name,
        x: parseFloat(b.style.left),
        y: parseFloat(b.style.top),
        w: parseFloat(b.style.width),
        h: parseFloat(b.style.height),
      };
    });
    function luma(x, y) {
      const i = (y * canvas.width + x) * 4;
      return 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
    }
    function inkIn(box, pad) {
      const x0 = Math.max(0, Math.floor((box.x - pad) * sx));
      const y0 = Math.max(0, Math.floor((box.y - pad) * sy));
      const x1 = Math.min(canvas.width, Math.ceil((box.x + box.w + pad) * sx));
      const y1 = Math.min(canvas.height, Math.ceil((box.y + box.h + pad) * sy));
      let minX = 1e9;
      let minY = 1e9;
      let maxX = -1;
      let maxY = -1;
      let count = 0;
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          if (luma(x, y) < 90) {
            count++;
            if (x < minX) minX = x;
            if (y < minY) minY = y;
            if (x > maxX) maxX = x;
            if (y > maxY) maxY = y;
          }
        }
      }
      if (!count) return { count: 0 };
      const css = {
        x: minX / sx,
        y: minY / sy,
        w: (maxX - minX + 1) / sx,
        h: (maxY - minY + 1) / sy,
      };
      const outside = {
        left: Math.max(0, box.x - css.x),
        top: Math.max(0, box.y - css.y),
        right: Math.max(0, css.x + css.w - (box.x + box.w)),
        bottom: Math.max(0, css.y + css.h - (box.y + box.h)),
      };
      return {
        count,
        css,
        outside,
        centerDx: css.x + css.w / 2 - (box.x + box.w / 2),
        centerDy: css.y + css.h / 2 - (box.y + box.h / 2),
      };
    }
    const want = boxes.filter(
      (b) =>
        (b.role === 'menuitem' && ['File', 'Edit', 'View'].includes(b.name)) ||
        (b.role === 'textbox' && /text editor/i.test(b.name)) ||
        (b.role === 'button' && ['Minimize', 'Maximize', 'Close'].includes(b.name)),
    );
    let minX = canvas.width;
    let minY = canvas.height;
    let maxX = -1;
    let maxY = -1;
    let paper = 0;
    for (let y = 0; y < canvas.height; y += 2) {
      for (let x = 0; x < canvas.width; x += 2) {
        const i = (y * canvas.width + x) * 4;
        if (data[i] > 248 && data[i + 1] > 248 && data[i + 2] > 248) {
          paper++;
          if (x < minX) minX = x;
          if (y < minY) minY = y;
          if (x > maxX) maxX = x;
          if (y > maxY) maxY = y;
        }
      }
    }
    const paperBox =
      paper === 0
        ? null
        : { x: minX / sx, y: minY / sy, w: (maxX - minX + 2) / sx, h: (maxY - minY + 2) / sy, samples: paper };
    return {
      scale: { sx, sy, image: [canvas.width, canvas.height], stage: [stage.clientWidth, stage.clientHeight] },
      paper: paperBox,
      controls: want.map((b) => ({ ...b, ink: inkIn(b, b.role === 'textbox' ? 4 : 20) })),
    };
  });
  const fileBox = info.boxes.find((b) => b.role === 'menuitem' && b.name === 'File');
  let panel = '';
  if (fileBox) {
    panel = await page.evaluate((ref) => {
      const b = [...document.querySelectorAll('#stage .b')].find((el) => JSON.parse(el.dataset.i).ref === ref);
      b.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      return document.querySelector('#panel').textContent;
    }, fileBox.ref);
  }
  await page.screenshot({ path: `${outDir}/viewer-chrome-page.png`, fullPage: true });
  await page.locator('#stage').screenshot({ path: `${outDir}/viewer-stage-boxes.png` });
  await page.locator('#boxes').click();
  await page.locator('#stage').screenshot({ path: `${outDir}/viewer-stage-plain.png` });
  const negative = info.boxes.filter((b) => b.left.startsWith('-') || b.top.startsWith('-'));
  const out = {
    ...info,
    boxCount: info.boxes.length,
    negativeCount: negative.length,
    fileBox: fileBox ?? null,
    panel,
    measure,
  };
  writeFileSync(`${outDir}/viewer-chrome.json`, JSON.stringify(out, null, 2));
  console.log(
    `title=${info.title} boxes=${out.boxCount} negative=${out.negativeCount} dpr=${info.dpr} image=${info.image.w}x${info.image.h} stage=${info.stage.w}x${info.stage.h}`,
  );
  console.log('PANEL');
  console.log(panel);
  console.log('MEASURE');
  console.log(JSON.stringify(measure, null, 2));
} finally {
  await context.close();
}
