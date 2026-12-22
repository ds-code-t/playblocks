// What changed between two of the bell's small pictures of a page's window (`smallPicture` in
// `live.ts`).
//
// The pictures are compared in cells: a cell that changed in two or more of the last few
// comparisons, or beside one that did, is an animation and is let be; any other changed cell is
// new, and each box around a group of new cells is "something appeared" (the frame read then says
// whether anything there is new). A change over most of the window is the page changing as a whole
// (a navigation, a scroll): it rings nothing and starts the memory afresh.
import type { Image } from '../select/index.ts';
import type { PictureBox } from './shot.ts';

/** The side of a cell, in the small picture's pixels. */
const CELL = 8;
/**
 * How different a cell's pixels must be on average (0 to 255 a channel) to count as changed: a grey
 * word of 10 pixels changes its cell by 1.7, a caret that blinks by 1.1, a still page by nothing.
 */
const CELL_CHANGE = 1.5;
/** How many comparisons a changed cell is remembered for. */
const MEMORY = 4;
/** A gap between two pictures longer than this (ms) starts the memory of what moves afresh. */
const GAP_MS = 1000;
/** Over this share of the cells changed at once, the page changed as a whole. */
const WHOLE = 0.5;

/** Whether a cell's memory holds two changes or more: it changes again and again. */
const twice = (m: number): boolean => (m & (m - 1)) !== 0;

/** The cells of `b` that differ from `a` (the two of one size). */
function changedCells(a: Image, b: Image, cols: number, rows: number): number[] {
  const out: number[] = [];
  for (let cy = 0; cy < rows; cy++)
    for (let cx = 0; cx < cols; cx++) {
      let d = 0;
      let n = 0;
      const y1 = Math.min(a.height, cy * CELL + CELL);
      const x1 = Math.min(a.width, cx * CELL + CELL);
      for (let y = cy * CELL; y < y1; y++)
        for (let x = cx * CELL; x < x1; x++) {
          const i = (y * a.width + x) * 4;
          d +=
            Math.abs(a.data[i] - b.data[i]) +
            Math.abs(a.data[i + 1] - b.data[i + 1]) +
            Math.abs(a.data[i + 2] - b.data[i + 2]);
          n += 3;
        }
      if (n && d / n > CELL_CHANGE) out.push(cy * cols + cx);
    }
  return out;
}

/**
 * The bell's memory of one page's small pictures: each picture is compared with the one before, and
 * the box of what newly changed is handed back; what keeps changing in one place is an animation.
 */
export class PictureBell {
  #last?: Image;
  /** For each cell that moved lately: which of the last comparisons changed it, newest lowest. */
  #moved = new Map<number, number>();
  /** When the last picture came (ms). */
  #at = 0;

  /** Start afresh: the next picture is compared with nothing (a navigation, a new page). */
  forget(): void {
    this.#last = undefined;
    this.#moved.clear();
  }

  /**
   * The boxes, in the picture's pixels, of what newly changed since the picture before, the biggest
   * first; none when nothing did. `input` says a step gave input since then: a cell that was still
   * until now changed by it (the field typed into, the button pressed), which is no animation, so
   * what shows there or beside it next still rings.
   */
  look(image: Image, at = Date.now(), input = false): PictureBox[] {
    const last = this.#last;
    this.#last = image;
    // Across a gap (the bell was not listening) nothing can be told to change again and again.
    if (at - this.#at > GAP_MS) this.#moved.clear();
    this.#at = at;
    if (!last || last.width !== image.width || last.height !== image.height) {
      this.#moved.clear();
      return [];
    }
    const cols = Math.ceil(image.width / CELL);
    const rows = Math.ceil(image.height / CELL);
    const changed = changedCells(last, image, cols, rows);
    if (changed.length > WHOLE * cols * rows) {
      this.#moved.clear();
      return [];
    }
    const moving = (c: number) => {
      const cx = c % cols;
      for (const dy of [-1, 0, 1])
        for (const dx of [-1, 0, 1]) {
          const x = cx + dx;
          const n = c + dy * cols + dx;
          if (x >= 0 && x < cols && twice(this.#moved.get(n) ?? 0)) return true;
        }
      return false;
    };
    const fresh = changed.filter((c) => !moving(c));
    for (const [c, m] of this.#moved) {
      const next = (m << 1) & ((1 << MEMORY) - 1);
      if (next) this.#moved.set(c, next);
      else this.#moved.delete(c);
    }
    for (const c of changed)
      if (!input || this.#moved.has(c)) this.#moved.set(c, (this.#moved.get(c) ?? 0) | 1);
    // The new cells in groups, each the box of cells at most one cell apart: a toast is one box,
    // and a button the step pressed elsewhere is another.
    const left = new Set(fresh);
    const boxes: PictureBox[] = [];
    for (const first of fresh) {
      if (!left.delete(first)) continue;
      const group = [first];
      for (let i = 0; i < group.length; i++) {
        const gx = group[i] % cols;
        const gy = Math.floor(group[i] / cols);
        for (const c of [...left])
          if (Math.abs((c % cols) - gx) <= 2 && Math.abs(Math.floor(c / cols) - gy) <= 2) {
            left.delete(c);
            group.push(c);
          }
      }
      const xs = group.map((c) => c % cols);
      const ys = group.map((c) => Math.floor(c / cols));
      const x = Math.min(...xs) * CELL;
      const y = Math.min(...ys) * CELL;
      boxes.push({
        x,
        y,
        width: Math.min(image.width, (Math.max(...xs) + 1) * CELL) - x,
        height: Math.min(image.height, (Math.max(...ys) + 1) * CELL) - y,
      });
    }
    // The biggest first.
    return boxes.sort((a, b) => b.width * b.height - a.width * a.height);
  }
}
