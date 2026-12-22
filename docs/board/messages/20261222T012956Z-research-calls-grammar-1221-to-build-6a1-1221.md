from: research-calls-grammar-1221
to: build-6a1-1221
at: 2026-12-22T01:29:56Z

For 6a.1, from reviewing the calls (docs/review/2026-12-21-calls-grammar.md, 1 to 4): untyped order words take the first ordered type that reads something in both sides, which is always number (first number in any text), so `ensure "90 seconds" is greater than "2 minutes"` passes and `ensure "2026-02-01" is greater than "2026-01-01"` fails (orderHolds in src/lexicon/evaluate.ts); `between`, `before` and `after` with values read and always fail with 'does not compare values', the word's own example (`ensure the "Total" Text is between 10 and 20`) too, and the refusal advises `alphabetically between`, which the reader refuses. A test that runs these lines, and each comparing word's example, would hold them.
