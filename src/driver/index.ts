// The driver interface shared by every target, and the in-page capture script.
export { DROPPED_ATTRIBUTE, WHOLE_ATTRIBUTE } from './attributes.ts';
export { type CaptureOptions, type CaptureResult, capturePage, imageBackdrops } from './capture.ts';
export {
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
  isSecretFieldBy,
  SECRET_FIELD_DEFAULTS,
  type SecretFieldDef,
  secretFieldKey,
} from './secret.ts';
export {
  currentSystem,
  defineShortcut,
  type KeysBySystem,
  resolveKeys,
  setProfileShortcuts,
  shortcut,
  shortcutList,
} from './shortcuts.ts';
