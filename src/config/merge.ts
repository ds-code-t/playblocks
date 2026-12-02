// Deep merge and flattening with per-value sources.
export type Plain = Record<string, unknown>;

export function isPlain(v: unknown): v is Plain {
  return !!v && typeof v === 'object' && !Array.isArray(v) && Object.getPrototypeOf(v) === Object.prototype;
}

/** Objects merge key by key; arrays and scalars from `b` replace `a`. Inputs are not changed. */
export function deepMerge<T extends Plain>(a: T, b: Plain | undefined): T {
  if (!b) return { ...a };
  const out: Plain = { ...a };
  for (const [k, v] of Object.entries(b)) {
    if (v === undefined) continue;
    out[k] = isPlain(v) && isPlain(out[k]) ? deepMerge(out[k] as Plain, v) : v;
  }
  return out as T;
}

/** Flatten to dotted keys. Arrays are leaves. */
export function flatten(obj: Plain, prefix = '', out: Record<string, unknown> = {}): Record<string, unknown> {
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (isPlain(v) && Object.keys(v).length) flatten(v, key, out);
    else out[key] = v;
  }
  return out;
}

export interface Layer {
  source: string;
  values: Plain;
}

export interface SourcedValue {
  key: string;
  value: unknown;
  source: string;
}

/** Merge layers in order (later wins) and report where each final value came from. */
export function mergeLayers(layers: Layer[]): { merged: Plain; sources: SourcedValue[] } {
  let merged: Plain = {};
  const origin = new Map<string, string>();
  for (const layer of layers) {
    merged = deepMerge(merged, layer.values);
    for (const key of Object.keys(flatten(layer.values))) {
      // A replaced subtree belongs to the new layer.
      for (const k of origin.keys()) if (k.startsWith(`${key}.`)) origin.delete(k);
      origin.set(key, layer.source);
    }
  }
  const sources = Object.entries(flatten(merged)).map(([key, value]) => ({
    key,
    value,
    source: origin.get(key) ?? 'default',
  }));
  return { merged, sources };
}
