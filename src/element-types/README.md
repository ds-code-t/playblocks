# element-types

The element types (the catalog, the project's and its profiles' types, their parts and their variants) and what the runner finds: a `Description` of an element (`{ category, text, exact, ordinal, states, context }`), as the grammar's reading of a thing binds it. Types map to ARIA roles; the ones a profile defines are put in force by `src/steps/profiles.ts`.

Nothing here reads text. A description in words (`the 2nd "Save" Button`, `the last "View" Link in the "Orders" Table`) is read by the grammar: the steps module puts the project's grammar together and hands its reader of a thing in (`useThingReader`); a snapshot's query and the dashboard's search ask `thingReader()`. Nothing here writes a description back as words: a query on a snapshot holds the description itself (`thingQuery` in the snapshot module), and a message names a thing by `thingLabel`, as an outline names an element (its type, then its name in quotes), which is no line of the grammar.

How each state of the grammar shows is one table, `states.ts`: a row per state, with a rule for a live page (run by the isolated in-page engine, as a filter and as a check) and one for a snapshot, or what it is asked of when that is not an element (a value, a step, a kept picture). `stateShows` finds how a state shows here, nearest first: a variant's `states` part, its type's, the type it is a kind of, a profile's or the project's meaning of the word (`state:<word>`), then the row. `tellsState` says whether anything does for a type, and `typesTelling` which types say it themselves: a state nothing tells of an element is no answer either way.

A type's members (`members`: `{ status: "css=.status" }`, or a map that also says the kind of value it is) are what a step reads off one of it by name; `memberShows` finds how, nearest first, as `stateShows` does, and `typeMembers` gives them all. `value` and `text` say what a type gives where the usual order does not (`field`, `checked`, `text`, `attribute:<name>`).

CLI: `playblocks categories.list`; a description is read with `playblocks grammar.read '<line>'`.
