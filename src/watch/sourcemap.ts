// Map one stack frame through a source map. The map is parsed here; the page is not asked to.
import { SourceMap } from 'node:module';

const FRAME = /(https?:\/\/(?:127\.0\.0\.1|localhost)(?::\d+)?\/[^\s)]*):(\d+):(\d+)/;
const MAP_URL = /[#@]\s*sourceMappingURL=(\S+)/;

/** `generated` line and column are 1-based, as a stack writes them. The result is `file:line:column`. */
export function mapFrame(mapJson: string, line: number, column: number): string | undefined {
  let payload: ConstructorParameters<typeof SourceMap>[0];
  try {
    payload = JSON.parse(mapJson) as ConstructorParameters<typeof SourceMap>[0];
  } catch {
    return;
  }
  const hit = new SourceMap(payload).findEntry(Math.max(0, line - 1), Math.max(0, column - 1));
  if (!hit || !('originalSource' in hit) || !hit.originalSource) return;
  const file = hit.originalSource.split('/').pop() ?? hit.originalSource;
  return `${file}:${hit.originalLine + 1}:${hit.originalColumn + 1}`;
}

function decodeData(url: string): string | undefined {
  const comma = url.indexOf(',');
  if (comma < 0) return;
  const meta = url.slice(0, comma);
  const body = url.slice(comma + 1);
  return meta.includes(';base64') ? Buffer.from(body, 'base64').toString('utf8') : decodeURIComponent(body);
}

/** The original file and line for a loopback script frame, when the script names a source map. */
export async function mappedFrame(frame: string): Promise<string | undefined> {
  const m = FRAME.exec(frame);
  if (!m) return;
  const js = await fetch(m[1])
    .then((r) => (r.ok ? r.text() : ''))
    .catch(() => '');
  const raw = MAP_URL.exec(js)?.[1];
  if (!raw) return;
  let json: string | undefined;
  if (raw.startsWith('data:')) json = decodeData(raw);
  else {
    const abs = new URL(raw, m[1]).href;
    if (!/^https?:\/\/(127\.0\.0\.1|localhost)(:|\/)/.test(abs)) return;
    json = await fetch(abs)
      .then((r) => (r.ok ? r.text() : ''))
      .catch(() => '');
  }
  if (!json) return;
  const mapped = mapFrame(json, Number(m[2]), Number(m[3]));
  return mapped;
}
