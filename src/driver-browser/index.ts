// Playwright browser driver behind the driver interface.
export { BrowserDriver, frameMarkup, passiveLock } from './driver.ts';
export { CLOSED_KEY, exposeClosedRoots } from './closed.ts';
export { type CopyOptions, type CopyResult, completeCopy, copyBrowser, openCopy } from './copy.ts';
export { oneComponent, otherSizes, type SizeView, sizesLine, VIEW_SIZES } from './views.ts';
export {
  applyVariant,
  type PageVariants,
  pageVariants,
  tryVariants,
  type Variant,
  variantsOf,
} from './variants.ts';
