// Stable error codes. Each code is marked retryable or not.
export const ERROR_CODES = {
  E_INPUT: { retry: false, msg: 'invalid input' },
  E_UNKNOWN_OP: { retry: false, msg: 'unknown operation' },
  E_NOT_FOUND: { retry: false, msg: 'not found' },
  E_AMBIGUOUS: { retry: false, msg: 'more than one match' },
  E_STALE_REF: { retry: true, msg: 'reference is stale; take a new snapshot' },
  E_TIER: { retry: false, msg: 'operation or mode not allowed on this surface' },
  // A part needs more than the level in force (the setting level): never raised quietly.
  E_LEVEL: { retry: false, msg: 'needs a higher level than the one in force' },
  E_TIMEOUT: { retry: true, msg: 'timed out' },
  E_STATE: { retry: false, msg: 'not valid in the current state' },
  E_CONFIG: { retry: false, msg: 'configuration error' },
  E_TEMPLATE: { retry: false, msg: 'template error' },
  E_IO: { retry: true, msg: 'file or network error' },
  E_UNSUPPORTED: { retry: false, msg: 'not supported here' },
  E_ASSERT: { retry: false, msg: 'check failed' },
  E_INTERNAL: { retry: false, msg: 'internal error' },
  // Remote machines: a machine refused the caller (allowlist, GitHub, rights), or the
  // two sides run different PlayBlocks versions.
  E_DENIED: { retry: false, msg: 'refused' },
  E_VERSION: { retry: false, msg: 'versions differ' },
} as const;

type ErrorCode = keyof typeof ERROR_CODES;

export interface ErrorInfo {
  code: ErrorCode;
  msg: string;
  retry: boolean;
  /**
   * The error's second line: one neutral possible cause, worded so the remedy is
   * plain from it. Read it first.
   */
  cause?: string;
  candidates?: string[];
  /** The page at a glance when a call on a session failed (`glance` in the agent module). */
  glance?: string[];
}

export class PbError extends Error {
  readonly code: ErrorCode;
  /** The second line, "Possible cause:...": neutral, the remedy plain from it. */
  readonly possibleCause?: string;
  readonly candidates?: string[];
  constructor(
    code: ErrorCode,
    msg?: string,
    opts: { possibleCause?: string; candidates?: string[]; cause?: unknown } = {},
  ) {
    super(msg ?? ERROR_CODES[code].msg, { cause: opts.cause });
    this.name = 'PbError';
    this.code = code;
    this.possibleCause = opts.possibleCause;
    this.candidates = opts.candidates;
  }
  get retry(): boolean {
    return ERROR_CODES[this.code].retry;
  }
  toInfo(): ErrorInfo {
    const info: ErrorInfo = { code: this.code, msg: this.message, retry: this.retry };
    if (this.possibleCause) info.cause = this.possibleCause;
    if (this.candidates?.length) info.candidates = this.candidates;
    return info;
  }
}

/** How it is told that what a test left running came once that test was over; `saysLeftOver` knows it again. */
export const leftOverSaid = (what: string, at: string, became: LeftOverBecame, test: string): string =>
  `${what} at ${at} ${became}: its test "${test}" was over`;
export type LeftOverBecame = 'did not run' | 'failed too late';
export const saysLeftOver = (message: string): boolean =>
  / at \S+:\d+ (?:did not run|failed too late): its test "[\s\S]*" was over/.test(message);

export function toErrorInfo(e: unknown): ErrorInfo {
  const glance = (e as { glance?: string[] } | undefined)?.glance;
  return { ...infoOf(e), ...(glance?.length ? { glance } : {}) };
}

function infoOf(e: unknown): ErrorInfo {
  if (e instanceof PbError) return e.toInfo();
  const err = e as { name?: string; message?: string };
  if (err?.name === 'TimeoutError') return { code: 'E_TIMEOUT', msg: String(err.message), retry: true };
  const missing = missingPlaywright(e);
  if (missing) return missing.toInfo();
  return { code: 'E_INTERNAL', msg: String(err?.message ?? e), retry: false };
}

/**
 * Playwright's package missing where it is loaded: a configuration error with the
 * install line, not an internal error or a stack trace. Any other missing module stays internal.
 */
export function missingPlaywright(e: unknown): PbError | undefined {
  const err = e as { code?: string; message?: string };
  const msg = String(err?.message ?? '');
  if (
    err?.code !== 'ERR_MODULE_NOT_FOUND' &&
    err?.code !== 'MODULE_NOT_FOUND' &&
    !/Cannot find (module|package)/.test(msg)
  )
    return undefined;
  if (!/['"](@playwright\/test|playwright|playwright-core)(\/[^'"]*)?['"]/.test(msg)) return undefined;
  return new PbError('E_CONFIG', `@playwright/test is not installed here: ${msg.split('\n')[0]}`, {
    possibleCause: 'it may not be installed in this project (npm i -D @playwright/test)',
    cause: e,
  });
}
