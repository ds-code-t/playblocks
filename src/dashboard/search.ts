// The one search, for Node: the same file the dashboard page loads (site/search.js). It sets
// globalThis.PbSearch, in the browser and here alike.
import './site/search.js';

interface SearchParts {
  set: Record<string, string>;
  not: Record<string, string>;
  text: string;
}
interface PbSearch {
  KEYS: Record<string, string>;
  parseSearch(q: string): SearchParts;
  where(
    search: string | SearchParts | Record<string, string>,
    now?: number,
  ): { sql: string; args: unknown[]; problems: string[] };
  spanMs(s: string): number | undefined;
}

export const search = (globalThis as unknown as { PbSearch: PbSearch }).PbSearch;
export const parseSearch = (q: string): SearchParts => search.parseSearch(q);
export const searchWhere: PbSearch['where'] = (s, now) => search.where(s, now);
