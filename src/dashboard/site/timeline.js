/* Pure helpers for the dashboard timeline, loaded before app.js and tested in Node. */
(() => {
  /** The newest `limit` runs, oldest first, so the newest never drop off the timeline. */
  function newestRuns(runs, limit) {
    return [...runs]
      .sort((a, b) => b.start_ms - a.start_ms)
      .slice(0, limit)
      .reverse();
  }
  globalThis.pbTimeline = { newestRuns };
})();
