# own

What PlayBlocks itself costs a test, counted where its work is done. A run record says it on each phrase and on the test.

- **A piece of work** is timed by `own('read', fn)`, sync or async, which hands back what `fn` gives. The parts, each with what it covers, are the table `OWN_PARTS`: reading the page, building its tree, finding, holding an element for input, keeping the page as a frame, the pictures, the bell, the change log and counters, and the log itself.
- **How time adds up.** A moment in which several pieces ran counts once in an account's `ms`. An inner piece of another part takes its time from the outer one; with `whole`, everything inside is the outer part's (the bell's reads are the bell's). Time in which only the app or Playwright's input ran is nobody's: it is what a phrase took beyond its own.
- **Whose it is.** `counted(fn)` runs a phrase on an account of its own, and everything the phrase does or starts goes on it, so two flows at once are told apart. The bell listens on for a moment after a phrase: `lateCosts()` gives what an account came to since its entry was written (`told()`). What no phrase caused goes on the test's (`beginTest`, `testCost`).
- **DevTools calls.** `openSession(page or frame)` is the one opener of a DevTools session, so every call is counted on the phrase that makes it. Each is a round trip, which is most of a step's time on a browser of another machine. `npm run check:boundaries` refuses another module opening one by hand.
- **Memory** is `lowestHeap()`: the lowest heap after a full garbage collection since it was last asked. The heap as read at any moment swings with what the next collection takes away.

In a run's log (`log.jsonl`) a phrase's entry has `d.own` (`ms`, `parts`, `calls`), and the test's entry has its own work outside the phrases and `d.heap`; a picture's and a frame's entry has `d.bytes`. A test cannot read any of it.
