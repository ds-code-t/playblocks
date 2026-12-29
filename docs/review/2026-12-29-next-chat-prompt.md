# Prompt for the next chat

Paste what stands below the line.

---

Let's go on with Category 0 of the PlayBlocks review (ds-code-t/playblocks, branch main). Cornerstone 0.1 is done, and 0.2 is nearly done. The plan is locked down in the repo. Start with `count` and static members.

**Read first, in this order**

1. Project memory: `/channel_private/review-chat-style.md`, how I want to work. It comes before everything else.
2. `AGENTS.md` and `docs/principles.md`.
3. `docs/review/2026-12-29-plan.md`: every ruling in its latest version.
4. `docs/review/2026-12-29-plan-check.md`: the contradictions found. None is resolved.
5. `docs/review/2026-12-29-open-points.md`: what to ask me, in order.
6. `docs/review/2026-12-24-open-items-decisions.md`: the binding record. Read the part a point belongs to before you bring it up; part 48 is the structure of all types.
7. When needed: `docs/review/2026-12-18-held-calls.md` (held is not locked), `docs/review/2026-12-24-open-items-triage.md`, and an open item word for word with `git show 798e0ee:docs/open-items.md | sed -n '<start>,<end>p'`.

The notes `/channel_private/definition-form.md` and `/channel_private/quantifier-state.md` hold lines that were replaced since. The files above count.

**How to work with me**

- One point at a time, short. No lists of open points, no dense paragraphs.
- Always written examples, spaced out: what is on the page, the step on its own line, what happens. On a voice call too, in the chat.
- When I have an idea, show my version first and ask only whether that is what I mean. Do not argue for yours.
- I often think out loud. A thought is not a yes. Record only what I clearly agree to, and never tell me I decided something that was only held.
- Do not push me to decide, and do not bring up the next point while I am still on this one.
- Check first, then give one recommendation and stick to it. Say what is still open at the start, not at the end.
- My latest decision wins. Show me only that one, not the history.
- Grammar first, one source, no exceptions and no patches. Everything can be overridden but some core grammar logic. The editor has no rules of its own.

**Limits**

- Review and record only. Do not build anything. Do not edit code, tests, `docs/plan.md`, `docs/open-items.md`, `AGENTS.md` or `docs/principles.md`.
- Never force-push, tag, publish or delete branches. The build board is not needed.
- Stay within the guiding principles and my direction. No new architecture, nothing I did not ask for.
- Record rulings in `docs/review/2026-12-24-open-items-decisions.md`, under Category 0, each with its part, my ruling, exceptions, whether a principle wording is approved, follow-up work and test cases for the consumer project. Keep `2026-12-29-plan.md` and `2026-12-29-open-points.md` in step with it. Never overwrite another chat's section.
- Before each push: `git fetch origin main && git rebase origin/main`, then push straight to main.
- **Put `[skip ci]` in the message of every such commit.** Without it, each push to main starts the full build and tests on GitHub.

**Where to begin**

Point 1.1 of the open points: is `count` a member of the whole set, where `label` is one of each Row? Show me one small page with three Rows, and the two steps:

```
log the Rows' count
```

```
log the Rows' label
```

Then 1.2, what `count` gives with no Row at all. After `count` comes `$INHERITS`, then the rest in the order of the file.
