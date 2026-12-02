// Stable error codes. Each code is marked retryable or not.
export const ERROR_CODES = {
  E_INPUT: { retry: false, msg: 'invalid input' },
  E_UNKNOWN_OP: { retry: false, msg: 'unknown operation' },
  E_NOT_FOUND: { retry: false, msg: 'not found' },
  E_AMBIGUOUS: { retry: false, msg: 'more than one match' },
  E_STALE_REF: { retry: true, msg: 'reference is stale; take a new snapshot' },
  E_TIER: { retry: false, msg: 'operation or mode not allowed on this surface' },
  E_TIMEOUT: { retry: true, msg: 'timed out' },
  E_STATE: { retry: false, msg: 'not valid in the current state' },
  E_CONFIG: { retry: false, msg: 'configuration error' },
  E_TEMPLATE: { retry: false, msg: 'template error' },
  E_IO: { retry: true, msg: 'file or network error' },
  E_UNSUPPORTED: { retry: false, msg: 'not supported here' },
  E_ASSERT: { retry: false, msg: 'check failed' },
  E_INTERNAL: { retry: false, msg: 'internal error' },
} as const;

export type ErrorCode = keyof typeof ERROR_CODES;

export interface ErrorInfo {
  code: ErrorCode;
  msg: string;
  retry: boolean;
  fix?: string;
  candidates?: string[];
}

export class PbError extends Error {
  readonly code: ErrorCode;
  readonly fix?: string;
  readonly candidates?: string[];
  constructor(
    code: ErrorCode,
    msg?: string,
    opts: { fix?: string; candidates?: string[]; cause?: unknown } = {},
  ) {
    super(msg ?? ERROR_CODES[code].msg, { cause: opts.cause });
    this.name = 'PbError';
    this.code = code;
    this.fix = opts.fix;
    this.candidates = opts.candidates;
  }
  get retry(): boolean {
    return ERROR_CODES[this.code].retry;
  }
  toInfo(): ErrorInfo {
    const info: ErrorInfo = { code: this.code, msg: this.message, retry: this.retry };
    if (this.fix) info.fix = this.fix;
    if (this.candidates?.length) info.candidates = this.candidates;
    return info;
  }
}

export function toErrorInfo(e: unknown): ErrorInfo {
  if (e instanceof PbError) return e.toInfo();
  const err = e as { name?: string; message?: string };
  if (err?.name === 'TimeoutError') return { code: 'E_TIMEOUT', msg: String(err.message), retry: true };
  return { code: 'E_INTERNAL', msg: String(err?.message ?? e), retry: false };
}
