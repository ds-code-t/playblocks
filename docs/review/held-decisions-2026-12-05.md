# Decisions held for the next implementation sweep (2026-12-05, evening review)

Dan and Claude went through the open items by voice (17:45 to 18:12). Dan asked to hold the decisions and start building them only when he says go. Nothing here is built yet. When he says go, each item moves into `docs/design.md`, `docs/plan.md` and, where locked, `AGENTS.md`, and is built.

## Agreed

1. **Alert and Dialog are two words with two meanings.**
   - An **Alert** is a box drawn by the browser or the operating system, outside the page or app:
     - the browser's alert, confirm and prompt;
     - a system message box on Windows, Mac or Linux.
   - A **Dialog** is built inside the page or the app: an HTML modal, or an app's own Save As or settings window. It is an ordinary element type that can be found, filtered and acted on.
2. **Alerts behave like any element.**
   - PlayBlocks is always listening, so a native alert stays open instead of being closed by Playwright.
   - A click that opens one finishes as soon as the alert appears.
   - "accept the Alert" then waits for it like any element.

   The word "next" is then not needed for alerts. This needs a test before it is relied on.
3. **"next" and "previous" are relative filters**, for the next implementation sweep (Dan: "lock it in for the next implementation sweep"). "fill the next Textbox" means the first Textbox after the element last used, in reading order; "previous" is its partner. They combine with every other filter.
4. **One waiting rule everywhere.** A missing or disabled element is waited for, then fails with a clear reason. That holds in the page, for the browser itself (its own controls and alerts) and on the desktop. There is one default wait on the master block, which can be overridden per surface (page, alerts, browser, operating system) and per step, through the usual inheritance.
5. **Per-element waits.**
   - An element type, in a profile or app definition, can carry its own wait, longer or shorter.
   - Order, from general to specific: master block, profile and app, element type, step. A wait set on a step wins, as the most specific intent.
   - A setting on a step can target one element type ("Buttons wait 10 s") for that step and what it reaches.
   - A block can switch to another profile for its own inheritance scope. This was not written down before; profiles themselves are still "agreed in talk".
6. **"Inheritance scope" (the term is agreed).** Every setting, profile, hook and trigger has the same choices for where it applies:
   - the step itself;
   - its nested steps;
   - the steps that follow it, until something changes it again;
   - any mix of these, including everything except the step itself.

   There is no "siblings only": setting it on the parent covers that. Phrases are horizontally joined steps and follow the same rule.
7. **Behind a modal is human mode, not a special rule.** In human mode (the default configuration) a click on something behind an open modal fails, because a person can't reach it. In full mode it goes through. The application never makes this judgment itself; the configuration does.
8. **Bringing a window to the front: one reliable method, not a ladder of retries.** The three-tier escalation (plain calls, an Alt tap, minimize and restore) adds side effects. Grok tests on Casita which single method works every time, and why the plain call failed there (`docs/review/grok-prompt-foreground-2026-12-05.md`). The chosen method is then the only one, and its use is logged. Dan (18:13): or meet the operating system's known requirement directly (make the helper's own input the last input) and do that. Dan (18:14): Claude evaluates Grok's results and recommends.
9. **Notepad (done, built 17:48).** Tests clean up only their own tab.
10. **Operation words follow one pattern (Dan, 18:15 to 18:18).**
    - accept, dismiss, close, open, expand and collapse are ordinary operation words, like click and select.
    - Each has a broad default, and each element type can define what it means for it, by override or by adding to the default ("do the usual").
    - Defaults:
      - **close** finds the usual close control: an X icon, a close label or class, or a button saying "Close", across plain HTML, React, Angular and the like. It falls back to Escape.
      - **dismiss** means cancel.
      - **accept** means OK or confirm.
      - **expand** and **collapse** apply to sections, trees and dropdowns.
    - On an Alert, close and dismiss come out the same. On an in-page Dialog, close is its X and dismiss is Cancel.
11. **Every find or check waits for the page to settle first (Dan, 18:19).** This covers positive and negative checks alike. Settled means:
    - the page has loaded;
    - the network is quiet;
    - no Loading element is showing. "Loading" is an element type each profile can define, spinners included.

    So "ensure no Error is visible" passes only once the page has settled and none appeared. All these waits are ordinary settings with inheritance scope. This replaces the open zero-match question "`no X` on a page that has not drawn".

## Parked (to discuss again, nothing decided)

- **`every`, `all` and `any` with zero matches.** Today `click every Button` with none is an error. Dan's guiding rule for this discussion: step words must translate to fixed logic, the way mathematics and code do, so they stay consistent in any combination. They should be intuitive too, and the words themselves may change. Dan wants to think it through before any suggestion.
- The earlier zero-match questions (`any` with a plural, and the `if any` comma wording, which Dan put in this parked discussion at 18:22) belong to the same discussion. (`no X` on a page that has not drawn is answered by item 11.)

## Still to go through (paused by Dan at 18:23; resume with get-and-save chaining)

From the open-items list:
- tables (G31);
- older open topics (G23; pickleball's data tables were already settled by "Tables on blocks");
- items that are not locked (G22, G24);
- live reporting;
- the remaining judgment calls from 2026-12-05 (`judgment-calls-2026-12-05.md`), and those still unreviewed from earlier days.
