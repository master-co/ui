---
name: master-ui
description: Build, edit, review and customize interfaces with Master UI, the native HTML and CSS component library for Master CSS. Use in a project that imports @master/ui or links its stylesheet, when building a screen, choosing a component, writing its markup, theming, giving a component a project's own material the first time it is used, deciding whether to override or own a component, or adding a component the library does not have. Do not introduce Master UI into a project that uses another component library without a request.
license: MIT
metadata:
  author: master-co
  version: "1.2"
  compatibility: "@master/ui with contracts (contract.schema.json); Master CSS 2.1.9 or later, or the standalone stylesheet."
---

# Master UI

Master UI is a contract and a default implementation of it. The contract of a component is its classes, the element each goes on, the states its stylesheet draws from native and ARIA attributes, its public custom properties and the smallest correct markup. The implementation is one stylesheet in the Moonstone / Obsidian theme. Write to the contract; change the implementation only through the steps in [customizing](references/customizing.md).

Never write a component's markup from memory, and never invent a class. The installed package answers, offline and for the version the project has:

| Command | Answers |
| --- | --- |
| `npx master-ui find <the job in words>` | Which component, chart, block or page does it: `find invite a teammate`, `find date picker` |
| `npx master-ui example <name>` | Ready markup: a whole block or page (`example members`, `example page/dashboard`), or one use of a component, by its name or by a class (`example table stack`, `example table-stack`), with the names of the others |
| `npx master-ui read <name…>` | The contract as text: what it is for, where each class goes, states, properties, what its script or its React, Svelte or Vue component takes, example. A class name prints its part of the contract |
| `npx master-ui check --strict` | What is wrong with the markup and the utilities, and what to write instead |

Read a contract as you reach its part of the screen: a long one (`table`, `input`, `dialog`, `chart`) by itself, which prints it whole, and short ones two to four at a time. Run one of these commands in each shell call, since a shell shows an agent about 30,000 characters and cuts the rest; `example <name> --icons=names` leaves the drawings out while you read a structure, and `--files` prints a block's scripts alone. `contract <name>` prints the same contract as JSON, for a program. An older package has only `list` and `contract`. Without a shell, read `https://ui.master.co/llms.txt` and the pages it links; with the Master CSS MCP server, use its contract tools.

## Establish the project

- **How the library arrives**, which is one route and never two: `@import '@master/ui'` once after `@import '@master/css'` (or the project's own `ui/index.css` in its place), or one module import per stylesheet, or the compiled `standalone.css` in a project without Master CSS, which has no utilities. A project that is already set up needs nothing. Read [loading](references/loading.md) before adding or changing an import.
- **What the project owns.** `master-ui.json` lists the owned components (`owned`) and the framework components it added (`components`); their source and contracts are in its `directory` (`ui/` by default), and an owned contract replaces the library's. The commands above read them.
- **The theme**: a file imported after the library, or `@theme` overrides in the app stylesheet. Read it before choosing a token. The page follows the system's light or dark scheme by itself; `data-theme="light"` or `"dark"` on `<html>` pins one, which is all a theme switch sets.
- **The material**: when `master-ui.json` has `material`, the project draws components with a face of its own. Read [material](references/material.md), then its `stylesheets` and `samples`, before writing any component's markup. A project whose instructions describe a material of its own but whose `master-ui.json` names none should get one: ask before adding it.
- **The viewport**: fields keep their 14px type on touch screens, so the page keeps iOS from zooming onto a focused field; a reader can still pinch. If the head lacks this script, add it after the viewport tag, and never raise a field's type to 16px instead:

  ```html
  <script>
    if (CSS.supports('-webkit-touch-callout', 'none')) {
      const viewport = document.querySelector('meta[name="viewport"]')
      if (viewport) viewport.content += ', maximum-scale=1'
    }
  </script>
  ```
- The project's own instructions and nearby components come first. Match what is already there.
- Only a major release renames or removes a class, a token or an export. After an upgrade run `npx master-ui check` and `npx master-ui status`, and fix what they report.

## Build a screen from the library

1. **Start from a block or a page when one does the job.** `npx master-ui find` lists them beside the components, and `npx master-ui example <name>` prints one whole. Take its structure, its spacing and its order of things, then put in the project's data, words and handlers, and drop what the screen does not need. It has already answered how the parts stand together on a phone, what is empty, busy or wrong, and what each control is called.
   - Blocks: account-menu, activity-feed, address-book, agenda, agent-approval, agent-run, ai-chat, alert-rule, answer-compare, answer-feedback, api-keys, api-playground, app-download, appointment, approval, article-list, article-opening, assistant-memory, assistant-settings, audit-log, authorize, automation, backups, billing-details, billing-summary, budget, bulk-edit, bundle, calculator, call-controls, cancel-plan, careers, cart, case-study, change-plan, change-review, changelog, chart-card, choice-cards, code-showcase, comments, company-history, comparison, condition-groups, contact, conversion-funnel, cookie-consent, cta, date-filter, delete-account, delete-confirm, delivery-options, domain-verification, edit-order, email-preferences, empty-state, event-detail, event-schedule, expenses, export, faq, feature-bento, feature-flags, features, file-upload, filter-bar, footer, form-builder, form-responses, gallery, gift-card, glossary, goals, header, help-widget, hero, how-it-works, image-generation, import-mapping, incident, integrations, invitation, invoice, ip-allowlist, issue-detail, job-run, knowledge-sources, kpi-cards, leaderboard, line-items, linked-accounts, locations, log-viewer, logo-cloud, mail-list, media-library, meeting-notes, meeting-poll, members, merge-records, messaging, model-picker, moderation, needs-attention, newsletter, notification-inbox, notification-settings, offers, order-confirmation, order-history, order-tracking, page-header, passkeys, password-reset, past-due, payment-methods, payment-schedule, permissions, preferences, press-kit, pricing, product-compare, product-list, product-tour, profile-form, prompt-library, question-answers, recommendations, recurrence, referral, registration, retention, return-request, reviews, roadmap, save-bar, saved-views, schedule-view, search, send-document, sessions, setup-guide, share, shifts, shortcuts, sidebar, sign-in, sign-request, single-sign-on, stats, stock-levels, subscription, support-conversation, survey, table-view, tasks, team, testimonials, time-off, timesheet, traffic-sources, translations, trial, trust, two-factor, usage-limits, variables, variant-picker, version-history, video-hero, voice-mode, waitlist, webhooks, wishlist, working-hours, workspace-switcher.
   - Pages: about, analytics, app-shell, article, assistant, billing, blog, board, calendar, catalog, centered, checkout, coming-soon, customer, dashboard, docs, document, error, files, help-center, holy-grail, inbox, job, landing, master-detail, multi-step, onboarding, page, pricing, product, profile, project, results, settings, shop-checkout, status, studio, terms.
2. **List the parts**: each thing the reader reads or operates, such as a result figure, a list the reader orders, a file picker, a section that opens, a message. Give each part a contract with `find`, [choosing](references/choosing.md) and the project's own components that are written on a contract. Write the list where the work is planned, one line a part, and keep it to the end.
3. **Frame it.** A site or a document stands in `page`, a tool with a sidebar in `shell`; both have a contract. Regions inside are utilities, or `auto-grid`, `bento`, `masonry`, `form` and the other layout classes. A view whose list and detail, or whose conversation and composer, scroll by themselves is `example page/app-shell fixed`.
4. **Write it, then check it** as [below](#verify), one region at a time rather than the whole screen at the end.

- A part with no contract says why: no component does that job, and it is an arrangement of components and utilities, or a component the project writes (see [Add what the library does not have](#add-what-the-library-does-not-have)).
- Reuse a component of the project's own only when it renders a contract. One that redoes a pattern the library has (moving an item up and down instead of `sortable`, a box painted as a tray instead of `tray`, a result figure instead of `stat`) is a defect to report, not a precedent to copy: build the new part on the contract and say which component should move to it.
- Finish the states the reader will meet: nothing yet (`empty`), on its way (`skeleton`, `busy`), failed (`alert`, `field-error`), done (`toast`), and the longest name and the largest number the data can hold.

## Write the markup

- Put each class on the element the contract names. A component is a class on a native element: a button is a `<button>`, a dialog is a `<dialog>`, a switch is `<input type="checkbox" role="switch">`.
- A modifier goes with its base on the same element; a part goes inside its root. Two roots do not share an element: `table-grid` replaces `table`, it does not join it.
- Mark a state with the attribute the contract lists (`disabled`, `aria-pressed="true"`, `aria-selected="true"`, `open`). Never add a class for a state.
- Give every control an accessible name. An icon-only button needs `aria-label`; a control with words of its own needs none, and one that says more begins with those words.
- Icons are [Master Icons](https://ui.master.co/components/icon#master-icons) unless the project names another set. Never invent a name: take it from an example (`data-icon="16/plus"` is `plus`), or look it up with `node node_modules/@master/icons/skills/master-icons/scripts/search.mjs "<words>"`. Pick the drawing by the size the component gives the icon (16 up to 17px, 20 for 18 to 22px, 24 above), and put `icon` on it: in React `import SearchIcon from '@master/icons-react/native/16/soft/search'` (a default export; `-svelte` and `-vue` have the same paths), in HTML the `<svg>` of `node_modules/@master/icons/icons/16/soft/search.svg`, pasted whole; a script imports it as `@master/icons/svg/16/soft/search.svg` (`?raw` in Vite). An `<svg data-icon="16/search">` left empty draws nothing. It keeps the stroke it is drawn with: never set `stroke-width` in CSS (`--icon-stroke` is for a set of plain line icons).
- A form's rules are the browser's own: `required`, `type`, `minlength`, `pattern`. `:user-invalid` then draws the field and shows its `field-error` with no script, and submitting focuses the first field that is wrong. The sentence says how to fix it. When a field can be wrong in several ways, write the sentence for the one that is (`field.validity.valueMissing`, `tooShort`, `typeMismatch`) on `invalid` and `input`; a rule of the page's own goes through `setCustomValidity`, and what a server refuses through `aria-invalid="true"`, taken off at the next input.
- Overlays use the platform: `<dialog>` opened with `command="show-modal"` and `commandfor`, a `popover` opened with `popovertarget`, a tooltip with `popover="hint"` and `interestfor`. Add no positioning, dismissal or focus-trapping script.
- A pattern whose script is `required`, or that names a behavior you want, gets its reference script: `import { combobox } from '@master/ui/behaviors/combobox.js'`, then `combobox(element)`. `attach()` from `@master/ui/behaviors` attaches every pattern in a document. In React, Svelte or Vue, use the framework component instead, as below.

## Lay out with utilities

Arrange with Master CSS utilities in the markup; they win over component classes, so one instance needs no override. A utility is spelled one way, and **one that is misspelled draws nothing and fails no build**: only `npx master-ui check` says so.

| Write | Not |
| --- | --- |
| A keyword or a token after a dash: `flex-col`, `gap-md`, `w-full`, `items-center`, `justify-between`, `text-sm`, `font-medium` | `flex:col`, `gap:md`, `w(full)`, `ai-center`, `jc-space-between` |
| A number in parentheses, in pixels and without a unit: `w(320)`, `max-w(720)`, `min-w(0)`, `p(10)`, `grid-cols(3)` | `w(20rem)`, `w-80`, `min-w-0`, `p-2.5`, `grid-cols-3` |
| Anything else as a declaration in parentheses, `_` for a space: `(flex:1)`, `(height:70dvh)`, `(grid-template-columns:1fr_20rem)`, `(font-variant-numeric:tabular-nums)`, `(--card-pad:1rem)` | `flex-1`, `h(70dvh)`, `tabular-nums`, `overflow:hidden`, `[--card-pad:1rem]` |
| Text color with `fg-`, surfaces with `bg-`, lines with `b-`, corners with `r-`, a start and an end margin as `mxs-sm` and `mxe-sm`: `fg-text-strong`, `fg-text-muted`, `bg-surface-base`, `bt(1) bt-solid b-line-hair`, `r-md` | `text-muted`, `fg:text-muted`, `border-t`, `rounded-md`, `me-sm` |
| A state, then a condition, at the end: `underline:hover`, `flex-row@md`, `hidden@container(--max-sm)` inside a `container-inline` | `hover:underline`, `md:flex-row` |

- Space: `3xs` 4px, `2xs` 6, `xs` 8, `sm` 12, `md` 16, `lg` 24, `xl` 32, `2xl` 48, `3xl` 64.
- Viewport widths: `@3xs` 480px, `@2xs` 600, `@xs` 768, `@sm` 834, `@md` 1024, `@lg` 1280, `@xl` 1440; `@max-md` is below one. Markup starts as the phone's and adds what a wider screen has. A component that stands in columns of different widths follows its container instead: `@container(--md)`.
- Container sizes, for `@container(--sm)` inside a `container-inline` or a component that is a container: `--xs` 20rem, `--sm` 24, `--md` 28, `--lg` 32, `--xl` 36, `--2xl` 42, `--3xl` 48, `--4xl` 56, `--5xl` 64; `--max-sm` is below one. Any other is `@container(width>=45rem)`, with the word `width` and a unit.
- Type: `text-xs` 12px, `text-sm` 14 (what an interface is set in), `text-md` 16, `text-lg` 18, `text-xl` 20, `text-2xl` 24, `text-3xl` 32; there is no `text-base`. Weights are `font-regular`, `font-medium` and `font-semibold`.
- The `hidden` attribute takes any component off the page. **A utility wins over everything else that hides an element**: `flex` or `grid` shows a closed popover or dialog, and a `shell-sidebar` on a phone. Arrange an element inside it, or give the utility the state: `grid:popover-open` on a popover, `grid:open` on a dialog. Before Master CSS 2.3.2 a utility wins over the attribute too: there, add `hidden[hidden]` beside `flex`.
- `table`, `table-row` and `table-cell` are utilities as well as the table's classes, so they undo the grid of a `table-grid`; and the class `hidden` alone does nothing on an element with `table-cell`; the attribute does, from Master CSS 2.3.2.
- A table of more than three columns needs an answer for a phone: rows that restack (`example table stack`) when the rows are read one by one, with Select all offered again above them since the headings leave, a scroll area with a pinned first column (`example table pinned`) when columns are compared.
- Cards in one row are of one height. Pair parts that are about as tall as each other, let a short one hold a second small part, or start them at the top with `items-start`; a card stretched beside a long table is mostly empty.
- Short facts stay on one line: `whitespace-nowrap` on a date, an amount, a time ago and a status in a table.

## In React, Svelte or Vue

Read [frameworks](references/frameworks.md) before writing a component in one of them. In short:

- Most of the library is the same markup, in the framework's syntax: `className`, `htmlFor`, `tabIndex` and `popoverTarget` in JSX, and the invoker attributes spread as the [frameworks](references/frameworks.md) table shows; nothing else changes. Do not wrap a class in a component to rename it: `<Button variant="primary">` hides `btn btn-primary` from the checker and from the next reader. Wrap markup only when the project already does, and keep the contract's classes as literal strings.
- Forty-seven patterns hold state and have a component to copy: avatar, barcode, calendar, carousel, cascader, chart, color-picker, combobox, command, compare, composer, copy, cropper, dial, dialog, editable, emoji, field, gantt, gradient, hold, kanban, listbox, log, menu, otp, pan-zoom, panel, password, player, popover, qr, schedule, signature, sortable, splitter, stepper, tabs, tags, toast, toolbar, tooltip, tour, transcript, transfer, tree, wheel. `npx master-ui add <name…>` copies them into `ui/`; `npx master-ui add` lists them. Look in `ui/` first: the project may already have it, edited.
- Never write the keys, the focus or the state attributes of one of those patterns in a component. They are in `@master/ui/behaviors`; the component gives the behavior a root and passes the value.

## Choose the component

Read [choosing](references/choosing.md) when more than one component could do the job: an overlay, a message, a choice among options, a number, navigation, a set of records. Each contract says the same for one component, under "Something else when".

Read [charts](references/charts.md) before drawing numbers: which form does the job, how a chart is written from its series, and how its colors are given.

## Change how something looks

Read [customizing](references/customizing.md) before overriding anything. In short, take the lowest step that works:

1. A utility on the one element, for where it stands and how much room it takes. A color on a control, a radius or a tray's padding [undoes what the component does](references/customizing.md#what-a-utility-may-change).
2. A theme token, for everything that reads it.
3. A public custom property of the component, set on the element that has the class.
4. A theme file, for another material.
5. Own the component's source, when the change is to its structure, its states or its behavior.

Color has four jobs, and chrome is neutral by default. A status (done, failing) is a tone such as `badge-success`, always with words. A category of data (a project, a calendar, a label) is a `category-<name>` class on the row, card or event, read only by `badge-category`, `chip-category`, `schedule-event-category`, `icon-frame-category` and the marks of a `chart`, and always beside the category's name. A color that is the data itself goes in a `swatch`. The brand color stays on `btn-brand`, once per view. Never tint a button, a field or a dialog with a category, and never use `category-red` for a danger.

A project rule may select a library class only to set its public custom properties, tokens, and where the component stands. Never write one that redeclares or undoes what the stylesheet declares, never raise specificity or use `!important` to win (a rule in `@layer components` already wins over the library's `components.ui`, and an `!important` there loses to one in the inner layer), and never restyle a component by its private custom properties. A class of the project's own on the component's element counts as the component's class. `npx master-ui check` reports such a rule (`material-override`), and a box painted with the theme's surface tokens and an edge or a corner of its own (`hand-made-material`), which is a sheet, a tray, a well or a card made by hand.

## Add what the library does not have

First check that it is not there under another name: `npx master-ui find`, then `npx master-ui list`. Then decide what it is. Something with a material, a state, a platform behavior or a geometry its pieces share is a component: write one stylesheet in `@layer components` with class selectors only, tokens only, states from attributes, and write its contract beside it in the project's `ui/` directory so the checker and the next agent know it. A component written this way is the project's: its rules may draw it anywhere, and in a project's material it is adopted by being written. Anything else is an arrangement: write it with utilities and existing components, and add no class.

Use the `master-design` skill, when it is installed, for design judgment. [Master UI’s design guide](https://ui.master.co/guide/design) explains the default design choices; the installed UI contracts and theme remain the source for exact classes, behavior and token values.

## Verify

1. `npx master-ui check --strict` after each region, until it is clean. Fix every error and read each warning; each says what to write instead. What it finds: markup that breaks a contract, a class that nothing defines and so draws nothing (`undefined-class`), an element that should be hidden and never is (`never-hidden`), a utility that undoes a component's states, corner or inset (`lost-state`, `lost-corner`, `lost-inset`), the library loaded twice or not at all, a project rule that redraws a component, and an attribute or a token that changes nothing where it stands.
2. The project's type check and build. Neither reads classes, so passing them says nothing about how the page looks.
3. In a browser, when there is one: each state the change touches (rest, hover, focus-visible, pressed, disabled, invalid, open), in light and dark, at a phone's width, and with the keyboard alone for anything interactive. Look at the whole screen once for what no checker reads: a column that collapsed, a control stretched across its row, words that wrap one to a line.
4. Report what was checked and what was not.
