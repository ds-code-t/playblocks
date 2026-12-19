// Playwright browser driver behind the driver interface.
export { BrowserDriver, passiveLock } from './driver.ts';
export { exposeClosedRoots } from './closed.ts';
export { completeCopy, openCopy } from './copy.ts';
export { livePicture, watchPictures } from './live.ts';
export { boxesShowing } from './showing.ts';
export { windowOf } from './session.ts';
export { type PictureBox, shot } from './shot.ts';
export { otherSizes, sizesLine } from './views.ts';
export { pageVariants, tryVariants } from './variants.ts';
