// Which pictures go to ReportPortal (Dan, 2026-12-06, locked; Grok's measured research: dedupe
// before sending). By default nothing for passing steps: a failure sends its picture, and the step
// before it only when the coarse grid says the two differ. Every distinct picture is sent once per
// launch; a later one with the same bytes is a line of text saying where it was first.
import { compareGrids, decodePicture, gridOf, sha12, VISUAL_DEFAULTS, type VisualSettings } from './shots.ts';

/**
 * failure (default): the failure's picture, and the step before it when it looks different;
 * failureOnly: the failure's picture alone; every: every picture; none: no pictures.
 */
export type PictureMode = 'failure' | 'failureOnly' | 'every' | 'none';

/** One attachment as the reporter sees it, with its bytes read. */
export interface PictureIn {
  name: string;
  contentType: string;
  bytes: Uint8Array;
}

/** What to do with a picture: send it, say in text that it was sent before, or leave it out. */
export type PictureOut =
  | { send: PictureIn; as?: string }
  | { text: string }
  | { drop: true; why: 'passing step' | 'off' };

const isPicture = (contentType: string) => /^image\/(png|jpeg)$/.test(contentType);
/** A picture taken after a step (the default hook): the one the policy holds back while passing. */
const isStepPicture = (name: string) => name.startsWith('after: ');

interface Held {
  pic: PictureIn;
  hash: string;
  label: string;
}

export class PicturePolicy {
  readonly mode: PictureMode;
  readonly visual: VisualSettings;
  /** Each picture sent in this launch, by the hash of its bytes: where it was first. */
  #sent = new Map<string, { test: string; title: string; label: string }>();
  /** Per test: how many step pictures so far, and the last one (held back while passing). */
  #tests = new Map<string, { n: number; last?: Held; prev?: Held }>();

  constructor(mode: PictureMode = 'failure', visual: Partial<VisualSettings> = {}) {
    this.mode = mode;
    this.visual = { ...VISUAL_DEFAULTS, ...visual };
  }

  isPicture(contentType: string): boolean {
    return isPicture(contentType);
  }

  /**
   * Decide for the pictures of one step (or of the test's end, with `step` undefined). `failed`:
   * the step (or test) failed. Other attachments are not this policy's business: pass them on.
   */
  decide(
    test: { id: string; title: string },
    pics: PictureIn[],
    failed: boolean,
    atEnd = false,
    mode: PictureMode = this.mode,
  ): PictureOut[] {
    const out: PictureOut[] = [];
    const t = this.#tests.get(test.id) ?? { n: 0 };
    this.#tests.set(test.id, t);
    for (const p of pics) {
      if (!isPicture(p.contentType)) continue;
      if (mode === 'none') {
        out.push({ drop: true, why: 'off' });
        continue;
      }
      const hash = sha12(p.bytes);
      const step = isStepPicture(p.name);
      const label = step ? `step ${++t.n}` : `"${p.name}"`;
      if (step) {
        t.prev = t.last;
        t.last = { pic: p, hash, label };
      }
      const onFailure = mode === 'failure' || mode === 'failureOnly';
      // A step picture of a passing step waits: it may become "the step before the failure".
      if (onFailure && step && !failed) {
        out.push({ drop: true, why: 'passing step' });
        continue;
      }
      // The failure's picture: the step before it goes first, when the grid says it differs.
      if (mode === 'failure' && failed) {
        const before = step ? t.prev : t.last;
        if (before && before.hash !== hash && this.#differs(before.pic, p))
          out.push(
            this.#once(test, before.pic, before.hash, before.label, `before the failure: ${before.pic.name}`),
          );
      }
      out.push(this.#once(test, p, hash, label));
    }
    if (atEnd) this.#tests.delete(test.id);
    return out;
  }

  /** Send once per launch; a repeat is text naming where it was first. */
  #once(
    test: { id: string; title: string },
    p: PictureIn,
    hash: string,
    label: string,
    as?: string,
  ): PictureOut {
    const first = this.#sent.get(hash);
    if (first)
      return {
        text: `${as ?? p.name}: same picture as ${first.label}${first.test === test.id ? '' : ` of "${first.title}"`}`,
      };
    this.#sent.set(hash, { test: test.id, title: test.title, label });
    return as ? { send: p, as } : { send: p };
  }

  /** The coarse grid test (64 x 36 cells); pictures that cannot be read count as different. */
  #differs(a: PictureIn, b: PictureIn): boolean {
    try {
      const pa = decodePicture(a.bytes);
      const pb = decodePicture(b.bytes);
      if (pa.width !== pb.width || pa.height !== pb.height) return true;
      return compareGrids(gridOf(pa), gridOf(pb), pa, this.visual).cells.length > 0;
    } catch {
      return true;
    }
  }

  /** How many distinct pictures went out (for the run's end line). */
  get sent(): number {
    return this.#sent.size;
  }
}
