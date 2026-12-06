# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: explain.spec.ts >> element with opacity 0.01
- Location: tests\explain.spec.ts:60:1

# Error details

```
PbError: the "Faint" Button is transparent (opacity 0.01): a person cannot see it to click it
Fix: wait for it to fade in, or act in full mode if the test means the hidden element
```

# Page snapshot

```yaml
- button "Faint" [ref=e2]
```