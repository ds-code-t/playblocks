// The driver interface shared by every target, and the rules every reader of a page keeps.
export {
  ADDRESS_ATTRIBUTE,
  attributeKept,
  BUTTON_INPUT,
  valueMarks,
  WHOLE_ATTRIBUTE,
} from './attributes.ts';
export { clipsAll } from './clip.ts';
export { holdsFixed, type HoldingStyle } from './fixed.ts';
export {
  asOne,
  type Hands,
  inLine,
  inOneGo,
  inputsSoFar,
  type Line,
  lineHere,
  onTakenOver,
  type Phrases,
  withHands,
} from './hands.ts';
export { inksOf, strengthOf, type WordsStyle } from './ink.ts';
export { blanksIn } from './blanks.ts';
export { contentWords, styledLetters } from './letters.ts';
export {
  aimed,
  buttonGesture,
  type DragTo,
  type Driver,
  type Gesture,
  gestureKind,
  humanGesture,
  type MayWait,
  type MousePath,
  type OverlayItem,
  type WaitCondition,
} from './types.ts';
export {
  isSecretField,
  SECRET_FIELD_DEFAULTS,
  type SecretFieldDef,
  secretFields,
} from './secret.ts';
export {
  currentSystem,
  type KeysBySystem,
  resolveKeys,
  shortcut,
  shippedShortcuts,
  shortcutList,
} from './shortcuts.ts';
