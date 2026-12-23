// Where a named profile stands: its name as the folders under profiles/ spell it, its levels and the file of
// each. A name is written in any letter case (`profile('shop')` for the folder Shop), and what a profile
// gives, its words, its settings and its body, is looked for by this one reading of the name: read two ways,
// a profile would be in force by half, on the systems that tell the cases apart and not on the others.
import { readdirSync } from 'node:fs';
import { join } from 'node:path';

const PROFILES = 'profiles';

const foldersIn = (dir: string): string[] => {
  try {
    return readdirSync(dir).sort();
  } catch {
    return [];
  }
};

/**
 * A profile's name as its folders spell it. Each level is the folder called just that, else the one called
 * that in another letter case; a level with no folder stays as it is written.
 */
export function spelledProfile(root: string, name: string): string {
  const out: string[] = [];
  for (const level of name.split(/[\\/]/).map((x) => x.trim())) {
    if (!level) continue;
    const there = foldersIn(join(root, PROFILES, ...out));
    const same = there.find((n) => n === level);
    out.push(same ?? there.find((n) => n.toLowerCase() === level.toLowerCase()) ?? level);
  }
  return out.join('/');
}

/** The levels of a named profile, outermost first: Pega/Claims is Pega, then Pega/Claims. The project's own is none. */
export function namedLevels(root: string, name: string): string[] {
  const parts = spelledProfile(root, name).split('/').filter(Boolean);
  return parts.map((_, i) => parts.slice(0, i + 1).join('/')).filter((n) => n.toLowerCase() !== 'default');
}

/** The file of a profile's settings block and body, by its name as its folders spell it, and as it is shown. */
export function profileFile(root: string, spelled: string): { file: string; rel: string } {
  return {
    file: join(root, PROFILES, ...spelled.split('/'), 'profile.ts'),
    rel: `${PROFILES}/${spelled}/profile.ts`,
  };
}
