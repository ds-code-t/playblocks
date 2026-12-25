# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: explain.spec.ts >> cross-origin iframe with a typed value and a password
- Location: tests\explain.spec.ts:75:1

# Error details

```
TimeoutError: locator.click: Timeout 1500ms exceeded.
Call log:
  - waiting for getByRole('button', { name: /^\s*Not\s+there\s*$/u, includeHidden: false }).and(locator('pb={"op":"operand","o":{"k":"shown","v":"Not there","exact":false,"letters":false,"cs":true}}')).or(getByRole('button', { includeHidden: false }).and(locator('pb={"op":"operand","o":{"k":"shown","v":"Not there","exact":true,"letters":false,"cs":true}}'))).and(locator(':not([data-pb-overlay], [data-pb-overlay] *)')).first()

```

# Page snapshot

```yaml
- generic [ref=e1]:
  - generic [ref=e2]:
    - text: Name
    - textbox "Name" [ref=e3]: Ada on the page
  - generic [ref=e4]:
    - text: Password
    - textbox "Password" [ref=e5]: ******
  - iframe [active] [ref=e6]:
    - generic [ref=f1e1]:
      - generic [ref=f1e2]:
        - text: Note
        - textbox "Note" [ref=f1e3]: Ada typed in the frame
      - generic [ref=f1e4]:
        - text: Secret
        - textbox "Secret" [active] [ref=f1e5]: ******
  - button "Go" [ref=e7]
```