# Value types and states

Generated from the registry of definitions (`npm run backbone`); do not edit by hand. Every value type and every state PlayBlocks ships. A project adds a value type in `valuetypes.selectors.yaml`, its words in `grammar.json`. `npx playblocks grammar.words --kind <kind>` lists the same entries with those of the project and its profiles.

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

## Value types (61)

A value type: a kind of value, written as a literal, read and compared.

| Name | What it is | Example | Defined in |
| --- | --- | --- | --- |
| `address` | A US street address whose ZIP code exists (the US Census list), belongs to the state it names, and fits the city it names (GeoNames: the code's place or another in its mail area) | `200 W Washington St, Phoenix, AZ 85003` | src/lexicon/valuetypes.ts |
| `amount-code` | Money written as the amount, then its currency code (12.50 EUR). | `40 EUR` | src/lexicon/valuetypes.ts |
| `attribute` | A value from its markup, by name; outside human mode. | `log the "Logo" Image "src" attribute` | src/backbone/definitions.ts |
| `boolean` | A value that is true or false. | `ensure "{{done}}" boolean is true` | src/backbone/definitions.ts |
| `code-amount` | Money written as its currency code, then the amount (EUR 12.50). | `EUR 40` | src/lexicon/valuetypes.ts |
| `color` | A colour: red, green and blue with transparency, written as hex, rgb(), hsl() or a CSS colour name, and compared by how different it looks (a difference a person can just notice counts as the same). | `#d32f2f` | src/lexicon/valuetypes.ts |
| `color-name` | A colour written as a CSS colour name; converting to it gives the name that looks closest. | `red` | src/lexicon/valuetypes.ts |
| `content` | Everything inside it as text, hidden parts included. | `log the "Terms" Section content` | src/backbone/definitions.ts |
| `cookie` | A cookie of the Browser, by name. | `clear the Browser "token" cookie` | src/backbone/definitions.ts |
| `count` | How many there are: a whole number from 0. | `0` | src/lexicon/valuetypes.ts |
| `data` | The root of the value types: a value exactly as it is written or stored, and what a query reads from stored data. Every other value type is a kind of it, so a place that takes data takes any value. Its own tags are what a written value carries when no type is named (it has a length); a type under it reads the writing as something else and takes only its own tags. | `save the "users" data as "users"` | src/backbone/definitions.ts |
| `date` | A real calendar date: ISO ("2026-12-12"), or day and month either way round | `2026-12-12` | src/lexicon/valuetypes.ts |
| `dollar-sign` | Money written with $, which stands for itself unless the locale says which currency it is (the us locale: $ is USD), or a project or profile does (its own dollar-sign with a currency). | `$12.50` | src/lexicon/valuetypes.ts |
| `duration` | An amount of time, in any of its units. | `ensure the Step duration is less than 30 seconds` | src/backbone/definitions.ts |
| `element` | The element itself, not its text. | `save the "Total" Cell element as "cell"` | src/backbone/definitions.ts |
| `email` | An email address. | `ada@example.com` | src/lexicon/valuetypes.ts |
| `error` | The error it shows. | `ensure the "Email" Textbox error contains "required"` | src/backbone/definitions.ts |
| `euro-sign` | Money written with €, which stands for EUR unless a project or profile says otherwise (its own euro-sign with another currency). | `€12.50` | src/lexicon/valuetypes.ts |
| `float` | A number with a decimal point. | `0.5` | src/lexicon/valuetypes.ts |
| `hex` | A colour written as hex (#rrggbb, with two more digits when it is see-through). | `#ff0000` | src/lexicon/valuetypes.ts |
| `hsl` | A colour written as hsl() (hue, saturation, lightness), or hsla() when it is see-through. | `hsl(0, 100%, 50%)` | src/lexicon/valuetypes.ts |
| `identifier` | The name a page gives it in its markup (an id or a name). | `log the "Email" Textbox identifier` | src/backbone/definitions.ts |
| `info` | The hint it shows. | `ensure the "Password" Textbox info contains "8 characters"` | src/backbone/definitions.ts |
| `integer` | A whole number. | `7` | src/lexicon/valuetypes.ts |
| `key` | The key a value was saved under. | `log the "order" key` | src/backbone/definitions.ts |
| `label` | The words that name it. | `ensure the "Email" Textbox label is "Email address"` | src/backbone/definitions.ts |
| `length` | A length on the screen, in CSS units: pixels, points, millimetres, centimetres or inches (96 pixels to the inch). | `16px` | src/lexicon/valuetypes.ts |
| `likeness` | How alike, in percent. | `ensure the "Checkout" Clip likeness is at least 95` | src/backbone/definitions.ts |
| `local-storage` | A value the page keeps in its local storage, by name. | `log the Browser "cart" local-storage` | src/backbone/definitions.ts |
| `loose-address` | Anything that looks like a US street address with a five-digit code; nothing is checked | `12 Nowhere Rd, Springfield 99999` | src/lexicon/valuetypes.ts |
| `lowercase` | Its text in lowercase. | `ensure the "Code" Text lowercase is "a-1"` | src/backbone/definitions.ts |
| `mask` | A value masked: it never shows in logs, records or pictures. | `save "{{token}}" mask as "token"` | src/backbone/definitions.ts |
| `minute-time` | A time of day to the minute: seconds are not counted when it is compared. | `10:05` | src/lexicon/valuetypes.ts |
| `money` | An amount of money with its currency sign or code ($12.50, 12.50 EUR); a bare number is in the main unit. Two currencies are never compared. | `$12.50` | src/lexicon/valuetypes.ts |
| `number` | A number: digits, with a sign, a decimal mark and thousands groups as written (1,234.50 or 1.234,50); 1,234 alone reads only where the locale gives the decimal mark | `42` | src/lexicon/valuetypes.ts |
| `option` | The options a Dropdown offers. | `ensure the "Colour" Dropdown options contain "Blue"` | src/backbone/definitions.ts |
| `path` | A file or folder path: relative with "/" (uploads/report.pdf, the same on every OS, from the project folder), or absolute on one OS (C:\Users\dan\report.pdf on Windows, /home/dan/report.pdf on Linux and Mac). Steps check it for the machine they run on. | `uploads/report.pdf` | src/lexicon/valuetypes.ts |
| `percentage` | A share in percent: 50% and 50 percent are the same, and a bare number is percent. | `50%` | src/lexicon/valuetypes.ts |
| `phone` | A US phone number (ten digits; area code and exchange do not start with 0 or 1) | `(602) 555-0143` | src/lexicon/valuetypes.ts |
| `pound-sign` | Money written with £, which stands for GBP unless a project or profile says otherwise (its own pound-sign with another currency). | `£12.50` | src/lexicon/valuetypes.ts |
| `query` | The description that found it, as words. | `log the "Save" Button query` | src/backbone/definitions.ts |
| `raw` | A value exactly as it came, nothing cleaned up. | `log the "Notes" Textarea raw` | src/backbone/definitions.ts |
| `regex` | A pattern written between slashes. | `ensure the "Order" Text equals /R-\d+/` | src/backbone/definitions.ts |
| `resolve` | Takes a tagged value back to its plain form. | `log "{{price}}" resolve` | src/backbone/definitions.ts |
| `rgb` | A colour written as rgb(), or rgba() when it is see-through: the form a browser reports. | `rgb(255, 0, 0)` | src/lexicon/valuetypes.ts |
| `round` | How many times a loop has gone round. | `log the Step round` | src/backbone/definitions.ts |
| `session-storage` | A value the page keeps in its session storage, by name. | `log the Browser "step" session-storage` | src/backbone/definitions.ts |
| `setting` | A setting of the Browser, by name. | `set the Browser "Screen size" setting to "390, 844"` | src/backbone/definitions.ts |
| `size` | An amount of data: bytes, kilobytes (1000 bytes), megabytes and up, or KiB and MiB (1024). | `2 MB` | src/lexicon/valuetypes.ts |
| `status` | An HTTP status. | `answer "/api/orders" with a "500" status` | src/backbone/definitions.ts |
| `text` | The text a person sees in it. | `save the "Total" Cell text as "total"` | src/backbone/definitions.ts |
| `time` | A time of day: hours and minutes, with seconds and AM or PM as written. | `9:30` | src/lexicon/valuetypes.ts |
| `title` | The page title. | `ensure the title is "Checkout"` | src/backbone/definitions.ts |
| `unmask` | Shows a masked value as it is, where it is used. | `enter "{{token}}" unmask into the "Token" Textbox` | src/backbone/definitions.ts |
| `uppercase` | Its text in uppercase. | `ensure the "Code" Text uppercase is "A-1"` | src/backbone/definitions.ts |
| `url` | A web address. | `https://example.com/help` | src/lexicon/valuetypes.ts |
| `uuid` | A UUID: 32 hex digits in five groups. | `123e4567-e89b-12d3-a456-426614174000` | src/lexicon/valuetypes.ts |
| `value` | The value it holds now, as a person sees it. | `ensure the "Name" Textbox value is "Ada"` | src/backbone/definitions.ts |
| `warning` | The warning it shows. | `ensure the "Password" Textbox warning contains "weak"` | src/backbone/definitions.ts |
| `yen-sign` | Money written with ¥, which stands for itself unless the locale says which currency it is (the us locale: $ is USD), or a project or profile does (its own yen-sign with a currency). | `¥12.50` | src/lexicon/valuetypes.ts |
| `zip-code` | A US ZIP code that exists (the US Census ZIP Code Tabulation Areas) | `85004` | src/lexicon/valuetypes.ts |
