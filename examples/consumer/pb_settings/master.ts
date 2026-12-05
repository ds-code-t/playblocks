// The master block: PlayBlocks' global settings. Every test and flow runs as if nested inside it.
// The header holds the settings as plain values; the Workbench shows this file as the block around
// everything. The body runs at the start of every test, for what depends on something: a value
// for one system only is an ordinary condition, not a special setting.
import { data, master, settings } from 'playblocks';

export default master(
  {
    dialogWait: 3000,
  },
  async ({ system }) => {
    // Desktop apps on Windows answer dialogs more slowly on CI's runner.
    if (system.os === 'windows') settings({ dialogWait: 5000 });
    // Saved here, it is read in every test, as from any parent block.
    data.set('masterSystem', system.os);
  },
);
