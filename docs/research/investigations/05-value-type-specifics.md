# Investigation 5: Specifics, after item 4: the concrete value types, their members, and libraries

Status: open. How to run it: [README.md](README.md). Do not build, hold or lock anything from here; findings go to Dan.

## Read first

AGENTS.md, then item 4; docs/research/value-type-libraries.md; docs/research/value-type-catalogue.md.

## The question

(Dan, voice, 2026-12-11 11:35 to 11:36: "after we do that one … the specific stuff like what would go in a person, and value type … and how members are valued"). Once item 4 has settled the model:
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

## Output

For each ship-first type: pure form, members and their types, variants (by country), generator, library and licence. Only after item 4. Write it under "Findings" below, with the date and the chat name.

## Findings

(none yet)
