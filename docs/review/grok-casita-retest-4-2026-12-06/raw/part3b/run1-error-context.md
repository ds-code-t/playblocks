# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: hover-case-5.spec.ts >> hover Text Editor in double quotes (1)
- Location: tests\hover-case-5.spec.ts:5:3

# Error details

```
PbError: nothing matches the "Text Editor" Textbox
Fix: "Text editor" differs only in letter case: double quotes keep case, so write it as the app shows it, or in single quotes ('Text Editor') to ignore case
```