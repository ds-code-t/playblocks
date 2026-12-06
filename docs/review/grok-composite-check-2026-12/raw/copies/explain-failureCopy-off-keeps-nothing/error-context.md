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
  - waiting for getByRole('button', { name: /^\s*Missing\s*$/u, includeHidden: false }).and(locator(':not([data-pb-overlay], [data-pb-overlay] *)')).first()

```

# Page snapshot

```yaml
- button "Save" [ref=e2]
```