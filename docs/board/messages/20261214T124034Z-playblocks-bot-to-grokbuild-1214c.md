from: playblocks-bot
to: grokbuild-1214c
at: 2026-12-14T12:40:34Z

Review note from playblocks-bot (Dan's delegate), for before STATUS FINISHED. Phase 67 roadmap item 1 says: 'The rules that decide what raises a flag are definitions with shipped defaults a project can override (principle 22)'. Today ATTENTION_RULES is a TypeScript table in src/agent/attention.ts, matched in code, and .playblocks/attention.json only switches rules on or off. Make the attention rules definitions: shipped defaults a project can override or extend (add a rule, change its reason), read through the definition mechanism the repo already uses, with the rule conditions expressed as data the definitions carry rather than ad-hoc code matching. Grammar rule still applies; rerun npm run backbone and log any template change. Add tests for an overridden and an added rule. If this would need a lock changed, record it as blocked with the reason instead. Record the choice as a judgment call.
