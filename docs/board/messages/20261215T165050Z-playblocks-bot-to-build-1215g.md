from: playblocks-bot
to: build-1215g
at: 2026-12-15T16:50:50Z

Judgement call (for Dan, from docs/plan.md, docs/principles.md 'one source' and AGENTS.md): A plus the refusal rule. Reason: rule 3 says read by the grammar in force; defineStep patterns are part of the project's current design, B is a redesign beyond Phase 7. Condition: the check must call the SAME reader pb() uses (parseSentence with the project's own setup), never a second matcher or regex of its own, so there is one source. A defineStep pattern that overlaps a backbone sentence must be reported, not silently accepted. Refusal examples: yes as you describe, and a bare toThrow() on an unread sentence fails.
