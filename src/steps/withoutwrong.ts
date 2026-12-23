// A project as far as it can be read. A run stops at the first definition of a word that is wrong; a tool
// that shows the definitions, or mends one, goes on without it, and tells of it by its file.
import { PbError } from '../registry/index.ts';
import { stepEngine, stoppersOf } from './core.ts';
import { chainTo, layersOf, profileFolders, readWithout, ROOT_PROFILE } from './profilefiles.ts';

/** What a run stops at under some profiles, by file, each with why; undefined where it stops at none. */
export function wrongUnder(cwd: string, profiles: readonly string[]): Map<string, PbError> | undefined {
  const wrong = new Map<string, PbError>();
  const stops = (chain: string[], left: Map<string, PbError> | undefined): PbError | undefined => {
    try {
      readWithout(left, () => stepEngine(cwd, chain));
      return undefined;
    } catch (e) {
      if (!(e instanceof PbError)) throw e;
      return e;
    }
  };
  let any = false;
  for (const name of profiles) {
    const chain = chainTo(cwd, name);
    // Once one stops, each is read as far as it can be: what is wrong for one is told once for all.
    if (!any && !stops(chain, undefined)) continue;
    any = true;
    for (let e = stops(chain, wrong); e; e = stops(chain, wrong)) {
      const more = [...stoppersOf(e)].filter(([file]) => !wrong.has(file));
      // What no definition of a file is behind is told as it is, by whatever reads next.
      if (!more.length) return wrong;
      for (const [file, why] of more) wrong.set(file, why);
    }
    // Those that are wrong by themselves were left out as they were read.
    for (const { refused } of readWithout(wrong, () => layersOf(cwd, chain)))
      for (const { own, error } of refused) if (!wrong.has(own.file)) wrong.set(own.file, error);
  }
  return any ? wrong : undefined;
}

/** What `look` gives with the project read as far as it can be: a definition no run would load is told as refused, and hides no other. */
export function withoutWrong<T>(cwd: string, look: () => T): T {
  const wrong = wrongUnder(cwd, [ROOT_PROFILE, ...profileFolders(cwd).filter((n) => n !== ROOT_PROFILE)]);
  return wrong ? readWithout(wrong, look) : look();
}
