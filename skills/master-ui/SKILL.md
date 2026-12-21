---
name: master-ui
description: Build, edit, review and customize interfaces with Master UI, the native HTML and CSS component library for Master CSS. Use in a project that imports @master/ui or links its stylesheet, when choosing a component, writing its markup, theming, giving a component a project's own material the first time it is used, deciding whether to override or own a component, or adding a component the library does not have. Do not introduce Master UI into a project that uses another component library without a request.
license: MIT
metadata:
  author: master-co
  version: "1.1"
  compatibility: "@master/ui with contracts (contract.schema.json); Master CSS 2.1.9 or later, or the standalone stylesheet."
---

# Master UI

Master UI is a contract and a default implementation of it. The contract of a component is its classes, the element each goes on, the states its stylesheet draws from native and ARIA attributes, its public custom properties and the smallest correct markup. The implementation is one stylesheet in the Moonstone / Obsidian theme. Write to the contract; change the implementation only through the steps in [customizing](references/customizing.md).

## Establish the project

- How the library arrives, which is one route and never two (see [Load the stylesheets one way](#load-the-stylesheets-one-way)): all of it from one stylesheet, `@import '@master/ui'` after `@import '@master/css'` or the project's own entry `ui/index.css` (written by `master-ui init`) in its place; one module import per stylesheet, `import '@master/ui/components/<name>.css'`; or the compiled `standalone.css` in a project without Master CSS. With the compiled file there are no utilities: lay out with the project's own CSS.
- What the project owns: `master-ui.json` lists the owned components (`owned`) and the framework components it added (`components`); their source and contracts are in its `directory` (`ui/` by default), and `contracts` may name more of the project's own contracts. An owned contract replaces the library's. Read it before using that component.
- The theme: a file imported after the library, or `@theme` overrides in the app stylesheet. Read it before choosing a token.
- The material: `material` in `master-ui.json` says the project has a material of its own (a paper, a brand's surfaces, its own type) and names where it is: `stylesheets`, the files that give components the project's face; `samples`, the page or the files that show each component in it; `adopted`, the components already designed for it. Read the stylesheets and the samples before writing any component's markup, and follow [First use in a project's material](#first-use-in-a-projects-material) for every component not in `adopted`. A project whose instructions describe a material of its own but whose `master-ui.json` names none should get one: ask before adding it.
- The viewport: fields keep their 14px type on touch screens, so the page caps its scale on iOS, where a reader can still pinch to zoom, to stop iOS zooming onto a focused field. If the head lacks the short script of `https://ui.master.co/guide/installation#set-the-viewport`, add it after the viewport tag. Do not raise a field's type to 16px instead.
- The project's own instructions and nearby components come first. Match what is already there.
- The version: Master UI follows semantic versioning, so only a major release renames or removes a class, a token or an export, and a minor or patch release can still retune how a component looks. Read contracts from the installed package (`npx master-ui contract` does), not from memory. After an upgrade run `npx master-ui check` and `npx master-ui status`, and fix what they report.

## Load the stylesheets one way

A CSS `@import` is an include, not a module: a stylesheet that two files import, or that arrives with the whole library and again on its own, is written into the output twice, and which copy comes last changes from page to page. A bundler loads a module import once, however many modules name it. So a project takes one route and keeps to it.

- **An application: the whole library, once.** One line, `@import '@master/ui';`, in one stylesheet, and nothing else in the project imports a stylesheet of the library. A project that ran `master-ui init` has `ui/index.css` in place of that line; it is then the one source, and the only stylesheet that imports the others.
- **An application that loads on demand: one module import per stylesheet.** `import '@master/ui/components/<name>.css'` (or `layouts/<name>.css`) in the module that renders the component, for every class its markup uses. The theme, `@import '@master/ui/theme.css'`, stays in the app stylesheet after the preset.
- **Declare the layers in the document for module imports.** Put `<style>@layer theme, base, defaults, components, utilities;</style>` in the page's head before any stylesheet. That sets the order even if a route's component styles arrive before the preset.
- **Never both.** Do not add a module import of one stylesheet to a project that imports the whole library, or the whole library to a project that imports stylesheets one by one.
- **Never a CSS `@import` of one component.** No stylesheet of the project writes `@import '@master/ui/components/<name>.css'`, in a `.css` file or in a `<style>` block. Only the entry does: the package's own, or `ui/index.css`.
- **A library built on Master UI imports per stylesheet, from its modules.** An application that uses such a library is therefore on that route too: it imports each stylesheet it uses from its own modules and does not write `@import '@master/ui'`. Before adding either import, look at what the project's dependencies already import.
- **A rule of the project does not depend on the order of the bundle.** A build does not promise that the order of module imports is the order of the CSS, and it does not have to: every rule of the library is in `components.ui`, a layer inside `components`, so a project rule in `@layer components` wins over a component wherever its stylesheet lands and whatever the two specificities are. Never double a class or lengthen a selector to win. [Customizing](references/customizing.md) says what such a rule may declare and what follows from the layer.

`npx master-ui check` reports the three ways this goes wrong: `stylesheet-import`, `mixed-imports` and `repeated-import`.

## Read the contract before writing markup

Never write a component's markup from memory, and never invent a class.

- `npx master-ui contract <name>` prints one contract; a class name works as the name (`master-ui contract btn-primary`). `npx master-ui list` prints every contract in one line each.
- Without a shell: `https://ui.master.co/components/<name>.md`, and the index at `https://ui.master.co/llms.txt`.
- With the Master CSS MCP server, use its contract tools when `tools/list` shows them.

Then:

- Put each class on the element the contract names. A component is a class on a native element: a button is a `<button>`, a dialog is a `<dialog>`, a switch is `<input type="checkbox" role="switch">`.
- A modifier goes with its base on the same element; a part goes inside its root.
- Mark a state with the attribute the contract lists (`disabled`, `aria-pressed="true"`, `aria-selected="true"`, `open`). Never add a class for a state.
- Give every control an accessible name. An icon-only button needs `aria-label`.
- Icons are [Master Icons](https://ui.master.co/components/icon#master-icons) unless the project names another set. Never invent a name: look it up with `node node_modules/@master/icons/skills/master-icons/scripts/search.mjs "<words>"`. Pick the drawing by the size the component gives the icon (16 up to 17px, 20 for 18 to 22px, 24 above), import that native drawing (`@master/icons-react/native/16/soft/search`, or the SVG in HTML) and put `icon` on it.
- An icon keeps the stroke its drawing carries; never set `stroke-width` in CSS. `--icon-stroke` replaces it for a set of plain line icons. See [Icon stroke](https://ui.master.co/components/icon#stroke).
- Lay out with Master CSS utilities in the markup. Utilities win over component classes, so one instance needs no override.
- Overlays use the platform: `<dialog>` opened with `command="show-modal"` and `commandfor`, a `popover` opened with `popovertarget`, a tooltip with `popover="hint"` and `interestfor`. Add no positioning, dismissal or focus-trapping script.
- When the contract says `"script": "required"` or names a `behavior`, attach the reference script: `import { combobox } from '@master/ui/behaviors/combobox.js'`, then `combobox(element)`. `attach()` from `@master/ui/behaviors` attaches every pattern in a document. In React, Svelte or Vue, use the framework component instead, as below.

## In React, Svelte or Vue

Read [frameworks](references/frameworks.md) before writing a component in one of them. In short:

- Most of the library is the same markup, in the framework's syntax: `className`, `htmlFor`, `tabIndex` and `popoverTarget` in JSX, and the invoker attributes spread as the [frameworks](references/frameworks.md) table shows; nothing else changes. Do not wrap a class in a component to rename it: `<Button variant="primary">` hides `btn btn-primary` from the checker and from the next reader. Wrap markup only when the project already does, and keep the contract's classes as literal strings.
- Thirty-nine patterns hold state and have a component to copy: avatar, calendar, carousel, chart, color-picker, combobox, command, compare, copy, cropper, dial, dialog, editable, field, gantt, gradient, kanban, listbox, log, menu, otp, panel, player, popover, qr, schedule, signature, sortable, splitter, stepper, tabs, tags, toast, toolbar, tooltip, tour, transcript, tree, wheel. `npx master-ui add <name>` copies it into `ui/`; `npx master-ui add` lists them. Look in `ui/` first: the project may already have it, edited.
- Never write the keys, the focus or the state attributes of one of those patterns in a component. They are in `@master/ui/behaviors`; the component gives the behavior a root and passes the value.

## Build a screen from the library

Before writing a new screen, a tool or a large part of one, list its parts: each thing the reader reads or operates, such as a result figure, a list the reader orders, a set of options, a file picker, a section that opens, a message. Give each part a contract: `npx master-ui list`, [choosing](references/choosing.md) and the project's own components that are written on a contract. Write the list where the work is planned, one line a part, and keep it to the end.

- A part with no contract says why: no component does that job, and it is an arrangement of components and utilities, or a component the project writes (see [Add what the library does not have](#add-what-the-library-does-not-have)).
- Reuse a component of the project's own only when it renders a contract. One that redoes a pattern the library has (moving an item up and down instead of `sortable`, a box painted as a tray instead of `tray`, a result figure instead of `stat`) is a defect to report, not a precedent to copy: build the new part on the contract and say which component should move to it.
- A part whose contract the project has not adopted is designed first, as below, before the screen uses it.

## First use in a project's material

A project with a material of its own designs each component once, the first time it uses it, and then uses it like any other. This is the step that makes a component look as if the project drew it. It applies when `master-ui.json` has `material`; `npx master-ui check` then reports a component used before it was adopted (`first-use`) and an adopted one no sample shows (`unsampled`), and both are errors. A project that has cleared its rules that redraw components runs `npx master-ui check --strict`, so a new one fails too.

1. Read the contract (`npx master-ui contract <name>`): its parts, its states, its public custom properties, and the stylesheet's own rules for what it draws in each state.
2. Decide its face in the project's terms: which of the project's surfaces, inks, radii, type and spacing it takes, at rest and in every state the contract lists. Write it with the lower steps of [customizing](references/customizing.md): a token set in a scope, a public property on the component's class or a class of the project's own beside it, a theme recipe. Put it in the files `material.stylesheets` names.
3. When a part of that face cannot be reached through tokens and public properties, stop and choose: own the component (`npx master-ui own <name>`) and change its copy, or keep the library's face for that part and report the token or property Master UI lacks. Never redraw it from outside.
4. Show it in the samples (`material.samples`) with the project's real implementation: every state its contract lists, in light and dark, at a narrow width.
5. Add its name to `material.adopted`, then use it in the screen.

Later uses read the samples and use the component as it is; the face is already there. Layouts own no material and are never adopted. A component the project wrote with a contract of its own is its material already.

## Choose the component

Read [choosing](references/choosing.md) when more than one component could do the job: an overlay, a message, a choice among options, a number, navigation, a set of records. Each contract's `use` and `instead` say the same for one component.

Read [charts](references/charts.md) before drawing numbers: which form does the job, how a chart is written from its series, and how its colors are given.

A block or a page is markup, not a class: copy it from `https://ui.master.co/blocks/<slug>.md` or `/pages/<slug>.md` and edit the copy. A layout class (`auto-grid`, `bento`, `masonry`, `breakout`, `sticky-stack`, `sticky-foot`, `form`, and the frames `page` and `shell`) has a contract like a component's: read `https://ui.master.co/components/<name>.md`, or `/pages/page.md` and `/pages/app-shell.md` for the frames.

## Change how something looks

Read [customizing](references/customizing.md) before overriding anything. In short, take the lowest step that works:

1. A utility on the one element.
2. A theme token, for everything that reads it.
3. A public custom property of the component, set on the element that has the class.
4. A theme file, for another material.
5. Own the component's source, when the change is to its structure, its states or its behavior.

Color has four jobs, and chrome is neutral by default. A status (done, failing) is a tone such as `badge-success`, always with words. A category of data (a project, a calendar, a label) is a `category-<name>` class on the row, card or event, read only by `badge-category`, `chip-category`, `schedule-event-category`, `icon-frame-category` and the marks of a `chart`, and always beside the category's name. A color that is the data itself goes in a `swatch`. The brand color stays on `btn-brand`, once per view. Never tint a button, a field or a dialog with a category, and never use `category-red` for a danger.

A project rule may select a library class only to set its public custom properties, tokens, and where the component stands. Never write one that redeclares or undoes what the stylesheet declares, never raise specificity or use `!important` to win (a rule in `@layer components` already wins over the library's `components.ui`, and an `!important` there loses to one in the inner layer), and never restyle a component by its private custom properties. A class of the project's own on the component's element counts as the component's class. `npx master-ui check` reports such a rule (`material-override`), and a box painted with the theme's surface tokens and an edge or a corner of its own (`hand-made-material`), which is a sheet, a tray, a well or a card made by hand.

## Add what the library does not have

First check that it is not there under another name: `master-ui list`. Then decide what it is. Something with a material, a state, a platform behavior or a geometry its pieces share is a component: write one stylesheet in `@layer components` with class selectors only, tokens only, states from attributes, and write its contract beside it in the project's `ui/` directory so the checker and the next agent know it. A component written this way is the project's: its rules may draw it anywhere, and in a project's material it is adopted by being written. Anything else is an arrangement: write it with utilities and existing components, and add no class.

Use the `master-design` skill, when it is installed, for design judgment. [Master UI’s design guide](https://ui.master.co/guide/design) explains the default design choices; the installed UI contracts and theme remain the source for exact classes, behavior and token values.

## Verify

- `npx master-ui check` reports markup that breaks a contract: a modifier without its base, a part outside its root, two classes of one group on an element (two sizes), a class on the wrong element, a missing attribute or name, a class that looks like one of the library's but is in no contract. It also reads the project's stylesheets and modules for how they load the library: a CSS `@import` of one component (`stylesheet-import`), the whole library beside a module import of one stylesheet (`mixed-imports`), and the whole library imported in two places (`repeated-import`, a warning: two imports that never reach the same page are fine). It reads the project's stylesheets and the `<style>` of its templates for a rule that redraws a component (`material-override`, a warning, an error with `--strict`) and a surface painted by hand (`hand-made-material`, a warning). Five more warnings are about things that change nothing on screen and say nothing about it: a token set for a region that is no `scope` (`unscoped-token`), half of a face (`half-pair`), a value for more contrast set below the root, where its token is not declared (`unread-contrast`), `aria-busy` on a component that draws nothing for it (`busy-undrawn`) and an `<svg>` without the `icon` class in a part that tunes its icon (`bare-icon`). With a material, it reports a component used before it was adopted (`first-use`) and an adopted one no sample shows (`unsampled`). Fix every error; read each warning.
- Run the project's Master CSS lint for utilities.
- In a browser, check each state the change touches (rest, hover, focus-visible, pressed, disabled, invalid, open), in light and dark, at a narrow width, and with the keyboard alone for anything interactive.
- Report what was checked and what was not.
