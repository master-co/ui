---
name: master-ui-charts
description: Draw, extend and review the Master UI chart, the SVG unit in packages/ui that draws more than twenty-five forms, from lines and bars to a treemap and a sunburst. Use when changing chart.css, chart.json, behaviors/chart-core.js or a form's module (behaviors/chart-*.js), when adding a chart type or an option, when writing a chart into a page, a block or an example, when choosing between a chart and a smaller component such as a stat or a sparkline, and when reviewing a chart's scale, marks, colors, readout, keys or legend.
license: MIT
metadata:
  author: master-co
  version: "0.1.0"
---

# Master UI charts

The chart is one component with three parts that change together: `packages/ui/components/chart.css` draws, `packages/ui/components/chart.json` promises, and the behavior lays out, writes markup and works a chart. The framework components in `packages/ui/frameworks` render the same layout. This skill holds the decisions that are the chart's own.

The behavior is a core and its forms:

- `behaviors/chart-core.js` holds what every form shares: the scale, the curve, the sector, the name and value axes, `chartLayout`, `chartMarkup`, the behavior `chartCore`, and `chartForms`, which takes the forms a page draws.
- `behaviors/chart-<form>.js` is one form: a function of a `ChartKit` (the config, the layout to fill, the series and the core's tools) with the `types` it lays out and when its series take the palette. It imports nothing, so it is copied alone. Lines, areas and bars are one form, `chart-cartesian.js`, since they share a scale and may stand in one chart.
- `behaviors/chart.js` is the core with every form taken. It is what the contract names, what `attach()` uses and what the framework components import; a page that should carry less imports the core and its forms.

The site documents it in three places. `/charts` is a section of its own with one page to a form (`site/content/charts/<type>`, listed as `charts` in `site/components/catalog.ts`, each with a cover in `site/components/cover/art/charts`), grouped by what a reader has to see. `/components/chart` holds what every form shares: how it is drawn, the readout, the keys, the legend, the colors, every option and the contract. `/guide/charts` says which form to choose and when an engine is the better tool.

It does not repeat what others own:

- General principles of showing data, such as honest baselines, missing values and when a number is enough: [data visualization](../master-design/references/foundations/data-visualization.md) in `$master-design`.
- Selectors, tokens, contracts, behaviors and framework components: `$master-ui-components`. Every rule there binds the chart.
- The component page and the guide: `$master-ui-writing`. Covers: `$master-ui-covers`.

## Which form

The job of the data picks the form, and sometimes the answer is not a chart.

| The reader has to see | Use |
| --- | --- |
| How values go on over an ordered scale | `line`; `area` for one or two series |
| What rose and fell between two moments | `slope`; two values of each thing in a list, `dumbbell`; `change` writes the signed difference |
| How ranks changed | `bump` |
| Amounts compared with each other | `bar`; `horizontal` when the names are long; `mark: 'lollipop'` for many or long bars |
| How one figure became another | `waterfall`; `subtotals` for a result part of the way, `good: 'down'` for costs, `horizontal` for long names |
| Each of several measures against its own target and bands of how good | `bullet` |
| Which few causes make most of one count | `pareto` |
| How two groups differ step by step, by age, by level | `pyramid`; the parts of one row or amounts with a sign are `bar` |
| Spans between two values | `range` |
| What totals are made of, over time or across groups | `bar` or `area` with `stacked`; `'percent'` when only the mix matters; `marimekko` when the groups differ in size |
| What one whole is made of | `donut` or `pie` for five parts at most; `waffle` to the percent, or with `unit` a cell to so many; `treemap` for many; `sunburst` for two levels; along one bar, a `breakdown` |
| Which way answers lean on an ordered scale | `diverging`; `neutral: 'apart'` when the undecided must not be lent to a side |
| How much of a flow reaches each stage | `funnel`; `share: 'previous'` for each step's own rate; two side by side share one `max` |
| A few readings, each with a whole of its own | `rings` |
| Two or three things on five to eight shared measures | `radar` |
| How readings are spread | `histogram`; several groups at once, `box`; every reading of a few groups, or two clusters a box would hide, `strip` |
| A pattern across two named scales | `heatmap` |
| Two measures against each other | `scatter`; a `size` for a third |
| A value against a target, a limit, a range or a moment | `references` on a line, an area, a bar, a histogram, a scatter or a strip plot; a target that changes from bar to bar is a series with `type: 'line'` |
| Moments that are not evenly apart | `line` or `area` with `times` |
| Values across orders of magnitude | `line` or `scatter` with `scale: 'log'`, not bars |
| One figure and how it moved | `stat` |
| Which way a series went, in a sentence or a row | `sparkline` |
| One reading and how near its limit it is | `gauge`, `meter` |
| A pattern across many small values, with no scales | the `heatmap` component |
| Exact numbers compared in columns | `table` |

One scale to a chart. Two measures of different size are two charts on the same steps, never a scale on each side. A Pareto chart keeps the rule: its bars are each cause's share of the whole, on the same 0–100% scale as the running share, so the two marks are one measure and the counts are said in the readout, each point's name and the table, never on a second scale. Its bars are short beside the line because of it; that is accepted, not fixed with a second scale. Past a few hundred marks, or with a zoom, a brush or streaming values, the answer is a charting engine; `/guide/charts` says how one takes the theme.

What was left out, and why, so it is not added by reflex: a candlestick (a few hundred marks is not a market's history, and it wants a zoom), a Sankey diagram (its layout is an iteration heavier than every other form together), a violin, a density, a ridgeline, a beeswarm, a hexbin and an ECDF (each needs a kernel, a packing or a statistic the application should own), a tree and a network (diagrams, with a force or a tidy-tree layout), maps and a globe (projections and geography), a vector field, a polar area chart (a wedge's area grows as the square of its value, so it overstates the large; a radar, rings or bars across say the same truly). A histogram's bins and a box plot's quartiles are plain arithmetic and are computed here.

## Geometry: nothing is measured

A chart fits any width with no script on resize. Keep it that way.

- **The plot is an `<svg>` with no `viewBox`.** It is as wide as its room and `--chart-height` tall. Whatever stands on a scale is written with percentages of it: a hairline, a tick, a bar (`<rect x y width height>`), a dot (`<circle cx cy>`), a hit band. Lengths that must stay true in pixels stay CSS lengths: a bar's corner radius, a dot's `r`, a stroke, a gap.
- **Paths go in `chart-canvas`**, a nested `<svg viewBox="0 0 100 100" preserveAspectRatio="none">` that stretches to the plot. A path cannot take percentages, so it is written once in that box and its stroke keeps its width with `vector-effect: non-scaling-stroke`. Never put text or a circle in a stretched canvas: they stretch with it.
- **A radial chart keeps its shape.** Its canvas is `viewBox="-50 -50 100 100"`, centered on 0, with no `preserveAspectRatio`, and its points stand inside it. A pie, a donut and rings are a square `--chart-size` wide. A radar's square stands in the middle of a plot of full width, so names around it are placed in CSS from `--chart-x` and `--chart-y` of the square and `--chart-side`, never in canvas units.
- **Room for labels is counted, not measured.** `chartLayout` counts the widest figure beside the plot in digits (`gutter`, `tail`) and the stylesheet turns that into `ch`. What stands under the plot is counted by `span()` and shown by the stylesheet; see Names and figures under the plot.
- **The readout is placed by the stylesheet.** A point carries `--chart-x`, `--chart-y` and `--chart-reach`; the behavior copies them to `chart-tip`, and the stylesheet stands the readout on the side with more room and slides it along its own size so it never leaves the plot. A behavior never computes a position in pixels.
- **A behavior may read the pointer only through the document.** Each point has a `chart-hit` larger than its marks, so `event.target.closest('.chart-point')` says which point; no rectangle is read.
- **A point that is a path stands in the canvas.** A slope's line, a bump's curve and a funnel's stage cannot be placed by percentages, so those forms set `layout.radial` and keep `layout.stretch`: their points are written inside the stretched canvas. A dot there is a `chart-knot`, a path of no length with a round end, which stays a circle however the canvas stretches; its hit is `chart-hit-line`, a wide stroke nobody sees.
- **A pyramid's halves are placed as if they met, and moved apart.** Every bar, hairline and figure is a percentage of a plot with its middle at 50%. `layout.middle` counts the widest name between the halves in digits, `--chart-middle` carries it to the body, and the stylesheet moves each half out by half that room with one `transform` and lengthens the hit bands by as much. `grid` and `valueAxis` take a `side` so a scale moves with its half.
- **What only one mark knows goes on as a custom property.** A share of a color is `tone` on the mark, written as `--chart-tone`; a bubble's radius is `size`, written as `--chart-dot`. The stylesheet does the mixing.
- **Words on the plot are counted too.** A treemap's tile carries the width of plot at which its name and its value fit across it, `need` in em, and its height as a share of the plot, `tall`, written as `--chart-need` and `--chart-tall`; the stylesheet writes each where `100cqi` reaches the need and that share of `--chart-height` holds its lines, so a wide card names more tiles than a narrow one. Labels at the ends of a slope are nudged apart by a share of the plot's height. Nothing is measured to decide either.

A scale runs between round numbers. `scale()` picks the round step (1, 2, 5, and 2.5 only where it is whole) that marks the scale in the number of steps asked for, four by default, and of two equally near takes the finer. A line, an area or a bar whose values are all whole numbers takes no step finer than 1, and a scale of nothing but zeros has one tick, at zero. Bars and areas include zero; a scatter fits its points. Ticks are written in full under 10,000 and compact once the scale reaches it, one style to a scale.

- **A scale never cuts data.** A histogram's `xMin`, `xMax` and `max` widen its scale and never shorten it: every bin is one whole step, and the scale grows to hold a reading or a count beyond a given end. A ring over its whole says so, `130 / 100`, and carries a `chart-dot` where its second lap has reached. A reference grows the scale as a value does.
- **`scale: 'log'` is `logScale()`**: powers of ten, 2 and 5 between them where it holds two powers or fewer, every other power past eight. Zero and under has no place on it, so `at()` returns the scale's start, never NaN; the point still says its value. No value above zero, or `stacked`, keeps the linear scale. `xScale` is the scatter's across. The docs warn against bars on it; do not soften that.
- **`times` is a scale of time**, for a chart with no bars. `kit.time()` reads the moments and gives `at`, `name` and `write`; `timeScale()` picks the finest of minute, hour, day, week, month, quarter and year steps that marks the span a dozen times at most. A zone's wall clock is read with `Intl.DateTimeFormat().formatToParts` and turned back with the zone's offset taken twice: no date library, and a day is marked at its own midnight across a change of clocks. Points keep the order they were given; each takes the pointer from halfway to its neighbors. Tests name `timeZone: 'UTC'`, or they pass only where they were written.

## Names and figures under the plot

Nothing under the plot is ever drawn over its neighbor or outside the plot, with no script.

- **`span()` counts a text's width in em**, letter by letter, a little wide on purpose. It is the only way a width is known. New text under or on the plot goes through it.
- **A tick carries `at`, `need` and `until`**, written as `--chart-x`, `--chart-need` and `--chart-until`. The stylesheet shows it from a plot `need` em wide, until one `until` em wide, comparing with `100cqi`, and hides it by `clip-path`. Never switch SVG text with `font-size` or `display`.
- **`foot()` is the one writer.** Names: a dozen at most, counted from the `partial` or `current` point, cut for a wide card (56em) and for a narrow one (37em), then given way by halves from the one that stays. `cut()` ends after a word; a first word that fits is never cut inside.
- **A statement stands over its row, whole or cut after a word.** A diverging chart whose names pass a dozen letters writes them all as `chart-tick-over`, each in as many lengths as the plot's widths ask for, handed over with `need` and `until` as a name under the plot is. The accessible name and the readout keep every word.
- **Weights decide who goes first.** With `weigh`, all of the lightest weight give way together and the heaviest gives way by halves. The figures of a scale across weigh by `rounder()`, so what is left is a rounder scale and never a lone zero; a log scale weighs its powers over 2 and 5; a scale of time weighs the larger boundary, noon over the hours and midnight over noon, with `whole` (written whole or not at all) and `anchor` (the first of a month stays last).
- **Figures are not names.** Only what `nameAxis` wrote is in the private `named` set, which is what an empty chart keeps. Figures go with the scale.

## References

`references` is one option for a target, a limit, a range and a moment: a `label` with a `value`, with `from` and `to`, or with `at`. It is one list because a reader meets them as one thing, a line the page named.

- **Not data, and drawn so.** `chart-rule` is a dashed 1px line halfway between ink and surface, in `layout.rules`, written after the points so it reads across a bar. A range is a `chart-band` path put first in the canvas. A `tone` inks the line only; the label keeps the text ink and has to say the status.
- **A label never stands on a mark or across its edge, and where it stands is counted, not measured.** Beside a line across the plot, `references()` lists what stands in the band over the line and in the one under it (bars, dots, the steps of a line series, written values where they are and where they may step to, other lines and labels), each as a stretch of the plot with its reach in em, and takes the gaps between them. A gap holds the label from a plot `(label + reaches) / gap` em wide. The label takes the gap that is clear first: at the line's end, at its start, or along it. Clear in the narrowest plot (16em, 9em where names stand beside it), it carries nothing. Otherwise it carries that width as `need`, `--chart-need`, and CSS clips it away under it, as it does a tick; and a key is written for the narrower plot: `chart-note chart-note-key` after a sample, `chart-rule chart-rule-key` (`chart-rule-wash` for a band), in the row over the plot at its end, placed by `--chart-room` em before `100cqi` and shown `until` that same width. With no gap at any width only the key is written. One of the two is shown at every width, never both.
- **A line down the plot is labelled over it.** It crosses every row, so no place beside it is free of them: `chart-note-over` stands at its top end, beginning at the line or ending at it. `chart-note-high` is a line higher, over a value, a key or another label in its way, and carries `until`, the width of plot from which the two are apart: from there CSS brings it down to the first line. The room stays, by `:has()` on the body, as it does for values over bars. Two labels a line higher must be apart too, so the side is chosen for that first. A key never takes a label's place at the top of its line, or the line is read up through the key: `references()` first places those labels with no key in the row, and where a key would stand over such a line, the keys carry the width at which its label comes down as `need` and go a line higher from there (`chart-note-high`, by `100cqi` against `--chart-need`), so key and label change places at one width; with no width, at all. Under it the label is a line higher over a value anyway, and two lines hold no other place. Only a label too long for either side is written within the plot.
- **A reference never crosses a figure.** Whether the line of a value would cross a bar's value turns on the plot's size, which only the stylesheet knows. So the value carries `--chart-rule`, how far the line is as a share of the plot, and `--chart-room`, the em it needs before it, and CSS writes it past the line where the plot gives it less: by a share of `100cqi` after a bar, of `--chart-height` over one. A line at a bar's own place has no side for the value to step to, so `references()` writes it in two parts. One ends at the bar's end. The other begins or ends there too and carries the value's room as `--chart-room`: `chart-rule-after` is moved on by it and `chart-rule-before` up, by a CSS `transform` in em, so the gap is the value's at any size. Those parts are marked `frame` and drawn in `svg.chart-rule-frame`, a nested SVG as large as the plot, which cuts what is moved past the plot's edge; a geometry attribute cannot add em to a percentage, and a nested SVG clips in every engine. Call `references()` after the values are written, and write a new kind of value with the classes it reads, `chart-value` or `chart-value chart-value-across`.
- **Said, not only shown.** The plot's name ends with the labels. A point of a single series says `above`, `below` or `within` (`words`, with `{label}`); a point at a marked place says the label with its name. The readout's value stays the value alone. A reference with no label, or no place on the scale, is neither drawn nor said, and an empty chart drops them all.

## Nothing to draw, on its way

- **Empty is decided in the core**, after the form: no shown series holds a value, or no point made a mark. The layout keeps one baseline or a pie's rim and the `named` ticks, clears points, values, rules, paths, the center and the scale, and sets `empty`, `No data` unless the page said otherwise or the legend hid everything. The plot is then `role="img"`. A new kind of tick, figure or annotation must be handled in that step.
- **Busy is the stylesheet's.** `aria-busy="true"` on the figure draws the plot's room as a skeleton's block, whether the figure is bare or holds a chart written with no values; names stay, the baseline and the words wait. It holds exactly the room the chart takes, which the geometry test asserts. A load that failed has no state of its own: it is the empty chart with the page's words as `empty`.
- **A heatmap's legend is its scale.** `layout.scale` holds five steps of `--chart-tone` between the lowest and the highest value, written by `legendElement()` as `chart-scale` with `role="img"` and a name, `Scale: 0–24`. Around a `midpoint` it is two sides between ends as far from it, the color under it, the lightest step, then the color over it, named with a spaced dash, `Scale: −18% – 18%`, so a minus is not read as the dash. `legendElement()` is the one place a legend is written.
- **A heatmap's missing cell is not its lowest.** A zero is the lightest tone and says its value; a `null` is `chart-cell-empty`, an outline of the divider with no tone (the system's gray in forced colors), that says `words.missing`. It is still a point the arrow keys stop at. A row shorter than the others ends with no cell.
- **A heatmap's values are written from tone, not chosen in the script.** `values: true` writes `chart-value chart-value-cell` on every cell that holds a reading; a cell of a category's color adds `chart-value-hue` and the category. Its fill is a `light-dark()` step on `--chart-tone` between `--color-text-strong` and `--color-text-inverse` (on ink at 55% light and 46% dark; on a hue never in light and at 64% dark; forced colors between `CanvasText` and `Canvas`), so a theme, the scheme and forced colors move it with the cell, with no color function the guard refuses. All values carry the widest one's `need` and give way together.

## Marks

| Mark | Decision |
| --- | --- |
| Line | `--chart-stroke`, 2px, round joins and ends. `smooth` is a monotone cubic that never passes a value; a `null` parts the line |
| Area | A wash of the series' color that fades out downward with a mask; ink is thinned first so its wash is as quiet as a category's. Stacked layers are opaque tints, with no fade |
| Bar | Stands in the middle of its band, at most 16% of the plot wide. Corners turn only at the end away from the baseline, by `clip-path`, so the radius is true at any width. A zero leaves a tick |
| Stack | Only the outermost bar is turned; the others are square with a gap of `--chart-gap`, cut by the same clip, not drawn as a border |
| Dot | `--chart-dot`, with a 2px ring of `--chart-surface` so it reads where lines cross. A line's dots show only for the point under the pointer unless `dots` |
| Slice | A constant gap along its whole edge and turned corners, computed in `sector()`; a pie's edges meet at a point the gap's width from the center |
| Ring | A track in a tint of its own color and an arc from the top with round ends, shortened by the cap so the drawn length is the value |
| Radar | A hairline web, each series an outline with a 14% wash, so two show through each other. The figures of its scale are written over the outlines with a halo of the surface (`over` on the tick), so an outline that passes one is cut, not drawn across it |
| Partial | A period still running, the `partial` point: its bars hatched with a mask of fine stripes, the steps of a line into and out of it a dashed path cut from the same curve, and `so far` after its name. A series' own `partial` (or `false`) marks that series alone, and then `so far` follows the series' name, not the point's |
| Quiet | A series that is context, `quiet: true`: `chart-series-quiet` on each mark, the key's mark and its readout row, the chart's color halfway to the surface (the system's gray in forced colors); its line and area drawn first, its dots only under the pointer, read last. Lines, areas and bars only; a slice or tile that is context is `category: 'gray'` |
| Highlight | `highlight` names a series, or a list, in front; `kit.dim(series)` gives `chart-series-dim` to the marks and key mark of every other shown series that is not quiet. It is emphasis, not a kind of data: colors, legend, readout order and arrow-key order stay, and the stylesheet draws a dimmed series' marks whole inside the point that is pointed at, focused, chosen or open in the readout (a bar or a dot there; a slope's or a bump's whole line, which is its point). Opacity .32 for lines, dots, areas, bands, slices, shapes, knots, whiskers and key marks, never on a `chart-dot-quiet`, which waits hidden for its point; a bar takes its step-back fill. A name no series shown has, or every series named, dims nothing. Quiet is what a series is and is read last; highlight is what the page points at now |
| Bullet | A row to a series on one shared scale that starts at zero: `chart-zone` bands (`bands`, ends on the scale) as `--chart-tone` steps of ink, 30% to 10%, never hue; a thin bar to the value; a `chart-target` tick for `target`. The target is a mark of its row's point, not a reference in `layout.rules`, so it is named in that row's readout and sentence. A bar over the zones steps back to 56%, not to the usual 30%, so it is not lost on the darkest zone. `grades` names the bands; across by default, `horizontal: false` stands the rows up |
| Pareto | Causes sorted from the largest, ties in the order given; each bar its share of the total, a dot and a line through the running share, on one 0–100% scale. A reference is a share in percent. One series; `quiet` and `partial` are not read. A point's index is its label's as given, so `current` and `chartselect` hold through the sort |
| Reference | A dashed 1px rule halfway between ink and surface, over the marks, its label in the text ink on a halo of the surface; a range is a wash behind every mark. In forced colors the rule is `CanvasText` and still dashed |
| Grid | Hairlines across, `--color-line-hair`, the baseline one step firmer; no lines down except in a scatter and under bars that run across |
| Band, whisker | What a value may be: a wash between `low` and `high` behind a line, a stroke halfway between ink and surface through a bar's end, so it reads on both |
| Lollipop, dumbbell | A stem in a tint of the series' color and a dot at the value; a dumbbell's stem runs from its lowest dot to its highest. `change` writes the signed last-less-first beyond the further end, as `format` or a function given as `change` writes it, and orders it last in the readout by a zero-length `chart-whisker` named `words.change`; the table gains a column. A slope writes it after its last value, `55 (-27)  Virginia`, and its table is unchanged |
| Waterfall | Opening and closing bars in ink on the baseline; steps float, in the success ink up and the danger ink down, with the sign written beside every value. `subtotals` are whole bars in ink at the count there, and their given values are not read. `good: 'down'` adds `chart-bar-reversed`, which turns the inks and keeps the signs. `horizontal` runs it across |
| Range | A floating bar with both ends turned; the scale fits the spans and has no baseline |
| Slope, bump | One line to a series with a knot at each label; the series is the point, and the others step back under the pointer. Names stand at the last end, so there is no legend |
| Histogram | Bins that meet, parted by a hairline of the surface; edges are the round ticks of the scale across |
| Box | An ink box from the first quartile to the third, the median a line of the surface cut through it, whiskers to the furthest reading within one and a half boxes, outliers small and hollow |
| Strip | Every reading a tick of its row's ink, lighter the more readings the row has (`--chart-tone`), so a crowd darkens and does not close up; the one that is read is whole and wider. The median is a rule longer than the ticks and over them, and belongs to no point. Readings of one value share a point that says them all. `children` in place of `values` names each reading. Its module is the box plot's |
| Pyramid | The first series before the names, the second after them, both from zero on one scale. What both sides of a row reach is a 50% tint and what the longer one has beyond it the whole color, so the difference is seen without measuring across the middle. `change` says it in the readout and the table, with no sign. The legend stands as the halves do, either side of the middle |
| Diverging | A row of shares slid along until its neutral answer is split on zero. Two hues, the first and the last series' (orange and blue by default); within a side a step of `--chart-tone`, whole at the far end; the neutral a step of ink. Shares are of every series given, hidden ones too, and percentages that add up to 99 or 101 are read as given |
| Heatmap cell, funnel stage, sunburst child | Steps of one color, `--chart-tone`; the lowest heatmap value keeps a trace of ink. In forced colors a cell is its tone of the system's ink over a floor, 14% light and 28% dark by `light-dark()`, so the lightest cell never reads as the Canvas or as a missing one, and the written values turn where the color they stand on turns. A funnel's `share` writes the share of the first stage (`'first'`), of the stage before (`'previous'`) or nothing (`false`); a `max` wider than the widest stage is the plot's width Around a `midpoint` a heatmap's cell is as dark as it is far from it, in its category over it and the opposite one under it (blue and orange by default) |
| Waffle | A hundred units filled from the foot, shares rounded by the largest remainder so they fill it exactly. With `unit` a cell is that many of what is counted, as many as the whole has, in a grid as near a square as they make, or as `max` would make so two waffles have cells of one size; the legend says values, and the table keeps the share |
| Treemap | Squarified, largest first; a tile is the category's surface or a wash of ink, so its name reads on it in the text tokens |

Text never wears a series' color: names and values take the text tokens and a mark of the color stands beside them.

## Color

- A chart of one series is ink, `--chart-color`. It takes a color only when the page gives the series a `category`.
- Several series, and the parts of a whole, take categories in the fixed order in `palette` in `chart.js`: blue, orange, teal, violet, amber, pink, green, sky. The order was checked for separation under protanopia and deuteranopia in both schemes; do not reorder it or add a ninth without checking again. Past eight it repeats, so the page folds the rest into "Other".
- Color follows the thing, not its place: a hidden series does not repaint the others, and a series the product already colors names its `category`.
- A status color never stands for a series. The one exception is a waterfall's steps, which are a change with a sign, as a stat's delta is: success up, danger down, always beside the signed value. A reference's `tone` is a status on a line that is not a series, and its label must say it in words.
- A form whose marks are steps of one measure (a histogram, a box plot, a heatmap, a funnel, a waterfall, a treemap, a bullet chart, a Pareto chart, a strip plot) sets `palette: 'never'`: its series stay ink unless one names a category. Diverging bars set it too and choose their own two hues, since their series are steps of one scale and not kinds of thing. The parts of a whole set `'always'`.
- A mark reads `var(--category-mark, var(--chart-color))` from a `category-<name>` class on itself. The stylesheet writes no color.

## The point, the readout and the keys

- **A chart is a list.** The plot is `role="list"` with a name; each step of the scale, slice, ring or dot is a `chart-point` with `role="listitem"` and a sentence for a name ("Thu: Tokyo 71, Osaka 49"). This is the table view: no hidden table is written, and the chart reads with no script. Grid, ticks and the readout are `aria-hidden`.
- **What marks a point is CSS.** `:hover` (gated) and `:focus` on the point show its hairline and dots and step the other bars and slices back. The behavior sets no state for it; a finger's point takes the focus, which marks it the same way.
- **A figure is written in its series' own `format`.** `kit.format(value, series)` takes a series' `format`, then the chart's, then the locale's; every form passes the series wherever it writes a value, and so do `matrix()` and the forms' `rows`. A scale, a histogram's counts, a total and a heatmap's scale ends keep the chart's own. `chartCsv` writes the numbers raw.
- **The readout is filled from the document.** A mark carries `data-name` and `data-value`, a point `data-label`; the behavior builds `chart-tip` from them with `textContent`. So it works on a chart a server or a framework wrote, with no data given twice. In a donut or rings the readout takes the middle instead of floating.
- **One stop in the tab order.** A roving `tabindex` on the points; arrows, Home, End and Escape as the contract's `keyboard` list says. A `MutationObserver` keeps one stop and refills an open readout when a renderer writes the points again.
- **An index is the data's, not the picture's.** A point's `index` is its series' place as the page gave it (a sunburst and a scatter count children and dots the same way), so `selected`, `current` and `chartselect` hold when the legend hides a series. A point carries `data-series` and `data-child`, and `chartselect`'s detail is read from the document: `index`, `label`, `name`, `series`, `child`, `values`.
- **A figure in the middle follows the legend.** `center.value` may be a function of the sum shown; a string is the page's own and stays.
- **The legend is checkboxes.** Its value is the names of the hidden series. Hiding a series lays the chart out again, so the scale fits what is left and slices close up; with `draw` the behavior hands the names to the renderer.
- **A readout can be driven.** The chart dispatches `chartpoint` from its root when its readout moves or closes (`detail: { index, label }`, both `null` on close), and what `chart()` returns has `point`, which opens the readout at an index without the focus and without the event, so two charts never echo. `chartSync(figures)` is those two and returns its stop; it adds no tab stop. `chart-group` on the element around small multiples makes every plot keep the most room over it that any keeps.
- **The data is also a table.** `chartRows(config)` reads the options, not the drawing, and returns `{ caption, columns, rows }`; `chartCsv(config)` writes the same rows as RFC 4180 text with figures as the data has them and formula-leading names guarded. A form gives its rows through `rows` on its layout function, beside `types`: a new form must give them, or the table falls back to a label with one column to each series.

## Adding a type or an option

1. Decide the job it does that no existing form does. A variant of a form is an option, not a type, and it goes in that form's module.
2. Write the form: `behaviors/chart-<type>.js` exports `chart<Type>`, the layout function with its `types` (and `palette`, and `rows` for its table, which `chartRows()` reads, where a row to a label and a column to a series does not suit it) set by `Object.assign`. It takes a `ChartKit` and fills `kit.layout` with data that is ready to write: percentages for what stands on the plot, a `d` for the canvas, a sentence for each point. It imports nothing; what several forms need goes in the core and reaches them through the kit. If it needs a pixel, the design is wrong; find the CSS length or the custom property that carries it.
3. Take it in `behaviors/chart.js` (`chartForms(…)`) and export it from `behaviors/index.js`; `tests/behaviors/index.test.ts` holds every file to an export of its own name. Add the type to `ChartType` and any new option to `ChartConfig` in the core. Each framework component names every option three times, in its props, in the call to `chartLayout` and in what it watches: add a new one to all of them, and to Vue's `defineProps`.
4. A new kind of mark is written in `plotMarkup` in the core through `element()`, which escapes. Never write `class="` followed by an expression in a template: the site's preview checker reads the bundled script.
5. Draw it in `chart.css` with tokens and the category roles; add each class and property to `chart.json` in the same change.
6. Render a new kind of mark in the React, Svelte and Vue components, which follow `plotMarkup` element for element, and extend the `chart` scenario. `layout.paths`, `layout.ticks`, `layout.values` and `layout.rules` are already rendered by all three: a mark that fits one of them needs no change there.
7. Add cases to `tests/behaviors/chart.test.ts`: the layout's numbers, the form's line in the contract check of `chartMarkup`, and the type in the list that is laid out with nothing to draw.
8. Give a new type a page: `site/content/charts/<type>/{metadata.ts,content.mdx}` with its previews and the options that matter to it, an entry in `charts` in `site/components/catalog.ts`, a cover in `site/components/cover/art/charts/<type>.astro` drawn from `chartLayout()` in ink for one series and in the cover palette's hues for several, as `$master-ui-covers` says, and a row in the Forms table and the modules table of `/components/chart`, in the table of `/guide/charts` and in the public skill's `references/charts.md`. A new option goes on the pages of the forms it changes and in the options table of `/components/chart`.

## Verification

Run what `$master-ui-components` lists. For a chart also:

- Read the numbers in the layout, not the picture: assert paths, percentages and sentences in the test.
- Look at it in light and dark, in the Paper preview on `/guide/theming`, at 320px and at a wide width, and with every series hidden but one.
- `tests/components/chart-geometry.ts` asks a browser what only it knows: names never meet or leave the plot, a busy chart holds its room, a reference's line runs the whole plot where no value is in its way, and its label stands on no bar, no value, no name of a scale and no other label, with the label or its key shown and never both, at seven widths. It runs in `tests/frameworks/browser.test.ts` against `dist/standalone.css`, so build first.
- A documentation preview runs a prebuilt bundle of the behaviors: a change to a behavior shows only after the site is prepared again, so check it in a specimen compiled from source.
- Measure in the browser that a bar's corner radius, a dot and a stroke are the same in a narrow and a wide plot, and that the plot's box does not change when the readout opens.
- Hover, then use Tab and the arrow keys, then toggle the legend. A transition does not advance in a hidden tab: take a screenshot before judging motion.
- Check `prefers-reduced-motion`, and read the forced-colors rules; say which of forced colors, a touch device, Safari and Firefox were not run.
