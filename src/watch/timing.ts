// The timing fields of a finished request, as milliseconds. Missing spans are left out.

export interface TimingLike {
  domainLookupStart: number;
  domainLookupEnd: number;
  connectStart: number;
  connectEnd: number;
  secureConnectionStart: number;
  requestStart: number;
  responseStart: number;
  responseEnd: number;
}

export function netTimings(t: TimingLike): {
  dns?: number;
  conn?: number;
  tls?: number;
  ttfb?: number;
  dl?: number;
} {
  const span = (a: number, b: number) => (a >= 0 && b >= a ? Math.round(b - a) : undefined);
  const out = {
    dns: span(t.domainLookupStart, t.domainLookupEnd),
    conn: span(t.connectStart, t.connectEnd),
    tls: t.secureConnectionStart >= 0 ? span(t.secureConnectionStart, t.connectEnd) : undefined,
    ttfb: span(t.requestStart, t.responseStart),
    dl: span(t.responseStart, t.responseEnd),
  };
  return Object.fromEntries(Object.entries(out).filter(([, v]) => v !== undefined)) as ReturnType<
    typeof netTimings
  >;
}
