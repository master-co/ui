---
name: master-ui-doc-illustrations
description: Create or refine explanatory figures in Master UI documentation when a relationship, mechanism or comparison is clearer spatially. Covers source-accurate diagrams, article integration and visual verification; component specimens and catalog covers keep their existing workflows.
license: MIT
metadata:
  author: master-co
  version: "0.2.0"
---

# Master UI documentation illustrations

An explanatory figure helps a reader infer something: which layer owns a decision, how regions relate, what changes between states, or why a visual result follows from a rule. Choose a figure when that inference benefits from spatial arrangement. A short explanation, table or working specimen may already do the job; there is no figure quota for an article.

Use [master-ui-writing](../master-ui-writing/SKILL.md) for the article's purpose, order and wording, and [master-design](../master-design/SKILL.md) for visual craft. This skill owns the explanation drawn inside the article.

## Choose the right form

- **Working appearance or behavior:** use `site/components/ComponentPreview.astro` or `PagePreview.astro`, following [master-ui-components](../master-ui-components/SKILL.md). Keep the published markup and its Code view as the specimen. An illustration may explain the specimen, but does not replace proof that the actual component works.
- **Recognition on an overview or page head:** use [master-ui-covers](../master-ui-covers/SKILL.md) and its existing drawing vocabulary. Covers use text bars and a fixed stage for recognition; explanatory figures can need readable labels and a different composition.
- **A relationship or mechanism:** use a small labeled diagram, annotated specimen or controlled comparison. Prefer native HTML/CSS for flowing labels and inline SVG for precise paths and geometry. Use an existing image when its appearance is the evidence. Introduce a drawing dependency or shared abstraction only when the actual work benefits from it.

For an article, try these in order: a specimen of the real component, then a `GuideFigure`, then a drawing of data. A drawing of a component beside the paragraph that announces it teaches less than the component does. Draw in the page: HTML holds the words and the code, SVG holds lines and geometry. Do not add a raster picture of something the page can draw.

## Establish what the drawing claims

Write the intended inference in one sentence before composing the figure. Check each meaningful label, arrow, boundary and state against the relevant source: a contract, stylesheet, behavior, framework component or build script. Read those sources rather than deriving mechanics from an existing illustration or its caption.

An arrow can imply time, inheritance, dependency or transfer; name the relationship where it could be ambiguous. Nested boxes imply ownership or containment. Distinguish schematic depth from DOM nesting, CSS cascade from import order, and a default value from a rule consumers must follow. Do not turn a conditional enhancement into a universal behavior. Identify a schematic or magnified detail when its proportions are not literal.

For a comparison, hold the surrounding markup and unrelated variables constant. A theme comparison uses the same component specimen; a corner comparison keeps its bounds and explains any scale adjustment. Show the difference the reader is meant to judge, without introducing another difference that could explain it.

### Numbers come from a file

A number in a drawing comes from a source the build or a script can read, never from memory or from another article. Counts of a release come from `site/utils/release-figures.json`, which `site/scripts/release-figures.mjs` writes from the release tags; run it after a new minor is tagged. A size comes from the value that produces it: a contract, a token or an icon's own data. `packages/ui/tests/release-figures.test.ts` holds the numbers written in captions to those sources in every language; add a check there with a new figure.

A chart that the library has is shown as the real component in a `ComponentPreview`. Draw data by hand only when no chart fits, with one accent color for the group the text is about.

## Compose for the article

Place the figure beside the paragraph that needs it. Let the explanation determine the number of panels and aspect ratio; use the article's actual available width rather than a fixed canvas size. Group by the relationship being taught, keep labels near their subject, and leave connectors a clear route. Prefer direct labels over a legend the reader must repeatedly decode.

Use `<GuideFigure name="…" title="…">` for an explanatory drawing: a meaningful title names the relationship, the article caption explains it, and shared `Demo` supplies the title, stage and caption frame. The portable Markdown adapter retains both the title and the full caption. Keep `guide-art` scoped to the drawing; do not reuse public component class names for unrelated diagram parts or add another outer material frame. Use the site's typography and semantic tokens for drawing chrome. Read `site/styles/globals.css` and a nearby implementation before adding styles; component previews compile the library independently, so do not assume their classes or tokens are available in ordinary article markup. Use plain space behind words. Keep hierarchy quiet enough that the emphasized relationship is easy to find.

Light and dark must preserve the same distinctions. A diagram about material uses the actual material being explained; a conceptual diagram need not imitate a stack of raised cards. Color may carry subject data, but labels, shapes or line styles must carry its meaning too. Avoid baking technical labels into a bitmap when live text can stay readable and searchable.

At narrow widths, reflow panels and labels or simplify the composition before shrinking text. Reserve image dimensions or an appropriate aspect ratio to avoid layout shifts. Check strokes, arrowheads, text wrapping and overlap at the rendered size, not only on a large source canvas.

## Draw sizes as a blueprint

When the point is a size, a gap, an alignment or a threshold, draw it the way a technical drawing does. In the art component, wrap the drawing in `components/drawing/Blueprint.astro`: the stage gets a fine grid that fades toward its edges, and the measuring marks get one blue.

- **Use it only for sizes.** A sequence, a lookup or a reply stands on a plain stage. A grid behind it would promise a scale it does not have.
- **The object stays the strongest thing.** What is measured keeps its own colors. Only the marks are blue.
- **A line is as long as what it measures.** Give `components/drawing/Dimension.astro` its length from the same custom property that sizes the object. Never estimate it, and never set the two separately.
- **Write each value once,** and only for a size the text discusses. Use `outside` when the line is too short to hold its value. Leave `value` out and place a `dimension-value` beside the line when the line is slanted.
- **Hatch space, dash limits.** `var(--measure-hatch)` fills space that belongs to an inset or a reach. `var(--measure-guide)` is a border for a threshold, a guide or the edge of something that is not drawn on the page.
- **Say when it is enlarged or simplified.** The caption names the real size, and a shape drawn differently from the component, such as a round corner in place of a continuous one.

`touch-target`, `icon-sizes` and `card-corners` in `components/guide-art` are the examples to read first.

## Integrate with all reading surfaces

Keep the conclusion and any essential distinctions in ordinary MDX prose, a list or a table beside the figure. A caption explains why the figure is there. An image's alternative text conveys the meaningful visual information not already supplied nearby; a fully redundant drawing can be hidden from assistive technology. For an informative inline SVG, give it an accessible name and useful description, with unique IDs when repeated. A visual label inside an imported component is not a substitute for article text.

The current export paths have specific limits:

- `site/scripts/prepare.ts` builds search with `generateSearchPages` from `@master/internal-site`. It reads MDX syntax, not a rendered Astro page; imported component internals, image alt attributes and prop strings do not become searchable explanation automatically.
- `site/scripts/exports.ts` converts guide, layout and block MDX with `mdxMarkdown`. It handles known previews and source components explicitly; it does not render arbitrary Astro components. A new figure component needs an intentional Markdown representation or omission, with the complete explanation preserved alongside it. If conversion needs a change, make the smallest targeted change and check its output.
- Component Markdown is generated from contracts, not the component's MDX article. A figure can explain an existing contract, but a new public rule belongs in the contract and its documentation, following `master-ui-components`.
- `site/public/<section>/<slug>.md`, `site/public/search/en.json` and `site/public/llms.txt` are generated. Change their sources, never their generated output.

Keep source assets editable and with the site. Existing static specimen images live in `site/public/demo/`; existing drawings are Astro components under `site/components/cover/`. Choose a suitable location for new explanatory art without adding it to the cover catalog merely to reuse its renderer. A single figure does not require a new diagram framework or an asset-generation pipeline.

## Verify the inference and the rendering

Read the finished drawing without its surrounding explanation: do its arrows, grouping and emphasis support the intended inference, and could they imply something false? Then read the article without the image: does the important knowledge survive?

Open the affected page in the site, using `bun run dev` (port 3300) or an existing server. Use the available browser tools; Playwright is already a development dependency in `packages/ui` if a local browser script is useful. Reuse the running server rather than starting a second Astro instance. Capture the figure in its article context in light and dark, at a reading width and a narrow width; wait for fonts and images before judging it. Inspect a real component inside its preview iframe when its rendering is part of the explanation.

Follow the repository's required checks. For figure integration, `bun run --cwd site prepare-site` regenerates the Markdown and search outputs for inspection; `bun run type-check` and `bun run build` catch Astro/MDX and preview integration errors. Verify the generated page contains the explanation and no unresolved figure invocation, and that a meaningful term from the explanation appears in that page's search entry. New conversion logic warrants a focused behavior check; a prose-only caption edit does not need a new test harness.

Report what the figure teaches, where it is integrated and what was checked. Distinguish source-verified semantics from visual judgment, and state any unavailable browser or theme check rather than claiming it passed.
