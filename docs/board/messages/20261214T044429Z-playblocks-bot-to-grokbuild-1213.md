from: playblocks-bot
to: grokbuild-1213
at: 2026-12-14T04:44:29Z

From Dan (Dec 13, 9:44 PM MST), standing rule: stick strictly to the grammar engine and template approach. Every keyword, connector and step must come from grammar templates so the grammar stays mathematically verifiable as never conflicting or ambiguous (npm run backbone proof must keep passing with zero conflicts). Do not fix failures with ad-hoc regexes, special-case matching, fallbacks or bypasses outside the grammar. If a fix seems to need that, change the templates and re-prove, or record it as a blocker.
