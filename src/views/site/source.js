/* Where the views read a run from: its record, as a site holds it (`records/<run>/`), and the pages it
 * kept, which only a hub can draw (a local dashboard or the Workbench). One way for every site: the
 * hub's address and token are all that differ. */
import { ENTRY_GROUPS, entriesOf, entryRows, momentsOf, signalRows } from '../records/moments.js';

/**
 * A run as the views read it. `base` is where the dashboard's site is; `token` lets a page of the hub
 * outside it ask.
 */
export function recordSource({ base = '', token } = {}) {
  const headers = token ? { 'x-pb-token': token } : {};
  const address = (path, params = {}) => {
    const q = new URLSearchParams({ ...params, ...(token ? { t: token } : {}) }).toString();
    return `${base}${path}${q ? `?${q}` : ''}`;
  };
  const text = async (path) => {
    const r = await fetch(address(path), { headers });
    return r.ok ? r.text() : undefined;
  };
  const pages = new Map();
  /** A kept page: null where nothing here can draw it, an Error where it is not kept. */
  const pageOf = (params) => {
    const key = JSON.stringify(params);
    if (!pages.has(key))
      pages.set(
        key,
        fetch(address('frame', params), { headers }).then(async (r) => {
          const json = /json/.test(r.headers.get('content-type') ?? '') ? await r.json() : null;
          if (json?.error) throw new Error(json.error);
          return json;
        }),
      );
    return pages.get(key);
  };
  return {
    /** A run by its id (`launch/folder`): its moments, and its log's rows, each with the step it was in. */
    async open(id) {
      const log = await text(`records/${id}/log.jsonl`);
      if (log === undefined) return undefined;
      const entries = entriesOf(log);
      const signals = signalRows((await text(`records/${id}/signals.jsonl`)) ?? '', entries, id);
      const launch = id.split('/')[0];
      const moments = momentsOf(entries);
      const titles = new Map(moments.steps.map((s) => [s.st, s.title]));
      const all = { from: 0, to: Number.POSITIVE_INFINITY, kinds: ENTRY_GROUPS, run: id };
      return {
        id,
        launch,
        test: entries.find((e) => e.k === 'test'),
        moments,
        // A step's own row, and the phrase that is the whole of one, say it already.
        rows: entryRows(entries, signals, all).map((r) =>
          (titles.get(r.st) ?? r.text) === r.text ? r : { ...r, where: titles.get(r.st) },
        ),
        picture: (p) => address(`records/${launch}/${p.file}`),
        page: (p, against) =>
          pageOf({ launch, frame: p.frame, ...(against ? { against: against.frame } : {}) }),
      };
    },
    /** The page saved under a Frozen Page check's name, as it is now. */
    saved(check) {
      pages.delete(JSON.stringify({ check }));
      return pageOf({ check });
    },
  };
}
