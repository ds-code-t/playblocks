# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: explain.spec.ts >> failureCopy off keeps nothing
- Location: tests\explain.spec.ts:88:1

# Error details

```
TimeoutError: locator.click: Timeout 800ms exceeded.
Call log:
  - waiting for getByRole('button', { name: /^\s*Missing\s*$/u, includeHidden: false }).and(locator('pb={"op":"operand","o":{"k":"shown","v":"Missing","exact":false,"letters":false,"cs":true}}')).or(getByRole('button', { includeHidden: false }).and(locator('pb={"op":"operand","o":{"k":"shown","v":"Missing","exact":true,"letters":false,"cs":true}}'))).and(locator(':not([data-pb-overlay], [data-pb-overlay] *)')).first()

```

# Page snapshot

```yaml
- button "Save" [ref=e2]
```