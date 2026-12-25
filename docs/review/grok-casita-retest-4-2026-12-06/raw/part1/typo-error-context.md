# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: explain.spec.ts >> typo in a name
- Location: tests\explain.spec.ts:68:1

# Error details

```
TimeoutError: locator.click: Timeout 1500ms exceeded.
Call log:
  - waiting for getByRole('button', { name: /^\s*Savee\s*$/u, includeHidden: false }).locator('pb={"op":"operand","o":{"k":"shown","v":"Savee","exact":false,"letters":false,"cs":true},"self":true}').or(getByRole('button', { includeHidden: false }).locator('pb={"op":"operand","o":{"k":"shown","v":"Savee","exact":true,"letters":false,"cs":true},"self":true}')).locator('pb={"op":"operand","o":{"k":"css","v":"*"},"self":true}').first()

Did you mean "Save"? Nothing on the page is named "Savee".
```

# Page snapshot

```yaml
- button "Save" [ref=e2]
```