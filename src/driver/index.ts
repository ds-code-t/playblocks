// The driver interface shared by every target, and the rules every reader of a page keeps.
export { BUTTON_INPUT, WHOLE_ATTRIBUTE } from './attributes.ts';
export { clipsAll } from './clip.ts';
export { inInk, strengthOf, type WordsStyle } from './ink.ts';
export { blanksIn } from './blanks.ts';
export { contentWords, styledLetters } from './letters.ts';
export {
  aimed,
  buttonGesture,
  type Driver,
  type Gesture,
  gestureKind,
  humanGesture,
  type MousePath,
  type OverlayItem,
  type WaitCondition,
} from './types.ts';
export {
  isSecretField,
  SECRET_FIELD_DEFAULTS,
  type SecretFieldDef,
  secretFields,
  setProfileSecretFields,
} from './secret.ts';
export {
  currentSystem,
  type KeysBySystem,
  resolveKeys,
  setProfileShortcuts,
  shortcut,
  shippedShortcuts,
  shortcutList,
} from './shortcuts.ts';
