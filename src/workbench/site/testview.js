/* One test per work area (Dan, 2026-12-14 8:18 PM: "Only the current test should be in one work
   area anyway, even if there are more tests in same file"). A file's model stays whole in memory;
   the canvas holds one view of it: one test (inside the groups it sits in), or the file's setup
   (everything outside the tests: hooks, code, groups), where each test is one locked line. Saving
   puts the canvas's blocks back into the whole model at the test's place, so the rest of the file
   is written as it was. Pure: no Blockly, no page; unit-tested in testview.test.ts. */
(() => {
  const SETUP = 'setup';

  /** Every test in file order: its path of indexes, its title and a label with its groups. */
  function tests(model) {
    const out = [];
    const walk = (list, path, groups) => {
      list.forEach((b, k) => {
        if (b.kind === 'test')
          out.push({
            path: [...path, k],
            title: b.title ?? '',
            label: [...groups, b.title ?? ''].join(' › '),
          });
        else if (b.kind === 'describe' && Array.isArray(b.body))
          walk(b.body, [...path, k], [...groups, b.title ?? '']);
      });
    };
    walk(model.blocks ?? [], [], []);
    return out;
  }

  /** The test a name picks: its label, its own title, or its place ("#2"); the first when none. */
  function pick(model, name) {
    const list = tests(model);
    if (name === SETUP || !list.length) return SETUP;
    if (!name) return list[0];
    const n = /^#(\d+)$/.exec(name);
    if (n) return list[Number(n[1]) - 1] ?? null;
    return list.find((t) => t.label === name) ?? list.find((t) => t.title === name) ?? null;
  }

  /** The blocks the canvas loads for a test: the groups on its path holding only it. */
  function view(model, path) {
    const one = (list, depth) => {
      const b = list[path[depth]];
      if (depth === path.length - 1) return [b];
      return [{ ...b, body: one(b.body, depth + 1) }];
    };
    return { ...model, blocks: one(model.blocks, 0) };
  }

  /**
   * The whole model with the canvas's blocks put back at the test's place. At each level the
   * block on the path (the group, then the test) is matched by kind; what the person added beside
   * it goes in at the same place, in the canvas's order, and a test or group they removed is gone.
   */
  function merge(model, path, saved) {
    const put = (list, saved, depth) => {
      const out = [...list];
      const at = path[depth];
      if (depth === path.length - 1) {
        out.splice(at, 1, ...saved);
        return out;
      }
      const k = saved.findIndex((b) => b.kind === list[at].kind);
      if (k < 0) {
        out.splice(at, 1, ...saved);
        return out;
      }
      const inner = { ...saved[k], body: put(list[at].body ?? [], saved[k].body ?? [], depth + 1) };
      out.splice(at, 1, ...saved.slice(0, k), inner, ...saved.slice(k + 1));
      return out;
    };
    return { ...model, blocks: put(model.blocks ?? [], saved, 0) };
  }

  const api = { SETUP, tests, pick, view, merge };
  if (typeof window !== 'undefined') window.pbTestView = api;
  if (typeof globalThis !== 'undefined') globalThis.pbTestView = api;
})();
