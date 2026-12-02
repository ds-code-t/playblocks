import type { APIRequestContext } from '@playwright/test';

/** One request shape for every protocol. */
export interface CallRequest {
  protocol?: string;
  endpoint?: string;
  method?: string;
  headers?: Record<string, string>;
  query?: Record<string, string | number | boolean>;
  cookies?: Record<string, string>;
  body?: unknown;
  timeout?: number;
  /** SOAP action. */
  action?: string;
  /** Database statement. `{{...}}` references become bound parameters. */
  sql?: string;
  params?: unknown[];
}

/** One response shape for every protocol. */
export interface CallResponse {
  status?: number;
  headers?: Record<string, string>;
  body?: unknown;
  rows?: Record<string, unknown>[];
  rowCount?: number;
  error?: string;
  ms: number;
}

export interface AdapterOptions {
  /** Playwright request context to use (for example page.request to share login). */
  request?: APIRequestContext;
}

export interface Adapter {
  protocol: string;
  effect(req: CallRequest): 'read' | 'write';
  send(req: CallRequest, opts: AdapterOptions): Promise<Omit<CallResponse, 'ms'>>;
}

export interface CallDefinition extends CallRequest {
  name: string;
  description?: string;
  /** Parameter defaults. */
  defaults?: Record<string, unknown>;
  /** Fail the call when the status differs. */
  expect?: { status?: number | number[] };
  /** Data key for the response. Default: the call name. */
  saveAs?: string;
  /** Code-defined call. Receives the parameters, returns the response. */
  run?: (params: Record<string, unknown>, opts: AdapterOptions) => Promise<Omit<CallResponse, 'ms'>>;
}
