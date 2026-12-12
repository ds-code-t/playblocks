# Investigation 8: A small core for value types

Status: findings written 2026-12-11 17:10 (chat `investigations-1211`); waiting for Dan. How to run it: [README.md](README.md). Do not build, hold or lock anything from here; findings go to Dan.

## Read first

AGENTS.md, then design.md held entries of 2026-12-11 15:44 and batch 37; items 2, 4 and 5.

## The question

(Dan, voice, 2026-12-11 15:44: "hold it and put it in an investigation"). The proposal to test: The only stored member is `original` (what came in). `text` is the simplest conversion of it. `value` and `content` are ordinary value types that default to text. Every other type, member and conversion is up to definition, at PlayBlocks' default level or the project's. Real members are only a type's own parts (zip, area code, label). Where a member and a type share a name (`text`, `content`), the member **is** the conversion: one definition, two ways to reach it, so `x text` means the same read either way and no dot or naming convention is needed. Chained type words (batch 36) stay: each is worked out lazily from the original, so chaining stores nothing. Optional: a small tag with the original type's name, so a value knows what it was. To check: that `value` and `content` work as value types on their own (if not, they stay members); that no type needs a member and a conversion of the same name to differ (if one does, the rule says the member is the conversion, so the override covers both); what this removes from the members held earlier (batch 37); how it fits items 4 and 5. Also part of the elegance review (item 1 and the rule at the top): judge it on whether the whole stays small and cohesive (Dan, 15:44: "and elegance").

## Output

Yes or no on the core, with what it removes or changes in the held members, and any type that breaks it. Write it under "Findings" below, with the date and the chat name.

## Findings

Written 2026-12-11 17:10 (chat `investigations-1211`). Investigation only: nothing here is held or locked, and nothing was built or changed. A small model of the proposal (about 75 lines, outside the repository) was run on the awkward cases.

### Short answer

**Yes to the core, with three corrections.**

The core that holds:
- Only what came in is stored. Every other reading is worked out from it when asked.
- A member that shares a name with a type is that conversion: one definition, reached either way.
- Chained type words store nothing.

The corrections:
1. **`value` and `content` are not value types.** They stay what batch 37 calls them, members, and `value` keeps batch 37's default (the original), not "the text" as the 15:44 wording has it. Composites break "defaults to text" (section 2).
2. **The type is part of the value, not an optional tag** (item 4 found the same).
3. **A masked value is the one case where "the original is exactly what came in" must not hold** (section 4).

### 1. The core, as it comes out

| Word | The question it answers | Who has it | Default |
| --- | --- | --- | --- |
| `original` | what came in | every value (stored, with its type) | none; nothing overrides it |
| `value` | what it is: the type's pure form, the thing that is compared and what a bare `{{x}}` gives | every type | the original |
| `text` | how it is written | every type | the plainest writing of the value |
| `content` | what it holds or shows | every type | the text |
| `label` | what it is called | every element type (item 2) | its name sources, ending in the text |
| a type's own parts (`zip`, `area-code`, `amount`) | a piece of the data | the types that define them | none |

Three words answer three different questions about any value (what came in, what it is, how it is written), and each further word is a definition. Against batch 37 this is smaller by `name` and `attribute` (item 2) and by everything that was to be stored per member; nothing is added.

### 2. Do `value` and `content` work as value types on their own? No

A value type is "the nature of the data itself" (batch 33): it can recognise its own written form, it has a tolerance and perhaps an order, a way to be entered, a generator. `value` and `content` have none of these, because what they give back has no nature of its own:
- the `value` of a Price is money, of a Checkbox on or off, of a Date textbox a date, of a Textbox text;
- there is no text that "is a value" and no text that is not.

So they are readings that the thing on the left defines (the owner rule), which is what a member is. The sandbox already lists them that way: its one catalogue marks `original`, `content` and `value` as members and only `text` as both a type and a member.

**`text` is the one true double,** and it is consistent: the member gives the written form, and the written form is a value of type `text`.

**Why `value` cannot default to the text.** Model run, an address held as its parts:
- `value` as the pure form (batch 37) gives the parts: street, city, region, zip.
- `value` as the text (the 15:44 wording) gives one line, `12 Elm St, Phoenix, US-AZ 85044`, and a part can no longer be read from it.

The same goes for a `person`, a Data Row (a map) and a list. For plain text the two defaults give the same thing, which is why the difference did not show when it was held. For a number they already differ: `"1,000" number` has the original `1,000`, the value 1000 and the text `1000`.

**`content` stays on every type.** For plain data it equals the text, so it costs one default line. It earns its place on things that hold something else: an element (what it shows), a file path (what the file holds), a URL (the page).

### 3. Does any type need a member and a conversion of the same name to differ? No, and three cases show why the member must win

Model run, each asked two ways: through the type's own member, and through the default route of batch 36 (the text, read by the target type):

| Asked | By the member | By the text route alone |
| --- | --- | --- |
| a date-time written `2026-12-10T23:30:00-07:00`, then `date` | 2026-12-10 (the day where it was written) | 2026-12-11 (the text is the moment in UTC) |
| `Jo@Shop.Example` as an email, then `domain` | `shop.example` | fails: the whole address is not a domain |
| `USD 5.00` as money, then `number` | 5, through its `amount` part | fails: `USD 5.00` is not a number |

In none of them is the second answer wanted. So the 15:44 rule is right, and it is the lookup of item 4 (section 3.1): the value's own member first, then a direct conversion, then the text route.

**One rule to add, so the two can never mean different kinds of thing: a member named after a value type must give a value of that type.** A date-time's `date` gives a date; an email's `domain` gives a domain; a phone's `country` gives a country. The editor can check this when the type is defined. A member with a free name (`amount`, `zip`) gives whatever its definition says. `value` and `content` are not type names, so the rule does not touch them.

### 4. Types that stress the core

| Type | What happens | Verdict |
| --- | --- | --- |
| a date in a country's form (`us-date`, `eu-date`) | Model run: the text `01/02/2026` read on as an ISO date gives 2026-01-02 under one and 2026-02-01 under the other | holds, **if the type travels with the value** (correction 2) |
| `on-off` and `boolean`, `hex` and `named` | the same value is written differently by each (`on` or `true`; `#000080` or `navy`) | holds, for the same reason |
| a composite (`address`, `person`), a Data Row, a list | the value is its parts or items | holds with `value` as the pure form (correction 1) |
| an element | nothing is stored but the reference to it; every reading is taken fresh from the page | holds: the element itself is "what came in" |
| a saved `query` | the original is the description; its value is whatever it finds now | holds: this is lazy reading already |
| **`mask`** | Model run: by the core as stated, `{{password}} original` gives back the secret | **breaks** "nothing overrides the original" |

**Mask.** The original exists so an error can show exactly what was there (batch 34). For a secret that is the one thing an error must not show. The application already stores a mask as a key and keeps the text apart, so the rule only has to say it: **what is stored for a masked value is its mask; the text comes back only through `unmask`,** which leaves a note in the log (batch 16).

### 5. What this removes or changes in what was held

| Held | Change |
| --- | --- |
| Batch 34: `text`, `content` and `value` "are ordinary value types, each defined once in the lexicon", with a member slot on every type | Wording: `text` is a value type and a member; `content` and `value` are members only. Behaviour as batch 37. |
| Batch 37: "the four members have defaults on every type"; `value` falls back to the original | Kept as it is. |
| 15:44: `value` and `content` "default to text" | `content` yes. `value` no: the original (its pure form). |
| Batch 37: a conversion "sees the whole incoming value (its original, text, content and value)" | It sees the value (what came in and its type) and asks for whichever reading it wants. Nothing is prepared ahead. |
| Batch 36: "one fixed stored form per type" | The pure form is worked out, not stored (item 4, section 2). |
| 15:44: the type tag is optional | Required. |
| Batch 34: "nothing overrides" the original | One stated case: a masked value. |
| Members `name` and `attribute` | Item 2: `name` dropped; `attribute` is a name read through `of`, not a member. |

### 6. How it fits items 4 and 5

- **Item 4:** the same model. Its ten statements assume this core; its lookup (3.1) is this item's rule for shared names; its finding that plain values need no cache follows from "only the original is stored".
- **Item 5:** the parts named after types there (`country` on a phone, `currency` on money, `domain` on an email, `date` on a date-time) all follow the rule in section 3. No row needs a member and a conversion to differ.
- **Is the whole small and cohesive?** Yes. One thing stored; three questions every value answers; one lookup for every word after a value; everything else a definition a project can override.

### 7. For Dan to decide

1. **Yes to the core with the three corrections.** Recommended.
2. **`value` falls back to the original** (batch 37), not to the text. Recommended; composites need it.
3. **"A member named after a value type gives a value of that type"** as a rule the editor checks. Recommended.
4. **A masked value's original is its mask.** Recommended.
