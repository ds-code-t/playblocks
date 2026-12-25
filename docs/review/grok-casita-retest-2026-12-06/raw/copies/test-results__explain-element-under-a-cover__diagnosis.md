failure: element under a cover
message: TimeoutError: locator.click: Timeout 2000ms exceeded.
last steps: "click the "Covered" Button"

### The page at the failure

- The complete copy of the page (every frame and shadow root, typed values, no scripts; 0 frame(s), 0 shadow root(s), 7 ms): `diagnosis/copy.html`
- The composite at the failure, every element with its level and why: `diagnosis/snapshot.json` (`playblocks snapshot evidence diagnosis/snapshot.json <ref>` for one element)
- The viewer: the screenshot with every element drawn over it as a box to click: `diagnosis/viewer.html`
- n3 (button "Covered"): reachable
- n4 (generic ""): visible; can't tell yet: whether something covers it: no hit test here


### Needs investigation

- could not check on n4: whether something covers it: no hit test here
- Known: something covers the element; a check found a different value; n3 (button "Covered"): reachable; n4 (generic ""): visible

