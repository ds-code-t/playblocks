// A shortcut by name, with its keys on each system.
import { define } from 'playblocks';

export default define('shortcut', 'Save order', {
  about: "Saves the order from anywhere on the shop's pages.",
  example: 'press "Save order"',
  mac: 'Meta+Alt+S',
  otherwise: 'Control+Alt+S',
});
