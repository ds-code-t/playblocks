# Value-type libraries for PlayBlocks

Research date: 2026-12-11. Scope: pure JS/TS libraries, installed from npm, no native build.

## How to read this

- **Version, release date, licence, install size, dependencies, native build** come from the npm registry document for each package: `https://registry.npmjs.org/<package>`. I checked every package listed for a `gypfile` or an `install` script. Only `node-postal` has one.
- **Weekly downloads** come from `https://api.npmjs.org/downloads/point/last-week/<package>`, for the week 2026-12-04 to 2026-12-10.
- **Size** is the npm *unpacked install size*. It is not the minified bundle size. Most of these libraries tree-shake much smaller. I did not check bundlephobia.
- **Tested** means I installed the package in a scratch folder (`/tmp/vt`, outside any repo) and ran it on Node 22.23.5.
- Feature claims come from each package's README, read through the registry document, unless another URL is given. GitHub pages were rate-limited for part of the session.

## 0. Built in: `Intl` (no install)

- Node already ships `Intl.DisplayNames`. It gives country, currency, language and script names in many languages. Tested: `of("US")` in German gives "Vereinigte Staaten", and `of("JPY")` as a currency in French gives "yen japonais".
- `Intl.supportedValuesOf("currency")` returns 162 codes. `("timeZone")` returns 418. Tested on Node 22.
- `Intl.NumberFormat` and `Intl.DateTimeFormat` format money and dates per locale. They do not parse.
- `Temporal` is **not** global in Node 22 (tested: `typeof Temporal` is `undefined`). It needs a polyfill.
- Verdict: use `Intl` for formatting and display names wherever possible. It costs nothing. Libraries are needed for **parsing**, **validation** and **data**.

## 1. Phone numbers

| npm | What it does | Pure JS | Licence | Install size | Last release | Weekly DL |
|---|---|---|---|---|---|---|
| `libphonenumber-js` | Rewrite of Google libphonenumber. Parse, validate, format, as-you-type, find in text, example numbers. | yes | MIT | 9.7 MB (many files; bundle is small) | 1.13.18, 2026-12-03 | 49.8 M |
| `google-libphonenumber` | Google's own library, Closure-compiled. Full rules. | yes | MIT AND Apache-2.0 | 600 KB | 3.2.49, 2026-12-06 | 2.8 M |
| `awesome-phonenumber` | Pre-compiled Google libphonenumber (v9.0.24) with a simpler API. Has `findNumbers()` and short numbers. | yes | MIT | 716 KB | 7.8.0, 2026-02-18 | 1.2 M |

Notes (from https://github.com/catamphetamine/libphonenumber-js):
- Three metadata sets: `min` (~80 KB, default), `mobile` (~95 KB), `max` (~145 KB). Google's JS port is ~550 KB.
- With `min` metadata, `isValid()` only checks length. Use `libphonenumber-js/max` for real validation and for `getType()`.
- `findPhoneNumbersInText()` returns each match with `startsAt`/`endsAt`. Google's JS port has no text search.
- `getExampleNumber(country, examples)` gives a valid sample per country. Tested: `DE` gives `+49 1512 3456789`. Useful as a seed for `generate`.
- It skips some edge cases Google supports: emergency numbers, short codes, alphabetic numbers, geolocation.

awesome-phonenumber README (registry) says it is the smallest libphonenumber build, loads fastest, and adds `findNumbers()`. Its benchmark shows libphonenumber-js parses first-time slightly faster.

**Verdict:** `libphonenumber-js` (import from `/max`). It is the most used, small, and covers parse/format/find/examples. Fallback: `awesome-phonenumber` when Google-exact rules or short numbers matter.

## 2. Postal addresses

### Parsing

| npm | What it does | Pure JS | Licence | Install size | Last release | Weekly DL |
|---|---|---|---|---|---|---|
| `@sroussey/parse-address` | Regex parser. US (full USPS grammar), Canada, and 218 more ISO codes. Country forced or auto-detected. Parses street, PO box, intersection, informal. | yes (dep: `xregexp`) | ISC | 1.7 MB | 3.3.0, 2026-09-10 | 37 K |
| `parse-address` | Original US-only port of Perl `Geo::StreetAddress::US`. | yes | ISC | 72 KB | 1.1.2, 2019-04-16 | 165 K |
| `addresser` | US address parser. Normalises street suffix, state name/abbr, ZIP+4, unit lines. Also returns a random city. | yes | MIT | 950 KB | 1.1.22, 2026-08-12 | 65 K |
| `node-postal` (libpostal) | Statistical parser, best worldwide quality. | **no** (node-gyp + libpostal C library, ~2 GB model) | MIT | n/a | 1.3.0, 2025-06-02 | 50 K |

`@sroussey/parse-address` facts come from its README in the registry. It says CJK, Cyrillic and several South/Southeast Asian scripts are **not** covered. The "most fully documented" grammars are US, CA, DE, FR, GB, IT, ES, NL, BE, AT, CH, IE, SE, DK, NO, FI, PL, CZ, PT, GR and some offshore codes. Tested results:
- `Bäckerstraße 12, 10115 Berlin` (de) gives street `Bäcker`, type `Straße`, number `12`, postal_code `10115`, city `Berlin`.
- `12 rue de la Paix, 75002 Paris` (fr) gives type `rue`, street `de la Paix`, number, postcode, city.
- `Flat 3, 10 Downing Street, London SW1A 2AA` (gb) gives unit `Flat 3`, number, street, type, city, postcode.

Note: it splits German fused street names into name + type ("Bäcker" + "Straße"). PlayBlocks may want to keep the full street name as one member.

**Verdict:** `@sroussey/parse-address` for country-aware parsing. It is the only pure-JS parser that covers Europe. Fallback for US-only: `addresser`. Mention `node-postal` only as an optional plug-in.

### Formatting

| npm | What it does | Pure JS | Licence | Install size | Last release | Weekly DL |
|---|---|---|---|---|---|---|
| `@fragaria/address-formatter` | Formats an address object per country using OpenCage address-formatting templates. Output as string or array of lines. Can abbreviate ("Avenue" to "Ave"). | yes (dep: `mustache`) | MIT | 1.1 MB | 7.2.0, 2026-12-06 | 217 K |
| `i18n-postal-address` | Formats per country for 249 countries and territories. Data from Google Address Data Service, aligned with UPU S42. Setters for name, company, address lines, city, region, prefecture, postal code. Tree-shakeable per country. ESM only. No parsing. | yes | MIT | 155 KB | 1.0.0, 2026-04-10 | 64 K |

Sources: https://github.com/fragaria/address-formatter (input keys `houseNumber`, `road`, `city`, `postcode`, `state`, `country`, `countryCode`; options `output: 'array'`, `abbreviate`, `appendCountry`, `fallbackCountryCode`). i18n-postal-address facts from its registry README.

**Verdict:** `@fragaria/address-formatter` (most used, OSM-style component names, abbreviation option). Fallback: `i18n-postal-address` (smaller, Google/UPU data, includes recipient lines).

## 3. Postal codes

| npm | What it does | Pure JS | Licence | Install size | Last release | Weekly DL |
|---|---|---|---|---|---|---|
| `postcode-validator` | Regex validation by country. `postcodeValidatorExistsForCountry()`. | yes | MIT | 42 KB | 3.13.3, 2026-12-05 | 473 K |
| `postal-codes-js` | Validation for all countries. Accepts alpha-2 or alpha-3. Strips spaces and dashes. Returns `true` or an error string. | yes | Apache-2.0 | 427 KB | 2.5.2, 2020-09-24 (stale) | 102 K |
| `postcode` | UK postcode parse into parts (outward, inward, area, district, sector, unit). | yes | MIT | 49 KB | 5.1.0, 2021-02-24 | 65 K |

The postcode-validator README itself says not all country regexes are fully tested. Tested against Faker output: India codes written as `458 548` failed (space not accepted). So check its rules against PlayBlocks variants.

**Verdict:** `postcode-validator`. Fallback: `postal-codes-js`. Use `postcode` if UK members (area, district) are wanted. Validation only checks shape, not that a code exists.

## 4. Countries and subdivisions

| npm | What it does | Pure JS | Licence | Install size | Last release | Weekly DL |
|---|---|---|---|---|---|---|
| `i18n-iso-countries` | ISO 3166-1 alpha-2/alpha-3/numeric. Names in many languages. Aliases ("UK", "Great Britain"). Name-to-code lookup. | yes (dep: `diacritics`) | MIT | 609 KB | 7.14.0, 2025-02-17 | 4.6 M |
| `iso-3166` (wooorm) | ISO 3166-1, 3166-2 (subdivisions) and 3166-3 (former countries) as data, plus UN M49. Scraped from Wikipedia. English names. | yes | MIT | 468 KB | 4.4.0, 2025-11-03 | 483 K |
| `countries-list` | Countries with native names, phone codes, currencies, languages, continents. | yes | MIT | 386 KB | 3.4.1, 2026-07-14 | 1.5 M |
| `country-region-data` | Countries with regions and region short codes (for dropdowns). | yes | MIT | 618 KB | 4.1.0, 2026-02-06 | 447 K |
| `country-state-city` | Countries, states, cities. | yes | **GPL-3.0** | 17 MB | 3.2.1, 2023-09-18 | 777 K |
| `@countrystatecity/countries` | Same data source, newer package. | yes | **ODbL-1.0** | 64 MB | 3.0.1, 2026-11-03 | 78 K |
| `iso-3166-2` | Subdivision lookup. | yes | none listed | n/a | 1.0.0, 2017-08-20 (stale) | 766 K |

Sources: registry READMEs; https://github.com/wooorm/iso-3166 (via registry README).

Warnings: `country-state-city` is GPL-3.0 and `@countrystatecity/countries` is ODbL. Both may be a licence problem for an MIT library. Both are large.

**Verdict:** countries: `i18n-iso-countries` plus `Intl.DisplayNames`. Subdivisions: `iso-3166` (codes and English names). Fallback for region abbreviations: `country-region-data`. Local-language subdivision names and common abbreviations ("Calif.", "Bayern" vs "Bavaria") are a gap.

## 5. Currencies and money

| npm | What it does | Pure JS | Licence | Install size | Last release | Weekly DL |
|---|---|---|---|---|---|---|
| `dinero.js` (v2) | Immutable money objects in minor units. Add, allocate, convert, format. Custom calculators (e.g. bigint). Includes ISO 4217 currency objects. | yes | MIT | 837 KB | 2.0.2, 2026-03-13 | 1.0 M |
| `currency.js` | Small money arithmetic and formatting. Parses strings with symbols and separators. | yes | MIT | 35 KB | 2.0.4, 2021-05-19 (stale) | 1.0 M |
| `currency-codes` | ISO 4217 data: code, number, digits, countries. | yes | MIT | 84 KB | 2.2.0, 2024-10-23 | 1.1 M |
| `currency-symbol-map` | Code to symbol. | yes | BSD-2-Clause | 9 KB | 5.1.0, 2022-05-29 | 869 K |
| `big.js` / `decimal.js` | Exact decimal arithmetic. | yes | MIT | 57 KB / 277 KB | 2025 | 46 M / 157 M |

Note: `dinero.js` stable v2 is the `dinero.js` package. `@dinero.js/core` is an old 2021 alpha; do not use it.

Not verified: `currency.js` parsing of every locale format. I did not test it. It is known to need its `separator`/`decimal` options set for European formats like `1.234,56`.

**Verdict:** `dinero.js` v2 for the pure value (amount in minor units + ISO code) and exact arithmetic. `Intl.NumberFormat` for formatting. Parsing "$1,234.56" / "1.234,56 €" / "USD 1234.56" is a gap: PlayBlocks should write its own variants, using `Intl.NumberFormat(...).formatToParts()` to learn each locale's separators and symbol. Fallback: `currency.js`.

## 6. Dates and times (brief)

| npm | Notes | Licence | Install size | Last release | Weekly DL |
|---|---|---|---|---|---|
| `date-fns` | Functional, tree-shakeable. `parse`/`format` with explicit patterns. Many locales. Time zones via `@date-fns/tz`. | MIT | 10.6 MB | 4.4.0, 2026-05-29 | 131 M |
| `luxon` | Immutable DateTime with built-in IANA zones (uses `Intl`). `fromFormat`, `toFormat`, ISO, RFC2822, SQL. | MIT | 4.5 MB | 3.7.2, 2025-09-05 | 66 M |
| `dayjs` | 2 KB core, plugins for custom parse, timezone, locales. | MIT | 665 KB | 1.11.23, 2026-08-17 | 122 M |
| `temporal-polyfill` | Small Temporal polyfill. | MIT | 991 KB | 1.0.9, 2026-11-29 | 9.5 M |
| `@js-temporal/polyfill` | Reference polyfill (larger). | ISC | 2.9 MB | 0.5.1, 2025-03-31 | 7.2 M |
| `chrono-node` | Natural-language date parsing ("next Friday at 5pm"). | MIT | 3.1 MB | 2.10.3, 2026-10-12 | 3.8 M |

**Verdict:** `luxon` (time zones and format tokens in one package, no plugins). Fallback: `date-fns` + `@date-fns/tz`. Consider `temporal-polyfill` as the pure form for the long term. `chrono-node` is optional for free-text dates.

## 7. Colours

| npm | What it does | Licence | Install size | Last release | Weekly DL |
|---|---|---|---|---|---|
| `culori` | Many colour spaces incl. CSS Color 4. Parse CSS strings, convert, interpolate, colour difference formulas. Tree-shakeable. | MIT | 1.1 MB | 4.0.2, 2025-06-27 | 8.1 M |
| `colorjs.io` | By CSS Color spec editors. DeltaE 76, CMC, 2000, Jz. Gamut mapping. | MIT | 15 MB | 0.7.1, 2026-07-24 | 17 M |
| `chroma-js` | Conversions, scales. | BSD-3-Clause AND Apache-2.0 | 398 KB | 3.3.0, 2026-11-09 | 4.6 M |
| `tinycolor2` | Simple parse/convert. | MIT | 278 KB | 1.6.0, 2023-02-03 | 20 M |

Feature lines from registry READMEs. I did not verify chroma-js's Delta E support in this session.

**Verdict:** `culori` (small, functional, parses every CSS colour form, has CIEDE2000). Fallback: `colorjs.io`. Colour names beyond CSS named colours are a gap.

## 8. Emails, URLs, IBAN, cards, national IDs

| npm | What it does | Licence | Install size | Last release | Weekly DL |
|---|---|---|---|---|---|
| `validator` | String validators. Includes isEmail, isURL, isIBAN, isBIC, isCreditCard, isLuhnNumber, isMobilePhone, isPostalCode, isIdentityCard, isPassportNumber, isTaxID, isVAT, isISO31661Alpha2, isISO4217, isISO8601, isHexColor, isRgbColor, isUUID, isIP and more (list read from README). | MIT | 805 KB | 13.15.35, 2026-04-02 | 39 M |
| `ibantools` | Validate, create, extract IBAN, BBAN, BIC. Electronic and print formats. | MIT or MPL-2.0 | 179 KB | 4.5.4, 2026-04-10 | 1.4 M |
| `stdnum` | Port in spirit of python-stdnum. Validates national IDs, VAT and tax numbers per country (e.g. `stdnum.BR.cpf`). Returns `compact` form, `format()`, `examples`, `formats` patterns. Tree-shakeable (~200 KB min if all countries). | MIT | 5.0 MB | 1.17.5, 2026-11-26 | 571 K |
| `card-validator` | Card number, expiry, CVV validation with card-type detection. | MIT | 118 KB | 10.0.4, 2026-01-28 | 2.0 M |
| `credit-card-type` | Detect card brand from prefix. | MIT | 57 KB | 10.3.1, 2026-10-13 | 2.5 M |
| `email-addresses` | RFC 5322 parser: splits local part, domain, display name. | MIT | 126 KB | 5.0.0, 2021-08-17 | 2.9 M |
| `tldts` | Parse hostnames: public suffix, domain, subdomain. | MIT | 3.1 MB | 7.6.7, 2026-12-11 | 166 M |
| `jsvat` | EU and other VAT number validation. | MIT | 346 KB | 2.5.4, 2024-12-12 | 121 K |

URLs: the built-in WHATWG `URL` class parses URLs; no library needed.

**Verdict:** `validator` as the broad fallback for "is this shape valid". `ibantools` for IBAN (pure form = electronic format, variant = print format with spaces). `stdnum` for national IDs; its `compact`/`format`/`examples` map directly onto PlayBlocks pure form / variant / generate. `email-addresses` for email members. Test card numbers: no library ships the brands' official test numbers. PlayBlocks should keep its own list, and can generate Luhn-valid numbers itself.

## 9. Fake data

| npm | What it does | Licence | Install size | Last release | Weekly DL |
|---|---|---|---|---|---|
| `@faker-js/faker` | Locale-aware fake data. Seedable. Phones (`style`: human, national, international, mobile), locations, persons, finance, dates, colours. | MIT | 2.8 MB | 10.6.0, 2026-08-14 | 28 M |
| `chance` | Seeded random generator with many helpers; weaker locale support. | MIT | 2.1 MB | 1.1.13, 2025-05-18 | 3.9 M |
| `@ngneat/falso` | Faker-like, tree-shakeable functions, seedable. | MIT | 1.0 MB | 8.0.2, 2025-07-13 | 636 K |

Faker docs (https://fakerjs.dev/api/phone, https://fakerjs.dev/api/location) do not claim that phones or addresses are valid. They do not link city, state and ZIP together, except `zipCode({ state })` for locales that define postcodes by state.

**Tested realism** (Faker 10.6.0, seed 1, 200 samples each; phones checked with `libphonenumber-js/max` `isValid()` for the locale's country; postcodes checked with `postcode-validator`):

| Country | Phone valid % (human / national / intl) | Postcode valid % |
|---|---|---|
| US | 61 / 55 / 53 | 100 |
| GB | 50 / 43 / 48 | 57 |
| DE | 73 / 75 / 79 | 100 |
| FR | 93 / 93 / 96 | 100 |
| IT | 31 / 35 / 33 | 100 |
| ES | 82 / 82 / 80 | 54 |
| NL | 66 / 63 / 62 | 100 |
| CA | 62 / 54 / 52 | 100 |
| AU | 81 / 82 / 82 | 100 |
| JP | 64 / 70 / 73 | 100 |
| BR | 24 / 24 / 25 | 100 |
| IN | 100 / 100 / 100 | 0 (format `458 548` rejected by validator) |

So Faker phones are often invalid, and postcodes are only shape-valid in some locales. Addresses are not real and not internally consistent.

**Verdict:** use `@faker-js/faker` for names, streets, cities. For phones, generate from `libphonenumber-js` example numbers or patterns, then re-check with `isValid()` (retry until valid). For postcodes, generate and check with `postcode-validator`. For consistent city/region/postcode triples, PlayBlocks needs its own small per-country seed data. Fallback: `@ngneat/falso`.

## 10. General structured-value parsing

- `zod` (MIT, 4.6.7, 2026-10-12, 477 M/week): schema validation and transforms. Useful for checking member objects. Not a text recogniser.
- `chrono-node`: the best example of a free-text recogniser in JS, but only for dates.
- `parse-full-name` (MIT, 1.2.7, 2026-02-23, 341 K/week) and `humanparser` (MIT, 2.7.0, 2023-05-20): split person names into title, first, middle, last, suffix.
- I found no general pure-JS library that recognises many value types in text (like Microsoft Recognizers-Text or Duckling). I did not search exhaustively. PlayBlocks' variant system fills this role.

## Recommendation table

| Value type | Pick | Fallback | Gaps PlayBlocks should fill with its own variants |
|---|---|---|---|
| Phone | `libphonenumber-js/max` | `awesome-phonenumber` | Generate valid numbers (from examples + `isValid` loop); vanity/alpha numbers; short codes |
| Address parse | `@sroussey/parse-address` | `addresser` (US); `node-postal` optional, native | Non-Latin scripts; keeping fused street names whole; mapping its fields to PlayBlocks members |
| Address format | `@fragaria/address-formatter` | `i18n-postal-address` | One-line and label variants; field-name mapping |
| Postal code | `postcode-validator` | `postal-codes-js`; `postcode` (UK parts) | Formatting variants (spaces, ZIP+4); existence checks; generation per country |
| Country | `i18n-iso-countries` + `Intl.DisplayNames` | `countries-list` | Informal names and abbreviations ("USA", "U.S.", "Holland") |
| Subdivision | `iso-3166` | `country-region-data` | Local-language names, postal abbreviations outside US/CA, informal forms |
| Currency code | `Intl` + `currency-codes` | `dinero.js/currencies` | Symbol ambiguity ("$" = USD/CAD/AUD...) resolved by known country |
| Money amount | `dinero.js` v2 + `Intl.NumberFormat` | `currency.js`, `big.js` | Parsing locale-written amounts ("1.234,56 €", "USD 1,234") |
| Date/time | `luxon` | `date-fns` + `@date-fns/tz`; `temporal-polyfill` | Ambiguous numeric dates (03/04) resolved by locale; relative phrases (`chrono-node` optional) |
| Colour | `culori` | `colorjs.io` | Colour names outside CSS; tolerance rules for comparing |
| Email | `email-addresses` | `validator.isEmail` | Generation variants (plus-addressing) |
| URL | built-in `URL` + `tldts` | `validator.isURL` | — |
| IBAN / BIC | `ibantools` | `validator.isIBAN` | — |
| Card number | `card-validator` + `credit-card-type` | `validator.isCreditCard` | Official test-number lists; Luhn generator |
| National ID / VAT / tax | `stdnum` | `validator.isTaxID`/`isVAT`, `jsvat` | Countries it lacks; generation (it only has fixed examples) |
| Person name | `@faker-js/faker` (generate) + `parse-full-name` (parse) | `humanparser` | Non-Western name order |
| Fake data | `@faker-js/faker` | `@ngneat/falso`, `chance` | Valid phones, valid postcodes, consistent city/region/postcode |

## Could not verify

- Minified/gzipped bundle sizes (not checked on bundlephobia). Sizes above are install sizes.
- `currency.js` parsing behaviour and `chroma-js` Delta E: not tested.
- `awesome-phonenumber` `findNumbers()` accuracy versus libphonenumber-js: not tested.
- `world-countries` and `iso-3166-2` have no licence field in the registry; I did not check their repos.
- How many of `@sroussey/parse-address`'s 218 non-core countries parse well: only DE, FR and GB were tested.
