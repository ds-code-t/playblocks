# Value-type catalogue and fake-data generation for PlayBlocks

Research date: 2026-12-11. This builds on `value-type-libraries.md` (same folder). It does not repeat that file. Phones, addresses, postal codes, countries, subdivisions, currencies, money, dates, colours, names and the general library verdicts are there.

## How to read this

- **Tested** = I ran it on Node 22.23.5 in a scratch folder (`/tmp/vt2`, packages; `/tmp/vt2s`, scripts). No git repo was touched.
- **Read** = taken from a doc page or the npm registry, not run.
- **Known** = a standard fact I did not re-fetch this session. The URL is the usual reference. Treat these as "check before building".
- Package facts (version, date, licence, weekly downloads) come from `https://registry.npmjs.org/<pkg>` and `https://api.npmjs.org/downloads/point/last-week/<pkg>`, read 2026-12-11. All packages named below are pure JS (no `install` script, no `gypfile`).
- Verdict words. **Earns a type**: yes / no / list (one type holding a list of values) / projects (leave to projects). **Filter**: ship (first release) / later / projects.

## Key findings in one place

1. **`validator`** (MIT, 39 M/week) already validates most of this list: `isIBAN`, `isBIC`, `isAbaRouting`, `isCreditCard`, `isLuhnNumber`, `isISIN`, `isISSN`, `isISBN`, `isEAN`, `isIMEI`, `isISO6346` (shipping container), `isMACAddress`, `isIP`, `isIPRange`, `isFQDN`, `isJWT`, `isUUID`, `isULID`, `isSemVer`, `isMimeType`, `isLocale`, `isISO6391`, `isTaxID`, `isVAT`, `isPassportNumber`, `isIdentityCard`, `isLicensePlate`, `isBtcAddress`, `isEthereumAddress`, `isLatLong`. Tested: the function list was read from the installed package. It validates only. It does not parse into members, format or generate.
2. **`validator.isBtcAddress` checks shape only.** Tested: it accepted 100% of Faker's Bitcoin addresses, and `bitcoin-address-validation` rejected 100% of the same addresses.
3. **`stdnum` (JS) covers only national IDs, tax and VAT numbers and passports.** Tested: 141 countries, 359 validators. Unlike python-stdnum it has **no** ISBN, ISIN, LEI, IBAN, GTIN or other international modules. Each validator has `name`, `localName`, `abbreviation`, `examples`, `formats`, `validate`, `format`, `compact`.
4. **Faker's `helpers.fromRegExp` silently ignores what it does not support.** Tested: `/[A-Z]{2}\d{3}/` gave `BW\ddd`; `(abc|xyz)\d` came back unchanged. Its docs say grouping, anchors and character classes are not supported, and point to randexp (https://fakerjs.dev/api/helpers). **`randexp`** handled `\d`, `\w`, alternation and groups correctly (tested).
5. **Naive "random string from the pattern, then validate, retry" fails for IDs that encode dates or places.** Tested with stdnum: FR NIR, ES DNI and IT codice fiscale gave 0 valid in 2,000 tries each. **"Mutate a known-valid example, then search the check slot, then validate" worked 50/50 for all 20 stdnum types tried.** Details in Part B.
6. Faker validity varies a lot by generator. Table in Part B.

---

# Part A. Candidate catalogue

Columns: **Type?** = earns a value type. **Pure form** = the one stored form. **Variants** = common written forms. **Standard / check** = the spec and checksum. **Library** = best pure-JS choice (R = recognise/parse, V = validate, F = format, G = generate). **Filter** = ship / later / projects.

## A1. Finance

| Candidate | Type? | Pure form | Variants | Standard / check | Members | Library | Filter |
|---|---|---|---|---|---|---|---|
| US bank account number | **no** | digits string | — | No standard. 4–17 digits, bank-specific. | — | none needed | projects (use a plain "digits" text rule) |
| International bank account | **no, use IBAN** | — | — | National BBAN formats live inside IBAN rules | — | `ibantools` gives BBAN regex per country (tested: `getCountrySpecifications().DE` = `^[0-9]{18}$`) | — |
| IBAN | yes | electronic form, `DE89370400440532013000` | print form with spaces every 4; lower case; with "IBAN" prefix | ISO 13616; mod-97 check (ISO 7064). Some countries add a national check inside the BBAN | country, check digits, BBAN, bank code, branch code, account | `ibantools` (R V F; `extractIBAN`, `electronicFormatIBAN`, `friendlyFormatIBAN`, `composeIBAN`) | **ship** |
| BIC / SWIFT | yes | 8 or 11 chars upper case, e.g. `DEUTDEFF500` | with/without `XXX` branch; spaced `DEUT DE FF 500` | ISO 9362; no checksum | institution, country, location, branch | `ibantools.extractBIC` (R V); `validator.isBIC` | **ship** |
| US ABA routing number | yes | 9 digits | MICR `XXXXYYYYC`; fraction form `PP-YYYY/XXXX` | Check: 3(d1+d4+d7)+7(d2+d5+d8)+(d3+d6+d9) mod 10 = 0 (https://en.wikipedia.org/wiki/ABA_routing_transit_number) | Fed district (first 2 digits), institution id, check digit | `validator.isAbaRouting` (V, tested); own 10-line code for members and generate | **ship** |
| UK sort code | yes | 6 digits | `12-34-56`, `12 34 56`, `123456` | No checksum on its own. Account + sort code: Vocalink modulus checks (Known: https://www.vocalink.com/tools/modulus-checking/) | bank block (first 2), branch | own regex. `uk-modulus-check` (MIT, 19 K/week, 2025-11) validates sort code + account pair (tested: `089999/66374958` true, last digit changed false) | **ship** (sort code); modulus check **later** |
| Card number (PAN) | yes | digits only | groups of 4; Amex 4-6-5; masked `**** 1234` | ISO/IEC 7812; Luhn | brand (from prefix), IIN/BIN, last 4, length | `card-validator` + `credit-card-type` (R V F with `gaps`), from first survey | **ship** |
| Official test card numbers | **list** (examples for the card type) | — | — | Published by payment providers, e.g. Stripe: Visa `4242424242424242`, Mastercard `5555555555554444`, Amex `378282246310005`, Discover `6011111111111117`, JCB `3566002020360505`, UnionPay `6200000000000005` (https://docs.stripe.com/testing). Tested: all 11 Stripe numbers I tried pass `card-validator` with the right brand | — | keep own list, tagged by provider | **ship** (as `generate({ safe: true })`) |
| Card expiry | yes | year + month (`2034-12`) | `12/34`, `12/2034`, `1234`, `Dec 2034` | none | month, year | `card-validator.expirationDate` (R V; tested `12/34`, `12/2034`, `1234` valid, `01/20` invalid) | **ship** |
| CVV / CVC | yes (small) | 3 or 4 digits | — | length depends on brand (4 for Amex). Stripe: any 3 digits, 4 for Amex (https://docs.stripe.com/testing) | — | `card-validator.cvv` | **ship** |
| Stock ticker | **projects** | upper-case symbol | `AAPL`, `BRK.B`, `BRK-B`, `BRK/B`, `AAPL:NASDAQ`, `NASDAQ:AAPL` | none; class-share punctuation differs by vendor | symbol, exchange | none found | projects (symbols change daily) |
| Exchange code (MIC) | **list** | ISO 10383 MIC, e.g. `XNAS` | MIC, operating MIC, common name | ISO 10383 (Known: https://www.iso20022.org/market-identifier-codes) | — | none found; data file published monthly | later |
| ISIN | yes | 12 chars | with spaces; lower case | ISO 6166; Luhn over letters-as-numbers | country, NSIN, check digit | `validator.isISIN` (V, tested `US0378331005` true / `...006` false); own generate | later |
| CUSIP | yes | 9 chars | — | own mod-10 "double-add-double" (Known: https://en.wikipedia.org/wiki/CUSIP) | issuer (6), issue (2), check | own code (tested 15 lines); `@thomaschaplin/cusip-generator` (8 K/week, 2023) generates | later |
| SEDOL | yes | 7 chars | — | weighted mod 10, weights 1,3,1,7,3,9,1 (Known: https://en.wikipedia.org/wiki/SEDOL) | — | own code | later |
| LEI | yes | 20 chars | lower case, spaced | ISO 17442; mod 97-10, same as IBAN (Known: https://www.gleif.org/en/about-lei/iso-17442-the-lei-code-structure). Tested: `5493001KJTIIGC8Y1R12` mod 97 = 1 | LOU prefix (4), entity part, check (2) | `fast-lei` (MIT, tiny, 2019; `isValid`, `generate` tested) or own code | later |
| Bitcoin address | yes | the address string | legacy (`1…`), P2SH (`3…`), bech32 (`bc1q…`), taproot (`bc1p…`); testnet forms | Base58Check, BIP-173 / BIP-350 checksums (Known: https://github.com/bitcoin/bips) | network, kind | `bitcoin-address-validation` (MIT, 327 K/week, 2026-09) (V, tested) | later |
| Ethereum address | yes | `0x` + 40 hex, lower case | EIP-55 mixed-case checksum form | EIP-55 (https://eips.ethereum.org/EIPS/eip-55) | — | `validator.isEthereumAddress` (shape). For EIP-55 needs Keccak: `@noble/hashes` (pure). `ethers`/`viem` are too heavy for this one job | later |
| Other crypto | **projects** | — | — | per chain | — | `multicoin-address-validator` (heavy deps incl. `browserify-bignum`, 2025-06) | projects |
| Currency amount | yes (already in survey 1: money) | — | — | — | — | — | ship |
| Account type | **list** | code, e.g. `checking` | "Checking", "Chequing", "CHK", "DDA", "current account" (UK) | none | — | Faker has 8 (`Auto Loan, Checking, Credit Card, Home Loan, Investment, Money Market, Personal Loan, Savings`; tested via `faker.rawDefinitions`). PlayBlocks should own the list: checking, savings, money market, CD, brokerage, margin, IRA (traditional/Roth/SEP), 401(k), 403(b), HSA, 529, credit card, loan, mortgage | **ship** (list) |
| Bank name | **projects** | — | — | Changes constantly (mergers). Lookups by routing number exist only as services (e.g. `fedsdk`, 159/week) | — | Faker `company.name()` for fake banks | projects |

## A2. Web and identity

| Candidate | Type? | Pure form | Variants | Standard / check | Members | Library | Filter |
|---|---|---|---|---|---|---|---|
| URL | yes | WHATWG-normalised href | with/without scheme, trailing slash, `www.`, encoded/decoded | WHATWG URL; RFC 3986 | scheme, user, host, port, path, query, fragment | built-in `URL` + `tldts` (survey 1) | **ship** |
| Other URI schemes (ftp, mailto, tel, data, magnet) | **no** (variants of URL by scheme) | — | — | RFC 3986 | — | `URL` parses `ftp:`; `validator.isMailtoURI`, `isDataURI`, `isMagnetURI` | ship as URL variants |
| Domain / hostname | yes (one type) | lower-case ASCII (punycode) | Unicode IDN form, trailing dot, upper case | RFC 1035 / 5890 | subdomain, registrable domain, public suffix | `tldts` (R); `validator.isFQDN` (V); `URL` does IDN to ASCII | **ship** |
| Email address | yes | `local@domain`, domain lower-cased | display-name form `"Jo Ng" <jo@x.test>`, `mailto:`, mixed case | RFC 5322 / 6531 | local part, tag (`+tag`), domain, display name | `email-addresses` (survey 1); `validator.isEmail` | **ship** |
| Email domain | **no** (member of email / a domain) | — | — | — | — | — | — |
| IPv4 / IPv6 | yes (one type "IP address", version as member) | canonical text (v6 compressed per RFC 5952) | v6 expanded, v4-mapped v6, with zone id, bracketed `[::1]` | RFC 791 / 4291 / 5952 | version, octets/groups, zone | `ipaddr.js` (MIT, 234 M/week) or `ip-address` (153 M/week) for parse + normalise; `validator.isIP` | **ship** |
| CIDR | yes | `network/prefix` with host bits zeroed | non-normalised (host bits set), netmask form `255.255.255.0` | RFC 4632 | address, prefix length | `ipaddr.js.parseCIDR`; `cidr-tools` (BSD-2) | **ship** |
| MAC address | yes | 12 hex digits | `aa:bb:..`, `AA-BB-..`, Cisco `aabb.ccdd.eeff`, no separator | IEEE EUI-48 | OUI, NIC part, unicast/multicast, local/universal bits | `validator.isMACAddress` (V); own format | **ship** |
| Username | **no** | — | — | app-specific rules | — | Faker `internet.username({firstName,lastName})` | projects (generate helper only) |
| Password (test data) | **no** (a generator, not a type) | — | — | app policy | — | Faker `internet.password({length, pattern, prefix, memorable})` (tested); `validator.isStrongPassword` to check a policy | ship as a **generate helper**, not a type |
| UUID | yes | lower-case 36-char hyphenated | upper case, no hyphens, `{braces}`, `urn:uuid:` | RFC 9562; version/variant bits | version, variant, timestamp (v1/v6/v7) | `uuid` (v14, 405 M/week); Faker `string.uuid({version: 7})` works (tested) | **ship** |
| ULID | yes | 26-char Crockford base32 upper case | lower case | ulid spec (https://github.com/ulid/spec) | timestamp, random | `ulid`; `validator.isULID`; Faker `string.ulid()` | **ship** |
| JWT | yes | the compact string | — | RFC 7519 | header, payload (claims), signature | `jose` (decode + verify, 263 M/week); `validator.isJWT` checks shape only | later |
| API key | **projects** | — | — | vendor-specific prefixes (`sk_live_`, `ghp_`, `AKIA…`) | — | none general | projects |

## A3. Product, book and logistics identifiers

| Candidate | Type? | Pure form | Variants | Standard / check | Members | Library | Filter |
|---|---|---|---|---|---|---|---|
| ISBN | yes (one type, 10 and 13 as variants) | ISBN-13 digits | ISBN-10, hyphenated by registration group, `ISBN ` prefix | ISO 2108; ISBN-10 mod 11 (X), ISBN-13 = EAN mod 10 | prefix, group, publisher, title, check | `isbn3` (MIT, 18 K/week, 2026-12; parse + hyphenate, tested) or `validator.isISBN` | **ship** |
| ISSN | yes | 8 chars | `0317-8471`, `ISSN 0317-8471` | ISO 3297; mod 11 | — | `validator.isISSN` (tested) | later |
| EAN / UPC / GTIN | yes (one type "GTIN") | GTIN-14 digits (zero-padded) | UPC-A (12), EAN-13, EAN-8, GTIN-14, spaced | GS1 mod 10 (Known: https://www.gs1.org/services/how-calculate-check-digit-manually) | GS1 prefix, item ref, check | `validator.isEAN`; `gtin` (MIT, 41 K/week, 2021) | **ship** |
| ASIN | **projects** | 10 chars | — | Amazon-internal; book ASIN = ISBN-10; no public checksum for others | — | none | projects |
| NATO Stock Number (NSN) | yes | 13 digits | `1005-01-498-1913`, no dashes, NIIN only (9), with 2-char MMAC suffix | NATO Codification System; **no check digit**; NIIN alone is unique (https://en.wikipedia.org/wiki/NATO_Stock_Number) | supply class (4, FSC/NSC), NCB country code (2, e.g. 00/01 USA, 12 Germany, 99 UK), item number (7), NIIN | none found on npm; own regex + NCB list | later (niche but simple) |
| National variants (e.g. US "NSN", UK "NSN", German "VersNr") | **no** | — | same number, NCB code shows the country | — | — | — | members/variants of NSN |
| CAGE / NCAGE | yes (small) | 5 chars | — | Five-character code, no meaning except issuing bureau; NCAGE has per-country first/last character rules (https://en.wikipedia.org/wiki/Commercial_and_Government_Entity). No check digit found | — | none | later |
| Part number | **projects** | — | — | manufacturer-specific | — | — | projects |
| DUNS number | **projects** | 9 digits | `12-345-6789` | Dun & Bradstreet proprietary; no public checksum found | — | none | projects |
| VIN | yes | 17 chars upper case | spaced, lower case | ISO 3779; check digit at position 9 is compulsory in North America and China, not Europe; letters I, O, Q never used (https://en.wikipedia.org/wiki/Vehicle_identification_number) | WMI (1–3), VDS (4–9), VIS (10–17), model year (pos 10, North America) | `vin-validator` (ISC, 2015; check digit, tested); own decode for WMI and year | **ship** |
| Tracking number | yes (carrier as member) | the compact string | spaced, lower case | per carrier; UPU S10 for postal items (`RB123456785GB`) | carrier, service | `ts-tracking-number` (ISC, 29 K/week, last 2024-02; dep `ramda`). Tested: UPS `1Z999AA10123456784`, FedEx Ground, DHL Express and S10 recognised. A commonly quoted USPS sample `9400111899223197428490` was **not** recognised | later |
| HS tariff code | yes | 6 digits (international); national 8–10 | `8471.30`, `847130`, `8471.30.0100` (US HTS) | WCO Harmonized System, revised every 5 years (Known: https://www.wcoomd.org/en/topics/nomenclature/overview.aspx) | chapter (2), heading (4), subheading (6), national suffix | none general (only small partial datasets on npm) | later (shape only); code lists = projects |

## A4. People and government

| Candidate | Type? | Pure form | Variants | Standard / check | Members | Library | Filter |
|---|---|---|---|---|---|---|---|
| National IDs (SSN, NINO, Steuer-IdNr, NIR, CPF, DNI, codice fiscale, BSN, SIN, Aadhaar, PESEL, CURP, …) | yes — **one type** "government ID" with `country` + `kind` members, not one type per country | stdnum `compact` form | stdnum `format()` plus `formats` patterns | per country; stdnum checks each | country, kind, isIndividual/isCompany (stdnum returns these), plus encoded members where they exist (birth date, sex) | `stdnum` (141 countries, 359 validators, tested). US has only `ssn`, `ein`, `passport` | **ship** |
| Tax / VAT numbers | same type as above (`kind: vat`) | stdnum compact, with or without country prefix | `DE123456789`, `DE 123 456 789` | per country | country, kind | `stdnum` (`euVat`, `validateVat`); `jsvat` fallback | **ship** |
| Passport number | same family, `kind: passport` | — | — | Only shape (no public checksum except the MRZ line) | — | `stdnum` has `passport` for many countries (tested: US examples `123456789`, `A12345678`); `validator.isPassportNumber` | later |
| Driver's licence | **projects** | — | — | per US state / country, mostly no checksum; formats change | — | none good | projects |
| Military rank | **list** (per country, per service) | NATO rank code, e.g. `OF-3`, `OR-6`, `WO-2` | local name and abbreviation ("Major", "Maj", "Lt Cdr", "Kapitänleutnant") | NATO STANAG 2116 codes (Known: https://en.wikipedia.org/wiki/Ranks_and_insignia_of_NATO) | code, country, service, name, abbreviation | none on npm | later (list; the NATO code makes a clean pure form) |
| Phone | yes (survey 1) | E.164 | — | — | — | `libphonenumber-js/max` | ship |
| Person name | yes (survey 1) | — | — | — | — | Faker + `parse-full-name` | ship |
| Date of birth | **no** (a date; add an age-range generator) | — | — | — | — | Faker `date.birthdate({mode:'age', min, max})` (tested) | ship as a generate option on Date |

## A5. Vehicles

| Candidate | Type? | Notes | Filter |
|---|---|---|---|
| VIN | yes | see A3 | **ship** |
| Manufacturer (make) | **list** | Faker has 47 makes and 60 models, **not linked** (tested: `vehicle.vehicle()` gave "Skoda LeBaron"). `@meterapp/vehicle-db` has makes/models/years offline but data is **CC-BY-4.0** (attribution needed) and 10.8 MB. NHTSA vPIC is a free web API (needs network) | later (short make list); models = projects |
| Model | **projects** | changes every year; must link to make and year | projects |
| Licence plate | **projects** | per country/state; `validator.isLicensePlate` covers a few locales (it threw on `en-GB`, tested); Faker `vehicle.vrm()` gives UK-style | projects |

## A6. Others a test tool commonly needs (brainstorm)

| Candidate | Type? | Pure form / variants | Library | Filter |
|---|---|---|---|---|
| Number (integer/decimal) with locale formats | yes | JS number or decimal string; `1,234.5`, `1.234,5`, `1 234,5`, `1.2K`, `(1,234)` negative | `Intl.NumberFormat` (format); own parser via `formatToParts` | **ship** |
| Percentage | yes (or Number variant) | fraction; `12.5%`, `12,5 %`, `0.125` | `Intl.NumberFormat({style:'percent'})` | **ship** |
| Boolean | yes | true/false; `yes/no`, `Y/N`, `on/off`, `1/0`, `checked` | own | **ship** |
| Duration | yes | ISO 8601 `PT1H30M`; `1h 30m`, `01:30:00`, `90 minutes` | `luxon` `Duration` | **ship** |
| Time zone | yes | IANA id `Europe/Berlin`; `CET`, `UTC+01:00`, `GMT+1`, Windows names | `Intl.supportedValuesOf('timeZone')` (418 ids, survey 1); `countries-and-timezones` (MIT) for country links | **ship** |
| Locale | yes | BCP 47 `de-DE`; `de_DE`, `German (Germany)` | `Intl.Locale`, `bcp-47` (MIT, 24 M/week) | **ship** |
| Language | yes | ISO 639-1/3 code; English and native names | `Intl.DisplayNames`; `iso-639-1` | **ship** |
| MIME type | yes | `type/subtype` lower case, params | `mime-types` (453 M/week), `validator.isMimeType` | **ship** |
| File name / path | yes | POSIX path; Windows `C:\…`, `file://` URL | Node `path`; Faker `system.fileName()`, `filePath()` (tested) | **ship** |
| Semantic version | yes | `1.2.3-rc.1+build`; `v1.2.3` | `semver` (1.3 B/week) | **ship** |
| Geo coordinates | yes | decimal lat/long; DMS `52°31′N 13°24′E` | `validator.isLatLong`; DMS parse is a gap | later |
| HTTP status code / method | **list** | `404` / "Not Found" | Node `http.STATUS_CODES`, `http.METHODS` | later |
| IMEI | yes | 15 digits, Luhn | `validator.isIMEI` | later |
| Shipping container (ISO 6346) | yes | `CSQU3054383` | `validator.isISO6346` (tested) | later |
| Flight number / airport (IATA) | yes / list | `LH 400`, `LH400`; airport codes | Faker `airline.*` gives these | later |
| Hash / hex / base64 strings | **no** | text rules | `validator.isHash`, `isBase64` | projects |

---

# Part B. Generating fake data

## B1. Can Faker be constrained?

Mostly yes. Tested on `@faker-js/faker` 10.6.0, unless marked Read.

| Need | Faker API | Result |
|---|---|---|
| Number range | `number.int({min,max,multipleOf})`, `number.float({min,max,fractionDigits})` | works (tested) |
| Date range | `date.between({from,to})`, `date.past({years, refDate})`, `date.future()`, `date.birthdate({mode:'age',min,max})` | works (tested). Use `refDate` for repeatable runs |
| Locale | `fakerDE`, `fakerEN_GB`, … or `new Faker({locale:[...]})` | works. Note: locale changes data, not finance rules (`fakerDE.finance.iban()` still picks random countries) |
| Seeding | `faker.seed(n)` | tested: same seed gives same IBAN |
| From pattern | `helpers.fromRegExp` | **limited**: no `\d`, `\w`, groups, alternation, anchors (Read: https://fakerjs.dev/api/helpers). Unsupported parts come out literally with no error (tested) |
| Simple masks | `helpers.replaceSymbols('##-??-**')`, `helpers.replaceCreditCardSymbols('4111-####-####-###L')` (L = Luhn digit) | works (tested). Good for card-like types |
| Pick from list | `helpers.arrayElement`, `arrayElements(arr, count)`, `weightedArrayElement` | works (tested). This is how list types generate |
| Many values | `helpers.multiple(fn, {count})` | works (tested) |
| Unique values | **no `helpers.unique`** in v10 (tested `undefined`). Use `helpers.uniqueArray(fn, n)` (no state between calls), own Set, or `enforce-unique` (Read: https://fakerjs.dev/guide/unique) | PlayBlocks should track uniqueness itself |
| Custom data | `new Faker({ locale: [{ finance: { account_type: [...] } }, en, base] })` | works (tested: custom account types used by `finance.accountName()`) |
| Templates | `helpers.fake('{{person.firstName}} …')` | works; docs warn not to run untrusted patterns |
| Email/IP limits | `internet.email({firstName,lastName,provider})`, `exampleEmail()`, `ipv4({cidrBlock})`, `ipv4({network:'private-a'})`, `url({protocol})`, `mac({separator})`, `password({length,pattern,prefix,memorable})`, `username({firstName,lastName})` | all work (tested) |

### Which Faker generators give valid values

Tested: 500 samples each (2,000 for IBAN), seed fixed, checked with an independent library.

| Generator | Valid | Checked with | Notes |
|---|---|---|---|
| `finance.iban()` | mod-97: **100%**; full: **76%** | own mod-97; `ibantools.isValidIBAN` | Fails the national check digits in CZ, SK, BA, EE, FR, BE, RS, SI, MK, ME, HU, PL, PT, NO, MC, HR, ES (error `WrongAccountBankBranchChecksum`). Docs warn of this (Read: https://fakerjs.dev/api/finance). `countryCode: 'DE'` gave 100% |
| `finance.bic()` | 100% | `ibantools`, `validator` | shape only (no checksum exists) |
| `finance.routingNumber()` | 100% | ABA 3-7-1 rule | |
| `finance.creditCardNumber()` | Luhn 100%; brand+length 91% | `card-validator` | Visa: half are 13 digits; `card-validator` only accepts 16/18/19 for Visa. Issuer names are `american_express`, `diners_club`, `discover`, `jcb`, `mastercard`, `visa` (passing `'amex'` silently gives other brands) |
| `finance.creditCardCVV()` | 100% | `card-validator` | always 3 digits (wrong for Amex) |
| `finance.bitcoinAddress()` | **0%** (all 4 kinds, mainnet and testnet) | `bitcoin-address-validation`, `multicoin-address-validator` | random characters, no checksum. `validator.isBtcAddress` wrongly passes them |
| `finance.litecoinAddress()` | **0%** | `multicoin-address-validator` | |
| `finance.ethereumAddress()` | 100% | `multicoin-address-validator` | lower case, no EIP-55 (docs say so) |
| `finance.accountNumber()` | n/a | | just 8 random digits |
| `commerce.isbn()` / `isbn(10)` | 100% | `isbn3`, `validator.isISBN` | |
| `commerce.upc()` | 100% | GS1 mod 10 | |
| `vehicle.vin()` | 100% | `vin-validator` and own check-digit code | check digit correct; WMI not real |
| `internet.email/url/ipv4/ipv6/mac/domainName/jwt` | 100% | `validator` | shape only. `email()` uses real domains (gmail.com, yahoo.com, hotmail.com); use `exampleEmail()` |
| `string.uuid()` / `ulid()` | 100% | `validator` | `uuid({version:7})` works |
| Phones, postcodes | 24–100% | see survey 1 | |

## B2. Can the recognise side drive the generate side?

Tested in `/tmp/vt2s/derive.js` and `derive2.js`.

**Step 1. Pattern to string.** `randexp` (MIT, 18 M/week, 0.7.0 released 2026-11-27, deps `ret`, `drange`) handles full JS regex. Its random source can be replaced (`r.randInt = (a,b) => faker.number.int({min:a,max:b})`, tested), so one seed drives everything. Faker's `fromRegExp` is not enough (B1).

**Step 2. Check digit.** Two ways:
- *Compute it.* Best when the algorithm is known and short: Luhn (cards, IMEI, ISIN), mod-97 (IBAN, LEI), mod-11 (ISBN-10, ISSN, VIN), mod-10 (GTIN, ABA, CUSIP, SEDOL). Each is 5–15 lines. `ibantools.composeIBAN` and `fast-lei.generate` already do it (tested).
- *Search the check slot.* Generic: keep the payload, try each value of the last character (0–9, A–Z) and keep the one the validator accepts. Works for any stdnum validator without knowing its algorithm.

**Step 3. Validate and retry.** Run the type's own validator. Retry with a cap.

**Test results with stdnum** (50 values per type):

| Method | Result |
|---|---|
| Random digits/letters from stdnum's `formats` pattern, then validate, retry up to 2,000 | US SSN 1.1 tries; CA SIN 12; NL BSN 11; BR CPF 91; DE IdNr 261; SE personnummer 149. **FR NIR, ES DNI, IT codice fiscale: 0 of 50.** Reasons: the patterns use `c`/`a` placeholders, and the payload encodes a birth date, sex or place |
| Take a stdnum example, change about half its digits, then search the check slot, then validate | **50/50 for all 20 types tried**: DE idnr, FR nir, ES dni, IT codicefiscale, BR cpf, SE personnummer, GB nino, US ein, DE vat, FR tva, GB vat, IN gstin, MX curp, CN ric, ZA idnr, PL pesel, DK cpr, NO fodselsnummer, AU tfn, KR rrn. Average 1–38 outer attempts |

Caveat: example-mutation values stay close to the examples (same letters in IT codice fiscale, same prefix in GB VAT `GD…`, which is a government-department short form). For realistic IDs with dates of birth, a type needs its own member-based generator (build birth date + sex + place, then compute the check).

**Example sources.** `libphonenumber-js` `getExampleNumber` plus random last 4 digits passed `isValidPhoneNumber` on the first try for 200 of 200 (10 countries, tested). stdnum ships `examples` on every validator. Stripe publishes test cards. These are good seeds.

**Is "derive generate from recognise + checksum + validate" a sound default?** Yes, as the **fallback** layer, with two conditions:
1. Patterns must be real JS regex fed to `randexp`, not Faker's `fromRegExp`.
2. Types whose payload carries meaning (dates, places, brand prefixes, country codes) need a member-based generator first. The pattern alone does not know that `FR` IBANs need a valid RIB key, or that a NIR holds a birth month.

The validator is the single gate. Every value, from any source (Faker, randexp, examples), passes the type's own validator before use. This also catches Faker's invalid outputs (Bitcoin, some IBANs, 13-digit Visa).

## B3. Safe test values

Generated data can hit real people or systems. Each type could offer `safe` (reserved, never real) as well as `realistic`:
- Email: `example.com/.net/.org`, `.test`, `.invalid` (RFC 2606, Known: https://www.rfc-editor.org/rfc/rfc2606). Faker `exampleEmail()` does this.
- IPv4: `192.0.2.0/24`, `198.51.100.0/24`, `203.0.113.0/24` (RFC 5737, Known: https://www.rfc-editor.org/rfc/rfc5737). Faker `ipv4({cidrBlock:'192.0.2.0/24'})` works (tested). IPv6: `2001:db8::/32` (RFC 3849).
- MAC: documentation range `00-00-5E-00-53-xx` (RFC 7042, Known).
- Phone: US `555-0100` to `555-0199` are fictional (Known: https://en.wikipedia.org/wiki/555_(telephone_number)). UK Ofcom has drama ranges (not checked this session).
- Cards: provider test numbers only (https://docs.stripe.com/testing; Stripe also says never test with real card details).
- Bitcoin: testnet addresses.
- SSN: area numbers 000, 666 and 900–999 are never issued (Known), but stdnum rejects them, so "safe" and "valid" conflict here. Decide per type.

## What I could not verify

- Standard facts marked **Known** were not re-fetched this session.
- Search results in this session returned links without page text, so some citations point to the standard reference page rather than a quoted line.
- I did not check `ts-tracking-number` accuracy beyond 5 samples, or why the USPS sample failed.
- I did not test EIP-55 checksumming, `ipaddr.js`, `cidr-tools`, `semver`, `mime-types`, `jose` or `bcp-47` (picked from registry data and known use).
- No npm library was found for NSN, CAGE, SEDOL, MIC, military ranks or HS codes beyond tiny or partial packages; I may have missed some.
- `uk-modulus-check` was tested with one known pair only.

---

# Recommendation

## Ship-first value types (40)

Libraries for these were already picked in survey 1: date, date-time, money, currency code, country, subdivision, phone, email, URL, postal address, postal code, person name, colour. The rest are new here.

| Group | Types |
|---|---|
| Core text and numbers | number (locale formats), percentage, boolean, duration |
| Time and place | date, date-time, time zone, country, subdivision, postal address, postal code, locale, language |
| People | person name, phone, government ID (country + kind via stdnum, includes tax/VAT) |
| Money | money amount, currency code, IBAN, BIC, ABA routing number, UK sort code, card number, card expiry, card security code, account type (list) |
| Web | URL (incl. ftp/mailto variants), domain/hostname, email, IP address (v4/v6), CIDR, MAC address, UUID, ULID |
| Products and files | ISBN, GTIN (EAN/UPC), VIN, MIME type, file path, semantic version, colour |

That is 41 including colour. Drop percentage into number if a smaller list is wanted.

**Ship later:** ISIN, CUSIP, SEDOL, LEI, exchange MIC (list), Bitcoin and Ethereum addresses, JWT, ISSN, NSN, CAGE, tracking number, HS code (shape), passport (kind of government ID), military rank (list, NATO codes), vehicle make (list), UK sort-code modulus check, geo coordinates, IMEI, shipping container, HTTP status (list), IATA codes.

**Leave to projects:** US bank account numbers, stock tickers, bank names, other crypto chains, API keys, usernames (generator only), ASIN, part numbers, DUNS, driver's licences, vehicle models, licence plates.

## Generation strategy

1. **One seeded random source** for everything (Faker's, also fed into `randexp` via `randInt`), so a run can be repeated.
2. **Per-type generator from members first.** Generate members (country, bank code, birth date, brand), compose the pure form, compute the check digit with a small known algorithm. No retry needed. Use the type's formatter to produce any variant.
3. **Fallback: derive from recognise.** Take the type's own recognise regex, generate with `randexp`, fill the check slot by search, validate, retry (cap about 100). For stdnum types, start from mutated `examples`. Tested to work for 20 of 20 stdnum types.
4. **Faker for realistic content only**: names, companies, streets, cities, products, lorem, user agents, passwords. Also fine where tested valid: BIC, ABA, ISBN, UPC, VIN, UUID/ULID, emails/URLs/IPs/MACs. **Do not trust** Faker for Bitcoin/Litecoin (0% valid), non-DE IBANs (76%), Visa length, Amex CVV, phones.
5. **Validator is the gate.** Every generated value goes through the type's own validate step, whatever produced it.
6. **Lists generate by picking** (`helpers.arrayElement` / `weightedArrayElement`).
7. **Offer `safe` and `realistic` modes**, `safe` by default for email, IP, phone, card and crypto (B3).
8. **Uniqueness is PlayBlocks' job** (Faker v10 has no `unique`): keep a per-run Set and retry.

Libraries to add for generation beyond survey 1: `randexp` (MIT). Optional: `fast-lei` (MIT, tiny), `bitcoin-address-validation` (MIT) when crypto ships.
