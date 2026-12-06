# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: explain.spec.ts >> element in a closed tab
- Location: tests\explain.spec.ts:42:1

# Error details

```
PbError: the element is not shown yet: a person would first click the "Two" Tab
Fix: say it in the test ("click the "Two" Tab"), or let steps do it: settings({ reveal: { select: true } })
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