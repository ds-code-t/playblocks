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


## Held at 20:37 to 20:49: LOCKED by Dan at 21:00 (item 8, the foreground method, locked 2026-12-06 12:21 and built)

- **Clean-sheet composite, question 1 (roles): held answer.** Use the shared W3C roles (Core-AAM) as the default base on every surface. A role is one more thing a definition can match on, beside XPath, text or a picture; the default Button matches "role is button" everywhere. Consumer projects, profiles and apps customize through the usual overrides, as with DOM defaults. Not all or nothing.
- **A general PlayBlocks rule (not only the composite): built-in definitions are references, copies and versions.** Every built-in definition (element types, profiles, flows, blocks) is available as a locked block. It can be placed anywhere (even inside an if) and expanded to read how it works. Editing never changes the original: an edit makes your own copy. The original is always there to use again. "Do the usual" is a reference to it. On upgrades:
  - a plain reference follows the installed PlayBlocks version, and the upgrade check lists what changed and runs the tests that use it;
  - a reference can be pinned to a version, and PlayBlocks keeps older definitions shipped, so a pinned one always resolves and stays a readable block;
  - copies are your own blocks and never change;
  - nothing fails hard or freezes into non-Blockly code; a warning from the upgrade check is enough.
  Every reference is stamped with the PlayBlocks version it was made against. Every copy keeps a short history (copied from which definition, which version, when) as metadata in the saved file, shown in the Workbench's info panel.
- **Clean-sheet composite, question 2 ("can't tell yet"): Dan's leaning.** Always be honest: show it in test writers' failures too, because an agent analyzing later needs it. Dan's question: can't CI take screenshots anyway? (Answered: yes for browsers, headless too; the gaps are elsewhere.)
- **Item 8 (one foreground method): Claude's recommendation after Grok's Casita run (PR #4, `casita-foreground-2026-12.md`).** Replace the three-tier `Front` with "j2": the helper sends its own zero-distance `SendInput` mouse move, then `SetForegroundWindow`, then checks. 300 of 300 (50 behind each of six apps), typed character landed 300 of 300, median 7 ms, no taskbar flash, 60 of 60 from a windowless process. Today's `Front` also reaches 300 of 300, but takes about 304 ms for Store apps and flashes the taskbar every time. Claude recounted the raw rows in `p2.csv`: they match. Also: check element focus after `Front` before typing, and put the logged fields in the error message. Not run yet: a real local click, RDP or locked session, elevated windows, full-screen apps. Dan decides.

- **Locked 21:00 with them:** build order (claims first); accessibility data never evidence of visibility; visibility as a filter chain; multi-step reveals; the torture-test page. See `docs/design.md`, "The composite from a clean sheet", and AGENTS.md principle 20.

## Held 2026-12-06 03:33: remote machines (VDIs)

Dan, voice, 03:00 to 03:33: a small utility for running tests on many VDIs, machines known by their machine name, linked to runs like every other entity, a "Machines" page for the connection list (a form, not Blockly), "run on" as an inherited setting naming tags or categories, benching machines that keep failing, the list possibly shared through a GitHub page. Held, not locked; research in `docs/research/remote-machines.md`, with four questions for the morning.

## Remote machines, refined (Dan, voice, 2026-12-06 11:00 to 11:52): locked 12:19, moved to `docs/design.md` part 7
