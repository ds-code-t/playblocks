// Playwright browser driver behind the driver interface.
export { BrowserDriver } from './driver.ts';
export { giveGesture } from './gesture.ts';
export { exposeClosedRoots } from './closed.ts';
export { openCopy } from './copy.ts';
export { livePicture, watchPictures } from './live.ts';
export { boxesShowing } from './showing.ts';
export { kept, outside, windowOf } from './session.ts';
export { type PictureBox, shot } from './shot.ts';
export { otherSizes, sizesLine } from './views.ts';
export { pageVariants, tryVariants } from './variants.ts';
export { type DrawnParts, frameDrawing } from './frame.ts';
