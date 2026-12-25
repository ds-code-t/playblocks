failure: cross-origin iframe with a typed value and a password
message: TimeoutError: locator.click: Timeout 1500ms exceeded.
console errors and warnings (3):
  #7 warn Generic (errorType: FormInputAssignedAutocompleteValueToIdOrNameAttributeError; violatingNodeAttribute: id)
  #10 warn Generic (errorType: FormInputAssignedAutocompleteValueToIdOrNameAttributeError; violatingNodeAttribute: id)
  #21 warn Generic (errorType: FormInputAssignedAutocompleteValueToIdOrNameAttributeError; violatingNodeAttribute: id)
the last input on the page:
  #17 focus input "Note" #note
  #18 change input "Note" #note
  #19 focus input "Secret" #pw
last steps: "click the "Not there" Button"

### The page at the failure

- The complete copy of the page (every frame and shadow root, typed values, no scripts; 1 frame(s), 0 shadow root(s), 10 ms): `diagnosis/copy.html`
- The composite at the failure, every element with its level and why: `diagnosis/snapshot.json` (`playblocks snapshot evidence diagnosis/snapshot.json <ref>` for one element)
- The viewer: the screenshot with every element drawn over it as a box to click: `diagnosis/viewer.html`


### Needs investigation

- no known cause explains this failure

