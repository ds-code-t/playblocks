# Platform and everyday test pages: coverage

Written by `node scripts/platform-coverage.ts --write` on 2026-12-09 (batch 11, G149 and G150). yes: the step reached the marked element (or the check passed); WRONG: it reached another one; no: it failed. Each page is written from scratch (no logos, branding or copied markup).

## Platform pages: one element and state list

| Step | automation-ids | blog-admin | canvas-app | case-work | classic-desktop | cms-admin | component-zoo | enterprise-suite | erp-record | grid-zoo | issue-tracker | main-frame-form | model-driven-form | object-page | record-page | web-components |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| type "Ada" into the "Name" Textbox | yes | yes | no | yes | no | yes | yes | yes | yes | yes | yes | yes | yes | yes | yes | yes |
| ensure the "Email" Textbox is required | yes | yes | no | yes | no | yes | yes | yes | yes | yes | yes | yes | yes | no | yes | yes |
| select "Spain" in the "Country" Dropdown | yes | yes | no | yes | no | yes | no | no | no | yes | yes | yes | yes | no | yes | yes |
| check the "Subscribe" Checkbox | yes | yes | no | yes | yes | yes | no | yes | yes | yes | yes | yes | yes | yes | yes | yes |
| click the "Pro" Radio button | yes | yes | no | yes | yes | yes | yes | yes | yes | yes | yes | yes | yes | yes | yes | yes |
| ensure the "Cancel" Button is disabled | yes | yes | no | yes | yes | yes | yes | yes | yes | yes | yes | yes | yes | yes | yes | yes |
| click the "Save" Button | yes | yes | no | yes | yes | yes | yes | yes | yes | yes | yes | yes | yes | yes | yes | yes |
| click the "Help" Link | yes | yes | no | yes | yes | yes | yes | yes | yes | yes | yes | yes | yes | yes | yes | yes |
| click the Close Button | yes | yes | no | yes | yes | yes | yes | yes | yes | yes | yes | yes | yes | yes | yes | yes |
| click the More Button | yes | no | no | yes | no | no | yes | no | yes | yes | yes | yes | yes | yes | yes | no |
| click the "Details" Tab | yes | yes | no | yes | yes | yes | yes | yes | yes | yes | yes | yes | yes | yes | yes | yes |
| click the "Edit" Button in the Row containing "Order 1002" | yes | yes | no | yes | yes | yes | yes | yes | yes | yes | yes | yes | yes | yes | yes | yes |
| ensure the Error banner is displayed | yes | yes | no | no | yes | yes | yes | yes | yes | yes | yes | no | yes | no | yes | yes |
| ensure the "Saved" Success banner is displayed | yes | yes | no | yes | no | yes | yes | yes | yes | yes | yes | no | yes | no | yes | no |
| **right** | 14/14 | 13/14 | 0/14 | 13/14 | 9/14 | 13/14 | 12/14 | 12/14 | 13/14 | 14/14 | 14/14 | 12/14 | 14/14 | 10/14 | 14/14 | 12/14 |

### Why each miss

- blog-admin, no: click the More Button (locator.click: Timeout 1500ms exceeded.)
- canvas-app, no: type "Ada" into the "Name" Textbox (locator.click: Timeout 1500ms exceeded.)
- canvas-app, no: ensure the "Email" Textbox is required (the "Email" Textbox is not required)
- canvas-app, no: select "Spain" in the "Country" Dropdown (locator.click: Timeout 1500ms exceeded.)
- canvas-app, no: check the "Subscribe" Checkbox (locator.check: Timeout 1500ms exceeded.)
- canvas-app, no: click the "Pro" Radio button (locator.click: Timeout 1500ms exceeded.)
- canvas-app, no: ensure the "Cancel" Button is disabled (the "Cancel" Button is not disabled)
- canvas-app, no: click the "Save" Button (locator.click: Timeout 1500ms exceeded.)
- canvas-app, no: click the "Help" Link (locator.click: Timeout 1500ms exceeded.)
- canvas-app, no: click the Close Button (locator.click: Timeout 1500ms exceeded.)
- canvas-app, no: click the More Button (locator.click: Timeout 1500ms exceeded.)
- canvas-app, no: click the "Details" Tab (locator.click: Timeout 1500ms exceeded.)
- canvas-app, no: click the "Edit" Button in the Row containing "Order 1002" (locator.click: Timeout 1500ms exceeded.)
- canvas-app, no: ensure the Error banner is displayed (expect(locator).toBeVisible() failed)
- canvas-app, no: ensure the "Saved" Success banner is displayed (expect(locator).toBeVisible() failed)
- case-work, no: ensure the Error banner is displayed (expect(locator).toBeVisible() failed)
- classic-desktop, no: type "Ada" into the "Name" Textbox (locator.click: Timeout 1500ms exceeded.)
- classic-desktop, no: ensure the "Email" Textbox is required (the "Email" Textbox is not required)
- classic-desktop, no: select "Spain" in the "Country" Dropdown (locator.click: Timeout 1500ms exceeded.)
- classic-desktop, no: click the More Button (locator.click: Timeout 1500ms exceeded.)
- classic-desktop, no: ensure the "Saved" Success banner is displayed (expect(locator).toBeVisible() failed)
- cms-admin, no: click the More Button (locator.click: Timeout 1500ms exceeded.)
- component-zoo, no: select "Spain" in the "Country" Dropdown (the "Country" Dropdown is transparent (opacity 0): a person cannot see it to select it)
- component-zoo, no: check the "Subscribe" Checkbox (the "Subscribe" Checkbox is transparent (opacity 0): a person cannot see it to check it)
- enterprise-suite, no: select "Spain" in the "Country" Dropdown (locator.click: Timeout 1500ms exceeded.)
- enterprise-suite, no: click the More Button (locator.click: Timeout 1500ms exceeded.)
- erp-record, no: select "Spain" in the "Country" Dropdown (locator.click: Timeout 1500ms exceeded.)
- main-frame-form, no: ensure the Error banner is displayed (expect(locator).toBeVisible() failed)
- main-frame-form, no: ensure the "Saved" Success banner is displayed (expect(locator).toBeVisible() failed)
- object-page, no: ensure the "Email" Textbox is required (the "Email" Textbox is not required)
- object-page, no: select "Spain" in the "Country" Dropdown (locator.click: Timeout 1500ms exceeded.)
- object-page, no: ensure the Error banner is displayed (expect(locator).toBeVisible() failed)
- object-page, no: ensure the "Saved" Success banner is displayed (expect(locator).toBeVisible() failed)
- web-components, no: click the More Button (locator.click: Timeout 1500ms exceeded.)
- web-components, no: ensure the "Saved" Success banner is displayed (expect(locator).toBeVisible() failed)

## Everyday kinds of web page

### aichat

- yes: type "Another one" into the "Message" Textbox
- yes: ensure the Text containing "evening settles in" is visible
- yes: click the Copy Button

### banking

- yes: select "Joint ••••9032" in the "To account" Dropdown
- yes: type "25.00" into the "Amount" Textbox
- yes: click the "Continue" Button
- yes: click the "Stay signed in" Button
- yes: ensure the "Amount" Cell in the Row containing "Salary" has text "$2,000.00"

### blockeditor

- yes: type "Trip plan" into the "Untitled" Textbox
- yes: click the "Type / for commands" Textbox
- yes: click the "To-do list" Option

### checkout

- yes: type "1 Main St" into the "Address" Textbox
- yes: type "4242424242424242" into the "Card number" Textbox
- yes: type "12 / 30" into the "Expiry" Textbox
- yes: click the "Place order" Button

### classifieds

- yes: click the "for sale" Link
- yes: type "bike" into the "search" Textbox
- yes: click the "go" Button

### email

- yes: check the Checkbox in the Row containing "Sam"
- yes: click the Favourite Button in the Row containing "Ari"
- yes: type "Hello" into the "Subject" Textbox
- yes: type "See you soon" into the Textbox in the "Message body" Frame
- yes: click the "Send" Button

### forms

- yes: ensure the "Your name" Textbox is required
- yes: click the "A friend" Radio button
- yes: click the "Next" Button
- yes: click the "Submit" Button

### government

- yes: ensure the "First name" Textbox is required
- yes: type "4" into the "Month" Textbox
- yes: type "QQ123456C" into the "National Insurance number" Textbox
- yes: ensure the Error banner is displayed
- yes: click the "Save and continue" Button

### office

- yes: click the "Calendar" Tab
- yes: click the "9" Cell
- yes: click the "Lunch?" Text

### photogrid

- yes: click the 1st Link
- yes: click the Add Button

### popups

- yes: click the "Accept all" Button
- no: click the "Chat with us" Button (locator.click: Timeout 1500ms exceeded.)
- yes: check the "I am human" Checkbox
- yes: click the "Delivery date" Textbox

### search

- yes: click the "How to fold a paper boat" Link
- yes: click the "Do paper boats float?" Text
- yes: type "origami" into the Searchbox

### shopping

- yes: check the "M" Checkbox
- yes: select "Price: low to high" in the "Sort by" Dropdown
- yes: click the "Add to cart" Button in the Card containing "Red scarf"
- yes: click the Link containing "Cart"

### signin

- yes: type "ada@example.com" into the "Email or username" Textbox
- yes: type "secret" into the "Password" Textbox
- yes: click the Show password Button
- yes: check the "Remember me" Checkbox
- yes: click the "Next" Button

### social

- no: click the Like Button in the Card containing "New recipe tonight" (locator.click: Timeout 1500ms exceeded.)
- yes: click the 1st Like Button

### teamchat

- yes: click the "#general" Link
- no: click the "2 replies" Button (locator.click: Timeout 1500ms exceeded.)
- yes: type "On my way" into the "Message #general" Textbox
- no: click the "Send" Button (locator.click: Timeout 1500ms exceeded.)

### video

- yes: click the "Skip ad" Button
- yes: hover over the "Skip ad" Button -> click the Play Button
- yes: hover over the "Skip ad" Button -> click the "1x" Button

### wiki

- yes: click the "History" Link
- yes: click the "[1]" Link
- yes: ensure the "Material" Field has text "Paper"
