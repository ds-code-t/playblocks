// The master block, the root profile: PlayBlocks' settings for the whole project. Every test and
// flow runs as if nested inside it. The header holds the settings as plain values; the Workbench
// shows this file as the block around everything. The body runs at the start of every test, for
// what depends on something: a value for one system only is an ordinary condition, not a special
// setting.
import { data, profile } from 'playblocks';

export default profile(
  {
    dialogWait: 3000,
    // Words on a page worth flagging, wherever they show; a whenever line can wait for one.
    signals: {
      'sold-out': { about: 'The shop ran out', level: 'warn', on: { text: ['"Sold out"'] } },
    },
  },
  async ({ system }) => {
    // Desktop apps on Windows answer dialogs more slowly on CI's runner.
    if (system.os === 'windows') profile({ dialogWait: 5000 });
    // Saved here, it is read in every test, as from any parent block.
    data.set('masterSystem', system.os);
  },
);
