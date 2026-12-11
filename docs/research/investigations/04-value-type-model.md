# Investigation 4: Concept: how value types are assembled

Status: findings written 2026-12-11 16:50 (chat `investigations-1211`); waiting for Dan's walk-through. How to run it: [README.md](README.md). Do not build, hold or lock anything from here; findings go to Dan.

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

Written 2026-12-11 16:50 (chat `investigations-1211`). Investigation only: nothing here is held or locked, and nothing was built or changed. Concrete types, their members and libraries are item 5.

### Short answer

- **The directions held at 14:43 fit together as one concept,** written out in section 1 as ten statements. Nothing in them has to be given up.
- **Checked against item 8 (only `original` is stored): they agree,** with three adjustments (section 2). The main one: a plain value never changes, so it needs no ID, no cache map and no history. Those belong to the things that can change: elements, named definitions and lookups in an outside source.
- **Seven places where the model needs a rule it does not have yet** (section 3): one way to look up a type word; consistency rules as one lookup; lenient variants; units against denominations; variants by country; uniqueness in small ranges; how a step asks for a generated value.
- **Open choices for Dan** are listed in section 4, largest first.

### 1. The model as one concept

1. **A value is two things: what came in, and the type it was read as.** `"12/10/2026" us-date` is the text and the type word. Nothing else is stored (item 8). This is the pair the 15:32 hold already describes ("the two travel together").
2. **A type is a named definition, and everything on it is a slot holding a function** (14:00). A slot that needs nothing but the value itself is a **member**: it can be read with a word after the value (`x text`, `x zip`). A slot that needs more is a **rule**: recognise (needs text), compare (needs the other value), generate (needs options), enter (needs an element).
3. **Each type has one pure form: the form two values are compared in.** It is worked out from what came in by the type's own reading, when first needed, and may be kept for reuse. A phone number's pure form is the country code and the national number; a colour's is red, green, blue and transparency.
4. **A variant is the same data written another way.** It is a type of its own that adds two things to its parent: how to read its written form into the parent's pure form, and how to write it back. Siblings convert through the parent, so a new variant costs two mappings (batch 36). `hex` and `rgb` under `color`; `seconds` and `minutes` under `duration`.
5. **A part is a piece of the data,** a member with a value type of its own: a phone number's country code, an address's zip code. Parts belong to the pure form, so every variant has them. A part can hold a list and can have parts of its own, to any depth. A **composite** is simply a type whose pure form is its parts (an address, a person).
6. **A value can come in as text or as data.** Text is read by recognise. A map of named values (a data file entry, a saved object) is read part by part, each part by its own type. This is how a `person` is made: it has no single written form.
7. **Parts that must agree are tied by a rule, and a rule is a table of rows** (city, state and zip code that belong together), or any source that can answer the same question (section 3.2).
8. **Generate is a rule like recognise.** The default tries three things in order: build the value from its parts with each part's own generator; change one of the type's example values; fill in the recognise pattern. Whatever it makes must pass the type's own recognise before it is used. Where the type lists a range reserved for testing, the default draws from it (13:50).
9. **Everything is inherited and overridden slot by slot** (13:57). A profile stores only what it changes. A part can be hidden, never deleted; a required rule can be overridden, never hidden.
10. **Values never change; names do.** Reading a member or converting gives a new value. A person that is "filled in as the run goes" is a saved name whose entries are added to; each read of it gives the object as it is at that moment.

### 2. Checked against item 8

| Held before | With the 15:44 core | Change |
| --- | --- | --- |
| "Each value type keeps every value in one fixed stored form" (batch 36) | Only what came in is stored. The pure form is the type's reading of it, worked out when needed. | Wording only: "stored form" becomes "pure form". What is compared is the same. |
| "Optional: a small tag with the original type's name" (15:44) | **The type is needed, not optional.** `01/02/2026` read as a US date and as a European date are different values from the same text. `save "01/02/2026" us-date as "d"` must remember `us-date`, or `{{d}} iso-date` cannot be worked out later. | A value is the pair in statement 1. |
| "Each value instance has an ID and its own cache map … the latest result plus one previous copy" (14:02) | A plain value cannot change, so its members always give the same answer. Keeping a result is only a speed-up and needs no ID, no condition and no history. | **The cache, its refresh condition and its history move to the things that can change:** an element (its text is read from the page), a named definition (batch 17: it decides each time whether to give its last value or a new one; `defineValue` and `cache.once`, `oncePerTest` are built in `src/data`), and a member that asks an outside source. This is simpler and matches item 6: fewer structures hold values in memory. |
| "Everything on a type is a member" (14:00) and "real members are only a type's own parts" (15:44) | Two uses of one word. | Suggested words: **slot** for everything on a definition, **member** for a slot that needs no input, **part** for a member that is a piece of the data, **rule** for the rest. One inheritance rule still covers all slots. |
| "Required: a name, recognise …" (batch 37) | A composite such as `person` has no text form to recognise. | Recognise takes "what came in": text, or a map read part by part (statement 6). No exception is needed. |

Nothing else in the 14:43 hold depends on what is stored.

### 3. Where the model needs a rule

**3.1 One lookup for a word after a value.** Parts, variants and conversions are three ways to get from one value to another, and all three are written the same way: a word after the value. The 15:44 hold says a member that shares a name with a type "is the conversion". Made general, one rule covers all three. `x w` asks, in this order:
1. Does the type of `x` define a member called `w`? Then that (`{{addr}} zip`, `{{price}} value`).
2. Is there a direct conversion from this type to type `w`? Then that (`hex` to `rgb` when one is defined).
3. Otherwise the default route of batch 36: the text of `x`, read by `w`'s recognise.

The left side is asked first, as everywhere else (the owner rule). `{{x.zip}}` inside the braces is the same read: there the dot is the data path that templates already have, so a saved object's parts need nothing new.

One existing wart shows up with lists: inside the braces items are counted from zero (`{{p.addresses[1]}}` is the second, JSONata's rule), outside from one (`the 2nd …`). `{{p.addresses.2}}` from the question is not a form the templates read.

**3.2 A consistency rule is one lookup.** Checking, generating and the cascading drop-downs are the same question asked of the same table: "which rows fit what I already know?"
- **Check:** given a city, a state and a zip code, is there a row? No row means they do not belong together.
- **Generate:** given nothing (or only a state), pick a row at random.
- **Drop-down:** given a state, list the cities in the rows that fit.

So the "common shape" asked for at 13:45 is one function: *rows that fit these known parts*. A built-in table answers it offline. A project's own database or an address service answers the same call; a service that can only say yes or no supports checking alone, and the editor then knows it cannot fill drop-downs from it. Switching the rule off for incoming data skips the check and nothing else. Caching of an outside source is the ordinary definition caching above.

**3.3 Lenient variants flag; they do not fail, and they are never guessed.**
- A lenient variant (`digits`, taking `1234` from `Order #A-1234`) passes when it finds what it needs, and the step is flagged with what was thrown away, the same way a best-guess date is flagged (11:49). It fails only when nothing fits.
- It is never part of its parent's recognise (batch 33 lets a variant stay out). Otherwise any text with a digit in it would be read as a number. It is used only when the step names it.

**3.4 Units are variants only when the conversion is fixed.** The 09:30 rule fits the model: `5 seconds` and `5000 milliseconds` are the same data, so they are variants. The same goes for sizes, lengths and percentages (`50 percent` is the number 0.5 written another way). Money is the boundary: `5 USD` and `5 EUR` are different data, so the currency is a **part** of money, not a variant. Its written forms (`$5.00`, `USD 5`, `5 dollars`) are the variants. The test is the one from 11:33: same data written another way, or a piece of the data.

**3.5 Variants by country are a family, not hundreds of words.** A phone number is written differently in about 240 countries, an address in as many. One row per country per type cannot be kept by hand.
- A variant may take the country as an input, as a generator already may (13:55). The country comes from the value's own part when it has one (a phone number knows its country), or else from a locale setting, which is an ordinary setting on any block (principle 18).
- A few style words cover the rest: `national`, `international`.
- Where one country must be named, one naming pattern: the country code in front (`us-date`, `de-date`, `gb-phone`). Each is the family with the country fixed, so none is written by hand. `eu-date` in the sandbox does not follow this (the EU is not a country, and its members do not all write dates one way).

**3.6 Uniqueness: the type states how much room it has.**
- A type with room for a time stamp (an email address, an order ID, a user name) is unique with no record, as held at 11:42.
- A small range cannot be. The reserved phone numbers are 100 line numbers in each area code: within one area code there is an even chance of a repeat after 13 values. Reserved by default and unique therefore pull against each other.
- Suggested rule: uniqueness is asked for with a reach (this test, this run), and for a small range the generator **counts through the range** instead of drawing at random. That gives no repeat until the range is used up, with only a counter to keep; parallel workers each take their own slice, so they share nothing. When the range is used up the step fails and says so. It never leaves the reserved range by itself.
- Across runs a small range repeats, and that is accepted. A project that needs more overrides the generator or the range.
- **Seed or time stamp.** The catalogue recommends one seeded random source so a run can be repeated; a time stamp is never repeatable. Both can stand: a replay takes its values from the run record (every step records the values it used, 14:07), not from the generator, so a seed is needed only for a test that wants the same made-up data every run.

**3.7 How a step asks for a generated value.** Not written down yet. Batch 17 already has the place: a generated value is a named definition (in a profile or a `where` block), which says what to make and when to make a new one (once per test, once per loop pass). So `{{buyer}}` is "a generated `person`, once per test", and the generate rule of the type does the making. No new sentence form is needed. In the terms of the 11:00 hold, "generated" is a fifth source beside typed in, reference, sealed slot and expression.

### 4. For Dan to decide

1. **Where the cache and history live** (section 2, third row): on things that can change, not on every value. The largest simplification here, and it changes the 14:02 wording. Recommended.
2. **A value is what came in plus its type,** with the type required (section 2, second row). Recommended.
3. **One lookup for a word after a value** (3.1): the value's own member, then a direct conversion, then the text route. Recommended.
4. **A consistency rule as one lookup** (3.2), used for checking, generating and drop-downs. Recommended.
5. **Uniqueness** (3.6): counting through small ranges, failing when they run out, accepting repeats across runs. And whether a seed is wanted at all.
6. **Variants by country** (3.5): a family with the country as input, and the `us-` naming pattern. This also decides the fate of `eu-date`.
7. **Lenient variants** (3.3): flag and carry on; used only when named. Recommended.
8. **Units** (3.4): variants when the conversion is fixed; a currency is a part. Recommended.
9. **Generated values through a named definition** (3.7). Recommended.
10. **When something earns a value type.** The 11:48 rule (one pure form, more than one written form) is right for real-world data. It does not cover a composite (a `person` has no written form) or the grammar's own types (`key`, `count`). A wording that covers all three: a type earns its place when at least one of its slots would differ from plain text. A different written form is the commonest reason; parts and a different way of comparing are the others.
11. **Personal details.** Masking stays off by default, as said at 11:39. A type that usually holds personal details could carry a tag (tags exist on every kind of word, batch 32), so that one setting masks everything with that tag in the records. No new mechanism.
12. **The four words** slot, member, part and rule (section 2, fourth row), or others Dan prefers.

### 5. Answers to the question's own list

- **The pure form for each type:** the standard's own form where a standard has one (a phone number in international form, a date in ISO form, a country as its ISO code); otherwise its parts. Each type is in item 5.
- **Shipped or defined by a project:** PlayBlocks ships a variant when a standard or a library defines the written form; anything specific to one application is the project's. `person` and the other composites ship as built-in definitions, and by principle 20 a project uses them by reference and overrides slot by slot, so "shipped" and "an example to copy" are the same thing.
- **Lenient variants:** flag (3.3).
- **Written units:** variants, with the boundary in 3.4.
- **A type built from other types; a part holding a list:** yes to both (statement 5).
- **Adding to a part as the run goes:** already built. `insert "Ada" into "order.names"` adds one item to a list at any path (`src/steps/grammar.ts`, locked 2026-12-02), so a phone number read from the page goes into a person with `insert … into "buyer.phones"`. A plain save to a name also keeps every entry, with the latest as the plain read (`src/data`).
- **Parsing and generating are two jobs** (11:44): unchanged. Generating makes the pure form and any variant writes it out; only reading messy text needs the heavy libraries.
- **Certain, guessed or ambiguous** (11:49): unchanged, and it is the reason the type has to travel with the value.
