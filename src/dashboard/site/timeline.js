/* Pure helpers for the dashboard timeline and list, loaded before app.js and tested in Node. */
(() => {
  /** The newest `limit` runs, oldest first, so the newest never drop off the timeline. */
  function newestRuns(runs, limit) {
    return [...runs]
      .sort((a, b) => b.start_ms - a.start_ms)
      .slice(0, limit)
      .reverse();
  }

  /**
   * A time scale for a window [start, end]. Linear, or logarithmic in the time before `end`,
   * so recent events get more room. x is 0..1 across the track.
   */
  function scale(win, log) {
    const span = Math.max(1, win.end - win.start);
    if (!log) {
      return {
        x: (t) => (t - win.start) / span,
        t: (x) => win.start + x * span,
      };
    }
    const L = Math.log1p(span);
    return {
      x: (t) => 1 - Math.log1p(Math.max(0, win.end - t)) / L,
      t: (x) => win.end - Math.expm1((1 - x) * L),
    };
  }

  /** Zoom a window around a point (`at`, 0..1 across the track); factor < 1 zooms in. */
  function zoom(win, at, factor, minSpan = 50) {
    const span = Math.max(minSpan, (win.end - win.start) * factor);
    const pivot = win.start + (win.end - win.start) * at;
    return { start: pivot - span * at, end: pivot + span * (1 - at) };
  }

  /** Pan a window by a fraction of its width (positive moves later in time). */
  function pan(win, frac) {
    const d = (win.end - win.start) * frac;
    return { start: win.start + d, end: win.end + d };
  }

  /** Runs grouped under their launch, newest launch first, with counts and the elapsed span. */
  function launchGroups(runs) {
    const by = new Map();
    for (const r of runs) {
      if (!by.has(r.launch)) by.set(r.launch, []);
      by.get(r.launch).push(r);
    }
    return [...by]
      .map(([launch, rs]) => {
        rs.sort((a, b) => a.start_ms - b.start_ms);
        const start = Math.min(...rs.map((r) => r.start_ms));
        const end = Math.max(...rs.map((r) => r.start_ms + r.ms));
        const n = (f) => rs.filter(f).length;
        return {
          launch,
          runs: rs,
          start,
          end,
          passed: n((r) => r.status === 'passed'),
          failed: n((r) => r.status !== 'passed' && r.status !== 'skipped'),
          skipped: n((r) => r.status === 'skipped'),
        };
      })
      .sort((a, b) => b.start - a.start);
  }

  /** Which rows of a fixed-height list are on screen (with a margin), for virtualized drawing. */
  function visibleRows(scrollTop, viewHeight, rowHeight, total, overscan = 8) {
    const from = Math.max(0, Math.floor(scrollTop / rowHeight) - overscan);
    const to = Math.min(total, Math.ceil((scrollTop + viewHeight) / rowHeight) + overscan);
    return { from, to };
  }

  globalThis.pbTimeline = { newestRuns, scale, zoom, pan, launchGroups, visibleRows };
})();
