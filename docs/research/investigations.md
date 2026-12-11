# Investigations to do

A to-do list of investigations, kept apart from the build list. Started 2026-12-11 11:01 (chat `review-1209`).

**The instruction is locked** (Dan, voice, 2026-12-11 11:01: "start a to-do for investigation separate from the build … lock that in as the instructions").
- Before a build starts, or as its first part, the chat works through the open items here. It asks whether the design is elegant and cohesive, not only whether the locked items can be built.
- If an investigation points to a large change, the chat stops, walks Dan through it and waits for him before building.
- Small findings go in the review notes as judgment calls, as usual.

Add an item whenever a question about the shape of the design comes up. Mark it done with the date and where the answer is written.

## Open

1. **The category breakdown of the grammar** (Dan, 2026-12-11 11:00).
   - **The categories:** element types (capital), value types (lowercase), a value's source (typed in, reference, sealed slot, expression), members (original, text, content, value, label, name, attribute), states, relations and comparison words (`is` and `equals` now separate), quantifiers (some, all, no; every and any), count words, the group's joiner, tags (raw, mask), contexts, verbs and the ensure / verify / try slot.
   - **Questions:** do these categories make sense, and do any overlap or merge? Is each word in exactly one category? Is the whole elegant and cohesive, so that a new word fits by adding one row?
   - **The output** is a short map of the categories and how they relate, with anything that should merge or split, for Dan to walk through.
2. **`label` and `name`: do we need both?** (Dan, voice, 2026-12-11 11:12)
   - **Today:** both are members. On the web, `name` would be the accessible name and `label` the visible label text. For most DOM elements the accessible name is what a person reads (a button's text, a link's text, an input's label; never a URL), so the two usually give the same thing.
   - **Option to weigh:** keep both, with `name` defaulting to `label` and either one overridable per type or profile. Since 11:22 the name match and `labelled` read `label`, so the question is whether `name` earns a place of its own.
   - **Also to settle — which members every type must have, and whether each must have a value.** The four with defaults on every type are `original`, `text`, `content` and `value`. `original` cannot be overridden, and `value` falls back to `original`. `label`, `name` and `attribute` are optional members a type defines when it has them.
   - **Related:** a name in front of a type (`"Save" Button`) matches the type's name sources (label, accessible name, visible text …), while `contains`, `starting with` and `ending with` read the text member. Since 11:15 that comparison is the "name match" definition block (`docs/design.md`); making it ignore case is an override of that block. Whether an inline form is also wanted is still open.
3. **Comparison modifiers: the set, and how they are named** (Dan, voice, 2026-12-11 11:24)
   - **Today** (lexicon, "Quote styles and comparison modifiers", locked in batch 3):
     - How a comparison is done is a modifier chosen beside the comparison word, never a quote style.
     - Each modifier is a definition (a small flow returning true or false) that shows up in the drop-down once defined; profiles define their own and override the defaults.
     - The default, when none is given, is whitespace-normalised and case-sensitive.
     - PlayBlocks ships one modifier, `ignoring case`.
   - **To investigate:**
     - Which modifiers should ship: ignoring case, ignoring spaces or punctuation, ignoring accents (Unicode normalising), whole word …
     - One naming pattern for all of them: `ignoring …` reads best after the object (`contains "save" ignoring case`), against `case-insensitive` or similar. Whatever pattern is chosen, every modifier follows it.
     - Where they apply: every text comparison word (contains, equals, starting with, ending with, matching, labelled), and the name match through an override.
     - How they show in the blocks and when the text switches to the explicit `labelled` form.
     - **`ignoring` as one word that takes a list** (Dan, 11:30): `ignoring case and punctuation`. Each item loosens the match further, so the items are joined by `and`. How this sits in the category breakdown (item 1) is part of the question.
     - **The opposite direction:** a way to make matching stricter than the default. One option is reusing `exactly` (already "tolerance zero"), so that `equals exactly` also switches off the whitespace clean-up.
     - **The split between modifiers and value types:** a modifier only changes how two things are compared, and neither value changes. Pulling something out of text (the digits in `Order #A-1234`, a number written with dashes) is reading a value, so it belongs to a value type: a lenient variant whose recognise rule takes what it needs and ignores the rest instead of failing.
4. **Concept: how value types are assembled** (Dan, voice, 2026-12-11 11:30; split from the specifics at 11:35; the directions agreed in it held by Dan at 14:43). Only the model here; finding libraries and settling concrete types is item 5.
   - **The model** (already the shape of `color`, with hex, rgb and named; and of `duration` since 09:30): a value type holds the data in one pure form. Every way it can appear in text is a variant, with its own recognise rule and a mapping to the parent. Conversions between variants then come for free, and the parent never needs the punctuation of any one written form.
   - **To investigate:** go through the value types and the common real-world ones with this model in mind. Examples:
     - phone numbers (parentheses, dashes, spaces, country codes);
     - social security numbers (dashed or plain);
     - zip and postal codes;
     - addresses, which may be very different (several parts, many orders and countries);
     - money, percentages, sizes;
     - lenient numbers (a `digits` variant that takes the digits from mixed text).
   - **Questions:**
     - What is the pure form for each?
     - Which variants does PlayBlocks ship, and which does a project define?
     - Does a lenient variant fail or flag when it has to throw text away?
     - Does this fit the 09:30 rule that written units are variants? (That pass is in `docs/plan.md`.)
   - **Members against variants** (Dan, 11:33). A variant is the same data written another way (a state's full name or its two letters; a phone number with or without dashes). A member is a piece of the data (a phone number's country code, area code and local number; an address's street, city, state and zip code). Members belong to the pure type, so every variant has them, and each member has its own value type. A member can be a value type with members of its own (an area code with its region), added by a profile when needed.
   - **Reading members** (Dan, 11:33): a saved value is a data object, and its members are read with a dot: `save the "Address" Field address as "x"`, then `{{x.zip}}`. This is the same dot as `{{name.live}}` and `{{name.query}}`. Being able to pull parts out for checks is the main use in tests.
   - **Variants by country:** the same data written the way each country writes it (an address, a phone number, a date) is a set of variants of one pure type.
   - **Composite value types** (Dan, 11:35 to 11:36): a value type whose members are other value types, a `person` being the example (holding names, addresses, emails, phone numbers). At this stage only the concept:
     - Can a type be built from other types?
     - Can a member hold a list, and how is one item read (`{{p.addresses.2}}`, or a filter)?
     - Is such a type shipped, or an example a profile copies?
     - How does it relate to generated test data and to masking?
     - **Rich, not lean** (Dan, 11:39): every member is optional and may hold a list, so a person type can have every field that is useful (addresses, emails, phone numbers and many more). Empty members are simply unset and cost nothing; a project can still add its own.
     - **Filled in as the run goes** (Dan, 11:39): each time a step reads a phone number, an email or an address from the page, it can be saved into that person's member, so by the end one object holds everything gathered. How a step adds to a member (and to a list member) is part of the model.
     - **Masking is an option, not the default** (Dan, 11:39): the data is usually fake test data, so masking is available for a person (or any member) but off unless chosen. Keep in mind that it can hold real personal details.
     - Do not use the word "profile" for this. It already means the inheritance scope; "the project adds fields" is the wording.
     What goes in a person is item 5.
   - **The data generator** (Dan, voice, 2026-12-11 11:42). A general ability to create fake, random and unique values, not tied to `person`:
     - **One slot on every value type.** Each value type has an optional **generate** function: it makes a value of that type (a realistic address, a colour, a date). A type or project can override it.
     - **A default generator** fills any type without understanding it, from its recognise rule or members. A type's own generator does better.
     - **The type says what must be unique.** For a composite type, it also says which members are generated and how.
     - **Uniqueness without keeping a record:** mix a timestamp with random bits, the way ULID and UUID version 7 already do, so values never repeat and nothing has to be stored.
     - **The catch: small values** (a 5-digit zip code, a phone number) have no room for a date. They need either a record of what has been used, or an accepted rare repeat. Which one, per type, is part of the question.
     - **Generated values are PlayBlocks-local,** controlled within PlayBlocks. Unique IDs work for PlayBlocks' own purposes and for any value type.
     - Libraries (a fake-data library such as faker) are item 5.
   - **Members that must agree, and the data that backs them** (Dan, voice, 2026-12-11 12:00 to 12:03):
     - **A consistency rule:** a composite type (an address) can declare a rule between its members (city, state and zip code belong together), backed by a data table.
     - **Parsing** checks the members against each other with it.
     - **An off switch:** the rule can be turned off when consuming data, so fake or partial data does not break a test.
     - **Cascading drop-downs:** the same table drives the drop-downs in the editor. Picking a state filters the cities, which filters the zip codes.
     - **The US table** includes DC, the territories (Puerto Rico, the Virgin Islands …) and military APO / FPO addresses.
     - **The table is also the generator:** pick a real city, state and zip code row and invent only the street name and number. For types PlayBlocks defines, Faker is not needed for this; it is left for things like names.
   - **Composites all the way down, one generator** (Dan, voice, 2026-12-11 13:43):
     - **Nesting:** a value type's members are value types themselves, to any depth. A person holds an address, an email, an SSN and a phone number; an address holds a zip code, a city and a state. Each part keeps its own recognising, variants and validation.
     - **Generating** is the same mechanism at every level. A composite generates each member with that member's own generator, under the composite's consistency rules: a random city, in the right zip code, in the right state. A person is generated the same way as an address.
     - **Generating is consistent by default** (corrected by Dan, 13:44). Generated parts agree (zip code, city, state) and every part is random, unless overridden. Like everything else, this is overridable: a type or project can override the generator or switch the consistency rule off for generating too, for example to produce deliberately mismatched addresses for a negative test.
     - **Designed to plug in stronger checks and sources** (Dan, voice, 13:45). A consistency rule, a recogniser and a generator are each a definition, so an override can call anything a flow can call: an outside service (an address-verification API), an external database, or a local one. For example, a project could check that a real person matches real addresses, or generate from its own data. The built-in table is only the default source. This needs a common shape for "check these members against a source" and "fetch a consistent set from a source", with caching and a way to run offline.
   - **Reserved values instead of "safe mode"** (Dan, voice, 2026-12-11 13:50 to 13:55). There is no toggle and no "safe" name, since a name should not promise safety. Each type's default generator draws from ranges reserved for testing where they exist: 555-0100 to 555-0199 phone numbers, example.com and `.test` domains, the test card numbers payment providers publish, documentation IP ranges. A project wanting realistic-looking values overrides the generator. No new type: a 555 number is still a phone number. A type may list its reserved range in its definition, so a value can be checked as reserved.
   - **What a generator is** (Dan, 13:55 to 13:57): not a new category. It is a definition slot on the value type, like recognise and convert, returning a value of that type. It can be any algorithm and take inputs (a range, a country). Filling in the recognise pattern is one easy default for simple types; check-digit types need real logic; composites draw from tables and call their members' generators.
   - **Overriding inside a profile** (Dan, 13:57 to 14:00): a lower profile inherits the whole type and overrides only the slots it changes, such as the generator. Each profile stores only its own changes, and the rest is looked up from the parent slot by slot, whatever the parent is (built-in or a project's own). No copying. Members can be hidden, not deleted. The editor flags an inherited slot that relies on something changed or hidden (an inherited generator that still fills a hidden extension). A copy is only for a separate type with its own name.
   - **Everything on a type is a member, and every member is a function** (Dan, 14:00 to 14:02). Like a class with properties and methods:
     - **Two kinds of member:** data members (zip, area code) and behaviour members (recognise, convert, generate, the comparison words, the name match). One rule covers inheriting and overriding both.
     - **Required behaviour members** can be overridden but never hidden, like an abstract method.
     - **Every member is a function,** worked out lazily from the original. A "property" is a function with no inputs.
     - **The caller is an ordinary argument** every member receives. The defaults ignore it, so results stay predictable; a project may override that for a specific purpose, at its own risk (principle 22). Masking is the existing case of this.
   - **Caching, the same mechanism as cached steps** (Dan, 14:02 to 14:04): a member caches its result, and a condition decides when to work it out again: after a time, on an event, or any logic. "Always recompute" is the case where the condition is always true. This matters for definitions with side effects, and for live reads such as an element's text.
     - **Each value instance has an ID** and its own cache map, keyed by member and arguments (the caller included), so one member can hold several cached results side by side. Under the hood this may be one shared store.
     - **History:** by default the latest result plus one previous copy is kept, which can be restored. How many copies are kept is overridable.
     - **Lifetime:** the cache belongs to the instance and lives as long as something can still reach the value. An unnamed value on a step goes when the step ends; a value saved under a name is kept by that name.
   - **Clean-up at the block level** (Dan, 14:04): see item 6.
   - **Generating and parsing are two jobs** (Dan, 11:44): generating is ours, so it produces the pure form directly and any variant formats it. Parsing reads messy real text back into the pure form, and only parsing may need heavy libraries. Pure Node.js libraries are welcome bundled; only libraries that need a native install are avoided. Parsing is easier when the country is known.
   - **When does something earn a value type?** (Dan, 11:48) Proposed rule: only when it has one pure form and more than one written form. Otherwise it stays plain text.
     - **Code lists** are one type per concept, with the standard code as the pure form and every name and abbreviation as variants. Countries use ISO 3166-1 (`US`, with `USA` and "United States" as variants). States, provinces, regions and counties are all one `region` type on ISO 3166-2 (`US-AZ`, with "AZ" and "Arizona"), not a type per country. Currencies use ISO 4217, languages and locales BCP 47, time zones the IANA names.
     - This keeps the number of types small, because the variation is in the variants, not in new types.
   - **Recognising text: certain, guessed, or ambiguous** (Dan, voice, 2026-12-11 11:49 to 11:51). Recognising tries every variant of the type and keeps all that fit. Dates are the clearest case: many written forms, often by country.
     - **One fit** is certain.
     - **Several fits** (`01/02/2026`: US or European) is ambiguous. A setting chooses between two behaviours. **Best guess and keep going:** the profile's or locale's preferred variant wins, for example. **Stop:** an "ambiguous date" error that lists the candidates. Naming the variant (`{{d}} us-date`) settles it.
     - **Either way it is flagged**, even when the best guess was taken and the run went on. The run report shows it.
     - **Fixing it from the report:** the report is the same object as the script (as decided), so the flag offers to branch off a new version of the script with the variant chosen from a drop-down that lists the candidates. This is the same choice the editor's ambiguity pop-up offers while writing.

5. **Specifics, after item 4: the concrete value types, their members, and libraries** (Dan, voice, 2026-12-11 11:35 to 11:36: "after we do that one … the specific stuff like what would go in a person, and value type … and how members are valued"). Once item 4 has settled the model:
   - **Which value types to define:** person, address, phone number, postal code, email, money, US state names, dates, colours, and so on.
   - **What each holds:** its members, each member's value type, and which members hold lists. For example, what goes in a person, and an address's street, city, state, postal code and country code.
   - **Variants by country:** addresses in the US, Europe and worldwide, with country codes and each country's written form; also phone numbers and dates.
   - **Libraries to parse and format them,** evaluated for each type. Also a fake-data library (such as faker) for generating a person for tests.
   - **Address checking and safe fake addresses** (Dan, voice, 2026-12-11 11:58 to 11:59):
     - **Never real street addresses** in generated data: they could point at real people's homes.
     - **City, state and postal code consistency is the practical level** to hold as data. The US has about 42,000 zip codes, so the table is a few megabytes, from free sources such as GeoNames or Census data; other countries have similar tables. A zip can cover more than one city name. With this, parsing can check that a city, state and zip belong together, and fake addresses can combine a real city, state and zip with made-up street names and numbers.
     - **Street-level checking** needs an outside service (the USPS address API, for example), so it is an optional add-on at most.
     - Sizes, sources and licences still to be checked.
   - **The ship-first list of about 40 value types** from the second pass is accepted as the starting set (Dan, voice, 13:43: "I accept your judgment"; held, not locked). The list can grow or change later.
   - **Catalogue and generation, second pass (2026-12-11 12:05):** `docs/research/value-type-catalogue.md`. It covers which candidates earn a type (about 40 to ship first, a later list, and a list left to projects), Faker's real validity rates, and a recommended generation strategy: build the parts and compute the check digit, fall back to `randexp` on the recognise pattern, then validate everything, with safe reserved values by default. Not yet reviewed by Dan.
   - **Library survey, first pass (2026-12-11 11:55):** `docs/research/value-type-libraries.md` (pure JavaScript only; picks, fallbacks, licences, a Faker validity test, gaps PlayBlocks fills itself). Not yet reviewed by Dan.
   - **Found so far** (Dan, 11:33; found 2026-12-11 by a web search, not yet evaluated):
     - Phone numbers: `libphonenumber-js`, a smaller rewrite of Google's libphonenumber. It parses numbers in many written forms (it can also find them in text) and formats them back, national or international.
     - Addresses, worldwide: `libpostal`, a C library with Node bindings (`node-postal`) that labels the parts of an address (house number, road, unit, postcode, city, state, country). It needs the C library installed, which clashes with "no installed helpers" (design, item 5), so it would be optional at most.
     - Addresses, US: `parse-address`, a regex-based US street-address parser in plain JavaScript (number, street, type, city, state, zip). A newer fork, `@sroussey/parse-address`, says it covers many more countries.
     - Formatting addresses by country: `i18n-postal-address`.
     - Still to look up: money (currencies and amounts), dates (already parsed somewhere in the code?), color (`culori` or `chroma-js`), US state names, postal codes.
     - Evaluate each for licence, size, maintenance, and whether it runs without a native install.
6. **Memory and clean-up across blocks, steps and runs** (Dan, voice, 2026-12-11 14:04; everything agreed in it held by Dan at 14:43, to be worked out in full by the investigation). Is clean-up automatic, given how dynamic everything is (blocks reference the code beneath them; going back, undo, re-runs)?
   - **What JavaScript does by itself:** the engine frees an object once nothing refers to it. This is not instant, but our code needs no step for it.
   - **What we must get right: our own structures must not hold references by accident.**
     - A per-value cache kept as a `WeakMap` keyed by the value object dies with the value. A shared `Map` keyed by an ID string does not, so it would need its own clean-up.
     - The run report holds its results on purpose, because the report is the script object. Values stay alive for the run by design, and how much the report keeps (deep logs, snapshots) is a setting.
     - Editor undo history holds references by design, bounded by its length.
     - Step maps go when their block ends.
   - **Keeping things across runs** ("what a member returned last month") is saved storage, not memory. It is explicit, with a retention default that can be overridden.
   - **What a step holds after it ran** (Dan, 14:05: "does the step have reference to all the value types in it?"). The current rules do not say. What is settled:
     - The step map holds what `as` names, for the step and its nested steps.
     - A saved or named element stores its description, its trusted key and a snapshot of its values.
     - The run record captures what each step did (phrases, screenshots, calls, logs, flags).
     - **Proposal to weigh:** the executed step keeps the values it used and produced as recorded data (a snapshot) for the report, branching and replay, not the live value instances. Live instances and their caches stay alive only through names. This keeps the report complete without keeping every cache in memory.
     - **Dan's direction (14:07):** every step always records the values it used in the run record, whatever else happens. That record lives outside the Node.js memory, on disk: today `log.jsonl` and `record.json` per test attempt, and the dashboard's SQLite file. So it stays readable after the run without keeping anything alive in memory. To settle: which values each step writes, in what form (with masking applied), and how a later run or the editor reads them back.
   - **The run store** (new, 2026-12-11; settled by Dan at 14:40, replacing the earlier wording of 14:08 to 14:34):
     - **It holds only what the test saves.** When a step saves something to the run map, a step map or a global and the thing is large (an XML response, a big object, a screenshot, any binary or media), the map holds a small reference in memory and the content goes to the run store. Small saved values stay in memory as before.
     - **Nothing unsaved goes into it.** Replay and reports come from the run record and the logs, which existed before and keep their own settings.
     - **It is on disk, wherever the script runs** (local machine or VDI). It can be read during the run, and it is cleaned up after the run.
     - Each parallel scenario has its own run store.
     - **A safety valve for memory** (Dan, voice, 14:41): Node reports its own heap use. When it nears the limit, the largest saved values can be moved out to the run store, leaving references in the maps, like a computer swapping to disk. Steps see no difference except a slower read. The threshold is a setting.
     - **One file, many destinations** (Dan, 14:41): a screenshot or other heavy file is written once, named by the hash of its bytes, and every destination points to that one copy: the run store, PlayBlocks' own reports and logs, ReportPortal and other reporters. Each destination's form (resized, another format, embedded) is made from it when needed and can itself be kept by hash. The records already store step screenshots this way (`shots/<id>.png`, one copy per launch, no repeat attachments); the run store and the reporters should share that one store, not keep copies of their own.
   - **Rule: screenshots and other heavy things in memory are explicit** (Dan, 14:10, as a rule, not to build now).
     - Screenshots are captured by policy (after interactions, on failure, on demand) and written to disk.
     - Holding one in memory is something a step asks for explicitly: it passes it into a snapshot, or keeps it to restore later.
     - Nothing heavy is kept in memory by default.
   - **Three words, used exactly** (Dan, voice, 2026-12-11 14:12 to 14:34):
     - **memory** is Node.js RAM, inside the running process;
     - **run store** is the disk storage for the length of a run, readable during it;
     - **archive** is what retention keeps after the run.
   - **What goes where** (Dan, 14:20 to 14:34; direction, not built):
     - **Named things live in memory:** the run map, step maps, globals and everything explicitly saved, because they are part of the test.
     - **Unnamed values are not kept in the run store** (14:40): a step's own results reach the record and logs, as before.
     - **Heavy things that are saved** (binary files, images, any media, large payloads) live in the run store. Saving one puts only a handle (a file name) in memory, and the file is loaded when a step reads it.
     - **Logging and the run store are separate** (Dan, 14:38; settles the question of 14:34, no conflict):
       - **Logging and reporting** keep their own rules. The locked screenshot after each page interaction is logging: its intensity and repetition can be set to anything, down to on failure only or none, so runs stay light across many VDIs.
       - **The run store holds only what the test itself needs** (values steps produce and use). Nothing is captured into it "by default"; what goes there follows from the steps. Heavy media enters it when a step asks for it.
       - "Default" is not the word for what a test needs, since a step must always be able to rely on it.
     - **The run store lives with the script, not with the browser** (14:42). If the whole script runs on the VDI, its run store is on the VDI. If the script runs locally and only the driver layer is remote (like Selenium's remote WebDriver), the run store stays local and the VDI only performs actions and returns results, screenshots included. Nothing ever reaches back into a run store. Sharing a saved value between machines would be an explicit hand-off.
   - **The output:** a short list of every place PlayBlocks holds values (step maps, flow map, caches, the report, the editor, saved storage), who owns each, when it is released, and which should be weak references.

7. **Chaining: can every step chain?** (Dan, voice, 2026-12-11 15:23). Chaining is not free-for-all today: a phrase joins another only where the grammar gives a connection. Starting idea to investigate: every step can chain after `then` (after a break, or after a condition that is running), and a step chained after a condition runs only if the condition holds and is skipped when it is false, the same as nested steps. `then` is now a stored keyword (held 15:26), so the remaining questions are: which connections exist today, and whether any step still cannot chain. `run flow` and `run test` follow whatever the general rule is, with no ban of their own.

8. **A small core for value types** (Dan, voice, 2026-12-11 15:44: "hold it and put it in an investigation"). The proposal to test: The only stored member is `original` (what came in). `text` is the simplest conversion of it. `value` and `content` are ordinary value types that default to text. Every other type, member and conversion is up to definition, at PlayBlocks' default level or the project's. Real members are only a type's own parts (zip, area code, label). Where a member and a type share a name (`text`, `content`), the member **is** the conversion: one definition, two ways to reach it, so `x text` means the same read either way and no dot or naming convention is needed. Chained type words (batch 36) stay: each is worked out lazily from the original, so chaining stores nothing. Optional: a small tag with the original type's name, so a value knows what it was. To check: that `value` and `content` work as value types on their own (if not, they stay members); that no type needs a member and a conversion of the same name to differ (if one does, the rule says the member is the conversion, so the override covers both); what this removes from the members held earlier (batch 37); how it fits items 4 and 5. Also part of the elegance review (item 1 and the rule at the top): judge it on whether the whole stays small and cohesive (Dan, 15:44: "and elegance").

9. **Quantifiers: `every` in place of `all`** (Dan, voice, 2026-12-11 15:56, held and put into the elegance checks). The hold: `every` replaces `all` everywhere: claims, filters, actions and the plural quantifier drop-down (every, some/any, no, counts). One rule for the empty set: `every` assumes at least one and fails on none; `any` is the forgiving one and does nothing on none; `no` passes on none. The scope comes from where the word sits: `click every Button` applies that one phrase to each, `for every Button:` carries the whole nested block for each. `for every`, `for any`, `for no` are single loop tokens (under the hood: `for` plus a quantifier). Position patterns fill the quantifier slot: `every 2nd Row`, `every 3rd`, `every 2nd from last` (`ensure every 2nd Row is checked`, `for every 2nd Row:`), counting restarting within the set given. A count straight after `for` is left out (unclear which members to run on); counts inside the query stay (`for every Row with at least 3 Cells`). Since 16:14 `for every` warns on none instead of failing: check whether `every` in a claim on an empty set should fail, pass or warn, so the word stays consistent. To check: every place `all` appears today (grammar model, sandbox, locked sentences, lexicon) and that each reads well with `every`; the singular verb after `every` (`every Row is checked`); `some` against `any` in claims; that nothing else depended on the old split.

10. **Query engine: evaluation order over the composite snapshot** (Dan, voice, 2026-12-11 16:01). The text of a query fixes what it means, not the order the engine works in. Queries already read only the composite's facts (design.md, "The composite from a clean sheet"), so the engine can plan over the snapshot like a database: start from the most selective part and work inside out, e.g. `Row with a Cell matching X`: find text matches in one pass (a text index over the snapshot's labels and text), keep the Cells, walk up to the Rows. The answer must be the same whatever order is chosen. To work out: which indexes the snapshot keeps (text, label, role, type), how the planner picks a start, cost with live pages and lazy facts ("can't tell yet"), and checks that compare a planned run with the plain left-to-right reading.
