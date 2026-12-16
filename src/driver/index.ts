// The driver interface shared by every target, and the in-page capture script.
export { type CaptureOptions, type CaptureResult, capturePage, imageBackdrops } from './capture.ts';
export {
  ACTION_NAMES,
  type Action,
  type ActionName,
  type Driver,
  HUMAN_ACTIONS,
  type OverlayItem,
  type WaitCondition,
} from './types.ts';
export {
  type FieldLike,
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
  keysFor,
  resolveKeys,
  setProfileShortcuts,
  type Shortcut,
  shortcut,
  shortcutList,
  type System,
  SYSTEMS,
} from './shortcuts.ts';
