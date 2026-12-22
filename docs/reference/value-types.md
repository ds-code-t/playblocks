# Value types and states

Generated from the registry of definitions (`npm run backbone`); do not edit by hand. Every value type and every state PlayBlocks ships. A project adds a value type in `valuetypes.selectors.yaml`, and a state as a definition of a profile (`define('state', 'archived', { … })`). `npx playblocks grammar.words --kind <kind>` lists the same entries with those of the project and its profiles.

## States (41)

A state: something that is or is not true of a thing or a value now.

| Name | What it is | Example |
| --- | --- | --- |
| `alike` | A Clip or a Frozen Page is alike when the page looks as it did when it was taken. | `ensure the "Checkout" Clip is alike` |
| `blank` | Has nothing but spaces, or nothing at all. | `ensure the "Notes" Textarea is blank` |
| `busy` | Marked as loading. | `ensure the "Orders" Table is busy` |
| `checked` | Ticked or on. | `ensure the "I agree" Checkbox is checked` |
| `collapsed` | Closed, hiding what it holds. | `ensure the "Details" Expander is collapsed` |
| `current` | The current one of its set: the page, the step, the tab. | `ensure the "Billing" Tab is current` |
| `disabled` | Greyed out: a person cannot use it. | `ensure the "Pay" Button is disabled` |
| `displayed` | It is drawn on the page, in view or not. | `ensure the "Footer" Text is displayed` |
| `editable` | Its value can be changed now. | `ensure the "Name" Textbox is editable` |
| `empty` | Has no value; for a value, an empty text. | `ensure the "Search" Textbox is empty` |
| `enabled` | A person can use it. | `ensure the "Pay" Button is enabled` |
| `expanded` | Open, showing what it holds. | `ensure the "Details" Expander is expanded` |
| `failed` | A step or a test that ended failed. | `ensure the "Login" Step is failed` |
| `false` | A value that is false. | `ensure "{{done}}" is false` |
| `falsy` | A value that counts as false: empty, zero or false. | `ensure "{{error}}" is falsy` |
| `filled` | Has a value. | `ensure the "Name" Textbox is filled` |
| `finished` | A step or a flow that has ended. | `ensure the "Watch prices" Step is finished` |
| `focused` | Has the keyboard focus. | `ensure the "Email" Textbox is focused` |
| `hidden` | It is not drawn on the page. | `ensure the "Details" Section is hidden` |
| `inert` | Shown but out of reach, as behind an open dialog. | `ensure the "Main" Region is inert` |
| `interactive` | Something a person acts on (a control, a link, or what sits inside one) that can be acted on now: not inert, not disabled. A plain label or text is not interactive. | `ensure the "Pay" Button is interactive` |
| `invalid` | Marked wrong, as a field with an error is. | `ensure the "Email" Textbox is invalid` |
| `invisible` | A person could not see it now. | `ensure the Loading is invisible` |
| `maximized` | A window as big as the screen. | `ensure the "Notepad" Window is maximized` |
| `minimized` | A window hidden to the taskbar. | `ensure the "Notepad" Window is minimized` |
| `optional` | May be left empty. | `ensure the "Phone" Textbox is optional` |
| `passed` | A step or a test that ended passed. | `ensure the "Login" Step is passed` |
| `present` | It is in the page, drawn or not. | `ensure the "Token" Textbox is present` |
| `pressed` | A toggle button pushed in. | `ensure the "Bold" Button is pressed` |
| `read-only` | Shows a value that cannot be changed. | `ensure the "Order" Textbox is read-only` |
| `required` | Must be filled in before the form is sent. | `ensure the "Email" Textbox is required` |
| `resolved` | A value with every template filled. | `ensure "Hi {{name}}" is resolved` |
| `running` | A step or a flow still running. | `ensure the "Watch prices" Step is running` |
| `selected` | Chosen. | `ensure the "Express" Option is selected` |
| `true` | A value that is true. | `ensure "{{done}}" is true` |
| `truthy` | A value that counts as true: not empty, not zero, not false. | `ensure "{{token}}" is truthy` |
| `unchecked` | Not ticked, off. | `ensure the "Newsletter" Checkbox is unchecked` |
| `unpressed` | A toggle button not pushed in. | `ensure the "Bold" Button is unpressed` |
| `unselected` | Not chosen. | `ensure the "Standard" Option is unselected` |
| `valid` | Not marked wrong. | `ensure the "Email" Textbox is valid` |
| `visible` | A person could see it now, in the viewport. | `ensure the "Save" Button is visible` |

## Value types (67)

A value type: a kind of value, written as a literal, read and compared.

| Name | What it is | Example | Defined in |
| --- | --- | --- | --- |
| `address` | A US street address whose ZIP code exists (the US Census list), belongs to the state it names, and fits the city it names (GeoNames: the code's place or another in its mail area) | `200 W Washington St, Phoenix, AZ 85003` | src/lexicon/types/index.ts |
| `amount-code` | Money written as the amount, then its currency code (12.50 EUR). | `40 EUR` | src/lexicon/types/index.ts |
| `attribute` | A value from its markup, by name; outside human mode. | `log the "Logo" Image "src" attribute` | src/backbone/definitions.ts |
| `boolean` | True or false; written true, yes or on, or false, no or off, in any case. | `ensure "{{done}}" boolean is "yes"` | src/lexicon/types/index.ts |
| `calendar-span` | Calendar time: months and years. How long one is depends on the date it is added to, so it is no duration: one month after January 31 is the end of February. | `1 month` | src/lexicon/types/index.ts |
| `code-amount` | Money written as its currency code, then the amount (EUR 12.50). | `EUR 40` | src/lexicon/types/index.ts |
| `color` | A colour: red, green and blue with transparency, written as hex, rgb(), hsl() or a CSS colour name, and compared by how different it looks (a difference a person can just notice counts as the same). | `#d32f2f` | src/lexicon/types/index.ts |
| `color-name` | A colour written as a CSS colour name; converting to it gives the name that looks closest. | `red` | src/lexicon/types/index.ts |
| `content` | Everything inside it as text, hidden parts included. | `log the "Terms" Section content` | src/backbone/definitions.ts |
| `cookie` | A cookie of the Browser, by name. | `clear the Browser "token" cookie` | src/backbone/definitions.ts |
| `count` | How many there are: a whole number from 0. A list read as a count is how many it holds. | `0` | src/lexicon/types/index.ts |
| `data` | The root of the value types: a value exactly as it is written or stored, and what a query reads from stored data. Every other value type is a kind of it, so a place that takes data takes any value. Its own tags are what a written value carries when no type is named (it has a length); a type under it reads the writing as something else and takes only its own tags. | `save the "users" data as "users"` | src/lexicon/types/index.ts |
| `date` | A real calendar date, with a time of day when one is written: ISO ("2026-12-12", "2026-12-12T09:30Z"), or day and month either way round, where only one way is a date or the locale says which. | `ensure "{{shipped}}" date is before "{{due}}" date` | src/lexicon/types/index.ts |
| `dollar-sign` | Money written with $, which stands for itself unless the locale says which currency it is (the us locale: $ is USD), or a project or profile does (its own dollar-sign with a currency). | `$12.5` | src/lexicon/types/index.ts |
| `duration` | An amount of time, in one of its units or several (90 minutes, 2 hours 30 minutes); a bare number is milliseconds. | `ensure the "Wait" Text duration is less than 30 seconds` | src/lexicon/types/index.ts |
| `email` | An email address; two are the same when only the case of the domain differs. | `ada@example.com` | src/lexicon/types/index.ts |
| `epoch-milliseconds` | A date written as the milliseconds since the start of 1970 (UTC), as programs count time. | `1700000000000` | src/lexicon/types/index.ts |
| `epoch-seconds` | A date written as the seconds since the start of 1970 (UTC), as programs count time. | `1700000000` | src/lexicon/types/index.ts |
| `error` | The error it shows. | `ensure the "Email" Textbox error contains "required"` | src/backbone/definitions.ts |
| `euro-sign` | Money written with €, which stands for EUR unless a project or profile says otherwise (its own euro-sign with another currency). | `€12.5` | src/lexicon/types/index.ts |
| `hex` | A colour written as hex (#rrggbb, with two more digits when it is see-through). | `#ff0000` | src/lexicon/types/index.ts |
| `hsl` | A colour written as hsl() (hue, saturation, lightness), or hsla() when it is see-through. | `hsl(0, 100%, 50%)` | src/lexicon/types/index.ts |
| `identifier` | The name a page gives it in its markup (an id or a name). | `log the "Email" Textbox identifier` | src/backbone/definitions.ts |
| `info` | The hint it shows. | `ensure the "Password" Textbox info contains "8 characters"` | src/backbone/definitions.ts |
| `integer` | A whole number. | `7` | src/lexicon/types/index.ts |
| `iso-date` | A date written the ISO way: year, month and day, and the time after a T ("2026-12-12"). | `2026-12-12` | src/lexicon/types/index.ts |
| `json` | Keys, values and lists written as JSON: read as json, the value is what the text holds, not the text. | `save "{{reply}}" json as "order"` | src/lexicon/types/index.ts |
| `key` | The key a value is saved under: a plain name, with no dot, bracket or brace. | `log the "order" key` | src/lexicon/types/index.ts |
| `label` | The words that name it. | `ensure the "Email" Textbox label is "Email address"` | src/backbone/definitions.ts |
| `length` | A length on the screen, in CSS units: pixels, points, millimetres, centimetres or inches (96 pixels to the inch). | `16px` | src/lexicon/types/index.ts |
| `likeness` | How alike, in percent. | `ensure the "Checkout" Clip likeness is at least 95` | src/backbone/definitions.ts |
| `local-storage` | A value the page keeps in its local storage, by name. | `log the Browser "cart" local-storage` | src/backbone/definitions.ts |
| `loose-address` | Anything that looks like a US street address with a five-digit code; nothing is checked | `12 Nowhere Rd, Springfield 99999` | src/lexicon/types/index.ts |
| `lowercase` | Text in lowercase: any text read as it is written in small letters. | `ensure the "Code" Text lowercase is "a-1"` | src/lexicon/types/index.ts |
| `mask` | A value masked: it never shows in logs, records or pictures. | `save "{{token}}" mask as "token"` | src/lexicon/types/index.ts |
| `minute-time` | A time of day to the minute: seconds are not counted when it is compared. | `10:05` | src/lexicon/types/index.ts |
| `money` | An amount of money with its currency sign or code, in front or behind ($12.50, 12,50 €, 12.50 EUR); a bare number is in the main unit. Two currencies are never compared. | `$12.50` | src/lexicon/types/index.ts |
| `number` | A number: digits, with a sign, a decimal mark and thousands groups as written (1,234.50 or 1.234,50); 1,234 alone reads only where the locale gives the decimal mark. The whole value is the number: "12 items" and "$40" are none. | `42` | src/lexicon/types/index.ts |
| `option` | The options a Dropdown offers. | `ensure the "Colour" Dropdown options contain "Blue"` | src/backbone/definitions.ts |
| `path` | A file or folder path: relative with "/" (uploads/report.pdf, the same on every OS, from the project folder), or absolute on one OS (C:\Users\dan\report.pdf on Windows, /home/dan/report.pdf on Linux and Mac). Steps check it for the machine they run on. | `uploads/report.pdf` | src/lexicon/types/index.ts |
| `percentage` | A share in percent: 50% and 50 percent are the same, and a bare number is percent. | `50%` | src/lexicon/types/index.ts |
| `phone` | A US phone number (ten digits; area code and exchange do not start with 0 or 1), compared by its digits. | `(602) 555-0143` | src/lexicon/types/index.ts |
| `pound-sign` | Money written with £, which stands for GBP unless a project or profile says otherwise (its own pound-sign with another currency). | `£12.5` | src/lexicon/types/index.ts |
| `query` | The description that found it, as words. | `log the "Save" Button query` | src/backbone/definitions.ts |
| `raw` | A value exactly as it came: nothing inside it is ever filled in. | `log the "Notes" Textarea raw` | src/lexicon/types/index.ts |
| `regex` | A pattern: a regular expression. | `ensure the "Order" Text equals /R-\d+/` | src/lexicon/types/index.ts |
| `resolve` | A raw value with what is inside it filled in. | `log "{{price}}" resolve` | src/lexicon/types/index.ts |
| `rgb` | A colour written as rgb(), or rgba() when it is see-through: the form a browser reports. | `rgb(255, 0, 0)` | src/lexicon/types/index.ts |
| `round` | How many times a loop has gone round. | `log the Step round` | src/backbone/definitions.ts |
| `session-storage` | A value the page keeps in its session storage, by name. | `log the Browser "step" session-storage` | src/backbone/definitions.ts |
| `setting` | A setting of the Browser, by name. | `set the Browser "Screen size" setting to "390, 844"` | src/backbone/definitions.ts |
| `size` | An amount of data: bytes, kilobytes (1000 bytes), megabytes and up, or KiB and MiB (1024). | `2 MB` | src/lexicon/types/index.ts |
| `status` | An HTTP status. | `answer "/api/orders" with a "500" status` | src/backbone/definitions.ts |
| `structure` | Keys, values and lists, as a data file or a service gives them. JSON, YAML and XML are three ways of writing one; a text is read as JSON unless it is said which. The order of the keys does not count when two are compared, the order of a list does. | `save "{{reply}}" structure as "order"` | src/lexicon/types/index.ts |
| `text` | Text, as it is written: any value read as its text. | `save the "Total" Cell text as "total"` | src/lexicon/types/index.ts |
| `time` | A time of day: hours and minutes, with seconds and AM or PM as written. | `9:30` | src/lexicon/types/index.ts |
| `title` | The page title. | `ensure the title is "Checkout"` | src/backbone/definitions.ts |
| `unmask` | A masked value as it is, where it is used. | `enter "{{token}}" unmask into the "Token" Textbox` | src/lexicon/types/index.ts |
| `uppercase` | Text in uppercase: any text read as it is written in capitals. | `ensure the "Code" Text uppercase is "A-1"` | src/lexicon/types/index.ts |
| `url` | A web address. | `https://example.com/help` | src/lexicon/types/index.ts |
| `uuid` | A UUID: 32 hex digits in five groups; their case does not count. | `123e4567-e89b-12d3-a456-426614174000` | src/lexicon/types/index.ts |
| `value` | The value it holds now, as a person sees it. | `ensure the "Name" Textbox value is "Ada"` | src/backbone/definitions.ts |
| `warning` | The warning it shows. | `ensure the "Password" Textbox warning contains "weak"` | src/backbone/definitions.ts |
| `xml` | Keys, values and lists written as XML: read as xml, the value is what the text holds, not the text. | `save "{{reply}}" xml as "order"` | src/lexicon/types/index.ts |
| `yaml` | Keys, values and lists written as YAML: read as yaml, the value is what the text holds, not the text. | `save "{{reply}}" yaml as "order"` | src/lexicon/types/index.ts |
| `yen-sign` | Money written with ¥, which stands for itself unless the locale says which currency it is (the us locale: $ is USD), or a project or profile does (its own yen-sign with a currency). | `¥12.5` | src/lexicon/types/index.ts |
| `zip-code` | A US ZIP code that exists (the US Census ZIP Code Tabulation Areas) | `85004` | src/lexicon/types/index.ts |
