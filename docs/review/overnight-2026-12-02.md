# Overnight build, 2026-12-02 to 03: calls for Dan to review

Dan asked for everything locked down to be built overnight, with every judgment call listed here for review in the morning. Each entry says what was decided, why, and where to change it.

## Query language (Phase 22)

1. **Operator words are capital only.** Lower-case `and`, `or`, `not` are plain text inside an operand (so `the "Terms and conditions" Link` and `click the "Save" Button and ...` keep working). Change in `src/select/parse.ts`.
2. **`>>` binds loosest,** below OR: `A OR B >> C` searches for C inside (A OR B). That matches decision 7. A chain `A >> B >> C` reads left to right.
3. **The OR NOT warning fires above 50 elements** added by a NOT under an OR. Configurable per call (`wideLimit`).
4. **Colour tolerance defaults to 10** (CIEDE2000; about 2 is the smallest difference a person notices, 10 is "clearly the same colour family"). Written as `fg~#d32f2f<12` or `bg~red`; a few basic colour names are accepted.
5. **The CLI op is called `select`** (`playblocks select <snapshot> "<query>" --explain`), owned by the snapshot module.
6. **A raw XPath that starts with "(" is still XPath** when it has no operator words, so `(//a)[last()]` keeps working; a query with operators should use `xpath=`.
7. **Live pages: queries compile to native Playwright locators** wherever possible (AND is `locator.and`, OR is `locator.or`, `>>` searches inside), so auto-waiting and strict mode work. NOT and colour run in a `pb=` selector engine registered with Playwright, in an isolated world, built from the same role and colour code the snapshot uses. Inside NOT, element descriptions must be simple (category, text, states); ordinals and context go outside the NOT.
8. **New public functions:** `locateQuery(query)` returns a Playwright locator for a query (usable with `expect`), and `registerSelector(name, query)` adds a named selector used as `@Name`. A category registered with `query` can be used in step sentences like any other (`click the 2nd "View" Row Action`).
9. **Relations inside a query** (`near`, `above`, `after`) are not supported on live pages yet; they still work in step sentences. Use `>>` for "inside".
