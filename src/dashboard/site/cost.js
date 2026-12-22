/* The Cost page: what PlayBlocks' own work cost over the launches, from the same index as every page.
   The charts are the views module's (`pb-own-trend`), and so is the line on a run's page. */
import './lib/views/owncost.js';

/** The page, in its place on the dashboard. `ask` is one question of the index. */
export function costPage({ root, ask }) {
  const trend = document.createElement('pb-own-trend');
  root.append(trend);
  return {
    render() {
      trend.rows = ask(
        'SELECT t.*, l.started_at, l.playblocks_v AS version FROM costtrend t JOIN launches l ON l.id = t.launch',
      );
    },
  };
}
