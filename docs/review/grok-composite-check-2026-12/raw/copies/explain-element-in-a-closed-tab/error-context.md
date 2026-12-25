# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: explain.spec.ts >> element in a closed tab
- Location: tests\explain.spec.ts:41:1

# Error details

```
TimeoutError: locator.click: Timeout 2500ms exceeded.
Call log:
  - waiting for getByRole('button', { name: /^\s*Inside\s+tab\s*$/u, includeHidden: false }).and(locator(':not([data-pb-overlay], [data-pb-overlay] *)')).first()

```

# Page snapshot

```yaml
- generic [active] [ref=e1]:
  - tablist [ref=e2]:
    - tab "One" [selected] [ref=e3]
    - tab "Two" [ref=e4]
  - tabpanel [ref=e5]:
    - button "Shown" [ref=e6]
```