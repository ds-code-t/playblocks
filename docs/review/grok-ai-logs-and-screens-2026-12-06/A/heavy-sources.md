**Sources used, grouped by the numbered points of the original question**

### 1. Exact and perceptual dedupe (content hashes, pHash, dHash, wavelet, SSIM, pixelmatch, odiff, tolerance for blinking caret/ticking clock, speed/accuracy numbers)

- [Screenshot Comparison: pixelmatch, SSIM, ODiff | Wopee.io](https://wopee.io/blog/screenshot-comparison-algorithms-visual-testing/)
- [The Fastest Image Diffing Engine You've Never Heard Of - Vizzly Blog](https://vizzly.dev/blog/honeydiff-vs-odiff-pixelmatch-benchmarks/)
- [GitHub - dmtrKovalenko/odiff](https://github.com/dmtrKovalenko/odiff)
- [Why our visual regression is so slow? - DEV Community](https://dev.to/dmtrkovalenko/why-our-visual-regression-is-so-slow-33dn)
- [pixelmatch - npm](https://npmjs.com/package/pixelmatch)
- [pixelmatch/LICENSE at main · mapbox/pixelmatch](https://github.com/mapbox/pixelmatch/blob/main/LICENSE)
- [GitHub - pwlmc/imghash: Perceptual image hashing for Node.js](https://github.com/pwlmc/imghash)
- [imghash - npm](https://www.npmjs.com/package/imghash)
- [photo-hash - npm](https://www.npmjs.com/package/photo-hash)
- [GitHub - ClaudiuCeia/dhash](https://github.com/ClaudiuCeia/dhash)
- [sharp-phash | Snyk](https://security.snyk.io/package/npm/sharp-phash)
- [GitHub - aetilius/pHash](https://github.com/aetilius/pHash)
- [Find duplicate images by SHA-256 in Node - DEV Community](https://dev.to/dev-sahadat/find-duplicate-images-by-sha-256-in-node-589696-bytes-saved-3769)
- [Screenshot Diffing: Pixel-Level Comparison Techniques - DEV Community](https://dev.to/dennis-ddev/screenshot-diffing-pixel-level-comparison-techniques-18k)
- [How to Mask Elements in Playwright Screenshots](https://macmyths.com/how-to-mask-elements-in-playwright-snapshots-visual-screenshot-tests/)

### 2. Change score between consecutive steps and “image spans”

- [Screenshot Comparison: pixelmatch, SSIM, ODiff | Wopee.io](https://wopee.io/blog/screenshot-comparison-algorithms-visual-testing/)
- [GitHub - dmtrKovalenko/odiff](https://github.com/dmtrKovalenko/odiff)
- [pixelmatch/README.md at main · mapbox/pixelmatch](https://github.com/mapbox/pixelmatch/blob/main/README.md)
- [The Fastest Image Diffing Engine You've Never Heard Of - Vizzly Blog](https://vizzly.dev/blog/honeydiff-vs-odiff-pixelmatch-benchmarks/)

### 3. Element-focused pictures (Playwright locator screenshots, clips and masks)

- [How to Mask Elements in Playwright Screenshots](https://macmyths.com/how-to-mask-elements-in-playwright-snapshots-visual-screenshot-tests/)
- [How to Capture Part of a Page with Playwright](https://rottenwifi.com/how-to-capture-part-of-a-page-with-playwright/)
- [A Friendly Guide to Fixing Playwright Screenshot Snags and Using Masking](https://runebook.dev/en/docs/playwright/api/class-locator/locator-screenshot)
- [How to Capture an Area Screenshot in Playwright (Element or Clip)](https://macmyths.com/how-to-capture-an-area-screenshot-in-playwright/)
- [[Question] Screenshot clip vs elementHandle.screenShot · Issue #2854 · microsoft/playwright](https://github.com/microsoft/playwright/issues/2854)

### 4. Sub-image matching (template/feature matching from Node: OpenCV, WASM, pure JS) and cost

- [GitHub - echamudi/opencv-wasm](https://github.com/echamudi/opencv-wasm)
- [opencv-wasm/examples/templateMatching.js](https://github.com/echamudi/opencv-wasm/blob/master/examples/templateMatching.js)
- [GitHub - justadudewhohacks/opencv4nodejs](https://github.com/justadudewhohacks/opencv4nodejs)
- [opencv4nodejs/examples/matchFeatures.js](https://github.com/justadudewhohacks/opencv4nodejs/blob/master/examples/matchFeatures.js)

### 5. References instead of duplicates (dashboard storage, ReportPortal attachment reuse)

- [Attachments (Screenshots) Guide | ReportPortal Documentation](https://reportportal.io/docs/developers-and-api/AttachmentsGuide/)
- [GitHub - reportportal/agent-js-playwright](https://github.com/reportportal/agent-js-playwright)
- [How to send images attachment in POST api/v1/{projectname}/log · Issue #561 · reportportal/reportportal](https://github.com/reportportal/reportportal/issues/561)
- [reportportal Logs attachments imported by /v2/.../log API doesn't have correct name](https://github.com/reportportal/reportportal/issues/1176)
- [reportportal/client-javascript | DeepWiki](https://deepwiki.com/reportportal/client-javascript)
- [API Introduction | ReportPortal API Documentation](https://developers.reportportal.io/api-docs/)
- [Find duplicate images by SHA-256 in Node - DEV Community](https://dev.to/dev-sahadat/find-duplicate-images-by-sha-256-in-node-589696-bytes-saved-3769)