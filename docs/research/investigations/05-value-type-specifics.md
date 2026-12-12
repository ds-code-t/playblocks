# Investigation 5: Specifics, after item 4: the concrete value types, their members, and libraries

Status: findings written 2026-12-11 16:55 (chat `investigations-1211`); waiting for Dan, after item 4. How to run it: [README.md](README.md). Do not build, hold or lock anything from here; findings go to Dan.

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

Written 2026-12-11 16:55 (chat `investigations-1211`). Investigation only: nothing here is held or locked, and nothing was built or changed.

**This rests on item 4 as written up, which Dan has not walked through yet.** Three of its choices shape the rows below: a currency is a part of money, not a variant (4, section 3.4); country forms are one family with the country as input (3.5); a generated value must pass its own type's recognise (statement 8). If those change, the rows change with them.

### Short answer

- **The 41 ship-first types are set out below,** each with its pure form, parts, written forms, default generator, and what it needs. The type words are suggestions.
- **34 of the 41 need no library at all.** Node's built-in locale data, `URL`, `crypto` and `path`, plus a few lines of code for each check digit, cover them (tested, section 3). The survey's list of about 29 packages shrinks to 10, for the other 7 types.
- **Those 10 are mostly data** (about 26 to 30 MB unpacked). They are best shipped as packs that load on first use. This is the main decision (decision 1).
- **Reserved test values do not always pass a validator.** US 555 numbers do; never-issued US social security numbers and two of the three UK drama phone ranges do not (tested). Each type has to say that its reserved values count as recognised (decision 3).
- **Two gaps in the starting set:** a clock time (`3:30 PM`) is missing, and US military addresses have no ISO region code.

### 1. The types

Columns: the pure form (what is compared), parts and their types, written forms (variants), the default generator, and what it needs. "Own" means a few lines of PlayBlocks code and nothing installed. Every library named is MIT or ISC, which the repository's licence rule allows; versions and sizes were read from the npm registry on 2026-12-11.

**Text and numbers**

| Type word | Pure form | Parts | Written forms | Default generator | Needs |
| --- | --- | --- | --- | --- | --- |
| `number` | a decimal number | none | `1,234.5`, `1.234,5`, `1 234,5` (by country), `(1,234)` for a negative, `1.2K`; `integer` and `float` as today | a range | own; the built-in locale data gives each country's separators |
| `percent` | the number as a fraction (0.125) | none | `12.5%`, `12,5 %` | a range | own. A variant of `number` (item 4, 3.4), so 40 types, not 41 |
| `boolean` | true or false | none | `on-off` (built), `yes-no`, `y-n`, `1-0` | pick | own |
| `duration` | an exact length of time | days, hours, minutes, seconds | `milliseconds`, `seconds`, `minutes`, `hours`, `days` (the 09:30 hold); `1h 30m`; `01:30:00`; ISO `PT1H30M` | a range | own. Months and years have no fixed length, so "2 months" is not a duration; it needs a date to count from |

**Time and place**

| Type word | Pure form | Parts | Written forms | Default generator | Needs |
| --- | --- | --- | --- | --- | --- |
| `date` | a calendar day | year, month, day; the weekday is worked out | ISO; the numeric form of each country; long forms with month names (`December 10, 2026`, `10. Dezember 2026`) | a range; an age range for a date of birth | own. The built-in locale data gives every country's order and separators (tested: of 49 common locales, 37 write day-month-year, 11 year-month-day, 1 month-day-year) and its month names. Ambiguity follows the 11:49 rule |
| `date-time` | a moment, with its time zone when known | date, time, time zone, offset | ISO 8601, `unix-s`, `unix-ms`, each country's written form | a range | `luxon` (MIT, 4.6 MB) or `temporal-polyfill` (MIT, 1.0 MB) for time-zone arithmetic; Node 22 has no `Temporal` (tested) |
| `time-zone` | the IANA name (`America/Phoenix`) | none | abbreviations (`MST`), Windows names; an offset (`UTC-07:00`) is not a zone, many zones share one | pick | own (418 names built in) |
| `country` | ISO 3166-1 two-letter code | three-letter code, number, name | three-letter code, the name in any language, informal names (`USA`, `UK`, `Holland`) | pick | own: names in any language for 280 codes are built in (tested); a small list of informal names to keep |
| `region` | ISO 3166-2 code (`US-AZ`) | country, local code (`AZ`), name, kind | the local code alone when the country is known; the name | pick, within a country | `iso-3166` (MIT, 0.5 MB; 5,070 regions). Nothing built in (tested). **Gap:** the US military codes AA, AE and AP are not ISO codes (tested: ISO has 57 entries for the US: the states, DC and six territories), so PlayBlocks adds them itself |
| `postal-code` | the code in its country's own form, with the country | country; US: five digits and plus-four; UK: outward and inward | with or without the space or dash | a real code from the table, where there is one; otherwise the country's pattern | `postcode-validator` (MIT, 0.04 MB) for the shape; the table of section 2 for whether a code exists |
| `address` | its parts | lines (a list), house number, street, unit, PO box, city, region (`region`), postal code (`postal-code`), country (`country`) | each country's layout; one line or several | a real city, region and postal code from the table, with an invented street and number (never a real street address, 11:58) | read: `@sroussey/parse-address` (ISC, 1.8 MB; US, Canada and Latin-script Europe; no CJK or Cyrillic). Write: `@fragaria/address-formatter` (MIT, 1.2 MB). Rule between parts: city, region and postal code agree |
| `locale` | BCP 47 tag (`de-DE`) | language, script, country | `de_DE`, the display name | pick | own (`Intl.Locale`) |
| `language` | ISO 639 code | none | the name in any language | pick | own |

**People**

| Type word | Pure form | Parts | Written forms | Default generator | Needs |
| --- | --- | --- | --- | --- | --- |
| `person-name` | its parts | prefix, given, middle (a list), family, suffix, preferred | `Given Family`, `Family, Given`, initials; family-name-first orders are a gap | from name lists | read: `parse-full-name` (MIT, 0.03 MB). Lists: `@faker-js/faker` (MIT, 2.9 MB) |
| `phone` | international form (`+14805550142`) | country, calling code, national number, extension, kind (mobile, fixed line); an area code only where the country has them | `national` (`(480) 555-0142`), `international`, the `tel:` form; each country's own layout through the library | the reserved range where one exists, else a library example number with its last digits changed, then checked | `libphonenumber-js` (MIT, 10.2 MB unpacked, about 145 KB of rules in use). All of the parts above except the area code come straight from it (tested) |
| `government-id` | the compact form, with country and kind | country, kind (social security, tax, VAT, passport …), and what the number itself encodes (a birth date, in some countries) | each country's dashed or spaced form | change a known example and search its check digit (20 of 20 kinds in the catalogue's test) | `stdnum` (MIT, 5.1 MB; 141 countries). One type for all of them; a named one such as `us-ssn` is the family with country and kind fixed (item 4, 3.5) |

**Money**

| Type word | Pure form | Parts | Written forms | Default generator | Needs |
| --- | --- | --- | --- | --- | --- |
| `money` | the amount in the currency's smallest unit, and the currency | amount (`number`), currency (`currency`) | `$1,234.56`, `1.234,56 €`, `USD 1,234.56`, `(1,234.56)` | a range and a currency | own, from the built-in locale data (tested: it gives the separators and the symbol for a country). `$` alone is ambiguous (US, Canadian, Australian dollars): settled by the locale setting, or flagged like an ambiguous date |
| `currency` | ISO 4217 code | number, decimal places, name, symbol | the symbol, the name | pick | own (162 codes built in) |
| `iban` | the form without spaces | country, check digits, bank code, branch, account | groups of four; with `IBAN` in front | build from parts and work out the check digits | own for the main check (tested); `ibantools` (MIT or MPL, 0.2 MB) for each country's layout and national check. Faker's are only 76% valid (catalogue) |
| `bic` | 8 or 11 characters | institution, country, location, branch | spaced | pattern | own |
| `routing-number` | 9 digits | Federal Reserve district, institution, check digit | none | work out the check digit | own (tested) |
| `sort-code` | 6 digits | bank, branch | `12-34-56`, `12 34 56` | pattern | own |
| `card-number` | digits only | brand, issuer prefix, last four | groups by brand; masked (`**** 1234`) | the test numbers the payment providers publish | own check (tested) and a small table of brand prefixes |
| `card-expiry` | year and month | month, year | `12/34`, `12/2034`, `1234` | a month in the future | own |
| `card-code` | 3 or 4 digits (4 for American Express) | none | none | by brand | own |
| `account-type` | a code from a list (`checking`) | none | `Checking`, `Chequing`, `DDA`, `current account` | pick | own list |

**Web**

| Type word | Pure form | Parts | Written forms | Default generator | Needs |
| --- | --- | --- | --- | --- | --- |
| `url` | the standard normalised address | scheme, user, host, port, path, query (a map), fragment | without the scheme; `mailto:`, `tel:` and `ftp:` forms | a host under `example.com` or `.test` | own (built-in `URL`, tested) |
| `domain` | lower-case ASCII | subdomain, registrable domain, public suffix | the Unicode form (`bücher.example`) | `example.com`, `.test` | own for the forms (tested); `tldts` (MIT, 3.2 MB) only for the public-suffix part |
| `email` | `local@domain`, the domain in lower case | local part, tag (`+tag`), domain (`domain`), display name | `"Jo Ng" <jo@x.test>`, `mailto:` | a reserved domain, with a time stamp in the local part when it must be unique | own for ordinary addresses; `email-addresses` (MIT, 0.1 MB) for the full standard |
| `ip-address` | the standard short text | version, groups | long and short IPv6, bracketed | the ranges reserved for documentation | own (built-in check, tested) |
| `cidr` | network and prefix length | address (`ip-address`), prefix length | the netmask form | inside the documentation ranges | own |
| `mac-address` | 12 hex digits | maker prefix, device part | colons, dashes, dotted groups, plain | the documentation range | own |
| `uuid` | lower case with dashes | version, time stamp (versions 1, 6, 7) | upper case, no dashes, braces | built in; unique by nature | own |
| `ulid` | 26 characters | time stamp, random part | lower case | unique by nature | own |

**Products and files**

| Type word | Pure form | Parts | Written forms | Default generator | Needs |
| --- | --- | --- | --- | --- | --- |
| `isbn` | 13 digits | prefix, group, publisher, title, check digit | the 10-digit form; with dashes | work out the check digit | own for the check; `isbn3` (MIT, 0.1 MB) only to place the dashes |
| `gtin` | 14 digits, zero-padded | company prefix, item, check digit | UPC (12), EAN-13, EAN-8 | work out the check digit | own (tested) |
| `vin` | 17 characters, upper case | maker, description, serial, model year, check digit | spaced, lower case | work out the check digit | own (tested) |
| `mime-type` | `type/subtype`, lower case | type, subtype, parameters | none | pick | own |
| `file-path` | a POSIX path | folder, name, extension | Windows form, `file://` address | pattern | own (built-in `path`) |
| `version` | `1.2.3-rc.1+build` | major, minor, patch, pre-release, build | `v1.2.3` | a range | own; its ordering rule is short |
| `color` | red, green, blue and transparency (batch 36) | red, green, blue, alpha | `hex`, `rgb`, `named` (built in the sandbox) | pick or random | own: the application already reads colours and measures their distance (`parseColor`, `deltaE` in `src/snapshot/select.ts`) |

**A person** (a composite; rich, not lean, as said at 11:39: every part optional, most holding a list):

| Part | Type | A list? |
| --- | --- | --- |
| name | `person-name` | no |
| date of birth | `date` | no |
| emails | `email`, each with a kind (home, work) | yes |
| phones | `phone`, each with a kind | yes |
| addresses | `address`, each with a kind (home, work, billing, shipping) | yes |
| government IDs | `government-id` | yes |
| cards | card number, expiry and code together | yes |
| bank accounts | `iban`, or a routing number and account number, with an `account-type` | yes |
| user name, password | text; the password masked | no |
| company, job title | text | no |
| language, time zone | `language`, `time-zone` | no |
| web sites | `url` | yes |
| anything else | the project adds fields | |

A "kind" on a list item is what makes one item easy to read by a filter (`{{buyer.addresses[kind="billing"]}}`).

### 2. Address data: sizes, sources and licences

| Source | What it gives | Licence | Limits |
| --- | --- | --- | --- |
| US Census Bureau, ZIP Code Tabulation Areas and its ZIP-to-place file | zip code, place (city) and state for the 50 states, DC and Puerto Rico | public domain | Not every ZIP code has an area, and the documentation says not to use the areas as the official postal ZIP codes. City names are Census places, which are not always the postal city. No military codes. (census.gov, ZCTA pages) |
| GeoNames postal codes | postal code, place, region for nearly 100 countries; the US file has about 41,500 rows; territories such as the Virgin Islands and American Samoa are files of their own; all countries zipped is about 16 MB | Creative Commons Attribution 4.0: credit to GeoNames is required | Canada has only the first three characters, and the full UK file carries Royal Mail copyright. (geonames.org/export/zip) |
| Street-level checking | whether a street address exists | a service (the postal services' own) | Optional add-on only, as said at 11:59 |

- **Not checked:** whether either source holds the military APO and FPO codes; the unzipped size of the US table (a few megabytes is likely for 41,500 short rows).
- **A licence point for Dan:** the repository's rule lists licences for code. Attribution data (GeoNames) inside the package would be a named exception for him to approve, like the one already made for axe-core, and the credit would have to travel with PlayBlocks.

### 3. What was tested (read-only, in a scratch folder)

- **Built in, no library** (Node 22.23): country names for 280 codes in any language; 162 currencies; 418 time zones; language names; the parts of a locale; a country's date order, separators and month names; a country's money separators and symbol; the parts of a URL and a Unicode domain in ASCII; an IP check; a UUID; the parts of a file path. Not built in: region names, `Temporal`, and reading a date (`Date.parse` reads `01/02/2026` the US way and gives nothing for `13/02/2026`).
- **Check digits in a few lines each:** card number, IBAN, routing number, GTIN and VIN. Each accepted a known good value and refused the same value with one digit changed.
- **Reserved values against the validators:**

  | Reserved range | Passes the library's check? |
  | --- | --- |
  | US phone numbers 555-0100 to 555-0199, in 8 area codes | yes, 96 of 96 |
  | UK drama phone ranges | 1 of 3 (020 7946 0xxx passes; 01632 960xxx and 07700 900xxx do not) |
  | US social security numbers that are never issued (area 000, 666, 900 and up) | no, 0 of 4 |
  | provider test card number, `example.com` and `.test` email, documentation IP and MAC ranges | yes |

  A number such as a social security number has no range that is both never real and accepted by a strict check. So the choice is real: a value that can never belong to a person and that an application's own validation may refuse, or one that passes and could be somebody's.

### 4. For Dan to decide

1. **Packs.** 34 types need nothing installed. The other 7 (`date-time`, `region`, `postal-code`, `address`, `person-name`, `phone`, `government-id`) and the public-suffix part of `domain` need 10 packages that are mostly data: phone rules, region names, postal-code shapes, address reading and writing, government IDs, name lists, time-zone arithmetic, public suffixes (about 26 to 30 MB unpacked, next to today's nine runtime dependencies). Recommended: the 34 are built in, and each of the others is a pack that loads the first time a step uses its type, so installing PlayBlocks stays light (principle 2). The alternative is to bundle everything.
2. **The address table:** Census data (public domain, US only, with the limits above), GeoNames (many countries, credit required), or both, with GeoNames as a pack.
3. **Reserved values that fail a strict check** (section 3). Recommended: a type's recognise accepts its own reserved range and marks the value as reserved. Then for social security numbers and the like, which default: never-real, or realistic.
4. **Add `time`** (a clock time: `3:30 PM`, `15:30`) to the starting set. It is missing, and appointment and schedule tests need it.
5. **US military regions** (AA, AE, AP): added to `region` as PlayBlocks' own codes, since ISO has none.
6. **The type words** in the tables, and `percent` as a variant of `number`.
7. **What goes in a person** (the table above).

### 5. Smaller things found

- **AGENTS.md lists three runtime dependencies** (`linkedom`, `sql.js`, `yaml`); `package.json` has nine (also `@babel/parser`, `@paulirish/trace_engine`, `iconv-lite`, `jsonata`, `lighthouse`, `puppeteer-core`). Worth bringing up to date when it is next edited.
- **A GTIN range for in-store use** may serve as that type's reserved range. Not checked.

### Dan's answers (2026-12-12)

- **Address data: the US Census table** (answered in the chat, 02:57). Public domain; US only. GeoNames is not used.
