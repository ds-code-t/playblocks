// The built-in profile tree: global at the root, then browser (with a sub-profile per browser) and
// desktop (Windows, Mac, Linux). The branch in force follows where the step runs: a step on a page
// reads global, browser and that browser's profile; a step in a desktop app reads global, desktop
// and that system's. The platform profiles (Pega, Salesforce...) sit under browser; a project's
// profile sits under whichever node it names (global by default).
//
// Each node is a definition block like any profile: name prefixes, the consonant-pair prefix
// pattern, attributes that hold names (under-the-hood naming lives only in definitions), the
// unknown-type fallback switch, and types of its own. A more specific node wins; lists join along
// the branch unless a node says `replace: true`. This is the core: plain data and lookups, no pages
// and no files (principle 21).
import { definitionsInForce } from '../registry/index.ts';
import type { Category } from './categories.ts';

interface TreeNode {
  /** Its parent in the tree (none for global). */
  parent?: string;
  label: string;
  /** Leading words dropped from names read in attributes (`x-btn`, `pz-…`). */
  prefixes?: string[];
  /**
   * The consonant-pair pattern: two lowercase consonants followed at once
   * by a capital (`pxTable`, `czButton`) are a prefix, never a word, so `isOpen` and `noData` keep
   * theirs. A regular expression source; `false` switches it off below this node.
   */
  prefixPattern?: string | false;
  /** Attributes that hold names on this node's elements (read only where a definition says so). */
  nameAttributes?: string[];
  /** The unknown-type fallback (`Custom *`) on or off below this node. */
  unknownTypes?: 'custom' | 'off';
  /** Types this node defines (over the ones above it on the branch). */
  types?: Record<string, Partial<Category>>;
  /** Lists set here replace the ones above instead of joining them. */
  replace?: boolean;
}

/** Two lowercase consonants (y is not one: Pega's `py` sits on its own list) followed by a capital. */
export const CONSONANT_PREFIX = '^[bcdfghjklmnpqrstvwxz]{2}(?=[A-Z])';

/**
 * Framework namespaces that carry no meaning: `x-btn` (Ext JS), `k-button` (Kendo), `ag-cell`,
 * `slds-`, `mat-`, `mdc-`, `ant-`, `Mui`, `pi`, `px`/`pz` (Pega). They live on the global profile;
 * Pega's `py` is on its own built-in profile too.
 */
export const GLOBAL_PREFIXES = ['px', 'py', 'pz', 'x', 'k', 'ag', 'slds', 'mat', 'mdc', 'ant', 'mui', 'pi'];

const tree: Record<string, TreeNode> = {
  global: {
    label: "PlayBlocks' global profile (the element catalog, data types, the general prefix list)",
    prefixes: GLOBAL_PREFIXES,
    prefixPattern: CONSONANT_PREFIX,
    unknownTypes: 'custom',
  },
  browser: { parent: 'global', label: 'Every browser (the platform profiles sit under it)' },
  chromium: { parent: 'browser', label: 'Chromium, Chrome and Edge' },
  firefox: { parent: 'browser', label: 'Firefox' },
  webkit: { parent: 'browser', label: 'WebKit and Safari' },
  desktop: {
    parent: 'global',
    label: 'Desktop apps (no web class names: the web prefix list does not apply)',
    prefixes: [],
    replace: true,
  },
  windows: { parent: 'desktop', label: 'Windows (UI Automation)', nameAttributes: ['AutomationId'] },
  mac: { parent: 'desktop', label: 'Mac (Accessibility)', nameAttributes: ['AXIdentifier'] },
  linux: { parent: 'desktop', label: 'Linux (AT-SPI)' },
};

const shipped = structuredClone(tree);

/** The tree's nodes by name (a copy). */
export function profileTree(): Record<string, TreeNode> {
  return structuredClone(tree);
}

/** Change a node of the tree (a project overriding a built-in profile, or tests); undefined resets it. */
export function setTreeNode(name: string, node: Partial<TreeNode> | undefined): void {
  const k = name.toLowerCase();
  if (node === undefined) {
    if (shipped[k]) tree[k] = structuredClone(shipped[k]);
    else delete tree[k];
    return;
  }
  if (node.parent && !tree[node.parent.toLowerCase()])
    throw Object.assign(new Error(`no built-in profile "${node.parent}" to put "${name}" under`), {
      code: 'E_INPUT',
    });
  tree[k] = { ...(tree[k] ?? { label: name }), ...node } as TreeNode;
}

/** A node and its parents, root first: `chromium` gives global, browser, chromium. */
export function chainOf(name: string): string[] {
  const out: string[] = [];
  for (let k: string | undefined = name.toLowerCase(); k && tree[k]; k = tree[k].parent) {
    if (out.includes(k)) break;
    out.unshift(k);
  }
  return out;
}

/** Where a step runs. */
type RunPlace = { kind: 'browser'; browser?: string } | { kind: 'desktop'; os?: string };

/** The branch in force for a place: global, browser, chromium; or global, desktop, windows. */
export function branchFor(at: RunPlace): string[] {
  if (at.kind === 'browser') {
    const b = (at.browser ?? '').toLowerCase();
    const leaf = /firefox/.test(b)
      ? 'firefox'
      : /webkit|safari/.test(b)
        ? 'webkit'
        : b
          ? 'chromium'
          : 'browser';
    return chainOf(leaf);
  }
  const os = (at.os ?? process.platform).toLowerCase();
  const leaf = /^win/.test(os)
    ? 'windows'
    : /darwin|mac/.test(os)
      ? 'mac'
      : /linux/.test(os)
        ? 'linux'
        : 'desktop';
  return chainOf(leaf);
}

let branch: string[] = ['global', 'browser'];
const branchListeners: ((b: string[]) => void)[] = [];

/** Set the branch in force (the runner, for the place whose steps read something: `src/steps/branch.ts`). */
export function setActiveBranch(at: RunPlace | string[]): string[] {
  const next = Array.isArray(at) ? at : branchFor(at);
  if (next.join('>') !== branch.join('>')) {
    branch = next;
    for (const fn of branchListeners) fn(branch);
  }
  return branch;
}

/** The branch in force where this is asked, root first. */
export function activeBranch(): string[] {
  definitionsInForce();
  return branch;
}
/** The one set last, whoever set it: the same list while it is the same branch. */
export const branchSet = (): string[] => branch;

/** Be told when the branch changes (the type lookup's cache). */
export function onBranchChange(fn: (b: string[]) => void): void {
  branchListeners.push(fn);
}

/** Whether a node (a project profile's `under`, a platform profile's place) is on the branch in force. */
export function onActiveBranch(name: string | undefined): boolean {
  return !name || activeBranch().includes(name.toLowerCase());
}

/** A list along the branch: joined root first, a node with `replace` starting over. */
export function treeList(key: 'prefixes' | 'nameAttributes', b: string[] = activeBranch()): string[] {
  let out: string[] = [];
  for (const k of b) {
    const n = tree[k];
    const v = n?.[key];
    if (!v) continue;
    out = n.replace ? [...v] : [...out, ...v];
  }
  return [...new Set(out)];
}

/** A single setting along the branch: the most specific node that sets it. */
export function treeValue<K extends 'prefixPattern' | 'unknownTypes'>(
  key: K,
  b: string[] = activeBranch(),
): TreeNode[K] | undefined {
  for (let i = b.length - 1; i >= 0; i--) {
    const v = tree[b[i]]?.[key];
    if (v !== undefined) return v;
  }
  return undefined;
}

/** The types the branch's nodes define, most specific last (global's are the catalog itself). */
export function treeTypes(
  b: string[] = branch,
): { node: string; types: Record<string, Partial<Category>> }[] {
  return b.filter((k) => tree[k]?.types).map((k) => ({ node: k, types: tree[k].types! }));
}

/** The tree as lines for `profile tree`: each node indented under its parent, the branch in force marked. */
export function describeTree(platforms: string[] = []): string[] {
  const out: string[] = [];
  const walk = (k: string, depth: number) => {
    out.push(`${'  '.repeat(depth)}${branch.includes(k) ? '* ' : '- '}${k}: ${tree[k].label}`);
    for (const [c, n] of Object.entries(tree)) if (n.parent === k) walk(c, depth + 1);
    if (k === 'browser')
      for (const p of platforms) out.push(`${'  '.repeat(depth + 1)}- ${p} (platform profile)`);
  };
  walk('global', 0);
  return out;
}
