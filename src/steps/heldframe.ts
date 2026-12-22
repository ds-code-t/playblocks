// The frame a kept element was found in, held for its parts to be read from it later as they were then
// (`{{row.label}}`). It lives for as long as something kept points to it, and no longer. A read page is
// large in memory, so only so many stay open at once: past that the one used longest ago is packed, and
// opened again when a part of something in it is asked for.
import { gunzipSync, gzipSync } from 'node:zlib';
import { heldRead, type HeldRead, holdRead, Snapshot, type SnapshotFile } from '../snapshot/index.ts';

/** How many elements the open frames hold at most: about 2.6 KB each in memory (measured, `frames.ts`). */
const OPEN_ELEMENTS = 20_000;

class HeldFrame {
  #open: Snapshot | undefined;
  /** The page as it was read, packed, and what the read holds beside it: its values in full and its text as drawn. */
  #packed: { file: Buffer; read: HeldRead | undefined } | undefined;
  readonly elements: number;

  constructor(snap: Snapshot) {
    this.#open = snap;
    this.elements = snap.nodes.length;
  }

  get isOpen(): boolean {
    return !!this.#open;
  }

  open(): Snapshot {
    if (!this.#open) {
      const { file, read } = this.#packed!;
      const page = JSON.parse(gunzipSync(file).toString('utf8')) as SnapshotFile;
      this.#open = new Snapshot(holdRead(page, read));
    }
    used(this);
    return this.#open;
  }

  pack(): void {
    if (!this.#open) return;
    const { file } = this.#open;
    this.#packed ??= { file: gzipSync(JSON.stringify(file)), read: heldRead(file) };
    this.#open = undefined;
  }
}

/** The frames held, the one used last at the end; one nothing points to is let go. */
let frames: WeakRef<HeldFrame>[] = [];

/** A frame is used: it is the last to be packed. */
function used(frame: HeldFrame): void {
  frames = [...frames.filter((r) => r.deref() && r.deref() !== frame), new WeakRef(frame)];
  let open = 0;
  for (const r of frames.toReversed()) {
    const f = r.deref();
    if (!f?.isOpen) continue;
    open += f.elements;
    if (open > OPEN_ELEMENTS && f !== frame) f.pack();
  }
}

const held = new WeakMap<Snapshot, HeldFrame>();

/** What opens the frame a snapshot is, for as long as it is kept; it holds on to nothing else of it. */
export function holdFrame(snap: Snapshot): () => Snapshot {
  let frame = held.get(snap);
  if (!frame) held.set(snap, (frame = new HeldFrame(snap)));
  used(frame);
  const kept = frame;
  return () => kept.open();
}
