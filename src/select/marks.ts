// Numbered boxes drawn on a picture. Pure JavaScript over the RGBA buffer. No font file.
import type { Image } from './pixels.ts';

/** A 3 by 5 bitmap for the digits an index needs. */
const GLYPH: Record<string, string[]> = {
  '0': ['111', '101', '101', '101', '111'],
  '1': ['010', '110', '010', '010', '111'],
  '2': ['111', '001', '111', '100', '111'],
  '3': ['111', '001', '111', '001', '111'],
  '4': ['101', '101', '111', '001', '001'],
  '5': ['111', '100', '111', '001', '111'],
  '6': ['111', '100', '111', '101', '111'],
  '7': ['111', '001', '010', '010', '010'],
  '8': ['111', '101', '111', '101', '111'],
  '9': ['111', '101', '111', '001', '111'],
};

export interface MarkBox {
  x: number;
  y: number;
  w: number;
  h: number;
  /** The box's colour (red unless given): where the node came from, in the snapshot's marks. */
  tint?: [number, number, number];
}

/** The marks' colours by where a node came from: the tree's own red, another source blue, a suspect amber. */
export const MARK_TINTS = {
  tree: [220, 32, 32] as [number, number, number],
  source: [40, 110, 230] as [number, number, number],
  suspect: [230, 140, 0] as [number, number, number],
};

function put(img: Image, x: number, y: number, rgba: [number, number, number, number]): void {
  const ix = Math.round(x);
  const iy = Math.round(y);
  if (ix < 0 || iy < 0 || ix >= img.width || iy >= img.height) return;
  const o = (iy * img.width + ix) * 4;
  img.data[o] = rgba[0];
  img.data[o + 1] = rgba[1];
  img.data[o + 2] = rgba[2];
  img.data[o + 3] = rgba[3];
}

function stroke(img: Image, b: MarkBox): void {
  const red: [number, number, number, number] = [...(b.tint ?? MARK_TINTS.tree), 255];
  const x0 = Math.round(b.x);
  const y0 = Math.round(b.y);
  const x1 = Math.round(b.x + b.w) - 1;
  const y1 = Math.round(b.y + b.h) - 1;
  for (let x = x0; x <= x1; x++) {
    put(img, x, y0, red);
    put(img, x, y0 + 1, red);
    put(img, x, y1, red);
    put(img, x, y1 - 1, red);
  }
  for (let y = y0; y <= y1; y++) {
    put(img, x0, y, red);
    put(img, x0 + 1, y, red);
    put(img, x1, y, red);
    put(img, x1 - 1, y, red);
  }
}

function digit(img: Image, x: number, y: number, ch: string): void {
  const g = GLYPH[ch];
  if (!g) return;
  const ink: [number, number, number, number] = [255, 255, 255, 255];
  const plate: [number, number, number, number] = [0, 0, 0, 255];
  for (let row = 0; row < g.length; row++)
    for (let col = 0; col < g[row]!.length; col++)
      for (let sy = 0; sy < 2; sy++)
        for (let sx = 0; sx < 2; sx++)
          put(img, x + col * 2 + sx, y + row * 2 + sy, g[row]![col] === '1' ? ink : plate);
}

/**
 * Draw a numbered box for each entry, in order, starting at 1. Boxes that miss the picture are skipped.
 * The picture is changed in place.
 */
export function drawMarks(img: Image, boxes: MarkBox[]): number {
  let n = 0;
  for (const b of boxes) {
    if (b.w < 2 || b.h < 2) continue;
    if (b.x >= img.width || b.y >= img.height || b.x + b.w <= 0 || b.y + b.h <= 0) continue;
    n++;
    stroke(img, b);
    const label = String(n);
    let x = Math.round(b.x) + 3;
    const y = Math.round(b.y) + 3;
    for (const ch of label) {
      digit(img, x, y, ch);
      x += 8;
    }
  }
  return n;
}
