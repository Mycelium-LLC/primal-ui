# Changelog

Every release of Mycelium Primal, newest first. Each one's full plan is in [`.folio/`](.folio/README.md), and its QA record in [`docs/qa/`](docs/qa/).

## 1.9.0 — Signature and seal (2026-12-29)

- **Signature** (`primal-signature`): one person's place to sign. They draw with a finger, a pen or the mouse, or type their name, which works from the keyboard. The button names what they sign, and the record says how and when: "Signed by hand" or "Signed by typing". A typed name is never made to look drawn.
- **You sign only the words you read.** A signature carries the statement and the version that were on screen. Your page says which version of the words it shows, in `[wordsVersion]`, and nothing can be signed while the line is about another one. When the words change, the part says so, keeps what was drawn and waits a second. When nothing comes back, it says that it couldn't confirm the signature, and it can be sent again.
- A drawing is an SVG path, not a picture: sharp at any size, in the colour of the text, in dark and on paper.
- **Seal** (`primal-seal`): a stamp on what can't change any more, with since when, and a reference if you give one. Until your server has closed the document there is nothing at all. When that happens while someone is looking, it lands and is announced.
- **What they don't do is written down.** They draw a signature and a stamp. They don't make a document legally binding, prove who signed, or stop a change. The contracts and the page to copy say what your server has to check and keep.
- **Open term:** the button that sends a suggestion answers a press as soon as something is typed. In the first second after the field opened it did nothing.
- `@myceliumllc/primal-angular` asks for `@myceliumllc/primal-css` 1.9.0 or later. Update both. A language of your own needs the new words in `PrimalWords`: the compiler names them.

## 1.8.0 — A Mycelium product (2026-12-28)

- **The Mycelium badge**: one line of HTML and one small CSS file, `mycelium-badge.css` in `@myceliumllc/primal-css`, for the footer of a product Mycelium makes. It says "A Mycelium product", or "מבית Mycelium", and works on any page, with or without Angular or the rest of Primal. [How to add it](docs/mycelium-badge.md). Primal doesn't load it by itself: an app of your own never shows it.
- **Primal has a new icon**: three circles, the black, the white and the primary a project chooses. It is on the site, the showcase and the READMEs. The showcase had Angular's icon until now. The site has the full set: for tabs, for a phone's home screen, and a web manifest.
- The site's pictures are kept by a browser for a day instead of a year, so a changed picture arrives.
- The parts, the tokens and `primal.css` are the same as in 1.7.0.

## 1.7.0 — The open term (2026-12-28)

- **Open term** (`primal-open-term`): a value two sides settle where it stands, inside its sentence. A price, a date, a number of days, what is included. The line under it is dashed while it is open and solid once both agree. A small button beside it says whose turn it is, and opens who suggested what, what it was before, and the answers: accept these exact words, or suggest others.
- **You agree only to the words you read.** Every answer carries the term as it was on screen, with its sentence and its version. When the other side was first, the part shows where the term stands now and says that it changed. An old reply or data that is behind never takes it back. An answer nobody confirmed is said to be unconfirmed.
- `[check]` turns what someone types into the exact words, so "60" is sent as "60 days", and the button shows them first. It works from the keyboard, on a phone, in Hebrew, and in a paragraph on a page made on the server.
- **Menus and popovers fit a short window.** They scroll in the room above or below their button. With hardly any room they lie over it, and presses in them wait a second, so a double click never runs what opened under the pointer. A tooltip stays inside the window too.
- The Open term contract carries a whole page to copy: an agreement that can be signed once nothing is open, and what your server has to check.
- **Approval** closes five gaps. A decision stays when your data loses it, whoever gave it, so hand over in `[decision]` only what your server recorded. A new question says when the answer to the one before never was confirmed. Another agent asking counts as a change. A decision with only part of `asked` no longer shows "undefined". While you develop, the console names a decision whose `request` was never on the page.
- **`primal-ux-check` stops on an `aria-disabled` of your own beside `[unavailable]`.** The two together can make a held button look ready. Take yours off: `[unavailable]` writes it.
- `@myceliumllc/primal-angular` asks for `@myceliumllc/primal-css` 1.7.0 or later. Update both. A language of your own needs the new words in `PrimalWords`: the compiler names them.

## 1.6.1 — The check commands name their package (2026-12-28)

- **The `npx` commands now name the package they come from**: `npx -p @myceliumllc/primal-contracts primal-ux-check src`, and the same for `primal-contracts-check`. Use these instead of the shorter ones in earlier versions' docs. A `prebuild` script stays as it is, with the package installed.
- Nothing else changes: the parts, the styles and the checks work as in 1.6.0.

## 1.6.0 — The build checks it (2026-12-27)

- **`primal-ux-check` tests your app's templates against the UX rules Primal's parts carry, and fails the build when one is broken.** Install `@myceliumllc/primal-contracts` and add `"prebuild": "primal-ux-check src"` to your scripts. It reads `.html` templates and the ones inside components, and says the file, the line, what is wrong and what to write. The starter has it set up.
- **The first rule: a button that can be disabled must say why.** `[disabled]="!photo()"` stops the build, on any button; `[unavailable]="photo() ? null : 'Add a photo first.'"` passes. The same for a tab. The check names a template it can't read, and `--skip src/emails` leaves out files that aren't Angular templates. Where nothing needs explaining, allow it in the line above, with the reason: `<!-- primal-ok disabled-says-why: the first page has nothing before it -->`.
- A contract can carry `checks`: the rules a build can test.
- **A tab that can't be opened yet says why**, with `[unavailable]`. The arrow keys reach it, and a press shows the words.
- **`[unavailable]` covers the small gaps left in 1.5.0.** A middle click no longer opens an unavailable link. The reason takes the place of the button's tooltip, so they never show together. A very long word in it wraps. An empty reason warns in the console while you develop.
- Primal's own site follows the rule: Reset Adjustments on the Colour page says why it can't be pressed.

## 1.5.0 — It says why (2026-12-27)

- **A button that can't be pressed yet says why.** Give it the reason: `[unavailable]="photo() ? null : 'Add a photo first.'"`. It looks disabled, stays reachable, never does its work, and a press shows the words beside it. They stay until the person presses elsewhere, leaves the button or presses Escape. A screen reader reads the reason on arrival and again on a press. Icon buttons and menu items do the same, and a menu stays open.
- **On a page made on the server**, a button with `[unavailable]` is really disabled until the page's scripts are ready, and a link is inert: a press does nothing, sends no form and opens nothing. From then on a press says why. **Not supported: a block that hydrates on interaction or on hover, or never.** It does no harm there, but a press may not say why. Use `disabled` in such a block, and write the reason beside the button.
- **In plain HTML the browser does it, with no script**: `aria-disabled`, `popovertarget` and `aria-describedby` on the button, and the reason in a `popover` with the class `pr-why`.
- While you develop, the console names a Primal button that is disabled and doesn't say why. `disabled` works as before.
- **`aria-disabled` now stops an icon button, an icon link, a menu item and a menu's own button.** An icon button did its `(click)`, sent its form, followed its link or opened its menu; a menu item ran its `(click)`; a menu's button opened by keyboard. `primalButton` already stopped.
- `@myceliumllc/primal-angular` asks for `@myceliumllc/primal-css` 1.5.0 or later, which places the reason beside its button. Update both.
- Install steps say Angular 22.2 or later, and what to add with pnpm. The fork guide's rename now finds every place that names the packages. The Publish run stops on a network failure instead of skipping a package.

## 1.4.1 — On npm (2026-12-27)

- **Primal installs from npm:** `npm install @myceliumllc/primal-angular` for Angular, `npm install @myceliumllc/primal-css` for any other page. Each brings what it needs.
- **The packages are named `@myceliumllc/primal-*`.** They were `@mycelium-llc/primal-*` in the source, and never published under that name. If you installed Primal from a clone, change the name in `package.json`, in `angular.json` and in your imports.
- The Approval contract and its page to copy say to save a decision before handing it back, so a question stays decided when someone leaves the page and returns.

## 1.4.0 — Ask before acting (2026-12-26)

For products where an agent does the work and a person stays in charge.

- **Approval** (`primal-approval`): an agent stops before a step and asks. It says what will happen, how big it is and whether it can be undone, which you have to state. The person approves, or declines and says what to do instead. The answer stays in the same place, with who gave it and when. The edge is dashed while the step waits and solid once it is settled.
- **A question is decided once, in the words it was asked in.** The record keeps those words, and nothing opens it again: not an undo time that ends, not data that is behind. When the step comes to ask for something else, that is a new question with a new `request`, and it says what the last answer was to. Every decision carries what was `asked`, so your server can refuse an answer to an older wording.
- **Work list** (`pr-work`, `primalStep`): what was done, what is happening now, what waits for a person, and what comes next. The line is solid as far as the work has come, and waiting, failed and skipped are written out. The marks keep their shapes in high contrast mode.
- **A whole page to copy**: one agent run at its own address, with the step that waits. It is on the Approval contract and in the packages' docs.
- Both speak English and Hebrew. If you wrote a language of your own, its words need the new entries; the build names each one.
- In the List and detail page to copy, focus on "All reports" stays when the report arrives. In Settings, "This wasn't saved" goes away when a later press does save.
- The Field contract says what to do about spaces in a long text box, where browsers ignore `pattern`.
- Primal is now built with Angular 22.3, which clears the security warnings in its build tools. None of those tools are inside the packages, and apps on Angular 22.2 work as before.

## 1.3.1 — The pages to copy, tightened (2026-12-26)

- **List and detail:** a link straight to an item shows a way back and the item's shape while it loads. On a phone the screen was blank.
- **An answer made only of spaces is asked for again** where the field has `required` and `pattern=".*\S.*"`. The three pages have it on their name fields.
- **Focus stays with the person** after Clear Search, and after a reset or sign-up is sent.
- **Settings:** a switch pressed twice while saving fails ends on what is saved, and the theme is handed to your app to keep.
- Sign in, sign up and reset keep their distance from a phone's edges.

## 1.3.0 — Whole pages to copy (2026-12-26)

- **Three whole pages, ready to copy.** Authentication (sign in, sign up, reset), Settings, and List and detail each come as a complete Angular page, with what shows while it waits, when there is nothing and when saving fails. You supply the data. They are on each part's page and in the packages' docs, and they are compiled from the packed packages before every release.
- **A click on a choice card's circle now chooses it.** It was ignored: the circle shrank under the press and the browser dropped the click. The words and the rest of the card always worked.
- **Search has its own page**, in place of Cells: search with results, and a list narrowed in place. The old address redirects.
- **A message that is already showing changes with the language**, in a strict autocomplete and a file field too. The autocomplete's "3 options." is now said in the chosen language. If you wrote a language of your own, add `options: (count) => …` to its words.
- An alert inside a form no longer touches the field after it, and neither does a row of actions touch the text after it.
- The Form and Dialog examples show real fields instead of "…fields…".

## 1.2.0 — Right the first time (2026-12-26)

Every part was reviewed against a written standard ([`docs/standard.md`](docs/standard.md)). This release fixes what fell short.

- **Every part's exact values are written down.** Each contract now lists every attribute with the value to type (`data-state="stopped"`), and every Angular input, output and option with its type, default and meaning, read from the adapter's own source. The build fails if one is missing.
- **The docs ship in the packages.** `node_modules/@mycelium-llc/primal-angular/docs/README.md` leads to one markdown file a part, for you or a coding agent, for the version you installed.
- **Primal speaks Hebrew.** `inject(PrimalPreferences).speak(primalHebrew)` sets the words parts say on their own, the messages under fields, and the page's language and direction. Another language is one object.
- **People and agents look different.** `kind="agent"` on an avatar draws a square with an ink edge, and says "agent" with the name. A status can be `stopped`: halted on purpose, not failed.
- **Phones:** a row of actions stacks with the main action on top and the destructive one last; list-and-detail, settings and the app shell no longer overflow; Previous and Next sit under the page numbers.
- **Fields:** a label that is a question gets "Answer this question.", and a date limit is written as people write dates.
- Also fixed: a choice card's hover hid its chosen or wrong edge; margins crept into Primal's own lists; code blocks touched what came after them; overlapping avatars cut the initials; an app's own `dir` and `data-theme` are kept.
- **Removed:** `primal-subscribe` and the item tile pattern. Use a form, and a card with `data-gives-way`. Stack, inline, grid, container and divider are now one Layout contract, and the search field is part of Search; their classes haven't changed, and the old addresses redirect.
- The install line that `npm run pack` prints works in every shell, Windows included.
- A guide to right to left and Hebrew, page titles that say what the page is about, and a wide picture for shared links.

## 1.1.1 — Says how to get it today (2026-12-26)

- **The packages are not on npm yet, and Primal now says so.** The README, the landing page, Getting started, the starter and the package READMEs told people to `npm install` packages that npm doesn't have. They now say the packages are coming to npm, and lead with the way that works today: build them from a clone and install the files.
- Nothing in the packages' code changed.

## 1.1.0 — Readable without a browser (2026-12-13)

- **Every showcase page is static HTML.** The showcase is prerendered at build time: 104 pages, among them one per component contract, Getting started and every foundation page with its tokens. A plain fetch now returns each page's full text; before, every address returned the same empty shell. The browser takes the page over (hydration) instead of drawing it again.
- **Every page has its own head:** a unique title, a description from its own opening words (a contract's from its promise), the canonical address, social tags and structured data (JSON-LD: Mycelium LLC, the site, Primal as `SoftwareSourceCode`, the page, its breadcrumb, and its dates from git).
- **A markdown twin for every page**, at its address plus `.md` (the landing page is `/index.md`, the showcase overview `/showcase.md`). A contract's twin is written from the contract itself: how to use it, with the import and markup to copy, then its promise, behaviour, states, accessibility and API.
- **`/llms.txt`, `/llms-full.txt`, `/sitemap.xml` and `/robots.txt`**, all generated from the pages, the contracts and the showcase's navigation. `/primal/primal-tokens.json` serves every token as data, beside `contracts.json`.
- **A real 404.** An address with no page answers 404 with a page that says so; `/showcase/anything` used to answer 200 with the empty shell. `/showcase/surfaces/authentication` and `/showcase/surfaces/settings` redirect with a 301.
- **The adapter renders on a server.** Route scrolling, the tooltip, the autocomplete and the select no longer touch browser-only APIs while a page is prerendered, so an app built on Primal can prerender too.
- The landing page no longer restyles itself on load for colours it already has.
- The content page "Information" is now "Information parts", as it calls them.

## 1.0.1 — Ready for npm (2026-11-15)

- The packages are ready for npmjs: each has its full description, keywords, homepage, repository, bugs, author, license, `exports` and `sideEffects`, and its own README with the Primal mark, install, a 30-second example and links back. `@mycelium-llc/primal-css` and `@mycelium-llc/primal-angular` name the Primal packages they need as peer dependencies.
- Publishing uses npm Trusted Publishing: a release tag publishes from GitHub Actions with provenance and no stored npm token. Each package's first version is published by hand, once (`docs/publishing.md`).
- The Primal mark is served at https://primal.myceliumllc.dev/brand/primal-mark.png for the READMEs.
- The adapter's README no longer says "Private until Primal 1.0.0".

## 1.0.0 — Open to everyone (2026-11-14)

Primal goes public: the packages, named `@mycelium-llc/primal-*` (*corrected in 1.1.1: this said they were on npm, and they were not*), the MIT license, a landing page with a starter and a fork guide, and an acceptance app built from Primal alone.

## 0.9.0 — Every element keeps its promise

2026-11-03. Every primitive, cell and surface documents its contract, kept as framework-independent data next to the code, with the documentation generated from it.

## 0.8.0 — Whole places to work in (shipped together in 0.9.0)

2026-11-03. Reference surfaces show how cells combine into complete journeys, so a new project starts from working places rather than parts.

## 0.7.0 — Things look like what they are (shipped together in 0.9.0)

2026-11-03. Content, information and layout components say what things are and how they stand, and the first cells do whole jobs end to end.

## 0.6.0 — You always know where you are (shipped together in 0.9.0)

2026-11-03. Moving around and opening things on top follow written rules: navigation only moves, each top layer keeps its claim, and focus is never lost.

## 0.5.0 — Every action answers (shipped together in 0.9.0)

2026-11-03. Actions and their feedback follow one written behaviour model, so every action is acknowledged, its outcome is specific, and its weight matches what it did.

## 0.4.0 — Magma by default (shipped together in 0.9.0)

2026-11-03. Primal's default primary is Mycelium Magma (#E61924) on the brand's ink and white, with a full palette derived from that one colour.

## 0.3.0 — Fields that never leave you guessing (shipped together in 0.9.0)

2026-11-03. Every native form element is covered by a field primitive with one contract: label, description, required or optional, disabled, read-only, error, keyboard.

## 0.2.0 — Plain HTML reads right

2026-10-20. Anything written as plain HTML or Markdown is readable, well spaced and accessible with no classes, and every element of the standard has a decided outcome.

## 0.1.0 — A base you can make your own

2026-10-20. Primal exists as a neutral foundation whose whole look is set by tokens, so it works as it is and any future Mycelium design system starts from it.
