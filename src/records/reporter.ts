// The PlayBlocks Playwright reporter: writes launch and run records automatically.
import { traceWaitLogs } from './tracelog.ts';
import { spawn } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import {
  chmodSync,
  closeSync,
  copyFileSync,
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  openSync,
  readdirSync,
  readFileSync,
  readSync,
  renameSync,
  rmSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { hostname, platform, release, userInfo } from 'node:os';
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { gunzipSync } from 'node:zlib';
import type {
  FullConfig,
  FullResult,
  Reporter,
  Suite,
  TestCase,
  TestError,
  TestResult,
  TestStep,
} from '@playwright/test/reporter';
import { isOwnCode, ledgerFiles, stepRefs, tellsTitles } from '../data/index.ts';
import {
  askedOnce,
  fieldsTogether,
  MASK,
  maskDeep,
  maskedStretches,
  maskedValues,
  maskText,
  WORD,
} from '../template/index.ts';
import { type ErrorScope, eventsFile, type StampedEvent, shortHash, stepId, type TextRow } from './events.ts';
import { type BlobRow, blobReports, maskBlob, type Note } from './blob.ts';
import { gitInfo } from './git.ts';
import type { EntityRecord, ErrorRecord, LaunchRecord, RunRecord, StepRecord } from './model.ts';
import { addRuns, type FinishedRun, type Library, openLibrary, snapshotLaunch } from './library.ts';
import { Templates } from './entries.ts';
import { keepLogAgain, writeEvidence } from './evidence.ts';
import { type History, openHistory } from './logindex.ts';
import { maskedJson, maskedRecord } from './masked.ts';
import { maskedPerfTrace, perfTraceHolds } from './perftrace.ts';
import { changedFile, changedText } from './textfile.ts';
import { cutInPage, cutInRow, ShownParts } from './shownparts.ts';
import {
  hashSecret,
  lettersToldOf,
  partsAcross,
  replaced,
  RUN_KEY,
  ToldSecrets,
  type ToldValues,
} from './told.ts';
import {
  howFar,
  type InParts,
  inPartsOf,
  maskTrace,
  type Seen,
  withoutTyped,
  wordTitled,
} from './tracemask.ts';
import { encodePng } from '../select/index.ts';
import { LOGGED_PICTURE, RUNNERS_PICTURE } from './moments.ts';
import { storePicture } from './shots.ts';
import { keepFramesAgain, storeAsset, storeFrame } from '../snapshot/index.ts';
import { RESULTS_DIR } from './model.ts';
import { runPointer, testKey, titlePathFileIndex, toPosix } from './paths.ts';
import { later, toldShort } from '../registry/index.ts';

export interface ReporterOptions {
  /** Folder for records. Default: <rootDir>/playblocks-results, or PLAYBLOCKS_RESULTS_DIR. */
  outputDir?: string;
  /** Project root. Default: the folder of the Playwright config. */
  rootDir?: string;
  /**
   * Keep the project library (.playblocks/library.db: the project as each launch ran it, and
   * its runs). On by default; `library: false` or PLAYBLOCKS_LIBRARY=0 turns it off.
   */
  library?: boolean;
}

/** Whether bytes are a zip's: how one begins. */
const isZip = (bytes: Buffer): boolean => bytes.length > 3 && bytes.readUInt32LE(0) === 0x04034b50;

/** What the runner itself notes of a test, by which its reports know it. */
const RUNNERS_NOTE = /^(?:skip|fixme|fail|slow)$/;

/** Of how many letters a value is that no row of a run's own files holds by chance. */
const SURE = 6;

/** A row of a test's events that says what stood round what changed (`onTextRows`). */
const AROUND = /^\{"type":"around"/;

/** One grey dot, in the place of a picture that may show a masked value. */
const GREY = encodePng({ width: 1, height: 1, data: new Uint8Array([128, 128, 128, 255]) });

const ANSI = /\u001b\[[0-9;]*m/g;
const ENV_ERROR =
  /ECONNREFUSED|ECONNRESET|ENOTFOUND|ETIMEDOUT|EAI_AGAIN|net::ERR_|socket hang up|\b50[234]\b|browserType\.launch|Executable doesn't exist|Target page, context or browser has been closed/i;

export function classifyError(msg: string, entityIds: string[]): ErrorScope {
  if (ENV_ERROR.test(msg)) return 'environmental';
  if (entityIds.some((id) => id.length >= 3 && msg.includes(id))) return 'entity';
  return 'universal';
}

/** The computer that starts the run, and its user (GITHUB_ACTOR in GitHub Actions). */
export function initiatorOf(): { host: string; user: string; os: string } {
  let user = process.env.GITHUB_ACTOR ?? '';
  if (!user)
    try {
      user = userInfo().username;
    } catch {
      user = process.env.USER ?? process.env.USERNAME ?? 'unknown';
    }
  return { host: process.env.PLAYBLOCKS_INITIATOR ?? hostname(), user, os: `${platform()} ${release()}` };
}

export function newLaunchId(now = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  const stamp = `${now.getFullYear()}${p(now.getMonth() + 1)}${p(now.getDate())}-${p(now.getHours())}${p(now.getMinutes())}${p(now.getSeconds())}`;
  return `${stamp}-${randomBytes(2).toString('hex')}`;
}

export function slug(s: string): string {
  return (
    s
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 40) || 'test'
  );
}

function pkgVersion(): string | undefined {
  for (const p of ['../../package.json', '../../../package.json']) {
    try {
      const pkg = JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
      if (pkg.name === 'playblocks') return pkg.version;
    } catch {}
  }
  return undefined;
}

/** The spec file's entry in a title path (a relative path with OS separators from Playwright) in `/` form. */
function posixFileTitle(titlePath: string[], project: string): string[] {
  const fi = titlePathFileIndex(project);
  return titlePath.map((t, i) => (i === fi ? toPosix(t) : t));
}

interface AttemptState {
  /** Its steps, and Playwright's own checks, in the order they began. */
  begun: TestStep[];
  /** Each step's titles as the test's worker knows them, before a secret in one is masked. */
  titles: Map<TestStep, string>;
  /** A step by the number the test's worker gave it. */
  byRef: Map<unknown, TestStep>;
  refOf: ReturnType<typeof stepRefs>;
  /** Every Playwright call (pw:api steps), plain code included. */
  pw?: { at: number; title: string; ms: number; loc?: string; err?: string; in?: TestStep }[];
  /** How much of its worker's events was read for secrets while it runs. */
  read?: number;
  /** How many of its attachments were looked through for secrets. */
  attached?: number;
}

/** A try that is over. */
interface Over {
  test: TestCase;
  result: TestResult;
  /** Its record's folder. */
  dir: string;
  /** The pages kept of it, in their order: what each was attached as, and its id. */
  frames: { of: TestResult['attachments'][number]; id: string }[];
  /** What its record keeps of what it attached, a file or a text, and where. */
  kept: {
    of: TestResult['attachments'][number];
    file: string;
    /** Of a trace attached as bytes, what it was first, as a report writes it. */
    was?: string;
  }[];
  /** How much was told of secrets as it ended (`#learned`). */
  known: number;
  /** Whether a page kept of it shows one that its own worker never heard of. */
  shows: boolean;
}

/** The first line of an error, as a record says it. */
const lineOf = (e: TestError): string => (e.message ?? e.value ?? 'error').replace(ANSI, '').split('\n')[0];

const newAttempt = (): AttemptState => ({
  begun: [],
  titles: new Map(),
  byRef: new Map(),
  refOf: stepRefs(),
});

/** The files in a folder and in those in it, but for one that is a link to elsewhere; the file itself, where it is one. */
function filesIn(at: string): string[] {
  const is = statSync(at, { throwIfNoEntry: false });
  if (!is?.isDirectory()) return is?.isFile() ? [at] : [];
  return readdirSync(at, { withFileTypes: true }).flatMap((f) => {
    const files = join(at, f.name);
    return f.isSymbolicLink() && statSync(files, { throwIfNoEntry: false })?.isDirectory()
      ? []
      : filesIn(files);
  });
}

/** The folder of the test's own output that a file stands in, itself where it stands in none there; undefined for one of anywhere else. */
function outputOf(test: TestCase, file: string): string | undefined {
  const outDir = test.parent.project()?.outputDir;
  const at = outDir ? relative(outDir, file) : '..';
  return isAbsolute(at) || at.startsWith('..') ? undefined : join(outDir!, at.split(sep)[0]!);
}

/**
 * Write over a file, one nobody may write to as well: Playwright's copy of such a one (Perforce has every file
 * so) is one too. Where it is a link, what it leads to is not PlayBlocks' to change: a file of its own takes its place.
 */
function writeOver(file: string, bytes: Buffer): void {
  const { mode, nlink } = statSync(file);
  if (nlink > 1 || lstatSync(file).isSymbolicLink()) unlinkSync(file);
  else chmodSync(file, mode | 0o200);
  writeFileSync(file, bytes, { mode: mode | 0o200 });
}

const sha1 = (of: string | Buffer): string => createHash('sha1').update(of).digest('hex');

/** What is known of a text: what it is attached as, where it stands, and its kind. */
interface TextKind {
  name?: string;
  path?: string;
  contentType?: string;
}
/** Whether it may be JSON: it is called so, or not called a text of another kind. */
const mayBeJson = ({ path = '', contentType }: TextKind): boolean =>
  contentType
    ? /json/.test(contentType) || !/^text\/|markdown|xml/.test(contentType)
    : !/\.(?:md|txt|ya?ml|html|ts)$/.test(path);

/** What a file is called for a text, as Playwright writes it. */
const inName = (text: string): string => text.replace(/[^-0-9A-Za-z\u0080-\uffff]+/g, '-');

/** The end of a file's name, which says what it is, with room for a number in front: a disk takes 255 bytes. */
function endOf(name: string): string {
  const signs = [...name];
  while (Buffer.byteLength(signs.join('')) > 240) signs.shift();
  return signs.join('');
}

/** Playwright's kinds of step that a record's steps are of. */
const STEP = /^(test\.step|expect)$/;

/** Playwright calls that act on the page, kept wherever they happen. */
const PW_ACTION =
  /^(click|double click|dblclick|fill|press|type|check|uncheck|hover|select|navigate|go to|set input|drag|tap|focus|clear)/i;

export default class PlayBlocksReporter implements Reporter {
  readonly #opts: ReporterOptions;
  #lib?: Promise<Library | undefined>;
  #launch!: LaunchRecord;
  #dir = '';
  #root = '';
  #shared: string[] = [];
  readonly #specText = new Map<string, string>();
  readonly #attempts = new Map<TestResult, AttemptState>();
  readonly #over: Over[] = [];
  /** What was attached as bytes and changed since, a kept page or a trace: what each was, and what it is now, as a report writes it. */
  readonly #pagesNow = new Map<string, string>();
  /** What a trace has of a file the run changed after Playwright copied it there: the file as it is now, by the SHA-1 of what it was. */
  readonly #filesNow = new Map<string, Buffer>();
  /** Files of the traces with no secret in them, and how much was told of secrets by then. */
  #clean = { known: 0, files: new Set<string>() };
  /** What the workers told of secrets, by hash. */
  readonly #secrets = new ToldSecrets();
  /** What the pages of each test, by its id, made known of one in part. */
  readonly #parts = new Map<string, ShownParts>();
  /** When one was last told (ms): what the worker wrote after that it wrote without it. */
  #toldAt = 0;
  /** The packed file last looked through, by the SHA-1 of its bytes, and what it is now: it stands in four places. */
  #unpacked: { is: string; known: number; now?: Buffer } = { is: '', known: 0 };
  /** The test whose words are masked now; none for the run's own. */
  #of?: string;
  /** What each attached thing was, each time a secret in it was masked: how many bytes, and their SHA-1. */
  readonly #were = new WeakMap<TestResult['attachments'][number], { size: number; is: string }[]>();
  /** What was attached under a name with a secret in it, and that name. */
  readonly #called = new WeakMap<TestResult['attachments'][number], string>();
  /** Whether a report that is told of each attached file as it comes reads it only as the run ends. */
  #toldPaths = false;
  /** The files such a report reads then under the names they had. */
  readonly #oldNames: { was: string; now: string }[] = [];
  /** The project's own files among those, and where that report was told each stands (`#standIn`). */
  readonly #standIns = new Map<TestResult['attachments'][number], { told: string; path: string }>();
  /** What the secret fields held as the test read last failed, by hash. */
  readonly #held = new ToldSecrets();
  /** The tries whose test told of a secret. */
  readonly #toldIn = new WeakSet<TestResult>();
  /** The folder of its own each try's test writes in, told by its worker. */
  readonly #folders = new WeakMap<TestResult, string>();
  /** What each test printed, piece by piece, for a report that is told of each piece as it comes. */
  readonly #printed = new Map<string, (string | Buffer)[]>();
  /** The calls of each test that type a word, in the order they began. */
  readonly #typing = new Map<string, TestStep[]>();
  /** Those of them that type a secret together, and which part of it each types. */
  readonly #inParts = new WeakMap<TestStep, string>();
  /** When each test typed a secret in parts. */
  readonly #typedIn = new Map<string, InParts[]>();
  /** How much was told of secrets as each test first began (`#learned`). */
  readonly #knownAt = new Map<string, number>();
  /** The blob reports this run writes: they are there once every reporter is done. */
  #blobs = (): string[] => [];
  readonly #counts: Record<string, number> = {
    passed: 0,
    failed: 0,
    skipped: 0,
    flaky: 0,
    timedOut: 0,
    interrupted: 0,
  };

  constructor(opts: ReporterOptions = {}) {
    this.#opts = opts;
  }

  /**
   * What a worker tells of secrets: how they are found, what the test's pages made known of one in part, and
   * what the page's secret fields held as the test failed.
   */
  #learn(test: TestCase, e: StampedEvent): void {
    this.#toldAt = Math.max(this.#toldAt, e.at);
    this.#held.add(e.held ?? {});
    if (!e.part) this.#secrets.add(e as Partial<ToldValues>);
    else this.#learnPart(test, e);
  }

  #learnPart({ id }: TestCase, told: Partial<StampedEvent>): void {
    const parts = this.#parts.get(id) ?? new ShownParts();
    this.#parts.set(id, parts);
    parts.learn(told);
  }

  /** How often something new was told of secrets that a test's words are masked for. */
  #learned(id: string): number {
    return this.#secrets.learned + (this.#parts.get(id)?.told.learned ?? 0);
  }

  printsToStdio(): boolean {
    return false;
  }

  /**
   * A text with known secrets masked: those this process knows itself first, then each value a worker told
   * of, and last what the pages of its own test made known of one in part.
   */
  readonly #maskWords = (text: string): string => {
    const out = this.#maskNow(text);
    if (out !== text) this.#masked = true;
    return out;
  };
  readonly #maskWhole = (text: string): string => this.#secrets.maskIn(maskText(text));
  readonly #maskNow = (text: string): string => {
    const whole = (this.#once ?? this.#maskWhole)(text);
    return this.#parts.get(this.#of ?? '')?.maskIn(whole) ?? whole;
  };
  /** The same where one text is asked for many times: the steps of a run's tests are much alike. */
  #once?: (text: string) => string;
  /** Whether a secret was masked since this was last set to false. */
  #masked = false;

  /** Where what is known to be a secret, or a part of one that a page of the test showed, stands in a text of the test. */
  readonly #stretches = (text: string): [from: number, to: number][] => [
    ...this.#secrets.stretchesIn(text),
    ...(this.#parts.get(this.#of ?? '')?.told.stretchesIn(text) ?? []),
    ...maskedStretches(text).map(([from, to]): [number, number] => [from, to]),
  ];
  /** Which texts in a row of the test hold one together. */
  readonly #together = (texts: readonly string[]): number[] => [
    ...new Set([
      ...this.#secrets.acrossFields(texts),
      ...(this.#parts.get(this.#of ?? '')?.told.acrossFields(texts) ?? []),
      ...fieldsTogether(texts).keys(),
    ]),
  ];

  /** The same for a record, a part of one, or a text on its own, whose pointers stay as they are. */
  #mask<T>(value: T): T {
    return maskedRecord(value, this.#maskWords);
  }

  /**
   * A step as every report shows it, without its secrets: Playwright titles its own calls with what
   * they were given (an address, an option's name), and its errors quote it.
   */
  #maskStep(step: TestStep): void {
    // The reports read these from the one step object; Playwright's types name only some of them.
    const told = step as { title?: string; subtitle?: string; params?: Record<string, unknown> };
    // The blob report has none where a step ends.
    if (told.title) told.title = this.#maskWords(told.title);
    if (told.subtitle) told.subtitle = this.#maskWords(told.subtitle);
    if (told.params)
      told.params = Object.fromEntries(
        Object.entries(told.params).map(([k, v]) => [
          k,
          typeof v === 'string' ? this.#maskWords(v) : this.#mask(v),
        ]),
      );
    if (step.error) step.error = this.#mask(step.error);
    this.#maskNotes(step.annotations);
  }

  /** What a test, or a step of it, notes of itself (why it was skipped). */
  #maskNotes(annotations: Note[] = []): void {
    for (const a of annotations) {
      if (a.type && !RUNNERS_NOTE.test(a.type)) a.type = this.#maskWords(a.type);
      if (a.description) a.description = this.#maskWords(a.description);
    }
  }

  /** What a test printed, a text or the bytes of one, each piece as it was written, a secret cut between two too. */
  #maskPrinted(chunks: (string | Buffer)[]): void {
    const parts = partsAcross(
      chunks.map((chunk) => chunk.toString('utf8')),
      this.#stretches,
    );
    chunks.forEach((chunk, i) => {
      const text = chunk.toString('utf8');
      const masked = this.#maskWords(replaced(text, parts[i], MASK));
      if (parts[i].length) this.#masked = true;
      if (masked !== text) chunks[i] = typeof chunk === 'string' ? masked : Buffer.from(masked, 'utf8');
    });
  }

  /**
   * A row of the blob report without the secrets, which is told of each step as it ends, and of what is
   * printed as it is: one of a test that no secret was told of since it began has none but in what it printed.
   * A result's errors are the test's own, which were masked with it (`#maskTry`).
   */
  #maskRow({ method, params = {} }: BlobRow): void {
    this.#of = params.testId;
    if (method === 'onStdIO') {
      const { testId, type, data = '', isBase64 } = params;
      // Its test has it in the same pieces, each without its part of a secret that was cut between two.
      const mine = this.#printed.get(`${testId} ${type}`)?.shift();
      const printed = [mine ?? (isBase64 ? Buffer.from(data, 'base64') : data)];
      this.#maskPrinted(printed);
      params.data = printed[0].toString(isBase64 ? 'base64' : 'utf8');
      return;
    }
    const { step, test, result, error } = params;
    if (method === 'onStepBegin' && step?.title && wordTitled(step.title)) {
      // The rows tell a test's calls in the order they began.
      const call = this.#typing.get(params.testId!)?.shift();
      const part = call && this.#inParts.get(call);
      if (part) step.title = withoutTyped(step.title, part);
    }
    if (params.testId && this.#knownAt.get(params.testId) === this.#learned(params.testId)) return;
    if (step) this.#maskStep(step);
    if (error) params.error = this.#mask(error);
    this.#maskNotes([...(test?.annotations ?? []), ...(result?.annotations ?? [])]);
    for (const a of [...(params.attachments ?? []), ...(result?.attachments ?? [])]) {
      const held = { ...a, body: a.base64 === undefined ? undefined : Buffer.from(a.base64, 'base64') };
      this.#maskAttached([held]);
      a.name = held.name;
      if (held.body) a.base64 = this.#pagesNow.get(a.base64!) ?? held.body.toString('base64');
    }
  }

  /**
   * What a test attached itself, as every report shows it: its name, and a text it holds. A picture and
   * a page of PlayBlocks' own come without secrets.
   */
  #maskAttached(attachments: TestResult['attachments']): void {
    for (const a of attachments) {
      if (/^(?:frame|asset): /.test(a.name)) continue;
      const was = a.name;
      a.name = this.#mask(was);
      if (a.name !== was && !this.#called.has(a)) this.#called.set(a, was);
      const { body } = a;
      if (!body) continue;
      const look = () => changedText(body, (text) => this.#maskFile(text, a), a.contentType);
      const masked = this.#orLeftOut(a.name, look);
      if (!masked) continue;
      this.#wasSo(a, body);
      a.body = masked;
    }
  }

  /** Bytes with a secret in them that something attached had until now. */
  #wasSo(a: TestResult['attachments'][number], was: Buffer): void {
    this.#were.set(a, [...(this.#were.get(a) ?? []), { size: was.length, is: sha1(was) }]);
  }

  /** The files a try's test has in its own folder of the output, told by what it attached and by its worker. */
  #ownFiles({ test, result }: Pick<Over, 'test' | 'result'>): string[] {
    const own = result.attachments.flatMap((a) => (a.path && outputOf(test, a.path)) || []);
    return [...new Set(own.concat(this.#folders.get(result) ?? []))].flatMap(filesIn);
  }

  /**
   * A file that a test wrote into its own output folder and attached stands there beside what was made of it, and
   * is masked as that is once the test is over, when nobody reads it again. It is known by what it holds, or, where
   * the test went on writing in it, by its place: Playwright calls its copy after the path it was given. One that
   * another program holds costs its test a warning, and not its record.
   */
  #maskOwn(of: Pick<Over, 'test' | 'result'>): void {
    const were = new Map<string, TestResult['attachments'][number]>();
    const sizes = new Set<number>();
    const copies: typeof were = new Map();
    for (const a of of.result.attachments) {
      for (const { size, is } of this.#were.get(a) ?? []) {
        sizes.add(size);
        were.set(is, a);
      }
      const from = !this.#knowsNone && a.path && /-([0-9a-f]{40})(?:\.[^.]*)?$/.exec(a.path)?.[1];
      if (from) copies.set(from, a);
    }
    if (!were.size && !copies.size) return;
    for (const file of this.#ownFiles(of)) {
      try {
        const same = sizes.has(statSync(file).size) && were.get(sha1(readFileSync(file)));
        const a = same || copies.get(sha1(file)) || copies.get(sha1(relative('', file)));
        if (!a) continue;
        const now = a.body ?? readFileSync(a.path!);
        const more = !same && !readFileSync(file).equals(now);
        const masked = more ? this.#maskedFile(file, { ...a, path: file }) : same && now;
        if (masked) writeOver(file, masked);
      } catch (e) {
        process.emitWarning(
          `PlayBlocks did not take the secrets of the run out of ${file}: ${(e as Error).message}`,
          { code: 'PLAYBLOCKS_FILE' },
        );
      }
    }
  }

  /**
   * What the copy Playwright made of an attached file is called without the secrets in its name: it names the
   * copy by what the file is attached as, each sign written `-`, and by where it came from. Undefined for any
   * other file.
   */
  #copyName(a: TestResult['attachments'][number]): string | undefined {
    const file = basename(a.path!);
    const was = `${inName(this.#called.get(a) ?? a.name)}-`;
    const from = file.slice(was.length);
    return file.startsWith(was) && /^[0-9a-f]{40}(?:\.|$)/.test(from)
      ? `${inName(a.name)}-${from}`
      : undefined;
  }

  /** What a record calls its copy of an attached file (`file`: its name), or of a text attached, without the secrets in its name. */
  #keptAs(
    { name, path, contentType }: TestResult['attachments'][number],
    file = path && existsSync(path) ? basename(path) : undefined,
  ): string {
    if (file) return endOf(this.#nameOf(file));
    const ext = /gzip/.test(contentType)
      ? 'gz'
      : /json/.test(contentType)
        ? 'json'
        : /^text\//.test(contentType)
          ? 'txt'
          : 'bin';
    return `${slug(this.#nameOf(name)).slice(0, 40) || 'attachment'}.${ext}`;
  }

  /**
   * Give each such copy that name: the test is over, and no report has read it yet. One Playwright did not
   * keep (`preserveOutput`) is told by it too.
   */
  #renameCopies(attachments: TestResult['attachments']): void {
    /** One file attached twice under one name is one copy. */
    const now = new Map<string, string>();
    for (const a of attachments) {
      const was = a.path;
      const name = was && this.#called.has(a) && this.#copyName(a);
      if (name && !now.has(was)) {
        // Two names may differ in their secrets alone.
        const taken = (path: string) => existsSync(path) || [...now.values()].includes(path);
        let to = join(dirname(was), endOf(name));
        for (let n = 2; taken(to); n++) to = join(dirname(was), `${n}-${endOf(name)}`);
        now.set(was, to);
        if (existsSync(was)) {
          renameSync(was, to);
          // The report several machines' runs are merged from was told where the file is, and reads it at the end.
          if (this.#toldPaths) this.#oldNames.push({ was, now: to });
        }
      }
      if (was) a.path = now.get(was) ?? was;
    }
  }

  /**
   * A file of the project's own, attached where it stands, is not PlayBlocks' to change, and the report of
   * the shards reads each where it was told it stands. So it is told of a place in the run's folder, where
   * what the reports show of the file stands by the time it reads it.
   */
  #standIn(test: TestCase, attached: TestResult['attachments']): void {
    if (!this.#toldPaths) return;
    for (const a of attached) {
      if (!a.path || outputOf(test, a.path)) continue;
      const told = join(this.#dir, 'attached', `${this.#standIns.size}-${basename(a.path)}`);
      this.#standIns.set(a, { told, path: a.path });
      a.path = told;
    }
  }

  /** Each of these told where it stands again, for every other reader. */
  #standBack(attached: Iterable<TestResult['attachments'][number]>): void {
    for (const a of attached) {
      const s = this.#standIns.get(a);
      if (s && a.path === s.told) a.path = s.path;
    }
  }

  /** A try as every report shows it once it is over: its steps and errors, what it attached and printed, and what is noted of it. */
  #maskTry(test: TestCase, result: TestResult): void {
    this.#of = test.id;
    const each = (steps: TestStep[]): void => {
      for (const s of steps) {
        this.#maskStep(s);
        each(s.steps);
      }
    };
    each(result.steps);
    this.#maskInParts(test, result);
    result.errors.forEach((e, i) => {
      result.errors[i] = this.#mask(e);
    });
    this.#maskAttached(result.attachments);
    this.#renameCopies(result.attachments);
    this.#maskPrinted(result.stdout);
    this.#maskPrinted(result.stderr);
    // Playwright tells of a result's own since 1.52.
    const { annotations = [] }: { annotations?: Note[] } = result;
    this.#maskNotes([...test.annotations, ...annotations]);
    // Playwright's own reports tell the first of them on its own too, with the code around it.
    result.error = result.errors[0];
  }

  /** The titles of calls that type a secret together, a part of it each, as a code's boxes are filled. */
  #maskInParts(test: TestCase, result: TestResult): void {
    const all = (of: TestStep[]): TestStep[] => of.flatMap((s) => [s, ...all(s.steps)]);
    const calls = all(result.steps).flatMap((step) => {
      const word = step.category === 'pw:api' && wordTitled(step.title);
      const from = step.startTime.getTime();
      return word ? [{ step, word, from, end: from + Math.max(0, step.duration) }] : [];
    });
    const held = this.#together(calls.map((c) => c.word));
    for (const i of held) {
      const { word } = calls[i];
      const told = calls[i].step as { title: string; params?: Record<string, unknown> };
      told.title = withoutTyped(told.title, word);
      told.params &&= Object.fromEntries(
        Object.entries(told.params).map(([k, v]) => [k, v === word ? MASK : v]),
      );
      this.#inParts.set(calls[i].step, word);
      this.#masked = true;
    }
    if (held.length)
      this.#typedIn.set(test.id, [...(this.#typedIn.get(test.id) ?? []), ...inPartsOf(calls, new Set(held))]);
  }

  /**
   * A row of a try whose test typed a secret in parts, without them: in the call that types one, and in what a
   * field held meanwhile. Its times count from `start`, or are the clock's own.
   */
  #withoutParts(row: { [name: string]: any }, start = 0): void {
    const typed = this.#typedIn.get(this.#of ?? '');
    if (!typed || !row || typeof row !== 'object') return;
    const { at, t = at, d = row } = row;
    const when = typeof t === 'number' ? start + t : Date.parse(t);
    const isPart = (said: unknown) => typeof said === 'string' && howFar(typed, when, said);
    if (isPart(row.value)) row.value = MASK;
    for (const name of ['title', 'msg']) {
      const word = typeof row[name] === 'string' ? wordTitled(row[name]) : undefined;
      if (!word || !isPart(word)) continue;
      row[name] = withoutTyped(row[name], word);
      if (d.waited) d.waited = d.waited.map((line: string) => withoutTyped(line, word));
    }
    for (const change of Array.isArray(d.changes) ? d.changes : []) this.#withoutParts(change, start);
  }

  /**
   * What only a later try, or a later test, said is a secret stands in the tries before it: what the reports,
   * which are written once the run is over, tell of those is masked again, and so are the files of an earlier
   * try of the same test, and those of any test that said, attached or recorded one. A picture stays as it is:
   * only the test's own worker, which is gone, sees where in it a text shows.
   */
  #maskEarlier(): void {
    const last = new Map(this.#over.map((o) => [o.test, o]));
    this.#once = askedOnce(this.#maskWhole);
    const again = this.#over.filter((o) => {
      if (o.known === this.#learned(o.test.id)) return o.shows;
      this.#masked = false;
      const cut = this.#learnCuts(o);
      this.#maskTry(o.test, o.result);
      return (
        cut ||
        this.#masked ||
        o.shows ||
        last.get(o.test)!.known > o.known ||
        this.#shows(o.frames) ||
        this.#recorded(o)
      );
    });
    this.#once = undefined;
    if (!again.length) return;
    for (const o of again) this.#maskFiles(o);
    const pages = (tries: Over[]) => tries.map((o) => o.frames.map((f) => f.id));
    /** The tests that showed each page: two may have shown the same one, which is kept once. */
    const showed = new Map<string, Set<string>>();
    for (const { test, frames } of again)
      for (const { id } of frames) showed.set(id, (showed.get(id) ?? new Set()).add(test.id));
    const now = keepFramesAgain(this.#dir, pages(again), pages(this.#over), (f, id) =>
      [...showed.get(id)!].reduce((page, test) => {
        this.#of = test;
        return this.#mask(page);
      }, f),
    );
    // Playwright's page of the run holds them too, and the report of the shards was told them by then.
    for (const { of, id } of this.#over.flatMap((o) => o.frames)) {
      const bytes = now.get(id);
      if (!bytes) continue;
      this.#pagesNow.set(of.body!.toString('base64'), bytes.toString('base64'));
      this.#isNow(of.body!, bytes);
      of.body = bytes;
    }
  }

  /**
   * Whether a text of a run's own files holds a value told by now, or how one begins where the text was cut. A
   * shorter one stands in any row of numbers by chance: it is looked for in what a test said itself alone.
   */
  readonly #holds = (text: string): boolean =>
    this.#surely(text).length > 0 || this.#secrets.cutIn(text, SURE);

  /** Where a value of those told by now stands in a text, long enough that it is there by no chance. */
  readonly #surely = (text: string): [from: number, to: number][] =>
    this.#secrets.stretchesIn(text).filter(([from, to]) => to - from >= SURE);

  /** The words a page or a window cut a value into are secrets of their own test: none holds it by itself. */
  #learnWords(test: TestCase, words: string[]): boolean {
    if (words.length) this.#learnPart(test, { hashes: [...new Set(words)].map(hashSecret), sums: [] });
    return words.length > 0;
  }

  /**
   * Those into which a try's pages cut a value that only a later one told, by the pages kept of it and by
   * what stood round what changed on them. Whether there are any.
   */
  #learnCuts({ test, result, frames }: Over): boolean {
    const words = frames.flatMap(({ of }) => {
      const { html = '' } = JSON.parse(gunzipSync(of.body!).toString('utf8')) as { html?: string };
      return cutInPage(html, this.#surely);
    });
    const outDir = test.parent.project()?.outputDir;
    const file = outDir && eventsFile(outDir, test.id, result.retry);
    if (file && existsSync(file))
      for (const line of readFileSync(file, 'utf8').split('\n'))
        if (AROUND.test(line)) words.push(...this.#cutIn((JSON.parse(line) as StampedEvent).around));
    return this.#learnWords(test, words);
  }

  /** The words these rows of texts cut a value into. */
  #cutIn(rows: TextRow[]): string[] {
    return rows.flatMap((row) => cutInRow(row, this.#surely));
  }

  /** Whether one of these kept pages does. */
  #shows(frames: Over['frames']): boolean {
    return frames.some(({ of }) => this.#holds(gunzipSync(of.body!).toString('utf8')));
  }

  /** Whether what a try recorded, of its pages and of its calls, or a file it attached, does. */
  #recorded({ test, result, dir, kept }: Over): boolean {
    const outDir = test.parent.project()?.outputDir;
    const files: [string, string?][] = kept.map((k) => [join(dir, k.file), k.of.contentType]);
    files.push([join(dir, 'record.json')]);
    if (outDir) files.push([eventsFile(outDir, test.id, result.retry)]);
    return files.some(([file, type]) => {
      let holds = false;
      const look = (text: string) => {
        holds ||= this.#holds(text);
        return text;
      };
      try {
        if (!existsSync(file)) return false;
        // Chrome's performance trace has what nothing else of the test tells: the address of a drawn picture.
        if (file.endsWith('.gz')) return perfTraceHolds(readFileSync(file), this.#holds);
        changedFile(file, look, type);
      } catch {
        // One too long to look through is left out as the try is masked again.
        return true;
      }
      return holds;
    });
  }

  /** A file the run changed is changed in a trace that holds it too. */
  #isNow(was: Buffer, now: Buffer): void {
    this.#filesNow.set(sha1(was), now);
  }

  /**
   * The traces a test attached, Playwright's own and one it wrote itself, without the secrets, before any report
   * copies them. A test that no secret was told of leaves them as they are.
   */
  #maskTraces({ test, result, dir, kept }: Pick<Over, 'test' | 'result' | 'dir' | 'kept'>): void {
    if (this.#knowsNone) return;
    this.#of = test.id;
    const parts = this.#parts.get(test.id)?.told;
    const zips = result.attachments.filter((a) =>
      a.path ? a.path.endsWith('.zip') && existsSync(a.path) : a.body && isZip(a.body),
    );
    if (!zips.length) return;
    const saw = this.#saw(test, result);
    if (this.#clean.known !== this.#secrets.learned)
      this.#clean = { known: this.#secrets.learned, files: new Set() };
    // Playwright's own holds the others, as they were attached: it is attached last.
    for (const a of zips) {
      const copy = kept.find((k) => k.of === a);
      const own = copy && join(dir, copy.file);
      // One of the project's own is not PlayBlocks' to change: the reports show the record's copy of it, as they
      // do of one that is attached as bytes.
      const file = a.path && outputOf(test, a.path) ? a.path : own;
      if (!file) continue;
      const was = a.name === 'trace' ? undefined : (a.body ?? readFileSync(file));
      let why = 'it cannot be read';
      try {
        const changed = maskTrace(file, {
          words: this.#maskNow,
          values: (text) => {
            const whole = this.#secrets.replaceIn(maskText(text), MASK);
            return parts?.replaceIn(whole, MASK) ?? whole;
          },
          stretches: this.#stretches,
          begins: (text) => this.#secrets.begins(text) || !!parts?.begins(text),
          together: this.#together,
          attached: (text, as) => this.#maskFile(text, { ...as, path: as.name }),
          now: this.#filesNow,
          ...saw,
          told: this.#toldIn.has(result),
          grey: GREY,
          // What holds a part of a secret here is clean in another test.
          clean: parts ? new Set() : this.#clean.files,
        });
        if (changed && was) {
          this.#isNow(was, readFileSync(file));
          this.#wasSo(a, was);
        }
        if (changed && a.body) {
          copy!.was ??= a.body.toString('base64');
          a.body = readFileSync(file);
          this.#pagesNow.set(copy!.was, a.body.toString('base64'));
        } else if (changed && file === own) a.path = own;
        else if (changed && own) copyFileSync(file, own);
        if (changed !== undefined) continue;
      } catch (e) {
        why = (e as Error).message;
      }
      process.emitWarning(
        `PlayBlocks did not take the secrets of the run out of ${a.path ?? a.name}: ${why}`,
        {
          code: 'PLAYBLOCKS_TRACE',
        },
      );
    }
  }

  /** The files of a try that is over, its record's and those in the test's own output folder, masked again. */
  #maskFiles({ test, result, dir, kept }: Over): void {
    this.#of = test.id;
    const at = join(dir, 'record.json');
    const record = JSON.parse(readFileSync(at, 'utf8')) as RunRecord;
    for (const k of kept) {
      const shown = k.of.path === join(dir, k.file);
      const as = shown ? k.file.replace(/^attachments\/\d+-/, '') : undefined;
      const to = k.file.replace(/(?<=^attachments\/\d+-).*/, () => this.#keptAs(k.of, as));
      if (to === k.file) continue;
      renameSync(join(dir, k.file), join(dir, to));
      if (shown) k.of.path = join(dir, to);
      for (const a of record.attachments) if (a.file === k.file) a.file = to;
      k.file = to;
    }
    const files = [...filesIn(dir), ...this.#ownFiles({ test, result })];
    const outDir = test.parent.project()?.outputDir;
    if (outDir) files.push(eventsFile(outDir, test.id, result.retry));
    const kinds = new Map(record.attachments.map((a) => [join(dir, a.file ?? ''), a.type]));
    for (const a of result.attachments) if (a.path) kinds.set(a.path, a.contentType);
    for (const file of files) {
      // The record is written after the rest: it says where each part of the log stands.
      if (!existsSync(file) || file === at || file === join(dir, 'log.jsonl')) continue;
      const masked = this.#maskedFile(file, { path: file, contentType: kinds.get(file) });
      if (!masked) continue;
      writeOver(file, masked);
      // A file of the project's own is not PlayBlocks' to change: the reports show the record's copy of it.
      const { of } = kept.find((k) => join(dir, k.file) === file) ?? {};
      if (of?.path && !outputOf(test, of.path)) of.path = file;
    }
    for (const e of record.events) this.#withoutParts(e);
    const masked = this.#mask(record);
    const start = result.startTime.getTime();
    if (record.files)
      masked.files = keepLogAgain(dir, masked.files!, (entries) => {
        for (const e of entries) this.#withoutParts(e, start);
        return this.#mask(entries);
      });
    writeFileSync(at, JSON.stringify(masked, null, 1));
    this.#historyDb()?.again(record.id, (json) => maskedJson(json, this.#maskWords));
  }

  /**
   * Which pages of the test PlayBlocks watched, and when one of them showed a secret, by what the test's events
   * say of its words: in a change for a moment, in a page that was kept until the next one of that tab.
   */
  #saw(test: TestCase, result: TestResult): { seen: Seen[]; watched: Set<string> } {
    const outDir = test.parent.project()?.outputDir;
    const file = outDir && eventsFile(outDir, test.id, result.retry);
    const events =
      file && existsSync(file)
        ? readFileSync(file, 'utf8')
            .split('\n')
            .filter((line) => /^\{"type":"(?:delta|frame|watched)"/.test(line))
            .map((line) => JSON.parse(line) as StampedEvent)
        : [];
    const says = (words: unknown) => this.#maskNow(JSON.stringify(words ?? '')).includes(MASK);
    const seen: Seen[] = events
      .filter((e) => e.type === 'delta')
      .flatMap((e) => (e.changes as { t: number; text?: string }[]).filter((c) => says(c.text)))
      .map(({ t }) => ({ at: t, from: t, until: t }));
    /** When a change first told of one: what no change tells of may have stood there all the time. */
    const came = Math.min(...seen.map((s) => s.at));
    const frames = events.filter((e) => e.type === 'frame').sort((a, b) => a.at - b.at);
    for (const tab of new Set(frames.map((e) => e.tab))) {
      const kept = frames.filter((e) => e.tab === tab).map((e) => ({ at: e.at, says: says(e.words) }));
      kept.forEach(({ at, says }, i) => {
        if (!says) return;
        const before = kept.slice(0, i).findLast((f) => !f.says)?.at ?? -Infinity;
        const until = kept.slice(i).find((f) => !f.says)?.at ?? Infinity;
        seen.push({ at, from: came <= at ? Math.max(before, came) : before, until });
      });
    }
    return {
      seen,
      watched: new Set(events.flatMap((e) => (e.type === 'watched' && e.page ? [String(e.page)] : []))),
    };
  }

  /** What the test's worker has told of secrets since it was last asked: a value is told before it is used. */
  #learnSoFar(test: TestCase, result: TestResult): void {
    this.#of = test.id;
    const st = this.#attempts.get(result);
    const outDir = test.parent.project()?.outputDir;
    if (!st || !outDir) return;
    const file = eventsFile(outDir, test.id, result.retry);
    const size = statSync(file, { throwIfNoEntry: false })?.size ?? 0;
    const from = st.read ?? 0;
    if (size <= from) return;
    const bytes = Buffer.alloc(size - from);
    const fd = openSync(file, 'r');
    try {
      readSync(fd, bytes, 0, bytes.length, from);
    } finally {
      closeSync(fd);
    }
    // A row still being written is read the next time.
    const whole = bytes.lastIndexOf(10) + 1;
    st.read = from + whole;
    for (const line of bytes.subarray(0, whole).toString('utf8').split('\n'))
      if (line.startsWith('{"type":"secrets"')) this.#learnIn(test, result, JSON.parse(line) as StampedEvent);
  }

  /** The same of what the worker of a try tells. */
  #learnIn(test: TestCase, result: TestResult, e: StampedEvent): void {
    this.#learn(test, e);
    if (e.hashes) this.#toldIn.add(result);
    if (e.in) this.#folders.set(result, String(e.in));
  }

  onStepBegin(test: TestCase, result: TestResult, step: TestStep): void {
    this.#learnSoFar(test, result);
    const st = this.#attempts.get(result);
    if (st) this.#began(test, st, step);
    this.#maskStep(step);
  }

  #began(test: TestCase, st: AttemptState, step: TestStep): void {
    const around = tellsTitles(this.#launch.versions.playwright ?? '') && step.parent;
    const above = around && st.titles.get(around);
    const titles = above ? `${above} > ${step.title}` : step.title;
    st.titles.set(step, titles);
    if (step.category === 'pw:api' && wordTitled(step.title)) {
      const typing = this.#typing.get(test.id);
      if (typing) typing.push(step);
      else this.#typing.set(test.id, [step]);
    }
    if (STEP.test(step.category)) st.begun.push(step);
    if (step.category === 'test.step' && step.location) st.byRef.set(st.refOf(step.location, titles), step);
  }

  /** Whether nothing the run holds is known to be a secret: then nothing is looked for. */
  get #knowsNone(): boolean {
    return !this.#secrets.size && !this.#parts.size && !maskedValues().length;
  }

  /**
   * A file as the run may keep it, its secrets masked; undefined where it may as it is. Of the packed ones
   * Chrome's performance trace is looked into, where a secret was told since the worker wrote it.
   */
  #maskedFile(file: string, kind: TextKind): Buffer | undefined {
    return this.#orLeftOut(basename(file), () =>
      file.endsWith('.gz')
        ? this.#maskedPerf(file)
        : changedFile(file, (text) => this.#maskFile(text, kind), kind.contentType),
    );
  }

  #maskedPerf(file: string): Buffer | undefined {
    // It is masked some time before it is written.
    if (statSync(file).mtimeMs - 2000 > this.#toldAt) return undefined;
    const bytes = readFileSync(file);
    const is = sha1(bytes);
    const known = this.#learned(this.#of ?? '');
    if (this.#unpacked.is !== is || this.#unpacked.known !== known) {
      const now = maskedPerfTrace(bytes, this.#stretches, (json) => maskedJson(json, this.#maskWords));
      this.#unpacked = { is, known, ...(now ? { now } : {}) };
      if (now) this.#isNow(bytes, now);
    }
    return this.#unpacked.now;
  }

  /**
   * What `look` makes of an attached thing. One that cannot be looked through (it is longer than there is room
   * for) is left out: these words stand in its place, and a warning says so. It costs its test no more than that.
   */
  #orLeftOut(what: string, look: () => Buffer | undefined): Buffer | undefined {
    try {
      return look();
    } catch (e) {
      const said = `PlayBlocks could not look for the secrets of the run in ${what} and left it out: ${(e as Error).message}`;
      process.emitWarning(said, { code: 'PLAYBLOCKS_FILE' });
      return Buffer.from(`${said}\n`);
    }
  }

  /** A text without its secrets, by its kind; the runner's own page of a failure was masked by nobody yet. */
  #maskFile(text: string, kind: TextKind): string {
    // A tag of PlayBlocks' own in it is shown as what it stands for.
    if (this.#knowsNone && !text.includes('[~')) return text;
    if (/\.(ndjson|jsonl)$/.test(kind.path ?? '')) return this.#maskRows(text);
    if (mayBeJson(kind)) return maskedJson(text, this.#maskWords);
    // The runner's own page of a failure names nothing of PlayBlocks'.
    return kind.name === 'error-context' ? this.#maskWords(text) : this.#mask(text);
  }

  /** A file's own name without the secrets in it: the name it is kept under, and the record tells. */
  #nameOf(file: string): string {
    return this.#mask(file).replaceAll(MASK, '-');
  }

  /**
   * Whether the runner's own picture of a page may show a masked value and nothing painted it over: the
   * test's worker looked at those taken as the test ended, and not at one of a browser the test closed
   * itself, nor at any where it was cut off. A plain test, which notes no network as it begins, is
   * not PlayBlocks' to cover.
   */
  #uncovered(path: string, events: StampedEvent[]): boolean {
    if (!RUNNERS_PICTURE.test(path)) return false;
    const covered = events.find((e) => e.type === 'covered');
    if (!covered)
      return this.#secrets.size + this.#parts.size > 0 && events.some((e) => e.type === 'network');
    return covered.hides && !covered.pictures.includes(basename(path));
  }

  /** The runner's view of a page without what its secret fields held: a field's line loses its whole value. */
  #withoutHeld(text: string): string {
    if (!this.#held.size) return text;
    const holds = (word: string) => this.#held.has(word);
    const without = (words: string) => this.#held.replaceIn(words, '[redacted]');
    return text
      .split('\n')
      .map((line) => {
        const [, field, value] =
          /^(\s*- [a-z]+(?: "(?:[^"\\]|\\.)*")?(?: \[[^\]]*\])*: )(.*)$/.exec(line) ?? [];
        if (field)
          return value.match(WORD)?.some(holds) || without(value) !== value ? `${field}[redacted]` : line;
        return without(line).replace(WORD, (word) => (holds(word) ? '[redacted]' : word));
      })
      .join('\n');
  }

  /** Mask a file of JSON rows, each value as it is and not as JSON writes it (a quote in a sentence). */
  #maskRows(text: string): string {
    return text
      .split('\n')
      .map((line) => {
        try {
          if (!line.trim()) return line;
          const row = JSON.parse(line);
          this.#withoutParts(row);
          return JSON.stringify(this.#mask(row));
        } catch {
          return this.#mask(line);
        }
      })
      .join('\n');
  }

  onBegin(config: FullConfig, suite: Suite): void {
    const begun = Date.now();
    this.#blobs = () => blobReports(config, begun);
    this.#root = resolve(
      this.#opts.rootDir ?? (config.configFile ? dirname(config.configFile) : process.cwd()),
    );
    this.#toldPaths = config.reporter.some(([name]) => name === 'blob');
    const out = process.env.PLAYBLOCKS_RESULTS_DIR ?? this.#opts.outputDir ?? join(this.#root, RESULTS_DIR);
    // PlayBlocks' own run setup (global setup) gave the run its id before anything else ran.
    const prepared = process.env.PLAYBLOCKS_RUN_PREPARED;
    const id = prepared && prepared === process.env.PLAYBLOCKS_LAUNCH_ID ? prepared : newLaunchId();
    // The workers start after this: they can find this run's own launch folder, and know how many
    // tests the run holds (a Workbench run of one test is dense, of several light).
    process.env.PLAYBLOCKS_LAUNCH_ID = id;
    // What its workers tell of secrets is keyed by this run alone.
    process.env[RUN_KEY] = randomBytes(32).toString('hex');
    // Those the reporter knows itself, by their letters too.
    this.#secrets.add({ letters: lettersToldOf(maskedValues().map((m) => m.value)) });
    process.env.PLAYBLOCKS_RUN_TESTS = String(suite.allTests().length);
    // Every test starts clean: nothing a run kept for reuse carries to the next run.
    this.#shared = ['.reuse', '.run-store'].map((d) => join(resolve(this.#root, out), d));
    this.#dropShared();
    this.#dir = join(resolve(this.#root, out), id);
    mkdirSync(this.#dir, { recursive: true });
    const gitAt = Date.now();
    const g = gitInfo(this.#root);
    const gitMs = Date.now() - gitAt;
    const changes = maskText(g?.diff ?? '');
    if (g?.dirty) writeFileSync(join(this.#dir, 'changes.diff'), changes);
    this.#launch = {
      v: 1,
      id,
      startedAt: new Date().toISOString(),
      rootDir: this.#root,
      cwd: process.cwd(),
      argv: process.argv.slice(2),
      ...(process.env.PLAYBLOCKS_SUITE ? { suite: process.env.PLAYBLOCKS_SUITE } : {}),
      ...(process.env.PLAYBLOCKS_SANDBOX ? { sandbox: process.env.PLAYBLOCKS_SANDBOX } : {}),
      git: g
        ? {
            commit: g.commit,
            branch: g.branch,
            dirty: g.dirty,
            diffFile: g.dirty ? 'changes.diff' : undefined,
            ...(changes !== g.diff ? { diffMasked: true } : {}),
            root: g.root,
          }
        : undefined,
      versions: { node: process.versions.node, playwright: config.version, playblocks: pkgVersion() },
      config: maskDeep({
        timeout: config.projects[0]?.timeout,
        workers: config.workers,
        retries: config.projects[0]?.retries,
        projects: config.projects.map((p) => ({
          name: p.name,
          testDir: toPosix(relative(this.#root, p.testDir)),
          use: p.use,
        })),
      }),
      rerunOf: process.env.PLAYBLOCKS_RERUN_OF || undefined,
      name: process.env.PLAYBLOCKS_LAUNCH_NAME || basename(this.#root) || 'run',
      initiator: initiatorOf(),
      pid: process.pid,
      timing: { gitMs },
    };
    const useLibrary = process.env.PLAYBLOCKS_LIBRARY
      ? process.env.PLAYBLOCKS_LIBRARY !== '0'
      : this.#opts.library !== false;
    if (useLibrary) {
      const root = this.#root;
      const written = [resolve(root, out), ...config.projects.map((p) => p.outputDir)];
      const openAt = Date.now();
      this.#lib = openLibrary(root)
        .then((lib) => {
          const snapAt = Date.now();
          if (this.#launch.timing) this.#launch.timing.libraryOpenMs = snapAt - openAt;
          const s = snapshotLaunch(lib, { id, root, launch: { id }, written });
          if (this.#launch.timing) this.#launch.timing.librarySnapshotMs = Date.now() - snapAt;
          this.#launch.library = { commit: s.commit, versioned: lib.versioned };
          return lib;
        })
        .catch((e) => {
          this.#launch.library = { error: (e as Error).message };
          return undefined;
        });
    }
    for (const t of suite.allTests()) {
      if (!this.#specText.has(t.location.file) && existsSync(t.location.file)) {
        this.#specText.set(t.location.file, maskText(readFileSync(t.location.file, 'utf8')));
      }
    }
    this.#writeLaunch();
  }

  #writeLaunch(): void {
    this.#of = undefined;
    writeFileSync(join(this.#dir, 'launch.json'), JSON.stringify(this.#mask(this.#launch), null, 1));
  }

  onTestBegin(test: TestCase, result: TestResult): void {
    this.#attempts.set(result, newAttempt());
    if (!this.#knownAt.has(test.id)) this.#knownAt.set(test.id, this.#learned(test.id));
  }

  onStepEnd(test: TestCase, result: TestResult, step: TestStep): void {
    this.#of = test.id;
    const st = this.#attempts.get(result);
    if (!st) return;
    const attached = result.attachments.slice(st.attached);
    st.attached = result.attachments.length;
    // Why it was skipped may name one too.
    const says = !!step.error || !!step.annotations?.length;
    if (says || attached.length) this.#learnSoFar(test, result);
    if (says) this.#maskStep(step);
    // The report that is merged from several machines is told of them now.
    if (!this.#knowsNone) this.#maskAttached(attached);
    this.#standIn(test, attached);
    if (step.category === 'pw:api') {
      // Every Playwright call through the reporter's public steps: its title, source line,
      // time and error; the call's waiting log is added from a trace when the project keeps one.
      st.pw ??= [];
      // Calls made straight in the test, and actions anywhere; PlayBlocks' own reads inside its
      // steps (evaluate, screenshot, waits) stay out of the log as noise.
      const where = step.location ? toPosix(relative(this.#root, step.location.file)) : '';
      const own =
        (step.parent?.category === 'test.step' ||
          step.parent?.category === 'fixture' ||
          !step.location ||
          /(^|\/)node_modules\//.test(where)) &&
        !PW_ACTION.test(step.title);
      if (!own && st.pw.length < 2000)
        st.pw.push({
          at: step.startTime.getTime(),
          title: step.title,
          ms: step.duration,
          ...(step.location
            ? { loc: `${toPosix(relative(this.#root, step.location.file))}:${step.location.line}` }
            : {}),
          ...(step.error ? { err: step.error.message?.replace(ANSI, '').split('\n')[0] } : {}),
          ...(step.parent ? { in: step.parent } : {}),
        });
    }
  }

  /**
   * The attempt's steps as its record keeps them, and each one's number there. A check of Playwright's own is
   * one where the test's code makes it and it failed (a soft failure is told to Playwright by one of
   * PlayBlocks'); what stands in any other is of the step around it. A step the test was cut off in never
   * ended: it ran until the test did, and failed by what the test says of it.
   */
  #stepsOf(
    st: AttemptState,
    result: TestResult,
  ): {
    steps: StepRecord[];
    numberOf: (step: TestStep | undefined) => number | undefined;
    /** The stack of each one's error, in their order. */
    stacks: (string | undefined)[];
  } {
    const stacks: (string | undefined)[] = [];
    const number = new Map<TestStep, number>();
    const numberOf = (step: TestStep | undefined): number | undefined => {
      for (let s = step; s; s = s.parent) if (number.has(s)) return number.get(s);
      return undefined;
    };
    const ended = result.startTime.getTime() + result.duration;
    const cutOff = /^(timedOut|interrupted)$/.test(result.status);
    const errors = result.errors.map(lineOf);
    const cut = errors.find((e) => !st.begun.some((s) => s.error && lineOf(s.error) === e));
    const steps = st.begun
      .filter((s) => s.category === 'test.step' || (s.error && !isOwnCode(s.location?.file ?? '')))
      .map((step, i): StepRecord => {
        const around = numberOf(step.parent);
        number.set(step, i + 1);
        stacks.push(step.error?.stack?.replace(ANSI, ''));
        const { title, location } = step;
        const start = step.startTime.getTime();
        const running = step.duration < 0;
        const file = location ? toPosix(relative(this.#root, location.file)) : undefined;
        return {
          ...(file && location ? { id: stepId(file, location.line, title), file, line: location.line } : {}),
          hash: shortHash(title),
          path: step.titlePath().join(' > '),
          title,
          ...(around ? { in: around } : {}),
          cat: step.category,
          start,
          ms: running ? Math.max(0, ended - start) : step.duration,
          ok: !step.error && !(running && cutOff),
          err: step.error ? lineOf(step.error) : running && cutOff ? cut : undefined,
        };
      });
    return { steps, numberOf, stacks };
  }

  #readEvents(test: TestCase, result: TestResult): StampedEvent[] {
    const outDir = test.parent.project()?.outputDir;
    if (!outDir) return [];
    const file = eventsFile(outDir, test.id, result.retry);
    if (!existsSync(file)) return [];
    const events: StampedEvent[] = [];
    const around: TextRow[] = [];
    this.#held.clear();
    const text = readFileSync(file, 'utf8');
    for (const line of text.split('\n')) {
      if (!line.trim()) continue;
      try {
        const e = JSON.parse(line) as StampedEvent;
        if (e.type === 'secrets') this.#learnIn(test, result, e);
        else if (e.type === 'watched') this.#folders.set(result, String(e.in));
        else if (e.type === 'around') around.push(...e.around);
        else events.push(e);
      } catch {}
    }
    // What a later line of the test said is a secret may have been cut there before.
    if (this.#secrets.size) this.#learnWords(test, this.#cutIn(around));
    // An event may be written before what it holds is known to be a secret (a step's own sentence): the
    // test's output folder keeps none in clear text, nor what was told of them, which is read by now.
    if (!this.#knowsNone) {
      this.#maskInParts(test, result);
      writeFileSync(file, this.#maskRows(text.replace(/^\{"type":"secrets".*\n/gm, '')));
    }
    // A picture painted over at the test's end is another file now.
    const now = new Map(events.flatMap((e) => (e.type === 'repainted' ? [[e.img, e.hash]] : [])));
    return events
      .filter((e) => e.type !== 'repainted')
      .map((e) => (now.has(e.img) ? { ...e, img: now.get(e.img) } : e));
  }

  /** The rows of its pages that a test writes as they come, in its own folder: it attaches a copy as it ends. */
  #pageRows(result: TestResult): string | undefined {
    const file = join(this.#folders.get(result) ?? '', 'watch.ndjson');
    return this.#folders.has(result) && existsSync(file) ? file : undefined;
  }

  onTestEnd(test: TestCase, result: TestResult): void {
    this.#of = test.id;
    const st = this.#attempts.get(result) ?? newAttempt();
    this.#attempts.delete(result);
    this.#standBack(result.attachments);
    const outcome = test.outcome();
    if (result.status === 'passed') this.#counts.passed++;
    else if (result.status === 'skipped') this.#counts.skipped++;
    else if (result.status === 'timedOut') this.#counts.timedOut++;
    else if (result.status === 'interrupted') this.#counts.interrupted++;
    else this.#counts.failed++;
    if (outcome === 'flaky' && result.status === 'passed') this.#counts.flaky++;

    const events = this.#readEvents(test, result);
    // What was told of a secret only after a step that named it.
    if (!this.#knowsNone) this.#maskTry(test, result);
    // What a step did names it as the record's own list has it.
    const { steps, numberOf, stacks } = this.#stepsOf(st, result);
    for (const e of events) {
      const n = numberOf(st.byRef.get(e.stepRef));
      delete e.stepRef;
      if (n) Object.assign(e, { step: steps[n - 1].path, st: n });
    }
    // Playwright's calls join the events as pw entries, with the waiting log from a trace if any.
    if (st.pw?.length) {
      const trace = result.attachments.find((a) => a.name === 'trace' && a.path)?.path;
      const waits = trace ? traceWaitLogs(trace, st.pw) : undefined;
      if (waits?.note) console.log(`PlayBlocks: ${waits.note}`);
      for (const [k, c] of st.pw.entries()) {
        const n = numberOf(c.in);
        events.push({
          type: 'pw',
          at: c.at,
          step: n ? steps[n - 1].path : '',
          ...(n ? { st: n } : {}),
          // Masked while a secret in it is whole.
          title: toldShort(this.#maskWords(c.title), 160),
          ms: c.ms,
          ...(c.loc ? { loc: c.loc } : {}),
          ...(c.err ? { err: c.err } : {}),
          ...(waits?.calls[k]?.length
            ? { waited: waits.calls[k].map((l) => toldShort(this.#mask(l), 200)) }
            : {}),
        });
      }
    }
    for (const e of events) this.#withoutParts(e);
    const entities: EntityRecord[] = events
      .filter((e) => e.type === 'entity')
      .map((e) => ({
        kind: String(e.kind),
        id: String(e.id),
        attrs: e.attrs as Record<string, unknown>,
        use: (e.use as EntityRecord['use']) ?? 'mention',
        step: e.step,
        ...(e.st ? { st: e.st } : {}),
        at: e.at,
      }));
    const ids = entities.map((e) => e.id);
    const errors: ErrorRecord[] = [
      ...events
        .filter((e) => e.type === 'error')
        .map((e) => ({
          msg: String(e.msg),
          scope: e.scope as ErrorScope,
          step: e.step,
          ...(e.st ? { st: e.st } : {}),
        })),
      ...result.errors.map((e) => {
        const msg = (e.message ?? e.value ?? 'error').replace(ANSI, '').split('\n').slice(0, 12).join('\n');
        return {
          msg,
          scope: classifyError(msg, ids),
          loc: e.location
            ? `${toPosix(relative(this.#root, e.location.file))}:${e.location.line}`
            : undefined,
        };
      }),
    ];

    const dirName = `${slug(test.title)}-${testKey(test.id).slice(0, 8)}-r${result.retry}`;
    const dir = join(this.#dir, dirName);
    mkdirSync(dir, { recursive: true });
    const attachments: RunRecord['attachments'] = [];
    const frames: Over['frames'] = [];
    const kept: Over['kept'] = [];
    let trace: string | undefined;
    const rows = this.#pageRows(result);
    // One that was cut off, with its worker, attached none: they stand there as they were written.
    if (rows && !result.attachments.some((a) => a.name === 'watch.ndjson')) {
      const masked = this.#maskedFile(rows, { path: rows });
      if (masked) writeFileSync(rows, masked);
    }
    for (const a of result.attachments) {
      if (a.name === 'trace' && a.path) {
        trace = toPosix(relative(dir, a.path));
        continue;
      }
      // Kept pages (frames) and what their drawings use are stored once per launch, by their content
      // (frames/<id>.json.gz, assets/<name>); the run log's frame entries name them.
      if (a.body && a.name.startsWith('frame: ')) {
        try {
          frames.push({ of: a, id: storeFrame(this.#dir, a.body) });
        } catch (e) {
          process.emitWarning(`PlayBlocks kept no page for ${test.title}: ${(e as Error).message}`, {
            code: 'PLAYBLOCKS_FRAME',
          });
        }
        continue;
      }
      if (a.body && a.name.startsWith('asset: ')) {
        storeAsset(this.#dir, a.name.slice(7), a.body);
        continue;
      }
      // The pictures the log names are stored once per launch, by the hash of their bytes (shots/<id>.png).
      if (
        a.path &&
        existsSync(a.path) &&
        LOGGED_PICTURE.test(a.name) &&
        /^image\/(png|jpeg)$/.test(a.contentType)
      ) {
        const ext = a.contentType === 'image/png' ? 'png' : 'jpg';
        const id = storePicture(this.#dir, readFileSync(a.path), ext);
        attachments.push({ name: a.name, file: `../shots/${id}.${ext}`, type: a.contentType });
        continue;
      }
      // The profile of PlayBlocks' own process stands in the run's folder under its own name.
      if (a.path && existsSync(a.path) && /^own\.\w+profile$/.test(a.name)) {
        copyFileSync(a.path, join(dir, a.name));
        attachments.push({ name: a.name, file: a.name, type: a.contentType });
        continue;
      }
      if (a.path && existsSync(a.path) && this.#uncovered(a.path, events)) {
        this.#isNow(readFileSync(a.path), GREY);
        writeOver(a.path, GREY);
      }
      if (a.path && existsSync(a.path)) {
        const name = `${attachments.length}-${this.#keptAs(a)}`;
        mkdirSync(join(dir, 'attachments'), { recursive: true });
        const target = join(dir, 'attachments', name);
        const masked = this.#maskedFile(a.path, a);
        if (masked) {
          writeFileSync(target, masked);
          this.#wasSo(a, readFileSync(a.path));
          // The test's own output folder keeps no clear-text secrets either (error-context.md).
          // A file of the project's own is not PlayBlocks' to change: the reports show the record's copy of it.
          if (outputOf(test, a.path)) writeOver(a.path, masked);
          else a.path = target;
        } else copyFileSync(a.path, target);
        // Playwright's page of the failure shows what a password field holds; the record's copy does not.
        if (a.name === 'error-context')
          writeFileSync(target, this.#withoutHeld(readFileSync(target, 'utf8')));
        attachments.push({ name: a.name, file: `attachments/${name}`, type: a.contentType });
        kept.push({ of: a, file: `attachments/${name}` });
      } else if (a.body) {
        // Attached as bytes (a note): kept as a file like the others.
        const name = `${attachments.length}-${this.#keptAs(a)}`;
        mkdirSync(join(dir, 'attachments'), { recursive: true });
        const target = join(dir, 'attachments', name);
        writeFileSync(target, a.body);
        attachments.push({ name: a.name, file: `attachments/${name}`, type: a.contentType });
        kept.push({ of: a, file: `attachments/${name}` });
      }
    }
    this.#maskTraces({ test, result, dir, kept });
    this.#maskOwn({ test, result });

    // The failure recording: its folder is copied whole, so the flip-book's frames and
    // the trace stay next to the page that shows them.
    const diag = result.attachments.find((a) => a.name.startsWith('diagnosis: ') && a.path)?.path;
    if (diag) {
      // Playwright copies attachments into <output>/attachments/; the folder sits in <output>.
      let out = dirname(diag);
      if (basename(out) === 'attachments' || basename(out) === 'diagnosis') out = dirname(out);
      const from = join(out, 'diagnosis');
      if (existsSync(from)) {
        for (const path of filesIn(from)) {
          const masked = this.#maskedFile(path, { path });
          if (masked) writeOver(path, masked);
        }
        cpSync(from, join(dir, 'diagnosis'), { recursive: true });
      }
    }

    // The illustrated report: the test's captioned screenshots, in order.
    const captioned = attachments.filter((a) => a.file && a.name.startsWith('screenshot: '));
    if (captioned.length)
      writeFileSync(join(dir, 'illustrated.html'), illustrated(test.title, result.status, captioned));

    const spec = this.#specText.get(test.location.file) ?? '';
    if (spec) writeFileSync(join(dir, 'spec.ts'), spec);
    const parent = /^\/\/ playblocks-branch-of: (\S+)/m.exec(spec)?.[1];
    const record: RunRecord = {
      v: 1,
      id: `${this.#launch.id}/${dirName}`,
      launch: this.#launch.id,
      test: {
        id: test.id,
        title: test.title,
        titlePath: posixFileTitle(test.titlePath().filter(Boolean), test.parent.project()?.name ?? ''),
        file: toPosix(relative(this.#root, test.location.file)),
        line: test.location.line,
        project: test.parent.project()?.name ?? '',
      },
      retry: result.retry,
      status: result.status,
      expected: test.expectedStatus,
      ok: result.status === test.expectedStatus,
      startedAt: result.startTime.toISOString(),
      ms: result.duration,
      steps,
      errors,
      entities,
      logs: events
        .filter((e) => e.type === 'log')
        .map((e) => ({
          at: e.at,
          msg: String(e.msg),
          level: e.level as string,
          step: e.step,
          ...(e.st ? { st: e.st } : {}),
        })),
      // The words of each kept page stand beside the record (`screen.jsonl`), not in it.
      events: events
        .filter((e) => !['entity', 'log', 'error'].includes(e.type))
        .map((e) => (e.type === 'frame' ? { ...e, words: undefined } : e)),
      attachments,
      trace,
      parent,
      rerunOf: this.#launch.rerunOf,
      // Conditions the test ran under are tags too (a pinned built-in profile of another version),
      // so the dashboard and agents see the state the test ran in.
      tags: [
        ...new Set([
          ...test.tags,
          ...events.filter((e) => e.type === 'tag' && typeof e.tag === 'string').map((e) => String(e.tag)),
        ]),
      ],
      flags: events
        .filter((e) => e.type === 'flag' || e.type === 'tag')
        .map((e) => ({ condition: String(e.condition), detail: String(e.detail), step: e.step })),
      launchName: this.#launch.name,
      ...densityOf(events),
      machine: {
        name: process.env.PLAYBLOCKS_MACHINE ?? hostname(),
        remote: !!process.env.PLAYBLOCKS_MACHINE,
      },
    };
    // The layered log, pictures, signals, analysis and summary. Never fails the run.
    try {
      const ev = writeEvidence(
        {
          launchDir: this.#dir,
          runDir: dir,
          runId: record.id,
          ptr: runPointer(test.id, result.retry),
          launch: this.#launch.id,
          test: { id: test.id, title: test.title },
          status: result.status,
          startedAt: result.startTime.getTime(),
          ms: result.duration,
          steps: steps.map((x, i) => ({
            title: this.#mask(x.title),
            ...(x.in ? { in: x.in } : {}),
            start: x.start,
            ms: x.ms,
            ok: x.ok,
            ...(x.err ? { err: this.#mask(x.err) } : {}),
            ...(stacks[i] ? { stack: this.#mask(stacks[i]) } : {}),
            ...(x.id ? { id: x.id } : {}),
          })),
          numberOf: (ref) => numberOf(st.byRef.get(ref)),
          events: this.#mask(events) as Record<string, unknown>[],
          errors: result.errors.map((e) => ({
            msg: this.#mask(lineOf(e)),
            ...(e.stack ? { stack: this.#mask(e.stack.replace(ANSI, '')) } : {}),
          })),
          watchFile: attachments.find((a) => a.name === 'watch.ndjson' && a.file)?.file
            ? join(dir, attachments.find((a) => a.name === 'watch.ndjson')!.file!)
            : undefined,
          machine: record.machine?.name,
          branch: this.#launch.git?.branch,
        },
        this.#templates,
        this.#historyDb(),
      );
      record.summary = ev.summary as unknown as Record<string, unknown>;
      record.files = ev.files;
      if (result.status !== 'passed' && result.status !== 'skipped') {
        this.#failedLines.push(...ev.lines.map((line) => ({ of: test.id, line })));
        if (process.env.PLAYBLOCKS_QUIET_SUMMARY !== '1') process.stdout.write(`${ev.lines.join('\n')}\n`);
      }
      for (const h of ev.hits) this.#signalCounts.set(h.sig, (this.#signalCounts.get(h.sig) ?? 0) + 1);
      if (ev.entries.some((e) => e.k === 'error' && e.sig)) {
        const sig = ev.entries.find((e) => e.k === 'error' && e.sig)!.sig!;
        const g = this.#groups.get(sig) ?? {
          tests: new Set<string>(),
          first: record.startedAt,
          of: test.id,
          msg: ev.entries.find((e) => e.sig === sig)!.msg,
        };
        g.tests.add(test.title);
        this.#groups.set(sig, g);
      }
    } catch (e) {
      record.files = { error: `the log could not be written: ${(e as Error).message}` };
    }
    const masked = this.#mask(record);
    // Written whole or not at all: a reader (the dashboard, a test reading results) never sees half
    // a file ("Unexpected end of JSON input").
    writeFileSync(join(dir, 'record.json.tmp'), JSON.stringify(masked, null, 1));
    renameSync(join(dir, 'record.json.tmp'), join(dir, 'record.json'));
    const known = this.#learned(test.id);
    this.#over.push({ test, result, dir, frames, kept, known, shows: this.#shows(frames) });
    this.#standIn(test, result.attachments.slice(st.attached));
    // Whole-run mode: the finished test's records go back to the initiator now.
    if (process.env.PLAYBLOCKS_RUN_MAP)
      void later(() => import('./streamback.ts'))
        .then((m) => m.streamBack(this.#dir, dir))
        .catch((e) =>
          console.log(`PlayBlocks: records not streamed back (kept here): ${(e as Error).message}`),
        );
    // Publishing is run-wide (the root profile or the launch block): the run's publish and the
    // local dashboard wait for the run's end.
    for (const e of events) {
      if (e.type !== 'publish') continue;
      if (e.local) this.#localDashboard = true;
      else this.#runPublish.set(`${e.to}|${e.token ?? ''}`, e);
    }
  }

  /** Each try that is over as its record tells it now. */
  *#finished(): Generator<FinishedRun> {
    for (const { dir } of this.#over) {
      const record = JSON.parse(readFileSync(join(dir, 'record.json'), 'utf8')) as RunRecord;
      const attachments = record.attachments.flatMap(({ file, type }) =>
        file ? [{ file: join(dir, file), type }] : [],
      );
      yield { record, attachments };
    }
  }

  /** What the run's tests hand each other through files: values and logins as they are, secrets too. */
  #dropShared(): void {
    for (const d of this.#shared) rmSync(d, { recursive: true, force: true });
  }

  async onEnd(result: FullResult): Promise<void> {
    // Its last test is over, so nobody reads it again.
    this.#dropShared();
    this.#standBack(this.#standIns.keys());
    this.#maskEarlier();
    // A trace holds more than its test's record says.
    for (const o of this.#over) {
      if (o.known === this.#learned(o.test.id)) continue;
      this.#maskTraces(o);
      this.#maskOwn(o);
    }
    this.#maskLedger();
    // The report that reads these files now finds them where it was told, without the secrets in them: one that
    // lost its name twice under each it had.
    for (const { was, now } of this.#oldNames.toReversed()) if (existsSync(now)) copyFileSync(now, was);
    if (this.#standIns.size) mkdirSync(join(this.#dir, 'attached'), { recursive: true });
    for (const [{ path }, { told }] of this.#standIns) if (existsSync(path!)) copyFileSync(path!, told);
    this.#launch.endedAt = new Date().toISOString();
    this.#launch.status = result.status;
    this.#launch.counts = this.#counts;
    this.#hist?.close();
    // The launch summary: failed tests (up to 10), failure groups and signal counts.
    const failed = this.#failedLines.filter(({ line }) => line.startsWith('FAIL '));
    /** A line as the test it is of tells it. */
    const said = (of: string, line: string) => {
      this.#of = of;
      return this.#mask(line);
    };
    this.#launch.overview = {
      failed: failed.slice(0, 10).map(({ of, line }) => said(of, line)),
      ...(failed.length > 10 ? { more: failed.length - 10 } : {}),
      groups: [...this.#groups].map(([sig, g]) => ({
        sig,
        tests: g.tests.size,
        first: g.first,
        msg: toldShort(said(g.of, g.msg), 120),
      })),
      signals: Object.fromEntries(this.#signalCounts),
    };
    // The run's health checks and summary, from PlayBlocks' run setup and teardown.
    try {
      const h = join(this.#dir, 'health.json');
      if (existsSync(h)) this.#launch.health = JSON.parse(readFileSync(h, 'utf8'));
      const sm = join(this.#dir, 'summary.txt');
      if (existsSync(sm)) this.#launch.summary = readFileSync(sm, 'utf8').trim();
    } catch {}
    if (this.#lib) {
      const waitAt = Date.now();
      const lib = await this.#lib;
      // Every secret of the run is known and masked by now: what the library is given stays in its history.
      try {
        if (lib) addRuns(lib, this.#launch.id, this.#finished());
      } catch (e) {
        this.#launch.library = { ...this.#launch.library, error: (e as Error).message };
      }
      if (this.#launch.timing) this.#launch.timing.endWaitMs = Date.now() - waitAt;
      lib?.close();
    }
    this.#writeLaunch();
    // The run's publishes, after the launch is complete; a failure is noted, never fails the run.
    for (const e of this.#runPublish.values()) this.#queuePublish(e);
    if (this.#localDashboard) this.#queueCli({ to: 'local dashboard', level: 'run' }, ['dashboard', 'build']);
    await this.#publishing;
    if (this.#launch.publish?.length) this.#writeLaunch();
  }

  /**
   * What the run added to the ledger, asked once more: a later line may have told that a secret stands in it, and
   * it outlives the run and goes where that is published.
   */
  #maskLedger(): void {
    if (this.#knowsNone) return;
    for (const file of ledgerFiles(this.#launch.id)) {
      const masked = this.#maskedFile(file, { path: file });
      if (masked) writeOver(file, masked);
    }
  }

  /** Every report is written now, and each secret of the run told. */
  onExit(): Promise<void> {
    for (const { was } of this.#oldNames) rmSync(was, { force: true });
    rmSync(join(this.#dir, 'attached'), { recursive: true, force: true });
    for (const { test, result } of this.#over)
      for (const type of ['stdout', 'stderr'] as const)
        this.#printed.set(
          `${test.id} ${type}`,
          (this.#printed.get(`${test.id} ${type}`) ?? []).concat(result[type]),
        );
    if (!this.#knowsNone)
      for (const file of this.#blobs()) {
        let why = 'it cannot be read';
        try {
          if (maskBlob(file, (row) => this.#maskRow(row))) continue;
        } catch (e) {
          why = (e as Error).message;
        }
        process.emitWarning(
          `PlayBlocks did not look through ${file} for secrets that a test named only after it used them: ${why}`,
          { code: 'PLAYBLOCKS_BLOB' },
        );
      }
    return Promise.resolve();
  }

  readonly #templates = new Templates();
  #hist?: History | null;
  readonly #failedLines: { of: string; line: string }[] = [];
  readonly #signalCounts = new Map<string, number>();
  /** The failures of a kind, with the message of the first and the test it is of. */
  readonly #groups = new Map<string, { tests: Set<string>; first: string; of: string; msg: string }>();

  #historyDb(): History | undefined {
    if (this.#hist === undefined)
      try {
        this.#hist = openHistory(this.#root);
      } catch {
        this.#hist = null;
      }
    return this.#hist ?? undefined;
  }

  #runPublish = new Map<string, StampedEvent>();
  #localDashboard = false;
  #publishing: Promise<void> = Promise.resolve();

  #queuePublish(e: StampedEvent): void {
    const args = ['dashboard', 'publish', '--to', String(e.to), '--launch', this.#launch.id];
    if (e.token) args.push('--token', String(e.token));
    if (typeof e.keepDays === 'number') args.push('--keepDays', String(e.keepDays));
    if (e.keepSize !== undefined) args.push('--keepSize', String(e.keepSize));
    this.#queueCli({ to: String(e.to), level: String(e.level) }, args);
  }

  /**
   * Publishing is the Workbench side's work (the dashboard): a plain run never imports it, so the
   * PlayBlocks command does it as a child process, one at a time, in the project's folder.
   */
  #queueCli(what: { to: string; level: string }, args: string[]): void {
    this.#publishing = this.#publishing.then(async () => {
      const at = Date.now();
      const r = await runCli(args, this.#root, dirname(this.#dir));
      (this.#launch.publish ??= []).push({
        ...what,
        ok: r.ok,
        ms: Date.now() - at,
        ...(r.ok ? {} : { error: r.error }),
      });
      if (!r.ok)
        process.emitWarning(`PlayBlocks did not publish to ${what.to}: ${r.error}`, {
          code: 'PLAYBLOCKS_PUBLISH',
        });
    });
  }
}

const esc = (t: string) =>
  t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** One self-contained page: the title, the status, then each captioned screenshot with its caption. */
function illustrated(title: string, status: string, shots: { name: string; file?: string }[]): string {
  const items = shots
    .map(
      (a, i) =>
        `<figure><img src="${esc(a.file!)}" alt="${esc(a.name.slice(12))}"><figcaption>${i + 1}. ${esc(a.name.slice(12))}</figcaption></figure>`,
    )
    .join('\n');
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>${esc(title)}</title>
<style>body{font:15px/1.5 system-ui,sans-serif;max-width:1000px;margin:2rem auto;padding:0 1rem;color:#222}
figure{margin:0 0 2rem}img{max-width:100%;border:1px solid #ccc;border-radius:4px}figcaption{margin-top:.4rem;font-weight:600}
.status{color:#666}</style></head>
<body><h1>${esc(title)}</h1><p class="status">${esc(status)}</p>
${items}
</body></html>
`;
}

/** The PlayBlocks command next to this file (source or built), run with this Node. */
const CLI_BIN = join(dirname(import.meta.filename), '..', 'cli', `bin${import.meta.filename.slice(-3)}`);

function runCli(args: string[], cwd: string, results: string): Promise<{ ok: boolean; error?: string }> {
  return new Promise((done) => {
    const child = spawn(process.execPath, [CLI_BIN, ...args], {
      cwd,
      env: { ...process.env, PLAYBLOCKS_RESULTS_DIR: results },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let out = '';
    child.stdout?.on('data', (d) => {
      out += d;
    });
    child.stderr?.on('data', () => {});
    child.on('error', (e) => done({ ok: false, error: e.message }));
    child.on('close', () => {
      try {
        const env = JSON.parse(out.trim().split('\n').pop() ?? '{}') as {
          ok?: boolean;
          err?: { msg?: string };
        };
        done(env.ok ? { ok: true } : { ok: false, error: env.err?.msg ?? 'no answer' });
      } catch {
        done({ ok: false, error: out.slice(0, 300) || 'no answer' });
      }
    });
  });
}

/** The density the test ran at, from its settings event (the setting timeline, as the test had it). */
function densityOf(events: Record<string, unknown>[]): { timeline?: string } {
  const e = events.findLast((x) => x.type === 'signals-settings') as
    | { timeline?: { density?: string } }
    | undefined;
  return e?.timeline?.density ? { timeline: e.timeline.density } : {};
}
