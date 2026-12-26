# Charts

`chart` draws more than twenty forms, from lines, areas and bars to a pie, a donut, rings, a radar, a scatter, a treemap and a sunburst, as one SVG that fits the width it is given. Read its contract first: `npx master-ui read chart`, which lists every option, or `https://ui.master.co/components/chart.md`.

## Is it a chart

Start from what the reader has to see. When a figure says it, do not draw it.

| The reader has to see | Use |
| --- | --- |
| How values go on over time | `chart` with `type: 'line'`, or `'area'` for one or two series |
| What rose and fell between two moments | `chart` with `type: 'slope'`; two values of each thing in a list, `'dumbbell'` |
| How ranks changed | `chart` with `type: 'bump'` |
| Amounts compared with each other | `chart` with `type: 'bar'`; `horizontal: true` when the names are long |
| How one figure became another | `chart` with `type: 'waterfall'` |
| Each of several measures against its own target, over bands of how good it is | `chart` with `type: 'bullet'` |
| Which few causes make most of one count | `chart` with `type: 'pareto'` |
| How two groups are made up over the same steps, such as ages | `chart` with `type: 'pyramid'` |
| Spans between two values | `chart` with `type: 'range'` |
| What totals are made of, over time or across groups | `chart` with `stacked: true`, on bars or areas; `type: 'marimekko'` when the groups differ in size |
| What one whole is made of | `chart` with `type: 'donut'` or `'pie'` for five parts at most, `'waffle'` to the percent, `'treemap'` for many parts, `'sunburst'` for two levels; along one bar, `breakdown` |
| How much of a flow reaches each stage | `chart` with `type: 'funnel'` |
| Where a flow that splits and joins goes | `chart` with `type: 'sankey'`, for about ten stages at most |
| Which way the answers to several questions lean, from disagree to agree | `chart` with `type: 'diverging'` |
| A few readings, each with a whole of its own | `chart` with `type: 'rings'` |
| Two or three things on five to eight shared measures | `chart` with `type: 'radar'` |
| How readings are spread | `chart` with `type: 'histogram'`; several groups at once, `'box'`; every reading of a few groups of up to about 50 (half that on a phone), or readings with names, `'strip'` |
| A pattern across two named scales | `chart` with `type: 'heatmap'` |
| Two measures against each other | `chart` with `type: 'scatter'`; a `size` on each point for a third |
| One figure and how it moved | `stat` |
| Which way a series went, in a sentence or a row | `sparkline` |
| One reading and how near its limit it is | `gauge`, `meter` |
| A pattern across many small values, with no scales | `heatmap` |
| Exact numbers compared in columns | `table` |

One scale to a chart: two measures of different size are two charts, never a scale on each side. A Pareto chart draws its bars as shares of the total on the same scale as its running share, and says the counts in the readout and the table. Thousands of points, a zoom, a brush, streaming values, a map, a network, a candlestick or a violin need a charting engine, not this component.

## Write one

Do not write the SVG by hand. Three things write the same chart from the same options:

- **In a framework**, the component: `npx master-ui add chart` copies it into `ui/`. Its props are the options below, and it draws again when one changes, so a filter only gives it other `series`; its value is the names of the hidden series, and with `select` the chosen point's index is a second one (`selected`: `onSelectedChange` in React, `bind:selected` in Svelte, `v-model:selected` in Vue).
- **In a page with a script**, the behavior, on an element with the class `chart`:

  ```js
  import { chart } from '@master/ui/behaviors/chart.js'

  chart(document.querySelector('.chart'), {
    type: 'line',
    label: 'Latency by region, in milliseconds',
    labels: ['Jan', 'Feb', 'Mar', 'Apr'],
    series: [
      { name: 'Tokyo', values: [42, 44, 41, 47] },
      { name: 'Frankfurt', values: [61, 58, 63, 66] },
    ],
  })
  ```

- **On a server**, `chartMarkup(options)` from the same module returns the markup that goes inside the element; it escapes every word. The chart then reads with no script, and `chart(element)` with no series, or `attach()`, adds the readout and the keys.

Calling `chart()` again on the same element replaces the chart, and the function it returns stops it.

`chart.js` has every form. For the smallest script, import `chartCore` and `chartForms` from `@master/ui/behaviors/chart-core.js` and only the forms the page draws, such as `chartCartesian` from `@master/ui/behaviors/chart-cartesian.js` for lines, areas and bars; call `chartForms(chartCartesian)` once, then `chartCore(element, options)`.

## The data

| Form | A series holds |
| --- | --- |
| `line`, `area`, `bar`, `radar`, `slope`, `bump`, `marimekko`, `dumbbell`, `heatmap` | `name` and `values`, one for each of the chart's `labels`; `null` leaves a gap in a line. A heatmap's series is a row |
| `line`, `area`, `bar` with what a value may be | also `low` and `high`, one of each to a label: a band around a line, a whisker on a bar |
| `waterfall` | one series: `values` whose first is the opening figure and the rest steps up or down |
| `bullet` | `name`, one `value`, a `target` and `bands`, the ends of the bands from poor to good on the scale |
| `pareto` | one series: `values`, the count of each of the chart's `labels`, in any order; the chart sorts them |
| `pyramid` | two series, the left side first: `name` and `values`, one for each step in `labels`, which run down from the first, so the oldest age comes first |
| `diverging` | the answers in order from one end to the other: `name` and `values`, counts or percentages, one for each question in `labels`; with an odd count the middle one is neutral |
| `strip` | `name` and `values`, the raw readings of a group, or `children`, each `{ name, value }`, when the readings have names |
| `range` | `name` and `ranges`, a `[low, high]` pair for each label |
| `histogram`, `box` | `name` and `values`, the raw readings; the chart bins or sums them. In a box plot each series is a group |
| `pie`, `donut`, `rings`, `funnel`, `waffle`, `treemap` | `name` and one `value`; a ring may give its own `max`; a funnel's series are its stages in order |
| `sunburst` | `name` and `children`, each `{ name, value }` |
| `sankey` | the stages: `name` and `children`, each `{ name, value }`, where `name` is the stage the flow goes on to; a stage nothing leaves needs no series |
| `scatter` | `name` and `points`, each `{ x, y }` with an optional `size` and `label` |

- `label` is required in practice: it is the plot's accessible name. Write a sentence that says what is measured and in what unit.
- `format` and `tickFormat` take a number and return a string. A series' own `format` writes that series' values, for series in different units. Give `locale` when a server writes the chart, so both sides agree.
- A series with `type: 'line'` in a bar chart is drawn as a line over the bars, on the same scale.
- `stacked: 'percent'` makes every stack a whole; `stacked: 'stream'` centers stacked areas on a middle line. `mark: 'lollipop'` draws bars as stems with a dot.
- A waterfall's `total` names a closing bar at the sum; `subtotals` lists the indices of labels drawn as whole bars at the count there; `good: 'down'` turns its inks for costs; `horizontal: true` runs it across. A funnel's `share` is `'first'`, `'previous'` or `false`, and funnels side by side share one `max`. A waffle's `unit` makes a cell that many of what is counted. A dumbbell's and a slope's `change` writes the signed difference. A bullet's `grades` names its bands. A histogram's `bins` asks for about that many bins. A bump chart ranks the highest value first unless `ascending`. A pyramid draws what the larger side of a row has more in a second shade: say so in the card's description, and set `change`, which says how much in the readout and the table. A diverging chart's `neutral: 'apart'` stands the middle answer in a column of its own; sort its questions by how many agree before giving them, and give counts in every row or percentages in every row. A strip plot's `values` writes each median. A box plot's `words` names its five figures in the page's language.
- `current` marks one point with `aria-current`; with the class `chart-quiet` on the chart, its bars alone are ink.
- A series that is context, last year or a plan, is `quiet: true`: muted and read last. `highlight` with a series' name, or a list, steps the others back and keeps their colors and their order: for one series of several that the page points at.
- `partial` is the index of a period still running, such as this month so far, in a line, an area or a bar chart: its bars are hatched, the line into it is dashed, and its name in the readout says `so far` (`words.partial` in another language, where a `{label}` in it writes the whole name: `'{label}（至今）'`). Do not leave a month half over drawn as a month that fell, and say it in the title or the description too.
- `select: true` lets the reader choose a point with a press, Enter or Space, for a chart that opens what a point stands for. Listen for `chartselect` on the chart and read `event.detail.index` and `label`, both null when the point is let go; show what it opens beside the chart, and the whole period when nothing is chosen. `selected` chooses one to begin with, and the returned function's `selected` reads or sets it without an event. Do not reach for `--chart-index` or the points' order to find the data.
- A chart fills the width it is given. In a row of things give it a width or let it grow; set its height with `--chart-height`, and a pie's, a donut's or rings' width with `--chart-size`.

## Color

- A chart of one series is ink. Leave it so unless the product already gives that thing a color.
- Several series, and the parts of a whole, take a category each in this order: blue, orange, teal, violet, amber, pink, green, sky. Do not pass colors, and do not reorder the list to change one.
- When a color follows a thing across the product, name the series' `category` (`{ name: 'Tokyo', category: 'blue', … }`), so it matches that thing's `badge-category` or `chip-category`.
- More than eight series repeat the order: fold the rest into "Other" or draw a second chart.
- A status color (`success`, `warning`, `danger`) never stands for a series. Say a status in words beside the chart. A waterfall alone draws its steps up and down in the status inks, with the sign written beside each value.
- A heatmap, a funnel, a box plot, a histogram, a strip plot, a treemap, a bullet and a Pareto chart are one ink in steps: do not give their series a palette. A Sankey diagram is ink too: give one stage a `category` to pick out one path. A diverging chart takes its two colors by itself, orange for the first answers and blue for the last; a `category` on the first and the last series names others. A treemap's tile takes a `category` only where the product already colors that part.

## What must stay true

- Each point is a list item named with its values; do not hide the plot from assistive technology or replace it with an image.
- A chart of two series or more keeps its legend. Its entries are checkboxes; `toggle: false` makes it a plain list.
- The readout is a convenience. Where exact numbers are the point, set `values: true`, which writes every bar's value at its end and a diverging chart's shares on their parts, or put a `table` beside the chart.
- Change how a chart looks through its custom properties and the theme's tokens, as [customizing](customizing.md) says, not by editing the markup it writes.
