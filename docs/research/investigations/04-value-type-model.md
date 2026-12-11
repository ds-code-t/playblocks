# Investigation 4: Concept: how value types are assembled

Status: open. How to run it: [README.md](README.md). Do not build, hold or lock anything from here; findings go to Dan.

## Read first

AGENTS.md, then docs/research/value-type-libraries.md; docs/research/value-type-catalogue.md; design.md value-type entries (batches 32 to 37, and 2026-12-11 14:43).

## The question

(Dan, voice, 2026-12-11 11:30; split from the specifics at 11:35; the directions agreed in it held by Dan at 14:43). Only the model here; finding libraries and settling concrete types is item 5.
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

## Changed since it was written

Item 8 (15:44) proposes a smaller core (only `original` stored); check this model against it.

## Output

The model written up as one coherent concept, with open choices listed for Dan. Write it under "Findings" below, with the date and the chat name.

## Findings

(none yet)
