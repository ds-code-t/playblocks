# Element types

Generated from the registry of definitions (`npm run backbone`); do not edit by hand. Every element type PlayBlocks ships, from the catalog (`src/element-types/catalog.ts`) and the built-in profiles. A project adds or changes one as a definition of a profile (`define('element type', 'Order Card', { … })`). `npx playblocks grammar.words --kind <kind>` lists the same entries with those of the project and its profiles.

## Element types (150)

An element type: a kind of thing on the screen, found in a context.

| Name | What it is | Example | Defined in |
| --- | --- | --- | --- |
| `Active Element` | The one thing that has the keyboard focus now. | `ensure the Active Element is the "Email" Textbox` | src/element-types/catalog.ts |
| `Add Button` | The button, often a plus, that adds something. | `click the Add Button in the "Tags" Section` | src/element-types/catalog.ts |
| `Address` | A project's own element type, used by the example sentences. | `ensure the Address contains "Main Street"` | src/backbone/definitions.ts |
| `Alert` | A message the page announces at once, often urgent. An alert of the browser's own is a Dialog. | `ensure the Alert contains "Session ends in 1 minute"` | src/element-types/catalog.ts |
| `Ancestor` | Any element that holds the one on its left, however far up. | `ensure an Ancestor of the "Ada" Text is a Row` | src/element-types/catalog.ts |
| `App` | A desktop app or a named app of the project. | `open the "Notepad" App` | src/backbone/definitions.ts |
| `Avatar` | A person's picture or initials. | `click the Avatar` | src/element-types/catalog.ts |
| `Back Button` | The button that goes back, often an arrow to the left. | `click the Back Button` | src/element-types/catalog.ts |
| `Badge` | A small label or count on something, such as a chip or a number on an icon. | `ensure the Badge in the "Cart" Button is "3"` | src/element-types/catalog.ts |
| `Browser` | A browser, with its tabs, settings, cookies and storage. | `open a new Browser` | src/backbone/definitions.ts |
| `Button` | A control a person presses to do something, named by the words on it. | `click the "Save" Button` | src/element-types/catalog.ts |
| `Calendar Button` | The button that opens a calendar to pick a date. | `click the Calendar Button near the "Delivery" Date Box` | src/element-types/catalog.ts |
| `Card` | A box that groups one item's details, as in a list of products. | `in the Card containing "Red Shoes", click the "Add" Button` | src/element-types/catalog.ts |
| `Cell` | One cell of a table, named by its column and its text. | `ensure the "Total" Cell in the last Row is "$40"` | src/element-types/catalog.ts, profile angular-material (built in), profile mui (built in), profile ag-grid (built in) |
| `Checkbox` | A box that is ticked or not. | `click the "I agree" Checkbox` | src/element-types/catalog.ts |
| `Child` | An element directly inside the one on its left. | `click the 1st Child of the "Menu" List` | src/element-types/catalog.ts |
| `Clip` | A picture of part of the page, kept to compare with later. | `ensure the "Checkout" Clip is alike` | src/backbone/definitions.ts |
| `Clock` | The page's clock, which a test may stop, set and move on. | `advance the Clock by 2 minutes` | src/backbone/definitions.ts |
| `Close Button` | The button, often an X, that closes something. | `click the Close Button in the Dialog` | src/element-types/catalog.ts |
| `Column` | The cells of one column, named by its header. | `ensure every Cell of the "Status" Column is "Done"` | src/element-types/catalog.ts |
| `Column Header` | The title of one column. | `click the "Price" Column Header` | src/element-types/catalog.ts, profile angular-material (built in), profile mui (built in), profile ag-grid (built in), profile kendo (built in), profile devextreme (built in) |
| `Combobox` | A box that is typed into and offers a list to choose from: `enter` types in it, `set` and `select` choose the option too. | `enter "Par" into the "City" Combobox` | src/element-types/catalog.ts |
| `Copy Button` | The button that copies something. | `click the Copy Button near the "Code" Text` | src/element-types/catalog.ts |
| `Data` | What a query finds in stored data. | `for every Data in {{orders}}:` | src/backbone/definitions.ts |
| `Data Cell` | One value of a data row. | `ensure the "status" Data Cell of the 1st Data Row is "open"` | src/element-types/catalog.ts |
| `Data Row` | One row of data handed to the step. | `for every Data Row in {{orders}}:` | src/element-types/catalog.ts |
| `Data Table` | A table of data handed to the step, read like a table on the page. | `for every Data Row in the Data Table:` | src/element-types/catalog.ts |
| `Date Box` | A box that takes a date, usually with a calendar. | `enter "2026-12-24" into the "Delivery" Date Box` | src/element-types/catalog.ts |
| `Default Context` | The context a line starts in. | `in the Default Context, click the "Save" Button` | src/element-types/catalog.ts |
| `Delete Button` | The button, often a bin, that deletes something. | `click the Delete Button in the Row containing "Old"` | src/element-types/catalog.ts |
| `Descendant` | Any element inside the one on its left, however deep. | `ensure no Descendant of the "Menu" List is focused` | src/element-types/catalog.ts |
| `Dialog` | A window over the page that asks or tells something; found wherever it opens. Where the page shows none, what a Dialog says is what the browser's own (an alert, a question) said last, until a phrase does something else. | `in the "Confirm" Dialog, click the "OK" Button` | src/element-types/catalog.ts |
| `Dismiss Button` | The button that dismisses a message. | `click the Dismiss Button in the Toast` | src/element-types/catalog.ts |
| `Download` | A file the browser downloaded, by its name. | `wait for the "report.csv" Download` | src/backbone/definitions.ts |
| `Download Button` | The button that downloads a file. | `click the Download Button in the Row containing "Invoice"` | src/element-types/catalog.ts |
| `Drag Handle` | The grip that drags an item to a new place. | `drag the Drag Handle in the Row containing "Ada" to the 1st Row` | src/element-types/catalog.ts |
| `Dropdown` | A control that opens a list to choose from, a native select or one an app draws. | `select "Blue" from the "Colour" Dropdown` | src/element-types/catalog.ts, profile angular-material (built in), profile ant (built in), profile oracle-jet (built in) |
| `Dropdown Selection` | The option chosen now in a dropdown. | `ensure the "Colour" Dropdown Selection is "Blue"` | src/element-types/catalog.ts |
| `Edit Button` | The button, often a pencil, that edits something. | `click the Edit Button in the "Address" Card` | src/element-types/catalog.ts |
| `Element` | Anything on a screen: the type every element type is a kind of unless it says another base. It carries only the tag `placed`. | `ensure the Element containing "Total" is displayed` | src/element-types/catalog.ts |
| `Error` | An error message, such as one under a field that is wrong. | `ensure the Error near the "Email" Textbox contains "required"` | src/element-types/catalog.ts |
| `Error Banner` | A message across the page that says something failed. | `ensure the Error Banner contains "Payment declined"` | src/element-types/catalog.ts |
| `Error Icon` | An icon that shows an error, such as a red cross. | `ensure no Error Icon is displayed` | src/element-types/catalog.ts |
| `Expandable Header` | The header that opens and closes an expandable section. | `click the "Returns" Expandable Header` | src/element-types/catalog.ts |
| `Expandable Section` | A part of the page that opens and closes under its header, as in an accordion. | `expand the "FAQ" Expandable Section` | src/element-types/catalog.ts |
| `Expander` | A control that opens or closes a part of the page, often an arrow. | `click the "Details" Expander` | src/element-types/catalog.ts |
| `Favourite Button` | The button, often a star, that marks a favourite. | `click the Favourite Button in the Card containing "Red Shoes"` | src/element-types/catalog.ts |
| `Field` | A labelled value: a box to fill in, or a value shown read-only beside its label. | `ensure the "Email" Field is "ada@example.com"` | src/element-types/catalog.ts, profile pega (built in), profile salesforce (built in) |
| `File` | A file, by its name. | `attach a new "notes.txt" File containing "{{notes}}" to the File Upload` | src/backbone/definitions.ts |
| `File Upload` | A place that takes a file: a file input or a drop zone. | `attach "report.pdf" to the File Upload` | src/element-types/catalog.ts |
| `Filter Button` | The button, often a funnel, that filters. | `click the Filter Button` | src/element-types/catalog.ts |
| `Footer` | A project's own element type, used by the example sentences. | `ensure the Footer contains "Contact"` | src/backbone/definitions.ts |
| `Form` | A set of fields sent together. | `in the "Sign up" Form, click the Submit Button` | src/element-types/catalog.ts |
| `Frame` | A page inside the page (an iframe, a frame of a page of frames, an object that shows a page). | `in the "Payment" Frame, enter "4242" into the "Card" Textbox` | src/element-types/catalog.ts |
| `Frozen Page` | A copy of the page kept at a moment, to compare with later. | `ensure the "Basket" Frozen Page is alike` | src/backbone/definitions.ts |
| `Grid` | A table a person moves around in and edits, cell by cell. | `click the Cell in the 2nd Row of the Grid` | src/element-types/catalog.ts |
| `Group` | Controls grouped under one name, such as a set of radios. | `click the "Express" Radio in the "Delivery" Group` | src/element-types/catalog.ts |
| `Hamburger Button` | The button with three lines that opens the menu. | `click the Hamburger Button` | src/element-types/catalog.ts |
| `Header` | A project's own element type, used by the example sentences. | `ensure the Header contains "Shop"` | src/backbone/definitions.ts |
| `Header Filter` | A filter box or choice inside a column header. | `enter "Ada" into the "Name" Header Filter` | src/element-types/catalog.ts |
| `Header Row` | The row of column titles at the top of a table. | `ensure the Header Row contains "Total"` | src/element-types/catalog.ts |
| `Heading` | A title over a part of the page. | `ensure the "Your orders" Heading is displayed` | src/element-types/catalog.ts |
| `Help Button` | The button, often a question mark, that offers help. | `click the Help Button` | src/element-types/catalog.ts |
| `Help Icon` | An icon that offers help, such as a question mark. | `click the Help Icon near the "Tax" Field` | src/element-types/catalog.ts |
| `Home Button` | The button, often a house, that goes home. | `click the Home Button` | src/element-types/catalog.ts |
| `Icon` | A small picture that stands for something. | `click the "Help" Icon` | src/element-types/catalog.ts |
| `Icon Button` | A button with no words on it, named by its label for screen readers or its icon. | `click the "Settings" Icon Button` | src/element-types/catalog.ts |
| `Image` | A picture, named by its alternative text. | `ensure the "Logo" Image is displayed` | src/element-types/catalog.ts |
| `Info` | A hint or an information message. | `ensure the Info below the "Password" Textbox contains "8 characters"` | src/element-types/catalog.ts |
| `Info Banner` | A message across the page that informs. | `ensure the Info Banner contains "maintenance"` | src/element-types/catalog.ts |
| `Info Button` | The button, often an i, that shows more information. | `click the Info Button` | src/element-types/catalog.ts |
| `Info Icon` | An icon that shows information, such as an i in a circle. | `hover over the Info Icon` | src/element-types/catalog.ts |
| `Input` | Any control a person fills in or sets: a box, a checkbox, a radio, a slider, a dropdown. | `ensure every Input in the Form is enabled` | src/element-types/catalog.ts |
| `Item` | One item of a list, a menu, a tree or a listbox. | `click the "Milk" Item` | src/element-types/catalog.ts |
| `Label` | The words that name a control. | `ensure the Label of the "Email" Textbox is "Email address"` | src/element-types/catalog.ts |
| `Like Button` | The button, often a heart, that likes something. | `click the Like Button` | src/element-types/catalog.ts |
| `Link` | Text or a picture that goes to another page or place when clicked. | `click the "Forgot password" Link` | src/element-types/catalog.ts |
| `List` | A list of items. | `ensure the "Tasks" List contains "Buy milk"` | src/element-types/catalog.ts |
| `List Item` | One item of a list. | `ensure the 3rd List Item contains "Eggs"` | src/element-types/catalog.ts |
| `Listbox` | A list of options shown open, one or several chosen. | `select "Large" from the "Size" Listbox` | src/element-types/catalog.ts |
| `Loading` | What the page shows while it is busy: a spinner, a busy mark, a progress bar. | `wait for the Loading` | src/element-types/catalog.ts |
| `Match` | What a pattern or a text matches in a text; a kind of value is found by its own name. | `for every /R-\d+/ Match in "{{email}}":` | src/backbone/definitions.ts |
| `Maximize Button` | The button that makes a window as big as the screen. | `click the Maximize Button` | src/element-types/catalog.ts |
| `Menu` | A list of commands that opens from a button or sits in a bar. | `in the "File" Menu, click the "Open" Menu Item` | src/element-types/catalog.ts |
| `Menu Item` | One choice in a menu. | `click the "Rename" Menu Item` | src/element-types/catalog.ts |
| `Minimize Button` | The button that hides a window to the taskbar. | `click the Minimize Button` | src/element-types/catalog.ts |
| `More Button` | The button with three dots that shows more actions. | `click the More Button in the Row containing "Ada"` | src/element-types/catalog.ts |
| `Navigation` | The links that move around the site or the app. | `in the Navigation, click the "Orders" Link` | src/element-types/catalog.ts |
| `Notifications Button` | The button, often a bell, that shows notifications. | `click the Notifications Button` | src/element-types/catalog.ts |
| `Option` | One choice in a dropdown or a list. | `click the "Express" Option` | src/element-types/catalog.ts, profile ant (built in) |
| `Page` | The page a tab shows, with all that is on it, or a named page of the project. | `ensure no "Error" Match in the Page` | src/element-types/catalog.ts |
| `Pagination` | The page numbers and next and previous controls of a long list. | `click the "Next" Link in the Pagination` | src/element-types/catalog.ts |
| `Pane` | A part of a window or a page with its own content, often beside another. | `in the "Preview" Pane, click the "Print" Button` | src/element-types/catalog.ts |
| `Parent` | The element that directly holds the one on its left. | `click the Parent of the "Ada" Text` | src/element-types/catalog.ts |
| `Passkey` | A passkey of the browser. | `add a Passkey to the Browser` | src/backbone/definitions.ts |
| `Password Box` | A box whose typed characters are hidden. | `enter "{{secret:password}}" into the Password Box` | src/element-types/catalog.ts |
| `Pause Button` | The button that pauses. | `click the Pause Button` | src/element-types/catalog.ts |
| `Play Button` | The button that plays. | `click the Play Button` | src/element-types/catalog.ts |
| `Popup` | Anything that pops up over the page: a dialog, a menu, a list or a tooltip. | `ensure the Popup contains "Saved"` | src/element-types/catalog.ts |
| `Price` | A project's own element type, used by the example sentences. | `ensure the Price is "$40"` | src/backbone/definitions.ts |
| `Print Button` | The button that prints. | `click the Print Button` | src/element-types/catalog.ts |
| `Profile` | A named profile of the project. | `run "Checkout" using the "admin" Profile` | src/backbone/definitions.ts |
| `Progressbar` | A bar that shows how far something has got. | `ensure the Progressbar is "100"` | src/element-types/catalog.ts |
| `Radio` | One of a group of choices of which only one is chosen. | `click the "Express" Radio` | src/element-types/catalog.ts |
| `Record` | A project's own element type, used by the example sentences. | `click the "Order" Record` | src/backbone/definitions.ts |
| `Refresh Button` | The button that reloads what is shown. | `click the Refresh Button` | src/element-types/catalog.ts |
| `Region` | A landmark of the page: the main part, the banner, the navigation, the footer. | `ensure the "Main" Region contains "Welcome"` | src/element-types/catalog.ts |
| `Remove Button` | The button, often a minus, that removes something. | `click the Remove Button in the Row containing "Ada"` | src/element-types/catalog.ts |
| `Request` | A call the page made to a server. | `wait for a Request containing "/api/orders"` | src/backbone/definitions.ts |
| `Root Context` | The context every step can name to get out of the current one: the whole screen. | `in the Root Context, click the "Start" Button` | src/backbone/definitions.ts |
| `Row` | One row of a table, named by the text in it. | `click the Checkbox in the Row containing "Ada"` | src/element-types/catalog.ts, profile angular-material (built in), profile mui (built in), profile ag-grid (built in), profile devextreme (built in) |
| `Row Header` | The title of one row, in its first cell. | `ensure the "Q1" Row Header exists` | src/element-types/catalog.ts |
| `Search Button` | The button, often a magnifier, that searches. | `click the Search Button` | src/element-types/catalog.ts |
| `Searchbox` | A box for search words. | `enter "shoes" into the Searchbox` | src/element-types/catalog.ts |
| `Section` | A named part of the page: a region, a form, a group, the navigation. | `in the "Shipping" Section, click the "Edit" Button` | src/element-types/catalog.ts, profile pega (built in) |
| `Selection` | The options chosen now, in any list. | `ensure the Selection contains "Large"` | src/element-types/catalog.ts |
| `Service` | A service call the project defines. | `call the "Create order" Service` | src/backbone/definitions.ts |
| `Settings Button` | The button, often a gear, that opens settings. | `click the Settings Button` | src/element-types/catalog.ts |
| `Share Button` | The button that shares something. | `click the Share Button` | src/element-types/catalog.ts |
| `Show Password Button` | The button, often an eye, that shows a hidden password. | `click the Show Password Button` | src/element-types/catalog.ts |
| `Slider` | A handle dragged along a track to set a number. | `set the "Volume" Slider to "80"` | src/element-types/catalog.ts |
| `Sort Button` | The button that sorts. | `click the Sort Button` | src/element-types/catalog.ts |
| `Sort Control` | What sorts a table by a column. | `click the "Price" Sort Control` | src/element-types/catalog.ts |
| `Spinbutton` | A number box with arrows to go up and down. | `enter "3" into the "Quantity" Spinbutton` | src/element-types/catalog.ts |
| `Status` | A project's own element type, used by the example sentences. | `ensure the Status is "Shipped"` | src/backbone/definitions.ts |
| `Step` | A named step of the test. | `leave the "Checkout" Step` | src/backbone/definitions.ts |
| `Stop Button` | The button that stops. | `click the Stop Button` | src/element-types/catalog.ts |
| `Submit Button` | The button that sends a form. | `click the Submit Button` | src/element-types/catalog.ts |
| `Success Banner` | A message across the page that says something worked. | `ensure the Success Banner contains "Saved"` | src/element-types/catalog.ts |
| `Success Icon` | An icon that shows success, such as a green tick. | `ensure the Success Icon is displayed` | src/element-types/catalog.ts |
| `Switch` | An on-off switch, checked when on. | `click the "Notifications" Switch` | src/element-types/catalog.ts, profile mui (built in) |
| `Tab` | One of a row of tabs; choosing it shows its panel. | `click the "Billing" Tab` | src/element-types/catalog.ts |
| `Table` | Rows and columns of cells. | `ensure the "Orders" Table contains "Shipped"` | src/element-types/catalog.ts, profile mui (built in), profile sap (built in), profile oracle-jet (built in), profile kendo (built in) |
| `Tabpanel` | The panel a tab shows. | `ensure the "Billing" Tabpanel contains "Invoices"` | src/element-types/catalog.ts |
| `Text` | Any words on the screen. | `ensure the "Order placed" Text is displayed` | src/element-types/catalog.ts |
| `Textarea` | A box for several lines of text. | `enter "Ring twice" into the "Notes" Textarea` | src/element-types/catalog.ts |
| `Textbox` | A box a person types one line of text into, named by its label. | `enter "Ada" into the "Name" Textbox` | src/element-types/catalog.ts |
| `Thing` | Anything a step can name, on a screen or not: the root of the element types. It carries no tag. | `for every Thing in {{orders}}:` | src/element-types/catalog.ts |
| `Toast` | A short message that appears for a moment, usually in a corner. | `ensure the Toast contains "Copied"` | src/element-types/catalog.ts |
| `Toggle` | A control that is on or off: a checkbox, a switch or a pressed button. | `ensure the "Dark mode" Toggle is checked` | src/element-types/catalog.ts |
| `Toolbar` | A row of controls for the part of the page it sits in. | `in the Toolbar, click the "Bold" Button` | src/element-types/catalog.ts |
| `Tooltip` | The small note that shows while the mouse is over something. | `hover over the "Info" Icon, then ensure the Tooltip contains "VAT included"` | src/element-types/catalog.ts |
| `Tree` | Nested items that open and close, like folders. | `expand the "Documents" Tree Item in the Tree` | src/element-types/catalog.ts |
| `Tree Item` | One item of a tree. | `expand the "Documents" Tree Item` | src/element-types/catalog.ts |
| `Upload Button` | The button that uploads a file. | `click the Upload Button` | src/element-types/catalog.ts |
| `User Menu` | The button with the person's picture or name that opens their menu. | `click the User Menu` | src/element-types/catalog.ts |
| `Warning` | A warning message. | `ensure the Warning contains "expires soon"` | src/element-types/catalog.ts |
| `Warning Banner` | A message across the page that warns. | `ensure the Warning Banner exists` | src/element-types/catalog.ts |
| `Warning Icon` | An icon that shows a warning, such as a triangle. | `ensure the Warning Icon near the "Stock" Text exists` | src/element-types/catalog.ts |
| `Window` | A window: a desktop app's window, or a dialog drawn as one. | `maximize the "Notepad" Window` | src/element-types/catalog.ts |
