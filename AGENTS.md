# Master UI AI Instructions

Master UI publishes native HTML and CSS components for Master CSS v2, a contract for each of them, and the layouts, blocks and pages built from them. It is a contract and a default implementation: people and coding agents write to the contract; the stylesheet, the theme and the behavior are what a project may retune, replace or own. Keep shared policy here.

## Layout

- `packages/ui` is `@master/ui`. The source is CSS: `master.css` imports `theme.css` first, then every `components/<name>.css`, then the few `layouts/<name>.css`, and consumers import it after `@import '@master/css'`. Beside each stylesheet is its contract, `<name>.json`, following `contract.schema.json`. `themes/` holds other themes (`paper.css`, `porcelain.css`), `behaviors/` the reference scripts for patterns with no native element, `frameworks/<react|svelte|vue>/` the framework components for the patterns that hold state with `frameworks/manifest.json` listing them, `check/` the contract checker and `bin/master-ui.js` the command that reads contracts, checks markup and copies a component's source or a framework component into a project. `bun run build` (in `packages/ui`, and before packing) writes `dist/`: the library compiled to plain CSS (`standalone.css`, `themes/*.css`, `base.css`), `contracts.json`, `theme.json` and the behaviors' types (`behaviors/*.d.ts`, read from their JSDoc). `dist/` is not committed. `README.md` and `packages/ui/README.md` are one short text, the second for npm, so its links are absolute: what the library is, one example, how to install it and where to read on. Reference belongs to the site and the contracts.
- `skills/master-ui` is the public skill for projects that use Master UI (`npx skills add master-co/ui --skill master-ui`). It is written for a consumer's agent, not for this repository; keep it true to the contracts, the CLI and the customization steps.
- `site` is the documentation site on `@master/internal-site` (Astro 7, Svelte 5, Master CSS 2). Pages live in `site/content/<section>/<slug>/content.mdx` with a sibling `metadata.ts` (`define()` from `@master/internal-site/utils/metadata`). `scripts/prepare.ts` writes one sidebar per section (`.categories/<section>.json`) and the search index before dev, build and type checks, then runs `scripts/exports.ts`, which builds the package and writes what programs read into `public/`: `llms.txt`, every page as Markdown (a component's page is written from its contract), `contracts.json`, `theme.json`, the compiled CSS and a registry in the shadcn format under `r/`. None of that is committed. The guide, components, charts, blocks and pages each have a sidebar of their own; none lists another section's pages.
- The site has four library sections beside the guide: `content/components`, `content/charts`, `content/blocks` and `content/pages`, listed in `site/components/catalog.ts` (`components`, `charts`, `blocks`, `pages`). `content/charts` holds one page to a form the `chart` component draws (`/charts/line`, `/charts/donut`), grouped in its sidebar by what a reader has to see; the component's own page, `/components/chart`, holds what every form shares: how it is drawn, the readout, the keys, the legend, the colors, every option and the contract. The components' `Layouts` category holds the layout tier that arranges a room: the arrangements, written with utilities, and the layout classes `auto-grid`, `bento`, `masonry`, `breakout`, `sticky-stack` and `form`. A page is a whole screen on one of the two frames, `page` and `shell`, whose classes are documented on the page of that name and on the app shell; `pageOfContract()` in the catalog says where a contract's page is. The retired `/layouts` URLs are sent to their new homes by `site/public/_redirects`. Component docs use `site/components/ComponentPreview.astro` (isolated preview compiled from the published `@master/ui` source; `stylesheet="paper"` or `"porcelain"` compiles a theme after it), `ComponentSource.astro` and `ContractTable.astro`, which writes the Classes and Custom properties tables from the contract so a page never repeats it; blocks, pages and layouts whose point is a width use `PagePreview.astro`, a real viewport at a desktop, tablet or phone width scaled to the column. Add a new component to the catalog and `packages/ui/master.css`. Every page of the three sections has a cover, `site/components/cover/art/<slug>.astro` for a component, a layout among them, and `art/<charts|blocks|pages>/<slug>.astro` for the others, shown on the `/components`, `/charts`, `/blocks` and `/pages` overviews, which have no sidebar. A block's or a page's own page has no sidebar and no contents rail either; only component pages, layouts among them, and chart pages read beside a sidebar. Its head, words, tables and pager keep the text column, 41rem, centred in the window as a component's page keeps it; only its page previews leave that column, centred on the same axis and running to the page's gutters, up to 96rem. Every preview, on any page, opens on Preview with its source behind a Code view of the same tray (`Demo sourceMode="replace"` with shared `DocumentPreviewSwitch.astro`). A preview's markup is offered in HTML, React, Svelte and Vue, picked by `CodeLanguageSelect.astro` in the tray's head and remembered across trays and pages; `site/utils/framework-markup.ts` prints all four from the HTML (the skill's frameworks table made to run), and `packages/ui/tests/framework-markup.test.ts` holds every preview to it: the checker reads the same classes in each, React's type-checks and Svelte's and Vue's compile. A preview with `behaviors` stays HTML, since in a framework that pattern is its framework component, and a working example's files are tabs of one Code view. A preview that scrolls lets the pointer through until it is clicked (`PreviewGuard.astro`), so scrolling the page never gets caught in one. A preview's document is transparent and stands on the tray's stage: dots for a component's specimen, `plain` for running text, and a striped stage around the window of a page preview, so every edge has something to be seen against. The stage's drawing is the library's own `texture`, and the site only sets its ink to the hairline's (`site/styles/preview-viewport.css`), since a stage has to stay quieter than what stands on it.

## Translations

The site is published in English (unprefixed), `/tw`, `/ja`, `/ko` and `/cn`, following Master CSS. A translated page is a complete sibling `content.<locale>.mdx` with its `title` and `description` in frontmatter; `metadata.ts` stays English. Interface copy goes through `t()` and `site/i18n/<locale>.json`. The home page, guide, components, charts, blocks and pages are localized. Contract prose, guide figure labels and portable index copy live in `site/i18n`. Every edition needs an independent review recorded in `site/i18n/reviews.json`, and a production build refuses a missing or stale one: a change to an English page or interface string needs its four translations updated and reviewed in the same change. `site/i18n/README.md` holds the policy and the commands (`node --import tsx scripts/i18n.ts audit|keys|review`).

## Skills

Repository skills live in `.agents/skills/` (linked as `.claude/skills/`).

- `master-ui-components` (owned here): the tiers, the component contracts, the contract files, the behaviors, the framework components, size scale, documentation pattern and verification. Use it for any change to `packages/ui/components` or to a component page, and to decide which tier a thing belongs to.
- `master-ui-layouts` (owned here): the frame and the room, the layout classes and what they declare, regions and scrolling, landmarks, the pages and the layout pages and their verification. Use it for any change to `packages/ui/layouts`, to a layout in the components' `Layouts` category or to a page in `site/content/pages`.
- `master-ui-blocks` (owned here): the rules of a block, its frame, measure and heading group, which component does which job, the block page and its verification. Use it for any change to a page in `site/content/blocks`.
- `master-ui-charts` (owned here): the chart's own decisions: which form does which job, the geometry that measures nothing, the marks, the order of categories, the point, the readout and the keys, how a type is added and what to verify. Use it for any change to `chart.css`, `chart.json` or `behaviors/chart.js`, and when a chart is written into a page, a block or an example.
- `master-ui-covers` (owned here): the cover drawings in `site/components/cover`: the stage, the drawing rules, the vocabulary and verification. Use it when a component, a layout, a block or a page needs a cover or a cover is redrawn or placed on a page.
- `master-design` (managed by `@master/internal-skills`; run `bun run skills:sync`, never edit it here): craft judgment for surfaces, geometry, type, states and motion.
- `master-site` (managed by the same package and sync command): the shared Astro site framework, content conventions and Svelte islands behind `site/`. Use it for site integration and documentation layouts.
- `master-writing` (managed by the same package and sync command): shared technical writing, evidence and editing guidance.
- `master-ui-writing` (owned here): reader tasks, Guide organization, technical sources and the documentation/export workflow. Use for writing, restructuring or reviewing guides and library documentation.
- `master-ui-doc-illustrations` (owned here): technical explanation figures, their composition, text equivalents and verification. Use when a relationship benefits from a drawing; a working preview or a concise explanation may already be sufficient.
- `master-css` (upstream snapshot): the unmodified public skill from `master-co/css` `skills/master-css` at commit `e6cbb4d17b81dd7c767f2ce3ced45a46f0c3195d`, for authoring, delivery and troubleshooting of the Master CSS the components are written in. It is independent of `@master/internal-skills` and its lock; update it by exporting that folder from a pushed commit byte for byte and changing the commit here in the same change.
- `modern-web-guidance` (upstream snapshot): web platform capabilities, browser compatibility and implementation pitfalls. Its use in this repository follows the policy below.

Select managed skills in `.agents/master-skills.json`, then run `bun run skills:sync` and commit the generated managed files and lock. Keep product-specific extensions in the repository-owned skills rather than editing synchronized copies.

`.mcp.json` connects the Master CSS server (`@master/css-mcp`, pinned to the installed Master CSS version, rooted at `site`), the Svelte documentation server and the Astro documentation server. Ask the Master CSS server to inspect or suggest classes before writing them, and use the Svelte autofixer for changed Svelte components. Upgrade the `@master/css-mcp` pin together with the `@master/css` packages.

### Modern Web Guidance

`.agents/skills/modern-web-guidance/` contains the unmodified `skills/modern-web-guidance/SKILL.md` and root `LICENSE` from [GoogleChrome/modern-web-guidance at commit `4dd968349e54ca45a05dd5c818fb035c9054b022`](https://github.com/GoogleChrome/modern-web-guidance/tree/4dd968349e54ca45a05dd5c818fb035c9054b022). The Apache-2.0 license is retained beside the skill. Guides are retrieved on demand; this snapshot is independent of `@master/internal-skills` and its configuration and lock. The existing `.claude/skills` link exposes the same files.

The following project policy overrides the upstream skill's broader activation, runner, fallback, update and reporting requirements:

- **Consult before choosing an approach** when adding or changing native interactions, layout mechanisms, animation, accessibility, performance or browser compatibility. Adding a popover calls for a query; changing a button's spacing does not. Changes limited to token values, copy or existing visual styling do not require a query unless they also change one of those behaviors.
- **Search one capability at a time**, using a short English query, then retrieve the matching guide IDs. Rephrase a weak or empty search once; if there is still no relevant result, consult official platform documentation. Do not retrieve unrelated guides or run a repository-wide `legacy-scan` automatically.
- **Use the latest CLI on demand** with `DISABLE_TELEMETRY=1 npx -y modern-web-guidance@latest search "<query>"`, retaining the `--skill-version` value from the installed skill, and `DISABLE_TELEMETRY=1 npx -y modern-web-guidance@latest retrieve "<id>"`. Set the environment variable on each invocation only. Do not add a package dependency or put online queries in CI. Use the environment's existing execution permissions; this integration adds no separate approval step.
- **Adapt the examples to Master UI.** Use platform facts and compatibility data as technical evidence; retain our design choices, class selectors, tokens, contracts, behavior responsibilities and framework idioms. An upstream example must still satisfy the component contract. If the evidence exposes a problem in our implementation, identify a concrete correction rather than treating a project convention as a platform fact.
- **Keep our progressive-enhancement policy:** a usable baseline, feature detection and documented fallbacks. Consulting a guide does not authorize adding a polyfill, changing browser support or enabling Origin Trial or volatile features wholesale.
- **If the network fails**, retry using `DISABLE_TELEMETRY=1 npx --offline -y modern-web-guidance@latest ...`. If no cached copy is usable, consult official documentation and state which information could not be verified. Do not block an ordinary change solely because the CLI is unavailable, and do not claim unverified compatibility.
- **Report useful evidence concisely.** Link to guidance that actually shaped the delivered changes within the normal explanation; the upstream fixed report section and per-guide quotations are not required.

Update the snapshot deliberately: select an upstream commit, replace only `SKILL.md` and `LICENSE` with those two source files byte for byte, review the diff, and update the commit link above in the same change. Keep local policy here rather than editing the imported files. Ordinary development and CLI update notices must not automatically rewrite the snapshot. After an update, check source equality and skill discovery, then run a search and retrieve smoke check with telemetry disabled and record the CLI version in the change's validation notes. The initial import was smoke-tested with CLI `1.0.0` using `light dismiss dialog`; this records validation, not a version pin.

## Documentation

Each guide has one primary reader task. `Design` (`/guide/design`) explains Master UI’s material, geometry and interaction choices; `Customization` helps choose the modification layer; `Default theme` (`/guide/theme`) documents the token roles and values; `Theming` (`/guide/theming`) teaches token overrides, scope, recipes and complete themes. Keep full procedures with their owner and link to them from decision guides. Renaming a title preserves its route and explicit heading anchors and updates its metadata and inbound labels.

Use working previews for material and behavior, code for reproducible instructions, and technical figures for relationships that prose or a specimen cannot explain clearly. Figures have no per-page quota or fixed canvas size. Covers identify catalog entries and follow their separate drawing rules. Numbers in a figure come from a source a script or test can read, and a drawing of sizes follows the blueprint rules of `master-ui-doc-illustrations`. Essential meaning must remain available in prose, search and portable Markdown; new MDX presentations need their actual export paths checked. `master-ui-writing` and `master-ui-doc-illustrations` hold the workflow, while `master-ui-components` owns contract and preview requirements.

## Tiers

What separates the tiers is whether there is knowledge worth a class, not size. `master-ui-components` holds the full rules in `references/tiers.md`.

- **Component**: has a material, a state, a platform behavior or a geometry its pieces share. Semantic classes in `packages/ui/components`.
- **Layout**: where regions go and what scrolls. Markup written with utilities, documented in the components' `Layouts` category, `site/content/components/<slug>`. A layout owns no material; a test fails a layout stylesheet that draws one. Only what utilities cannot say (a `dvh` height, a safe-area inset, a container threshold, a track list, grid lanes, a count of siblings) is a layout class in `packages/ui/layouts`: the frames `page` and `shell`, and `auto-grid`, `bento`, `masonry`, `breakout`, `sticky-stack`, `form`.
- **Block**: one stretch of a page with a purpose, composed from components and utilities, on a page in `site/content/blocks`. A block invents no material: if it needs one, add the component or the modifier.
- **Page**: a whole screen, its regions and what scrolls, on one of the two frames, in `site/content/pages`: markup to copy, filled with blocks and components.
- A component does not own the page: it never positions itself unless standing there is its behavior (a sticky navbar, a dialog in the top layer).
- With none of the four kinds of knowledge, do not add a class, however often the markup repeats. A page is a frame and its regions; templates with a product's content in every region are not built yet.

## Component Contracts

Master Design owns general design principles and guidance at `https://design.master.co`; Master UI owns its design language at `/guide/design` and its executable theme, components, behaviors and contracts. `site/content/guide/theme` documents the default Moonstone / Obsidian token roles and values, while `master-ui-components` holds implementation rules. The documentation shell and site compositions belong to `@master/internal-site`, which consumes UI; published UI source must never import it. The essentials:

- Native element and semantics first; components work without JavaScript wherever the platform has an element for the job. For a pattern with no native element (combobox, command palette, calendar, tree, context menu), the stylesheet draws every state from ARIA and native attributes, a script only moves those attributes, and the page shows the smallest script that drives it.
- Platform before script. Overlays are `<dialog>` and `popover` opened by `command` / `commandfor` / `popovertarget`; tooltips are `popover="hint"` with `interestfor`; placement is CSS anchor positioning; a select's list is `appearance: base-select`; layout follows `@container` and `:has()`; textareas grow with `field-sizing: content`; scroll-driven animations read scroll position; carousels use `::scroll-button()` and `::scroll-marker`; motion in and out uses `@starting-style` and `transition-behavior: allow-discrete`. Each is an enhancement gated by `@supports` over a working baseline, with the fallback stated in the stylesheet and on the component page.
- A class name must not be a preset utility (`list-item` is `display: list-item`); a test enforces it.
- Class selectors only: `.<component>`, parts `.<component>-<part>`, modifiers `.<component>-<modifier>` nested as `&.<component>-<modifier>`. Never element types or child combinators (`> svg`); pass values to children through custom properties such as `--icon-size`. No data attributes for variants. Tests enforce this. `prose`, for markup that arrives without classes, is the only stylesheet that selects elements, inside a `@scope` that ends at the first element with a class.
- Neutral chrome is the default; semantic colors express status, category colors express data identity, content colors show data faithfully, and the brand color keeps its existing limit. Category colors are theme tokens (`--color-category-<name>-*`) read through `--category-*` by a component's `-category` modifier only.
- Tokens only, monochrome chrome, state as depth (raised → hover lift → pressed well), controls 32 / 38 / 44px (28px `btn-xs` only for an action inside a compact holder such as a toast or an alert, 24px `btn-2xs` only for one on a thing that is small itself such as a file). A component stylesheet writes no color of its own: every literal lives in `theme.css` as a token or in a mixin, and a test fails one in a component. `themes/paper.css` and `themes/porcelain.css` must keep working with no component override; if a theme cannot reach something, add the token.
- Every stylesheet has a contract and the two change together: a class, a state or a public custom property added to one is added to the other. `tests/contracts.test.ts` holds them to each other, `tests/site.test.ts` holds every preview on the site to the contracts, and a rule the checker enforces (`elements`, `attributes`, `label`, `exclusive`) is added only when the stylesheet or the platform requires it.
- A behavior moves ARIA and native attributes and nothing else: no style, no state class, no measuring to place. Its contract's `keyboard` list is its specification, and it has a test. Where the pattern has a value no native control holds, the function it returns has a `value` to read and to set.
- One behavior measures, and the exception is its own: `kanban` carries an item across columns that scroll, which no attribute can place. It may read where the pointer is among the columns and the items, scroll the board and a column's list while the pointer is near their ends, and write the geometry custom properties its contract lists (`--kanban-x`, `--kanban-y`, `--kanban-width`). It still sets no color, no shadow and no other style, and it marks a place with the contract's classes for the stylesheet to draw. Do not widen this to another behavior: a pattern that seems to need it is first written with attributes and the custom properties an event knows.
- `pan-zoom` reads sizes too, for the one thing it does: what is under the pointer has to stay there while the content grows. It may read the rectangles of its view and its content, scroll the view and write `--pan-zoom` on the content. It places nothing: the content is laid out at that zoom by the stylesheet, and moving about is the platform's scrolling.
- Soft edges: a contour is a half-pixel `box-shadow` ring, never a 1px border; shadows fade out instead of ending in a line; radii come from role tokens (`--radius-chip`, `--radius-control*`, `--radius-surface`) and a holder's corner is what it holds plus the inset.
- Continuous corners: every radius is `calc(<radius> * var(--corner-scale))` with `corner-shape: var(--corner-shape)`, a squircle where supported and a circle elsewhere. Pills, dots, avatars and thumbs set `corner-shape: round`.
- Gate hover with `(hover: hover)`; on `(pointer: coarse)` grow the target to 44px with `--touch-target` and never what is drawn (a control keeps its size, radius and proportions at every pointer); remove travel under reduced motion; draw system-color outlines in forced colors.
- Never `!important`; the `utilities` layer must keep winning. Every component and layout rule is in `@layer components.ui`, inside `components`, so a project's rule in `@layer components` wins over a component whatever its specificity and wherever a bundle puts it; a test fails a rule outside that layer.
- The registry is generated from the package; do not hand-write an item.

## Framework Components

React, Svelte and Vue get no bindings package and no wrapper for a class. `master-ui-components` holds the rules in `references/frameworks.md`. The essentials:

- A framework component exists only where the framework owns something: a value the application reads or sets, rows rendered from data, ids that join parts, or a lifetime. A contract with none of the four stays markup in every framework: do not add `Button`, `Badge` or `Card`. The bar is state, not markup that repeats.
- A component renders the contract's markup with literal class names, attaches the behavior and passes the value in and out through the behavior's `value` and its `input` and `change` events. It decides no key, no focus and no state attribute: whatever all three frameworks would have to decide goes into the behavior, written once. It draws the first value into the first render, so server HTML is right, and leaves the attributes to the behavior after that.
- The three are written in each framework's own idiom, not translated from one another, and held together by `tests/frameworks/scenarios.ts`: one scenario per component, run by a driver for each framework. A change to a component changes all three and its scenario.
- They ship as source in `packages/ui/frameworks`, copied by `master-ui add` and by the registry. They are not import paths of the package, and they take no dependency on a headless library (Base UI, Radix, React Aria, Reka, Bits): the platform and the behaviors do that work.

## Validation

Run `bun run test` (compiles every stylesheet against the preset, checks selectors, holds each stylesheet to its contract and every site preview to the contracts, runs the checker's and the behaviors' tests, and runs the framework scenarios in React, Svelte and Vue), `bun run skills:check`, `bun run type-check` (the site, then the framework components with `tsc`, `svelte-check` and `vue-tsc`) and `bun run build`. After a change to a framework component, a behavior or a stylesheet one of them draws, also run `bun run --cwd packages/ui test:browser`: it works the components in Chromium, where the top layer, anchor positioning, scrolling and animation exist. After a change to how a component looks, is marked up or answers the keys, run `bun run --cwd packages/ui test:accessibility`, about eight minutes: it measures every preview against WCAG 2.2 and holds what it finds to `tests/accessibility/known.ts`. An entry that comes or goes there changes the conformance report on `/guide/accessibility` in the same commit. Preview markup is validated during the build: an invalid utility class fails it. After a change to tokens or mixins that should not change a pixel, compare `node --import tsx scripts/resolved.ts` (in `packages/ui`) before and after: it prints every declaration with its tokens resolved. Check visual changes in light and dark previews, and a theme change in the Paper and Porcelain previews on `/guide/theming` too.

## Documentation package identity

Other repositories pin the published UI version exactly. This repository's own site intentionally uses `@master/ui: workspace:*`: previews resolve that package, while portable exports are generated from `packages/ui`. Pinning a second registry copy would split those sources and prevent pre-publication CI from checking new components. Site preparation checks that the site and shared shell resolve the same physical workspace package. Registry verification compares every authored CSS, contract, behavior, framework, checker, CLI and package README/license file against the published archive, excluding generated `dist` and injected version metadata. A new release's site delivery waits for this check and registry signatures/provenance. Site-only deliveries document the newest release and must preserve its package sources.

## Versions and Releases

`@master/ui` is stable from 2.0.0 and follows semantic versioning for the public names on `/guide/stability`:

- A patch release (every release type except `Bump(Minor)` and `Bump(Major)`) keeps every public name: a class, a required element or attribute, a state mark, a listed property, a token, a mixin, a behavior export, a framework component's name, a command and an import path. It may add new ones, fix behavior, retune the default theme's values and change anything on the private list. Never rename or remove a public name in one: stop and ask the user how to release it, since only the owner writes `Bump(Major)`.
- Before a major release removes a public name, an earlier release marks it deprecated (`Deprecate`), keeps it working, and the contract, the site and the README say what replaces it. A `BREAKING CHANGE:` footer is still rejected.
- Change the contract, the site and the README in the same commit as the code, so every release documents itself.
- Versions come from `v*` tags. `v0.0.0` and `v1.2.0` are baselines and were never published: the 0.0.x releases were the experimental phase, and since npm keeps 1.0.0 to 1.2.0 for the 2021 package of the same name and never lets them be published again, the stable versions are counted from `v1.2.0` and `v2.0.0` began them. Both baselines are listed in `scripts/site-release.mjs`. Each push to `main` that carries a release commit releases the next patch; only the owner writes `Bump(Minor)` (the next minor) or `Bump(Major)` (the next major).
- `main` is the only branch that releases; there are no prerelease branches. `.github/workflows/release.yml` runs on every push to `main`: CI (`ci.yml`, reused), `aronrepo release` (npm with provenance through trusted publishing, the version tag and the GitHub release), a check that the registry serves the version with provenance (`scripts/verify-package.mjs`), and the site delivery with that version in its header. Rerun the failed job to finish an interrupted release.
- The site is a Cloudflare Worker with static assets (`wrangler.jsonc`): `deploy-site` builds the exact commit, or takes the output CI built for that commit and version when the push releases nothing, verifies it, attaches a manifest of every output file to the release, uploads that output as a Worker version, verifies it at its Version URL and only then deploys it (`scripts/site-release.mjs`). Cloudflare builds nothing. A push that releases nothing delivers the site with the newest release's version. The Cloudflare token is a secret of the `site` environment, held only by the delivery step; the variables are listed in `site/README.md`. Never run `wrangler deploy` or `wrangler triggers deploy` except to change the Worker's custom domain on purpose, and never change a published manifest. Run `bun run check:release` and `bun run test:release` after changing the workflow or these scripts. npm trusts `master-co/ui` with the workflow file `release.yml`, so renaming that file needs the trusted publisher on npmjs.com changed first; the workflow passes no npm token.

## Commit Format

Commits and PR titles follow the generated Aronrepo policy below, enforced by the commit hook, the PR title check and CI. Edit `aronrepo.config.js` and run `bun x aronrepo agents --write` instead of editing the block.

<!-- aronrepo:commit-policy:start -->
<!-- Generated by `aronrepo agents --write`. Edit aronrepo.config.js and regenerate instead of editing this block. -->

## Commit and Release Policy

Release mode: **explicit**. Only the repository owner decides minor and major versions, with `Bump(Minor)` and `Bump(Major)` commits.

Commit headers and PR titles use `Type(Scope): Summary` or `Type: Summary`: a type from the table, an optional scope for the package or area, and a summary without a trailing period. Types and scopes match without case (`fix` is `Fix`); this repository writes them as the table does.

| Type | Release | Use for |
| --- | --- | --- |
| `Bump(Major)` | major | Release a major version. Only the repository owner decides it. |
| `Bump(Minor)` | minor | Release a minor version. Only the repository owner decides it. |
| `Bump(Patch)` | patch | Release a patch version without another release commit. |
| `Feat` | patch | A new capability: a new API, export, option, command, or package. |
| `Improve` | patch | A better existing capability without new API: behavior, output, messages, or defaults. |
| `Perf` | patch | Faster or lighter published code with the same behavior. |
| `Fix` | patch | A bug fix in published behavior. |
| `Deprecate` | patch | Mark a published capability as deprecated while it keeps working. |
| `Drop` | patch | Remove a published capability. |
| `Upgrade` | patch | Change a runtime dependency of a published package. |
| `Revert` | patch | Revert a commit. It releases what the reverted commit released. |
| `Docs(README)` | patch | Change a published package README. |
| `Docs` | none | Documentation that is not a published package README. |
| `Test` | none | Tests that cover existing behavior. |
| `Benchmark` | none | Benchmark harnesses, fixtures, and reports. |
| `Example` | none | Examples that do not ship in a package. |
| `Build` | none | Build tooling and development configuration. |
| `CI` | none | CI workflows and automation. |
| `Style` | none | Formatting and lint-only changes. |
| `Refactor` | none | Code changes that keep published behavior. |
| `Chore` | none | Maintenance: development dependencies, lockfiles, metadata, agent guidance, and unpublished workspaces. |

Legacy types are rejected: `Add` (use `Feat`), `New` (use `Feat`), `Update` (use `Improve`), `Misc` (use `Chore`).

### Release decisions belong to the owner

- Never write `Bump(Major)` or `Bump(Minor)` unless the user explicitly asked for that release level in the current conversation.
- Never add a `BREAKING CHANGE:` footer or a `Type!:` header. If a change breaks published behavior, stop and ask the user how to release it.
- Every type except `Bump(Minor)` and `Bump(Major)` releases at most a patch. Pick the type that describes the change, not the release level you want.

### Choosing a type

- Use a release type only when the commit changes files that ship in a published package (release paths) and affects published behavior, public API, release behavior, or published README content. Otherwise use a non-release type.
- Pick the type that describes the change: a new capability is `Feat`, a better existing capability is `Improve`, a bug fix is `Fix`, and a runtime dependency change is `Upgrade`.
- A commit that changes no release path must use a non-release type (`Chore`, `Refactor`, `Style`, `Test`, `Docs`, `Build`, `CI`, `Benchmark`, `Example`), even when it fixes or speeds up something.
- Split unrelated changes so each commit carries its own release level.

Non-release defaults:

- Agent instructions, prompts, and repository context: `Chore(Agent)`
- Sites, apps, and other unpublished workspaces: `Chore(<Scope>)`, `Refactor`, `Style`, or `Test`, even for fixes and performance work
- Tests that only cover existing behavior: `Test`
- Benchmark harnesses, fixtures, reports, and measurement-only changes: `Benchmark` (never `Perf`)
- Build tooling and dev-only configuration: `Build`; CI workflows: `CI`; formatting: `Style`
- Development dependencies, lockfiles, and routine metadata: `Chore(Deps)` or `Chore`
- Examples: `Example`; internal or site documentation: `Docs`
- Refactors that do not change published behavior: `Refactor`

### Release paths

Only changes to these files can release a version:

- `packages/ui/**`

Excluding: `**/tests/**`, `**/test/**`, `**/__tests__/**`, `**/*.{test,spec}.*`, `**/*.test-d.*`, `**/__snapshots__/**`, `**/__fixtures__/**`, `**/__mocks__/**`, `**/fixtures/**`, `**/benchmarks/**`, `**/examples/**`, `**/CHANGELOG.md`, `.github/**`, `.husky/**`.

### Before handing off commits

- `bun x aronrepo check --from origin/main --to HEAD`
- `bun x aronrepo explain`

`aronrepo explain` prints the next release level and the reason for each commit. Tell the user when it is not what they expect.
<!-- aronrepo:commit-policy:end -->
