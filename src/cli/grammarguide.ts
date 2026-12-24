// The guide's grammar chapter, guide/writing.md, and a page for each kind of word, guide/grammar/<kind>.md,
// written from the grammar's words: a short index of the kinds, then a kind's page with its words by
// group, then one word with `grammar.lookup <word>`, so an agent never loads the whole grammar at once.
// Only the frame below is written by hand: how a sentence is put together (what no one word says) and
// the commands that check a line. `npm run backbone` writes the pages (they ship in the package); a test
// fails when a page on disk is not what this writes.
import { engineFor, read } from '../backbone/index.ts';
import { type DefEntry, kinds as kindsOfRegistry } from '../registry/index.ts';
import { definitionsAnywhere } from '../steps/index.ts';

/** The chapter's file in the guide folder, and the folder of the kinds' pages beside it. */
export const GRAMMAR_PAGE = 'writing.md';
export const KINDS_FOLDER = 'grammar';

const TITLE = 'Writing tests';

const OPENING =
  "A test is an ordinary Playwright spec whose steps are sentences, each read by the grammar before it runs: a line the grammar does not read fails before anything runs, with the reader's reason. This chapter is the frame: how a sentence is put together. The words come after it, one page for each kind; what is around the steps (values, saving, flows, settings, data) is the chapter `library`.";

const EXAMPLE = `import { flow, log, pb, profile, repeat, test } from 'playblocks';

test('checkout', async ({ page }) => {
  await pb('navigate to the "Shop" Page');
  await pb('User "Alice" enters "{{$USER.email}}" into the "Email" Textbox, then click the "Sign in" Button');
  await pb('ensure the "Terms" Checkbox is checked, then ensure the "Pay" Button is enabled');
  await pb('save the "Order ID" Text to the test as "orderId"');
});`;

/** How a sentence is put together: the rules of the structure, which no one word says. */
const HOW = [
  'A step is phrases in a row. `, then` or `, and` joins steps (`click the "Save" Button, then wait for 1 second`), and a check after a comma says its own `ensure`. Lists join by `and` or `or` with no comma: `click the "Save" Button or the "OK" Button` (the first that works); parentheses group them (`none of ("Save" and "Delete")`).',
  'A thing is `the "<name>" <Type>`: the name is in double quotes and keeps its case, as it reads on the page (a style that draws `pay now` in capitals makes it `the "PAY NOW" Button`; what a style writes beside or in place of a text, a count or a unit, is a Text\'s too: `the "3 new" Text`; a claim hears it of anything but a field, so a Cell of 42 with a drawn `kg` is "42" and is "42 kg", and its value is 42; a Text is the innermost that says what the line says, so `the Text containing "Total"` is all of `Total 40` where the 40 is bold, and `no Text contains "Total 40"` fails there; words that something has to be opened for, in a tab or a menu that is shut, are said by no Text yet, and those that nobody sees, cut away by a style or there for a screen reader alone, by nothing), and a type name starts with a capital (`Label` the element, `label` a member). An unknown type name (`the Order Card`) goes to `Custom *` (the `<order-card>` tag), noted in the run log. Positions and picks: `Row #2` picks first and `the 2nd Row containing "A"` filters first; `the 1st to 3rd Rows`, `the 2nd from last Row`, `every 2nd Cell`. A place in front of a phrase holds for the phrase: `in the "Orders" Table, click the 2nd "View" Button`; the words right in a place are a Text in it too (`in the Alert, ensure no Text contains "declined"`). It holds for the rest of its line too, as the very element found: `in the 1st Row containing "Open", click the "Close" Button, then click the "Note" Button` stays in that row when the first press closes it, and fails, saying that the row was removed, when the press takes it away. On a page that draws its list anew and gives its rows no id, say what a person tells the thing by (`in the Card containing "Pears", …`), not its place alone (`in the 1st Card, …`): its own words are how the next one that comes there is told from it. Stored data is a thing too: `the Data Row containing "Ada" in {{users}}`, `the "price" Data Cell of the Data Row #2 in {{orders}}`, `for every Data Row in {{orders}}:`. `the Page` is all that is on it, what the frames in it show too, from wherever the line looks (`ensure no "Error" Match in the Page`, `ensure no email in the Page`), and `the Dialog` the one the page shows, or, where it shows none, the browser\'s own last one, by what it said (`ensure the Dialog is "Saved!"`). Where a page marks no rows, a Row is the line that says its words, and stands only in front of what is in it: `the "Delete" Button in the Row containing "Ada"`. `under the hood, …` finds by what the page is made of.',
  'The `-ing` form filters (`Row containing "A"`, `Cell equaling "x"`) and the plain verb claims (`Row #2 contains "A"`). `containing`, `starting with` and `ending with` look through all that a thing is called and says (`the Checkbox containing "Remember"` goes by its label), of a Textbox, a Dropdown or a Cell through what it holds alone; the claim asks what the thing holds, whatever it is (the label of a Checkbox stands beside it, so none contains it). `every`, `any` and `no` wrap a description or sit in a chain, and a state in front of a type filters it: `the Row with every checked Checkbox` is a Row with a checked Checkbox, and a Row whose Checkboxes are all checked is `the Row with no unchecked Checkbox` (`the Row with at least 1 Checkbox and with no unchecked Checkbox` when it must have one); counts take an order word (`Row with at least 2 checked Cells`); a value type right after a thing converts it (`the "Total" Cell money`). In a check with no claim written, the last filter is the claim (`ensure the Row containing "Done"`). A count outside an action says its word: `ensure exactly 3 Buttons are visible`. `it` points back to one thing; after `A and B` say `them`.',
  'An action takes one thing (`the "Follow" Button`), as many as it says (`click 2 "Follow" Buttons` waits until there are two) or each (`every`, `any`); a plural by itself (`click the "Follow" Buttons`) says neither, and is refused. After a phrase on several, `them` is every one of them (`click every "Follow" Button, then ensure they are disabled`): a check asks each, and fails where one has gone or is out of sight, and a phrase that acts leaves out those that have left the page. A loop and a context take them as a phrase does (`for all of them, …`, `in all of them, …`; `any of them`, those that are there by then). Each of several (`every`, a loop, `them`) is found again at its turn: one the page took away to draw it again is waited for, and once another did not come back it lets those after it go first and has its turn at the end; one that is gone for good is left out and the log says so, but a line that says how many (`click 3 "Follow" Buttons`) stops where fewer were done. `every`, a loop and a phrase on `them` stop at one that went out of sight, at one that something else covers for longer than a step waits (where the line works it), at one that nothing tells once the page drew them anew or called it something else (a list that marks the next one, `Next: Address`), and where all of them are gone before each had its turn: a line that clears its list with one press says `any`, which takes those that are there. In a list `it` is still what the phrase in front was on (`click the "Save" Button and them`). One at a place in every one of several is one in each: `ensure the 1st Cell in every Row is "A"` asks each Row, and fails where one says otherwise or has no Cell there; `in any Row` is content with one. What stands after `it`, after a group in parentheses or after `of` narrows it: `click them in the 2nd Row` takes those of them that are there, `(the 2nd Row) containing "A"` is the 2nd Row if it holds an A (`the 2nd Row containing "A"` is the 2nd of those that do), and `click 2 of the Rows containing "A"` takes the first two that do. Where none is so, the step fails and does nothing. A line that says something of a thing that nothing reads is refused as it is read.',
  'Members: a part that a thing or a value names is read with a possessive: `ensure the "Email" Textbox\'s label is "Email address"`, `ensure the Rows\' count is 3`, `ensure the "Color" Dropdown\'s options contain "Blue"`, `clear the Browser\'s "token" cookie`, `ensure "{{due}}" date\'s month is 12`; `its label` and `their labels` read one off what the lines before are about, a loop goes through them one by one (`for every Button\'s label as "b":`, `for the "Color" Dropdown\'s options as "o":`), and `whose` finds by one (`the Textbox whose label is "Name"`, `every Textbox whose error is not empty`). It is read off the nearest thing before it, so a thing described further goes in parentheses and is found first (`save (the Rows containing "A")\'s count as "n"`, `save (the Link containing "Docs")\'s "href" attribute as "to"`); with none, what follows is said of the part (`the Textbox\'s label containing "Na"`). `grammar.lookup <member>` says what one is; a value type right after a thing is a conversion and takes no possessive (`the "Total" Cell money`).',
  'Comparing: text is compared with its spaces evened out and its case kept; an adverb before the comparing word says otherwise (`loosely contains "x"`, `literally equals "a  b"`), and a filter takes it as `that loosely contains "x"`. Two texts compare as texts (`"1.0"` is not `"1"`); a value read as a value type compares by that type (`"9:30 PM" time equals "21:30"`), and so do a number written without quotes (`the "Count" Text is 5`) and a value saved with its type (`the "Total" Cell is {{price}}`). A word that says how many of a list counts all that was saved under a name, or the items of the list it holds (`ensure "Red" is none of {{colors}}`), those a thing has (`ensure "Red" is any of (the "Color" Dropdown\'s options)`) and those written (`ensure exactly 1 of ("{{a}}" and "{{b}}") is "Red"`). Amounts are `greater than` and `less than`, dates and times `before` and `after`; `about` allows what the type allows and `within` gives a margin (`ensure the "Wait" Text duration equals 2 hours within 10 minutes`), on a count too (`ensure exactly 3 Rows within 1 are visible`). A value read off a thing is compared as a written one is (`ensure the 1st Cell number is between 5 and (the 2nd Cell number in the 2nd Row)`), and it has to be there: until it is, the check does not hold, with `not` or without (`ensure the "Total" Text value does not equal the "Old total" Text value`), unless a how-many word says that there may be none (`any Cell text`).',
  'The past: `was` and a verb in the past ask how a thing stood at some moment, and with `not` that it stood so at none: `ensure the "Saving" Text was visible` looks back to the start of the step before, `ensure the "State" Cell was "Saving" in the last 5 seconds` over a time of its own. The time ends the claim, after a place too (`was visible in the "Cart" Section in the last 5 seconds`), or stands in front of the line for all of it (`in the last 5 seconds, ensure the "Saved" Toast was visible`); a claim about now (`is`) takes none. Of a thing kept under a name it asks how that thing stood, not what was kept of it (`ensure {{total}} was greater than 40`), also once it is gone from the page. A moment whose value is no such kind of value (a total that said `Loading` between two numbers) is passed over, and the check stops where every one is.',
  'Conditions and loops: `if <condition> then …, else …` on one line; a line ending in `then:` or `else:` holds the steps nested under it; `for every Row:` (`for every|any|no X [as "name"]`), `3 times:`, `until <claim>:` with a limit (`until <claim>, or the Step\'s round is greater than 5:`), `click … 3 times`. A loop with no limit of its own fails after 1000 passes or 10 minutes (the whenever row "loop limit"). Actions on the page joined by `->` are one go with nothing between them (`hover over the "File" Menuitem -> click the "Open" Menuitem 2 times`), and nothing else may stand beside the arrow but a wait for a time or a thing. Lines at once on one page (`Promise.all`, a run in the background) give their input one after the other, each whole; between two phrases of a line another may come in, but for those joined by `->` or `;`, an input that names no thing (`press "Enter"`) and while the mouse\'s button is down. Steps nested under a colon run where the line ends: in the place it has led to, once in each pass of its loops, only where its condition holds, covered by its mode word (`in the 2nd Row, try:`, `for every Row, if the 1st Cell is "Ada":`). A mode word with a colon takes a name: after `try as "login": …`, `{{login}}` is true or false and `{{login.$error.message}}` says why. A mode in front changes what a failure does (`verify …`, `try …`, the nearest one to the step; a mode word a project adds says which by its meaning, `"mode:check": { "ifItFails": "soft" }`); `pass the test`, `fail the test with "why"`, `soft-fail the test` and `leave this flow` end one (`anyway`, `returning {{x}}`, `without cleanup` after them).',
  'References in a step: a bare `{{x}}` is a value or the thing it holds, and is put in as words where the step does not read otherwise (an optional `not`; filled with nothing, it vanishes; words that would be the name of a type there is none of are refused); `"{{x}}"` is a text (empty is a real value); `\'{{x}}\'` is a slot, filled with what the reference holds. Nothing resolves until the phrase using it runs. A thing a step kept is that very thing after `in`, `with` and `contains` (`save the 2nd "Pay" Button as "pay"`, then `ensure the 1st Row does not contain {{pay}}` holds whatever that Row says); `{{pay.text}}` is its words, which it never is by itself, so no how-many word stands right in front of it: `ensure none of {{pay}} is visible`, `click all of {{rows}}`. On another page, in the next test or in another worker, a line that asks for the thing fails, and one that compares its value (`{{pay}} is "Pay"`) goes by what was kept.',
  '`it` as a value: where a value stands, `it` (or `them`) is what the phrase just before gave: the value it read, kept or was handed back (`get the "Total" Text, then enter it into the "Amount" Textbox`, `run "Checkout", then save it as "order"`), or what the thing it was on says now (`click the "Save" Button, then set "pressed" to it`). A phrase that gives nothing leaves none, and neither does a reference that finds nothing (`get "{{nope}}", then enter it into …` stops and names the phrase before); a check of an `it` that is nothing is refused, `ensure it is not visible` too. A flow has none of its caller\'s: `in the 2nd Row, run "Pick"` has its steps look in that Row, and `it` there is what the flow\'s own lines give. `get` reads and keeps nothing, and `as` names what it read for the rest of the line and the steps nested under it (`get the "Total" Text as "t", then click the "Next" Button, then enter {{t}} into …`); `save … as "t"` is what later lines read. A value slot also takes a part of a thing: `enter the "Name" Textbox\'s label into …`.',
  "Slots: single quotes hold one reference, and a kind in front of a colon says what may fill it: `click 'Button/Link: {{target}}'` (a type; a plain text is its name), `enter 'number: {{amount}}' into …` (a value type; a plain text is read as one), `'@typeable: {{field}}'` (whatever carries the tag; `'@orderable: {{x}}'` reads \"$5\" as money and leaves \"42\", which several of its types could be, the text it is), `'~verb: {{how}}' the \"Save\" Button` (a word of a kind; `~any` is any word), `'click/double-click: {{how}}' the Row` (one of the words written out), `'~adverb/~none: {{how}}'` (it may be left out); several kinds go with slashes. A slot for a word is filled before its line is read, any other when its phrase runs. What fits none of the kinds, fits two of them, or is nothing stops the step and is named. `grammar.words` lists the kinds as `slot kind`.",
  'Fields: `enter "2026-12-24" into the "Delivery" Date Box` fills a field drawn in parts (a date, a month, a week, a time), by the browser or by the page itself (Material UI, React Aria), whole, from any writing its value type reads (`12/24/2026` where the locale says the order, `9:30 PM`), and passes once the field has held still for 0.2 s, so what a page writes back over it is typed again or fails the step; `set the "Volume" Slider to "80"` moves a slider by its keys, and fails when it never stands there. A checkbox, a switch, a radio button or a slider that a page draws itself is named and pressed like any other.',
  'Waits: a phrase waits for its own thing, as many as it says, so a `wait for` is for what no phrase after it names. It waits for what it says and nothing else: `wait for the "Saved" Toast`, `wait for 3 Rows`, `wait for the "Total" Text and the "Paid" Text` (both; `or`, one of them; each keeps its `no` or its number: `wait for no "Saving" Toast and 3 Rows`), `wait for no "Saving" Toast` and `wait for the "Orders" Loading` (until none shows; `the Loading`, until nothing loads). A file and an answer are named too, a file by its whole name or a pattern: `click the "Export" Link, then wait for the "orders-*.csv" Download, then save it as "file"` (`{{file.name}}`, `{{file.file}}`), `click the "Save" Button, then wait for the "/api/orders" Request`; they count from the last phrase of their line that worked the page (a click, a key, a navigation, a flow), whatever stands between (a check, a condition, `save it as "a"`), so they stand in its line, several if need be, and each takes a name: `click the "Export all" Button, then wait for the "a.csv" Download as "a", then wait for the "b.csv" Download as "b"`, whichever comes first. A wait that says its time never fails (`wait for the "Saved" Toast or 20 seconds`): it gives false when the time ran out, so `if wait for the "Saved" Toast or 20 seconds, …` goes by whether it came. `if able to wait for the "Saved" Toast`, with no time beside it, looks once and waits for nothing.',
  'Contexts: browsers and desktop apps are named like things: `open a new Browser as "Admin"`, `switch to the 2nd Browser`, `in the "Alice" Browser, click …`, `switch to the other Tab`, `close the last Tab` (tabs and browsers stand in the order they opened), `open the "Calculator" App`, `in the "Calculator" App, click the "7" Button`, `… in the "Calculator" App` (one phrase; so do `… in the 2nd Browser` and `… in the "Report" Tab`), `in the Root Context, click the "Start" Button` (the desktop), `close the App`. A Browser, a Tab or an App in front of a line holds the rest of it, its conditions and loops, and the steps nested under its colon; then the test is back where it was, unless a step in it went on with `switch to` to another browser or app. `in the "x" Tab` is a tab of the browser: what stands on one the page draws is of it (`click the "Close" Button of the "Details" Tab`), and what that one shows is its Tabpanel. A check compares what two of them show, each side read where it says it is, told from where the line is: `ensure the "Total" Text text equals the "Total" Text text in the "Alice" Browser`. Where the left side names a browser, a tab or an app, the right says its place too, `in the Default Context` where the line started; beside a side in the Default Context, one that says nothing is where the line is (`for every Row, ensure the 1st Cell text in the Default Context does not equal the 2nd Cell text`). `is the …` and the place words hold two things of one page. What else is said of a thing goes before its browser or app, or after `and`: `click the "Open" Button in the 2nd Row in the "Alice" Browser`. Desktop steps take turns, one at a time per machine.',
  'Whenever lines: `whenever <condition>, <step>`, its options after the step (`once`, `spaced by 2 seconds`, `delayed by 1 second`); the steps nested under the last whenever line are where it is watched.',
];

/** The commands that learn the language and check a line before it runs. */
const CHECK = [
  '`grammar card`: every step shape and word kind with its words, a few KB, with a version code (keep it; `--since <code>` says whether it changed).',
  '`phrases`: every sentence form with its own example. `grammar suggest "double click"` turns rough words into the exact ones; `grammar read "<line>"` and `parse "<sentence>"` read a line without running it, with the words of the project in force.',
  "`check`: every sentence and template of the project (`check <file>` for one spec), and a question (`hint`) about a type's name that looks misspelt; `hints`: the hints the Workbench shows on steps in order.",
  "`grammar.lookup <word>`: one word in full, its forms, tags and what it needs; `grammar.words --here`: every definition in force for a profile, the project's own words included; `grammar.tags`: the tag library.",
  "The grammar is the project's own: a profile's definitions (`define('state', 'archived', { … })`, a file in `profiles/default/` or another profile), or a block's unnamed profile (`profile({ grammar: { … } })`), add or switch off words and templates, proved like the shipped ones (`npx playblocks grammar.prove --profile default`; `--try <file>` tries one definition first). What a word means is the `meaning` of its definition, or is said in the `states` part of a type; a line with a word that nothing gives a meaning is refused as it is read, naming the word.",
];

/** A sentence ends with a full stop. */
const sentence = (s: string): string => (/[.!?]$/.test(s.trim()) ? s.trim() : `${s.trim()}.`);
const capital = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

/** A kind of word as the guide shows it: its id, its name for people, what it is and an example. */
interface GuideKind {
  id: string;
  name: string;
  about: string;
  example: string;
  words: DefEntry[];
}

/** The shipped words of each word kind, in the registry's order of kinds, and the tags that name the groups. */
function shipped(root: string): { kinds: GuideKind[]; tags: Map<string, string> } {
  const entries = definitionsAnywhere(root).filter((e) => e.where.some((w) => w.from === 'PlayBlocks'));
  const tags = new Map(entries.filter((e) => e.kind === 'tag').map((e) => [e.key, e.about]));
  const kinds = kindsOfRegistry()
    .filter((k) => k.layer)
    .map((k) => ({
      id: k.id,
      name: capital(k.label),
      about: k.about,
      example: k.example ?? '',
      words: entries
        .filter((w) => w.kind === k.id)
        .sort((a, b) => a.key.localeCompare(b.key, 'en', { sensitivity: 'base' })),
    }))
    .filter((k) => k.words.length);
  return { kinds, tags };
}

const page = (k: GuideKind): string => `${KINDS_FOLDER}/${k.id}`;

let engine: ReturnType<typeof engineFor> | undefined;
/**
 * A word's example: a line as it is; one that is no line is a value of the word's type (a value
 * type's own examples are values: `40 EUR`), shown as a step writes a value, in double quotes.
 */
function shown(example: string): string {
  if (!example) return '';
  engine ??= engineFor();
  return read(engine, example).ok ? ` \`${example}\`` : ` Written \`"${example}"\`.`;
}

/** The chapter: the frame, then the index of the kinds. */
export function grammarPage(root: string): string {
  const { kinds } = shipped(root);
  const out = [
    `# ${TITLE}`,
    '',
    `Generated by \`npm run backbone\` from the grammar's words and the frame in \`src/cli/grammarguide.ts\`; do not edit by hand.`,
    '',
    OPENING,
    '',
    '```ts',
    EXAMPLE,
    '```',
    '',
    '## How a sentence is put together',
    '',
    ...HOW.map((h) => `- ${h}`),
    '',
    '## Learn the language and check a line',
    '',
    ...CHECK.map((c) => `- ${c}`),
    '',
    '## The words, by kind',
    '',
    `Every word of the shipped grammar, one page for each kind (\`agents guide ${KINDS_FOLDER}/<kind>\`, or the file \`guide/${KINDS_FOLDER}/<kind>.md\`), its words by group, each with what it is and an example. One word in full: \`grammar.lookup <word>\`.`,
    '',
    ...kinds.map(
      (k) =>
        `- **${k.name}** (\`${page(k)}\`, ${k.words.length} ${k.words.length === 1 ? 'word' : 'words'}): ${sentence(capital(k.about))}${k.example ? ` \`${k.example}\`` : ''}`,
    ),
  ];
  return `${out.join('\n')}\n`;
}

/** Each kind's page, by its file name in the folder of the kinds' pages. */
export function kindPages(root: string): Record<string, string> {
  const { kinds, tags } = shipped(root);
  const pages: Record<string, string> = {};
  for (const k of kinds) {
    const out = [
      `# ${k.name} (\`${k.id}\`)`,
      '',
      `Generated by \`npm run backbone\` from the grammar's words; do not edit by hand. ${sentence(capital(k.about))}${k.example ? ` \`${k.example}\`` : ''} The frame is the chapter \`writing\`; one word in full: \`grammar.lookup <word>\`; the project's own: \`grammar.words --kind ${k.id} --here\`.`,
    ];
    const groups = [...new Set(k.words.map((w) => (w as { group?: string }).group ?? ''))].sort();
    for (const g of groups) {
      const words = k.words.filter((w) => ((w as { group?: string }).group ?? '') === g);
      if (groups.length > 1 || g) out.push('', g ? `## ${g}` : '## Other', '');
      else out.push('');
      if (g && tags.has(g)) out.push(sentence(tags.get(g)!), '');
      for (const w of words) out.push(`- \`${w.key}\`: ${sentence(w.about)}${shown(w.example)}`);
    }
    pages[`${k.id}.md`] = `${out.join('\n')}\n`;
  }
  return pages;
}
