/**
 * Chart core: what every form of the chart shares, with no form of its own.
 *
 * A form is a module that lays one kind of chart out: `chart-cartesian.js` lines, areas and bars,
 * `chart-pie.js` a pie and a donut, and so on. `chartForms()` takes the forms a page draws, and from then on
 * `chartLayout()`, `chartMarkup()` and `chartCore()` know their types. `chart.js` is this module with every
 * form already taken: import that unless the page should carry only the forms it draws.
 *
 * `chartLayout()` turns series into what the drawing holds, as data: the scale and its ticks, each series' path,
 * and every point with its marks, its place and the sentence that says it. It reads no element and measures
 * nothing. The plot has no size of its own: what stands on a scale is placed by percentages of the plot, and the
 * paths are written once in a 100 by 100 box that stretches to it, so one layout fits any width and a server, a
 * framework and this script draw the same chart.
 *
 * A chart with nothing to draw, no series or no value among them, is still a layout: the plot keeps its room and
 * the line it stands on, the names along it stay, and `empty` is what it says in words in the middle. The scale's
 * figures are left out, since a scale of nothing would read as one of something.
 *
 * `chartMarkup()` writes that layout as markup, for a server or a template: put it in an element with the class
 * `chart`. The words in it are escaped.
 *
 * `chartCore()` works a chart. Given series, it writes the chart into the root and writes it again when a series
 * is shown or hidden from the legend. Given none, it works the chart the page already holds. Either way a point
 * under the pointer, or reached with the arrow keys, shows its values in `chart-tip`, which the behavior fills
 * from what the point's marks carry (`data-name`, `data-value`) and places with `--chart-x`, `--chart-y` and
 * `--chart-reach`. Give `draw`, and it writes nothing: it calls `draw` with the names of the hidden series and a
 * renderer writes the same from `chartLayout()`.
 *
 * The value is the names of the hidden series. A legend's checkbox dispatches the `input` and `change` that say
 * it changed; setting the returned function's `value` dispatches nothing.
 *
 * Give `select`, and a point can be chosen, one at a time: a press, Enter or Space chooses it, and again lets it
 * go. The plot is then a listbox and its points options, marked `aria-selected`, and the root dispatches
 * `chartselect` with what the point is: its `index`, its `label`, its `name`, the `series` it belongs to, counted
 * in the data as given, and the `values` its readout says; the first four are null once it is let go. The returned
 * function's `selected` is the index, and setting it dispatches nothing. Without the script the chart stays a list.
 *
 * The point the readout is open for is the returned function's `point`: its index, or null while the readout is
 * closed. When the reader moves it, with the pointer, a finger or the keys, the root dispatches `chartpoint` with
 * its `index` and `label`, both null once the readout closes. Setting `point` opens the readout there, or closes
 * it with null, moves the tab stop with it and dispatches nothing: the focus stays where it is. `chartSync()` uses
 * the two to keep several charts on one point, for small multiples that share a scale.
 *
 * `chartRows()` gives a chart's data as the rows of a table, read from the same series and options and from no
 * mark, and `chartCsv()` the same rows as a file of comma-separated values.
 */

import { trusted } from './internal.js'

/**
 * @typedef {'line' | 'area' | 'bar' | 'scatter' | 'pie' | 'donut' | 'rings' | 'radar' | 'waterfall' | 'range' | 'dumbbell' | 'slope' | 'bump' | 'marimekko' | 'histogram' | 'box' | 'heatmap' | 'funnel' | 'waffle' | 'treemap' | 'sunburst' | 'bullet' | 'pareto' | 'pyramid' | 'diverging' | 'strip' | 'sankey'} ChartType
 */

/**
 * @typedef {object} ChartSeries
 * @property {string} name What the series is called, in the legend and beside its values.
 * @property {(number | null)[]} [values] One value to a label: a line's, an area's, a bar's, a radar's, a slope's, a bump's, a marimekko's, a waterfall's steps, a side of a pyramid, an answer of a diverging chart or a heatmap's row. `null` leaves a gap. For a histogram, a box or a strip, the raw readings.
 * @property {(number | null)[]} [low] The lower end of what a value may be, one to a label: with `high`, a band around a line or a whisker on a bar.
 * @property {(number | null)[]} [high] The upper end.
 * @property {([number, number] | null)[]} [ranges] A range chart's spans, one to a label: where each begins and ends.
 * @property {number} [value] The one value of a slice, a ring, a stage of a funnel, a share of a waffle, a tile of a treemap or a row of a bullet. In a Sankey diagram, how much a stage holds where that is more than its bands say: what stops there.
 * @property {number} [target] A bullet's row: the value it is held against, drawn as a rule across its bar.
 * @property {number[]} [bands] A bullet's row: where each of its bands ends, in order, from the first, which begins at the scale's start, to the last: `[150, 225, 300]` is three, poor to good. The chart's `grades` names them.
 * @property {number} [max] What a ring is full at. The chart's `max`, or 100, by default.
 * @property {{ x: number | string | Date, y: number, size?: number, label?: string }[]} [points] A scatter's points; with `size`, bubbles. An `x` is a number, or a moment where the scale across is one of time.
 * @property {{ name: string, value: number }[]} [children] A sunburst's parts of this part. In a strip plot, readings that have names, in place of `values`: a service, a person, a build. In a Sankey diagram, where the flow goes from this stage: the name of the stage it reaches, which is another series or an end of its own, and how much of it does.
 * @property {string} [category] A palette name for its category class, such as `blue` for `category-blue`.
 * @property {'line' | 'area' | 'bar'} [type] Another mark for this series than the chart's, such as a line over bars.
 * @property {number | false} [partial] In a line, an area or a bar chart, the index of the point of this series whose period is still running, where the chart's `partial` is not every series': this year's line runs into a month half over while last year's is whole. `false` leaves the series out of the chart's `partial`.
 * @property {boolean} [quiet] The series is context, not the subject: the period before, a benchmark, last year. It is drawn in a muted ink behind the others and takes no color from the palette, so one series beside it is still ink; it stands last in the legend and in the readout, and the keys never begin on it.
 * @property {(value: number) => string} [format] How this series' values are written, where the chart's `format` does not suit them: a share beside a count, a ring of gigabytes beside a ring of percent. Its values are written so wherever they are written, in the readout, in the point's sentence, on the plot and in the table; the scale's figures follow `tickFormat`.
 */

/**
 * @typedef {object} ChartReference A value or a moment the page names on the plot: a target, a limit, a median, a normal range, when an incident began.
 * @property {string} label What it is, in a word or two, with its figure where a reader needs it exactly: `Target 200`. It is written on the plot beside its line.
 * @property {number} [value] A line across the plot at this value of the scale: a target, a limit.
 * @property {number} [from] With `to`, a band of the scale from one value to another: a normal range.
 * @property {number} [to]
 * @property {number | string | Date} [at] A line down the plot at a place along the other scale: the index of a label or the label itself; a time, where the points stand in time; a value of the scale across, in a histogram or a scatter.
 * @property {'success' | 'warning' | 'danger'} [tone] A status ink for the line, where the label's words say that status. Without it the line is a muted ink.
 */

/**
 * @typedef {object} ChartConfig
 * @property {ChartType} [type] `bar` by default.
 * @property {string} [label] What the chart shows and in what unit: the plot's accessible name.
 * @property {string[]} [labels] The names along the scale, around a radar or of a heatmap's columns.
 * @property {ChartSeries[]} [series]
 * @property {string[]} [hidden] The names of the series left out, as the legend's unchecked boxes say.
 * @property {boolean | 'percent' | 'stream'} [stacked] Bars, or areas, stand on each other instead of side by side. `percent` makes every stack a whole; `stream` centers stacked areas on a middle line.
 * @property {boolean} [horizontal] Bars, ranges, dumbbells, boxes and a waterfall's steps run across, one row to a label. A bullet and a strip plot run across unless this is false; a pyramid and a diverging chart always do.
 * @property {'bar' | 'lollipop'} [mark] How a bar is drawn: `lollipop` is a stem with a dot at its end.
 * @property {'smooth' | 'linear' | 'step'} [curve] How a line goes from point to point. `smooth` never overshoots a value.
 * @property {number} [min] Where the scale starts. 0, or the lowest value below it, by default; a scatter, a range, a box and a strip start near their lowest. A pyramid's two sides always start at zero.
 * @property {number} [max] Where the scale ends. A round number above the highest value by default. A histogram's grows past it to hold a count above it. A funnel's widest stage fills the plot unless `max` is wider, so two funnels given one `max` are drawn to one scale; and a waffle with `unit` has room for `max` of what is counted, so two waffles given one `max` have cells of one size.
 * @property {number} [ticks] About how many steps the scale is marked in. 4 by default.
 * @property {boolean} [axis] Whether the scale's figures are written. False leaves its hairlines alone, for a small chart whose bars are read against each other. A pyramid that writes its values keeps only its two baselines then.
 * @property {(value: number) => string} [format] How a value is written beside its name.
 * @property {(value: number) => string} [tickFormat] How a tick is written. Compact once the scale reaches 10,000 by default.
 * @property {number} [xMin] A scatter's scale across, as `min`. A histogram's runs from the round step at or under it, and further to hold a reading below it.
 * @property {number} [xMax] As `max`. A histogram's runs to the round step at or over it, and further to hold a reading above it.
 * @property {number} [xTicks]
 * @property {(value: number) => string} [xFormat]
 * @property {boolean} [dots] A line's points are always marked, not only the one under the pointer.
 * @property {boolean} [names] Whether each line and each area is named where it ends, beside the plot, so none is told by its color alone. With two of them or more by default; false leaves the names to the legend.
 * @property {boolean} [values] Every bar's value is written at its end, and every cell's value on a heatmap's cell, in a plot wide enough for the widest of them. A bullet writes each row's value after the plot, a pyramid both of a row's at the outer ends of its bars, where the halves keep room enough to be read, a diverging chart each share on its part where it fits, and a strip plot each median beside its rule, where the rows are far enough apart. A Sankey diagram writes each stage's value after its name unless this is false.
 * @property {number} [current] The index of the point that is the point of the chart: it is marked `aria-current`.
 * @property {number} [partial] The index of a point whose period is still running, such as this month so far, counted as `current` is. In a line, an area or a bar chart its bars are hatched and the line into it and out of it is dashed, so it is not read as a fall, and its name says so. A series with a `partial` of its own keeps that one instead.
 * @property {boolean} [legend] Whether a legend is written. With two series or more by default; a heatmap's is the scale of its tone, written unless this is false.
 * @property {boolean} [toggle] Whether the legend's entries are checkboxes that show and hide a series. True by default.
 * @property {string} [legendLabel] The legend's accessible name. `Series` by default, and `Scale` for a heatmap's.
 * @property {number} [hole] A donut's hole, as a share of its radius. .7 by default.
 * @property {{ value: string | ((total: number) => string), label?: string }} [center] What stands in a donut's hole, within rings or in the middle of a sunburst. A `value` that is a function is called with the sum of the values shown and returns the figure, so a total follows the legend: `{ value: (total) => total + ' GB', label: 'Used' }`.
 * @property {string} [total] A waterfall's closing bar: its name. Without one the chart ends on its last step.
 * @property {number[]} [subtotals] In a waterfall, the indices of the labels that are subtotals: each is a bar on the baseline at the count there, such as gross profit before the costs that follow it, and its own value is not read.
 * @property {'up' | 'down'} [good] Which way a waterfall's step is good. `up` by default: a step up is drawn in the success ink and a step down in the danger ink. `down` for what is spent, costs, where a step up is the danger ink.
 * @property {'first' | 'previous' | false} [share] What a funnel's stage writes after its value: its share of the first stage, `first` by default; of the stage before it, `previous`, which is the step's conversion; or nothing, `false`.
 * @property {boolean | ((change: number) => string)} [change] A dumbbell and a slope write the change of each row or line, from its first value to its last, signed: beyond a dumbbell's further end, and after a line's last value, `55 (-27)  Virginia`. The readout says it last. It is written as `format` writes a value, or by a function given here, for a change that is not a value: `(change) => change + ' pts'` for a change between two shares, which `%` would say as a share of the first. A plus is put before a rise. In a pyramid it is how much more the larger side of a row holds, with no sign, said in the readout and the table.
 * @property {'split' | 'apart'} [neutral] In a diverging chart with an odd count of series, where the one in the middle stands: `split`, the default, on zero with half of it to either side, or `apart`, on a line of its own after the others, so that both sides begin at zero.
 * @property {string[]} [grades] The names of a bullet's bands, in order from the first to the last: `['Poor', 'Fair', 'Good']`. A row's value says the band it stands in.
 * @property {number} [unit] In a waffle, what one cell counts. Each part takes a cell for each `unit` of its value, and the cells are as many as the parts fill, in a grid as near a square as they make, in place of a hundred that are each a percent. With `max` the grid is as near a square as that many would make, and the cells fill it from the foot.
 * @property {string | string[]} [highlight] The series the chart is about, by name, in a line, an area or a bar chart, a pie, a donut, a radar, a slope and a bump, or the stage of a Sankey diagram whose bands it is about: the others step back, as they do beside the pointer, and keep their colors and their places in the legend and the readout. Their point under the pointer or with the focus shows them whole. Unlike `quiet`, which makes a series context, a muted ink read last, it takes nothing away from the others.
 * @property {number} [bins] About how many bins a histogram sorts its readings into. Chosen from their count by default.
 * @property {boolean} [ascending] In a bump chart, the lowest value ranks first.
 * @property {{ min?: string, q1?: string, median?: string, q3?: string, max?: string, partial?: string, above?: string, below?: string, within?: string, missing?: string, label?: string, time?: string, series?: string, name?: string, value?: string, share?: string, change?: string, level?: string, from?: string, to?: string, low?: string, high?: string, count?: string, outliers?: string, x?: string, y?: string, size?: string, target?: string, grade?: string, cumulative?: string, conversion?: string, reading?: string, flow?: string }} [words] The words the chart writes, in the page's language: the names of a box plot's five figures, `Min`, `Q1`, `Median`, `Q3` and `Max` by default, and `partial`, what follows the name of a period still running, `so far` by default, written `Dec (so far)`. A `partial` that holds `{label}` is the whole name instead, with the label put there: `{label}（至今）` writes `12 月（至今）`. `above`, `below` and `within` say where a value stands against a reference, `above Target 200`; each may hold `{label}` the same way. `missing` is what a heatmap's cell or a bullet's row with no reading says, `No data` by default. `flow` names a band of a Sankey diagram, `{from} to {to}` by default. The rest are the headings of the chart's table, which `chartRows()` writes: `label` over the names along the scale, `Label` by default, where a page says `Month` or `Region`; `time`, `series`, `name`, `value`, `share`, `change`, `level` (a waterfall's running total), `from`, `to`, `low`, `high`, `count`, `outliers`, `x`, `y`, `size`, `target`, `grade`, `cumulative` (a Pareto's running share) and `conversion` (a funnel's share of the stage before), each its own word in English by default. `value`, `target`, `cumulative` and `change` also name the rows of the readout that say them; a pyramid's `change` is `Difference` by default. `reading`, `Reading`, names a strip plot's reading that has no name of its own, beside `median` and `count`.
 * @property {(Date | number | string)[]} [times] When each step is, in place of `labels`, in a line or an area chart: a `Date`, a timestamp in milliseconds or a date string to a point, in order. The points stand where their times fall, so uneven moments are drawn unevenly apart, and the scale under them is marked at the hours, days, weeks, months or years that suit its span.
 * @property {string} [timeZone] An IANA time zone the times are written in, such as `Asia/Tokyo`: where a day begins, and what a moment is called. The reader's own by default; give it when a server writes the chart, so both sides agree.
 * @property {'linear' | 'log'} [scale] `log` marks the scale in powers of ten, each as far from the next, for values that span orders of magnitude, in a line, an area, a bar chart or a scatter. A value of zero or under has no place on it: it stands at the foot of the plot.
 * @property {'linear' | 'log' | 'time'} [xScale] A scatter's scale across: `log` as `scale`, or `time`, where each point's `x` is a moment and the scale is marked as `times` are.
 * @property {ChartReference[]} [references] Values and moments the page names on the plot, in a line, an area or a bar chart, a histogram, a scatter, a strip plot and a Pareto chart, whose values are shares in percent: a dashed line at a `value` of the scale or `at` a place along the other one, or a band `from` a value `to` another, each with its `label` written beside it. The scale grows to hold them, the plot's name says them, and where one series is drawn each point says which side of a value it is on.
 * @property {number} [midpoint] In a heatmap, the value that means neither side, such as 0 for a change or a correlation: a cell is as dark as its value is far from it, in one color over it and another under it, and the scale reaches as far under it as over it.
 * @property {string} [empty] What the plot says, in words, when there is nothing to draw: no series, or no value among them. `No data` by default; say what is missing, such as `No requests in this period`. An empty string writes nothing.
 * @property {string} [locale] A BCP 47 tag for the numbers. `en-US` by default.
 */

/**
 * @typedef {object} ChartMark One mark of a point.
 * @property {'bar' | 'dot' | 'line' | 'path' | 'slice' | 'track' | 'arc'} kind A bar is a rectangle, a dot a circle and a line a straight stroke, all placed on the plot; the others are paths in the canvas.
 * @property {string} classes Its classes, as the contract names them.
 * @property {string} [category] Its category's palette name.
 * @property {string} [name] The series it belongs to, for the readout.
 * @property {string} [value] Its value as text, for the readout.
 * @property {string} [x] A bar's place, as percentages of the plot.
 * @property {string} [y]
 * @property {string} [width]
 * @property {string} [height]
 * @property {string | number} [cx] A dot's center: percentages of the plot, or units of a radial canvas.
 * @property {string | number} [cy]
 * @property {number} [r] A dot's radius: pixels on the plot, units in a radial canvas. The stylesheet's own takes its place where CSS sets one.
 * @property {string} [x1] A line's ends, as percentages of the plot.
 * @property {string} [y1]
 * @property {string} [x2]
 * @property {string} [y2]
 * @property {boolean} [square] A dot drawn as a square, upright or on its corner: its classes say which.
 * @property {string} [d] A path.
 * @property {number} [stroke] A ring's width, in the canvas' units.
 * @property {number} [tone] How much of its color the mark takes, in percent: it is passed on as `--chart-tone`.
 * @property {number} [size] A bubble's radius in pixels: it is passed on as `--chart-dot`.
 */

/**
 * @typedef {object} ChartPoint What one step of the scale, one slice, one ring, one tile or one dot holds.
 * @property {number} index Its place in order. A point that is one series, a slice, a ring, a stage, a tile or a line of a slope, is counted as its series is given, and a dot and a cell as the data holds them, so the index of a point does not move when the legend hides another.
 * @property {number} [series] The index, in the series as given, of the one series the point belongs to: a slice, a ring, a dot, a box, a cell's row. A step of a scale, which holds a value of every series, has none.
 * @property {number[]} [also] The other indices it answers to, as `current`, `selected` and `point` count them: in a strip plot, those of the readings that share its value.
 * @property {number} [child] In a sunburst, the index of the part's child the point is, among its children as given; in a Sankey diagram, that of the band among its stage's. In a strip plot, that of the reading among its series', the first where several share a value.
 * @property {string} label Its name: the readout's title.
 * @property {string} text The sentence that says it: its accessible name.
 * @property {boolean} current
 * @property {number} x Where the readout stands, as a share of the plot (of its square, in a radial chart).
 * @property {number} y
 * @property {number} reach How far the point's marks stand from its place, as a share of the plot: to either side of `x`, or above and below `y` for bars that run across.
 * @property {{ x: string, y: string, width: string, height: string } | { cx: string, cy: string, r: number } | { d: string } | null} hit What the pointer lands on, when it is more than the marks.
 * @property {{ x1: string, y1: string, x2: string, y2: string } | null} cursor The hairline through the point.
 * @property {ChartMark[]} marks
 */

/**
 * @typedef {object} ChartLayout
 * @property {ChartType} type
 * @property {string} label
 * @property {string} classes The plot's classes.
 * @property {boolean} radial The points stand in the canvas, not on the plot.
 * @property {string} viewBox The canvas' box.
 * @property {boolean} stretch The canvas stretches to the plot instead of keeping its shape.
 * @property {number} gutter How many digits wide the labels beside the plot are.
 * @property {number} tail How many digits wide what is written after the plot is.
 * @property {number} middle How many digits wide the names between the two halves of a pyramid are: the halves stand that far apart. 0 in every other form.
 * @property {number} free In a strip plot that writes its medians, how much of the plot stands free between a median's rule and the row, or the group, beside it: the room of its figure, a share of the plot's height, or of its width where the groups stand up. 0 in every other form.
 * @property {boolean} foot Whether labels stand under the plot.
 * @property {{ x1: string, y1: string, x2: string, y2: string, base: boolean, side?: 'before' | 'after' }[]} grid The scale's hairlines. In a pyramid each belongs to a `side`, the half before the names or the one after them, and moves with it.
 * @property {{ text: string, classes: string, x: string, y: string, at: [number, number] | null, need?: number, until?: number, over?: boolean }[]} ticks A figure of the scale or a name along it. `at` is its place as shares of the plot, for what the stylesheet places: a name under the plot, which is kept inside it, and a name around a radar. A name under the plot is written from a plot `need` em wide, and only `until` it is that wide where a longer form of it takes its place. A figure that stands among the marks, as a radar's do up its first spoke, is written `over` them, so a line that passes it is cut by its halo instead of crossing it.
 * @property {{ kind: string, classes: string, d: string, category?: string, tone?: number }[]} paths What is drawn in the canvas and belongs to no point: a line, an area, a web.
 * @property {ChartPoint[]} points
 * @property {{ text: string, classes: string, x: string, y: string, rule?: number, room?: number, need?: number, until?: number, tone?: number, tall?: number }[]} values What is written on the plot: a bar's value, a line's name at its end, a tile's name, a cell's value, a reference's label. A value written on a heatmap's cell carries the cell's `tone`, so it is written in the color that is read on it. A tile's name and value are shown from a plot `need` em wide, where the tile, `tall` as a share of the plot's height, has the room of their lines. A bar's value with a reference's line beyond it carries how far the line is, `rule`, as a share of the plot, and the `room` in em it needs before the line: with less, the stylesheet writes it past the line. A reference's label in the plot is shown from a plot `need` em wide, and its key over the plot `until` then, `room` em before the plot's end; a label a line higher over the plot is there `until` the plot is that wide. One that begins at its line over a strip plot carries `rule` too, how far the plot's end is from the line, and moves back by what it is longer.
 * @property {{ classes: string, x1: string, y1: string, x2: string, y2: string, rule?: number, room?: number, need?: number, until?: number, frame?: boolean }[]} rules The lines of the references, drawn over the marks. A part of a line that stops short of a value is moved by `room` em, and by the share `rule` where the value steps past another line, drawn from a plot `need` em wide, where more than a stray dash of it is left, and in a `frame`, the plot's own box, which cuts it at the plot's edge; the sample of a key stands `room` em before the plot's end `until` the plot is that wide.
 * @property {{ name: string, category?: string, mark: string, hidden: boolean, value?: string, tone?: number }[]} legend The entries of the legend. A series drawn in a step of its color carries it, as a mark's `tone` is, and its key is drawn in that step.
 * @property {{ low: string, high: string, steps: number[], label: string, category?: string, under?: { steps: number[], category: string } } | null} scale A scale of tone in place of the legend: what the lightest and the darkest of a form's marks stand for, the tones from one to the other, each as a mark's `tone` is, and the name it is read by, which says both ends. Around a midpoint the scale has two sides: `under` holds the tones from the low end down to the midpoint, in the color of the values under it, and they are written before `steps`, which go on from the midpoint to the high end.
 * @property {string} empty What the plot says when there is nothing to draw; empty while there is, and while the legend hides every series.
 * @property {boolean} toggle
 * @property {string} legendLabel
 * @property {{ value: string, label?: string } | null} center What stands in the middle, its figure written; with an empty value, the place alone.
 * @property {string[]} hidden
 */

/**
 * @typedef {ChartSeries & { index: number }} ChartEntry A series with its place among all of them and the category it was given.
 */

/**
 * @typedef {ReturnType<typeof scale> & { log?: boolean }} ChartScale
 */

/**
 * @typedef {object} ChartKit What a form lays a chart out with.
 * @property {ChartType} type
 * @property {ChartConfig} config
 * @property {ChartLayout} layout The layout to fill.
 * @property {ChartEntry[]} all Every series, hidden ones too.
 * @property {ChartEntry[]} shown The series that are drawn.
 * @property {(value: number, series?: ChartSeries) => string} format How a value is written: a series' own `format`, given the series, or the chart's.
 * @property {(series: ChartEntry) => string} dim What a series' marks carry beside their own classes when the chart's `highlight` leaves it out: ` chart-series-dim`, or nothing. A quiet series, already a muted ink, is left as it is.
 * @property {(ticks: number[], own?: (value: number) => string) => (value: number) => string} tickFormat How a scale's ticks are written: in full, or compact once the scale reaches 10,000.
 * @property {(describe?: (series: ChartEntry, shown: boolean) => { mark?: string, value?: string, category?: string, tone?: number }, order?: ChartEntry[]) => void} legend Writes the legend's entries, when the chart has one: of every series, the quiet ones last, or of those in `order`, in that order.
 * @property {(axis: ChartScale, options?: { across?: boolean, format?: (value: number) => string, lines?: boolean, weigh?: (value: number) => number, side?: 'before' | 'after' }) => void} valueAxis Writes a scale's hairlines and figures: up the plot, or across it, where its figures give way as names do, those on the finest step first. With `weigh`, the figures of the lightest weight give way first instead. With `side` it is the scale of one half of a pyramid, and moves with that half.
 * @property {(labels: string[], middle: (index: number) => number, options?: { across?: boolean, edges?: boolean, whole?: boolean, weigh?: (index: number) => number, anchor?: number }) => void} nameAxis Writes the names along the other side: beside the plot, or under it, a dozen at most, each with the width of plot it needs. With `edges` they are the names of a line that runs from one edge of the plot to the other. With `weigh`, the names of the lightest weight give way first where the plot is narrow, all of one weight together, and those of the heaviest by halves. With `whole` they are moments the form chose, not the names of points: every one is written, whole or not at all.
 * @property {(scales: { value?: (value: number) => number, at?: (place: number | string | Date) => number | null, across?: boolean, joined?: boolean, hang?: number }) => void} references Writes the chart's references: `value` says where a value stands along the scale and `at` where a place stands along the other one, each as a share of the plot. With `across` the scale runs across. With `joined` the dots of a series are the points of a line, which a label keeps clear of as it does of a bar. With `hang` a label over the plot may reach that many em over the room before it, rather than be written in the plot. Call it after the points and the values at their ends are written: a label keeps clear of them and carries the width of plot it is clear from, with its key for a narrower one, the label of a line down the plot stands over the plot, and a value a line would cross is given what the stylesheet needs to write it past the line.
 * @property {(number: number, value?: (value: number) => number) => string} against Where a value stands against the references that are values, in words, to end a point's sentence with: `, above Target 200`. Empty with none. `value` is the scale the references are drawn on, as `references` takes it: one that has no place on it is not drawn, and not said.
 * @property {(here: (at: number | string | Date) => boolean) => string} noted The labels of the references that stand at a place along the other scale, joined: what the point there adds to its name. `here` says whether a reference's `at` is that point's place.
 * @property {(values: (Date | number | string)[], names?: (string | undefined)[]) => { moments: number[], name: (index: number) => string, at?: (moment: number) => number, write?: () => void }} time Reads moments, each a `Date`, a timestamp or a date string. `moments` are their milliseconds, NaN for one that is no time; `name` writes the moment at an index as its point says it, or the name given for it. With two moments apart, `at` says where a moment stands across the plot and `write` writes the scale under it, marked at the hours, days, weeks, months or years that suit its span.
 * @property {typeof scale} scale
 * @property {typeof logScale} logScale
 * @property {typeof moment} moment
 * @property {typeof curve} curve
 * @property {typeof segments} segments
 * @property {typeof runs} runs
 * @property {typeof pen} pen
 * @property {typeof sector} sector
 * @property {typeof circle} circle
 * @property {typeof round} round
 * @property {typeof percent} percent
 * @property {typeof clamp} clamp
 * @property {typeof real} real
 * @property {typeof width} width
 * @property {typeof brief} brief
 * @property {typeof spread} spread
 * @property {(series: ChartEntry) => { dot: string, key: string, square: boolean }} shape The shape a series' dots take, by its place among those that are not quiet, so that two are told apart without their colors: the classes its dots and its key's mark carry beside their own, and whether the dot is a square. A round dot, with no class, in a chart of one series.
 * @property {typeof cut} cut
 * @property {typeof add} add
 * @property {typeof span} span
 * @property {typeof numbers} numbers
 */

/**
 * @typedef {object} ChartCell One cell of a chart's table.
 * @property {string | number | null} value What the data holds: a number, a name, a moment as an ISO 8601 string, or null where there is none.
 * @property {string} text The same as the chart writes it: a number as `format` writes it, a share in percent, a moment as its point is named. Empty where there is no value.
 */

/**
 * @typedef {object} ChartTable A chart's data as the rows of a table.
 * @property {string} caption What the chart shows: its `label`.
 * @property {{ name: string, numeric: boolean }[]} columns The headings, in order. The first column names each row; a `numeric` one holds figures, which a table sets at the end edge.
 * @property {ChartCell[][]} rows Each row's cells, one to a column.
 */

/**
 * @typedef {object} ChartData What a form writes its table with: the chart's own data and no mark.
 * @property {ChartType} type
 * @property {ChartConfig} config
 * @property {ChartEntry[]} series Every series as given, those the legend hides too: a table holds the data, not the view.
 * @property {(value: number, series?: ChartSeries) => string} format How a value is written: a series' own `format`, given the series, or the chart's.
 * @property {(key: string, fallback: string) => string} word A heading from `words`, or the English one.
 * @property {(text: unknown) => ChartCell} name A cell that holds a name.
 * @property {(number: unknown, write?: (value: number) => string) => ChartCell} figure A cell that holds a number, written as the chart's `format` writes it, or as `write` does: `(value) => format(value, series)` for a series' own; empty for what is no number.
 * @property {(share: number) => ChartCell} share A cell that holds a share of a whole, from 0 to 1, written in percent.
 * @property {(text: string) => string} running The name of a period still running, as `words.partial` writes it.
 * @property {(values: unknown[]) => { moments: number[], name: (index: number) => string }} time Reads moments as the chart does: their milliseconds, NaN for one that is no time, and the name each point says its own by.
 * @property {(moment: number) => ChartCell} when A cell that holds a moment: its ISO 8601 string, and no text of its own.
 * @property {(own?: ChartEntry[] | ChartData['series']) => Pick<ChartTable, 'columns' | 'rows'>} matrix The table of a row to a label and a column to a series, for a type of the form that holds one; of the series given, where the form draws only those.
 * @property {ChartKit['tickFormat']} tickFormat
 * @property {typeof scale} scale
 * @property {typeof moment} moment
 * @property {typeof clamp} clamp
 * @property {typeof real} real
 * @property {typeof add} add
 */

/**
 * @typedef {((kit: ChartKit) => void) & { types: string[], palette?: 'always' | 'several' | 'never', rows?: (data: ChartData) => Pick<ChartTable, 'columns' | 'rows'> }} ChartForm A form: the function
 * that lays out the types it names. `palette` says when series with no category take one from the fixed order:
 * `several`, the default, when the chart has two or more; `always` for the parts of a whole; `never` for a form
 * whose marks are steps of one ink. `rows` writes the form's data as a table, for `chartRows()`; without it the
 * table has a row to a label and a column to a series.
 */

/** The order unnamed series take their categories in: told apart with every common kind of color blindness. */
const palette = ['blue', 'orange', 'teal', 'violet', 'amber', 'pink', 'green', 'sky']

/** @type {Map<string, ChartForm>} */
const forms = new Map()

/**
 * Take the forms a page draws. Returns every type that can be drawn now.
 * @param {...ChartForm} given
 */
export function chartForms(...given) {
  for (const form of given) for (const type of form.types) forms.set(type, form)
  return [...forms.keys()]
}

/** @type {WeakMap<Element, { controller: AbortController, options: object, original: WeakMap<Element, Record<string, string | null>>, hidden: () => string[], said: () => number | null, selected: () => number | null, point: (index: number | null) => void }>} */
const attached = new WeakMap()

const tau = Math.PI * 2
const epsilon = 1e-9

/** @param {number} number @param {number} [digits] */
const round = (number, digits = 2) => Number(number.toFixed(digits))
/** A share of the plot as a percentage. @param {number} share */
const percent = (share) => `${round(share * 100, 3)}%`
/** @param {number} number @param {number} low @param {number} high */
const clamp = (number, low, high) => Math.min(high, Math.max(low, number))
/** @param {unknown} value @returns {value is number} */
const real = (value) => typeof value === 'number' && Number.isFinite(value)

/** @param {unknown} text */
function escape(text) {
  return String(text).replace(/[&<>"]/g, (character) => (character === '&' ? '&amp;' : character === '<' ? '&lt;' : character === '>' ? '&gt;' : '&quot;'))
}

/** How wide a label is, in digits: a letter of a wide script counts as two and a point or a comma as half. @param {string} text */
function width(text) {
  let total = 0
  for (const character of text) total += /[.,:;'|\s]/.test(character) ? 0.5 : (character.codePointAt(0) ?? 0) > 0x2e7f ? 2 : 1
  return Math.ceil(total)
}

/**
 * How wide a name is in em, counted letter by letter. `width()` counts digits, which keeps room beside the plot
 * for the scale's figures; this is for names that stand side by side under it. Letters are counted in em because
 * a face's letters differ less from another's by its em than by its digit, and each kind of letter is counted as
 * wide as the widest of the faces a page is commonly set in draws it, so the count holds whatever the face.
 * @param {string} text
 */
function span(text) {
  let total = 0
  for (const character of text) {
    total += (character.codePointAt(0) ?? 0) > 0x2e7f ? 1
      : /[iljI]/.test(character) ? 0.3
        : /[.,:;'|!]/.test(character) ? 0.34
          : /[frt()[\]\s/-]/.test(character) ? 0.41
            : /[0-9$–]/.test(character) ? 0.64
              : /[mMW%@…—жшщюыфм]/.test(character) ? 0.98
                : /[w&+=<>~#]/.test(character) ? 0.84
                  : character !== character.toLowerCase() ? 0.72
                    : 0.6
  }
  return total
}

/**
 * A name cut to the room it has, with an ellipsis. It is cut after a word wherever one fits: as many whole words as
 * stand in the room with the ellipsis, and the first word whenever the word itself does, its ellipsis past the room,
 * since a word that fits is never cut inside. Only a name whose first word has no room is cut at a letter, and
 * never a letter or two into a word. A name that would keep fewer than four letters, or lose fewer than three, is
 * not cut: it gives way whole instead. What is written is counted again from its letters, so a name that takes
 * more than its room is never drawn over another.
 * @param {string} text @param {number} room In em.
 */
function cut(text, room) {
  if (span(text) <= room) return text
  const letters = [...text]
  const trim = (/** @type {string} */ kept) => kept.replace(/[\s.,:;/&(–—-]+$/, '')
  const worth = (/** @type {string} */ kept) => [...kept].length >= 4 && letters.length - [...kept].length >= 3
  let words = ''
  for (let end = 1; end < letters.length; end++) {
    if (!/\s/.test(letters[end]) || /\s/.test(letters[end - 1])) continue
    const head = trim(letters.slice(0, end).join(''))
    if (span(words ? `${head}…` : head) <= room) words = head
  }
  if (worth(words)) return `${words}…`
  let kept = ''
  for (const character of text) {
    if (span(`${kept}${character}…`) > room) break
    kept += character
  }
  // The first letter or two of a word say nothing: the cut goes back to the end of the word before.
  if (!/\s/.test(letters[[...kept].length] ?? ' ')) kept = kept.replace(/(\s)\S{1,2}$/, '$1')
  kept = trim(kept)
  return worth(kept) ? `${kept}…` : text
}

/** @param {string | undefined} locale @param {Intl.NumberFormatOptions} options */
function numbers(locale, options) {
  try {
    return new Intl.NumberFormat(locale ?? 'en-US', options)
  } catch {
    return new Intl.NumberFormat('en-US', options)
  }
}

/**
 * How a value is written where the page gives no `format`: with two decimals at most, and one under a hundredth
 * with its first two figures, since `0` for 0.004 says there is nothing. Nothing is never written as `-0`.
 * @param {string | undefined} locale @returns {(value: number) => string}
 */
function plain(locale) {
  const whole = numbers(locale, { maximumFractionDigits: 2 })
  const small = numbers(locale, { maximumSignificantDigits: 2 })
  return (value) => (value && Math.abs(value) < 0.01 ? small : whole).format(value + 0)
}

/**
 * How the figures of a scale are written: compact once it reaches 10,000, and otherwise in full, with the
 * decimals its step needs, so two ticks of a scale of millionths are not both `0`. A scale that does not begin at
 * zero may run from 100,000 to 100,040: where the compact figures would all be `100K`, they are written in full.
 * A compact figure keeps the decimals its tick has, two at most: a step of 250,000 is `1.25M`, where one would say `1.3M`.
 * @param {string | undefined} locale @param {number[]} ticks @returns {(value: number) => string}
 */
function figures(locale, ticks) {
  const compact = ticks.some((tick) => Math.abs(tick) >= 10000)
  const step = ticks.length > 1 ? Math.abs(ticks[1] - ticks[0]) : 0
  const digits = step > 0 ? clamp(Math.ceil(-Math.log10(step)) + 1, 6, 20) : 6
  const full = numbers(locale, { maximumFractionDigits: digits })
  if (!compact) return (value) => full.format(value)
  const [tenths, hundredths, exact] = [1, 2, 6].map((places) => numbers(locale, { notation: 'compact', maximumFractionDigits: places }))
  const short = ticks.every((tick) => tenths.format(tick) === exact.format(tick)) ? tenths : hundredths
  const formatter = new Set(ticks.map((tick) => tenths.format(tick))).size < ticks.length ? full : short
  return (value) => formatter.format(value)
}

/**
 * Two numbers added as they are written, in decimals: 0.1 and 0.2 are 0.3, not 0.30000000000000004, and what goes up
 * by 0.3 and down again is back at nothing, not a trace of it with a sign. A level, a change and a total are read, and handed to the page, so.
 * @param {number} a @param {number} b
 */
function add(a, b) {
  const decimals = (/** @type {number} */ number) => {
    const [figures, power = '0'] = String(number).split('e')
    return (figures.split('.')[1]?.length ?? 0) - Number(power)
  }
  return Number((a + b).toFixed(clamp(Math.max(decimals(a), decimals(b)), 0, 100))) + 0
}

/**
 * A name written beside the plot, whose room is taken from the plot: cut to about eighteen letters, a letter of a
 * wide script counted as two. The point still says it whole.
 * @param {string} text
 */
function brief(text) {
  const letters = [...text]
  const wide = (/** @type {string} */ letter) => ((letter.codePointAt(0) ?? 0) > 0x2e7f ? 2 : 1)
  if (letters.reduce((sum, letter) => sum + wide(letter), 0) <= 18) return text
  let room = 17
  return `${letters.slice(0, letters.findIndex((letter) => (room -= wide(letter)) < 0)).join('')}…`
}

/**
 * Names down one side of the plot, each as near its line's end as the ones over it allow. Names pushed past the
 * lowest place one can have go back up, as far as the ones under them need, so none is pushed off the plot.
 * @template {{ y: number, text: string }} T
 * @param {T[]} ends @param {number} foot The lowest place, as a share of the plot. @param {number} apart How far apart two stand, as the same share.
 */
function spread(ends, foot, apart) {
  const sorted = [...ends].sort((a, b) => a.y - b.y)
  for (let index = 1; index < sorted.length; index++) sorted[index].y = Math.max(sorted[index].y, sorted[index - 1].y + apart)
  if (sorted.length && sorted[sorted.length - 1].y > foot) {
    sorted[sorted.length - 1].y = foot
    for (let index = sorted.length - 2; index >= 0; index--) sorted[index].y = Math.min(sorted[index].y, sorted[index + 1].y - apart)
  }
  return sorted
}

/** The shapes of dots, in the order series take them: a dot, a ring, and a square on its corner and upright, each filled and then hollow. */
const shapes = [
  { dot: '', key: '', square: false },
  { dot: ' chart-dot-hollow', key: ' chart-key-hollow', square: false },
  { dot: ' chart-dot-diamond', key: ' chart-key-diamond', square: true },
  { dot: ' chart-dot-diamond chart-dot-hollow', key: ' chart-key-diamond chart-key-hollow', square: true },
  { dot: ' chart-dot-square', key: ' chart-key-square', square: true },
  { dot: ' chart-dot-square chart-dot-hollow', key: ' chart-key-square chart-key-hollow', square: true },
]

/**
 * A scale from a round number to a round number, with a tick at each round step between them. A scale of values
 * that are all whole numbers, counts of things, is not marked between whole numbers, and a scale of nothing but
 * zeros is marked at zero alone: a step above it would read as a value the data never had.
 * @param {number} low @param {number} high @param {number} count @param {number} [from] @param {number} [to]
 * @param {boolean} [counted] Every value is a whole number.
 */
function scale(low, high, count, from, to, counted) {
  if (real(from)) low = from
  if (real(to)) high = to
  if (low === 0 && high === 0) return { start: 0, end: 1, ticks: [0], at: (/** @type {number} */ value) => value }
  if (!(high > low)) high = low + (Math.abs(low) || 1)
  const steps = Math.max(1, count)
  const power = Math.max(counted ? 1 : 0, 10 ** Math.floor(Math.log10((high - low) / steps)))
  // The round step that marks the scale in the number of steps asked for, or the nearest to it: of two as near,
  // the finer. A quarter (25, 250) is a step only where it is a whole number.
  let step = power
  let off = Infinity
  for (const candidate of power >= 10 ? [1, 2, 2.5, 5, 10] : [1, 2, 5, 10]) {
    const size = candidate * power
    const marks = (real(to) ? to / size : Math.ceil(high / size - epsilon)) - (real(from) ? from / size : Math.floor(low / size + epsilon))
    if (Math.abs(marks - steps) < off - epsilon) (step = size), (off = Math.abs(marks - steps))
  }
  const exact = (/** @type {number} */ number) => Number(number.toPrecision(12))
  const start = real(from) ? from : exact(Math.floor(low / step + epsilon) * step)
  const end = real(to) ? to : exact(Math.ceil(high / step - epsilon) * step)
  const ticks = []
  // What rounding leaves is counted in steps: a fixed sliver is thousands of them on a scale of billionths.
  for (let index = Math.ceil(start / step - epsilon); exact(index * step) <= end + step * 1e-6; index++) ticks.push(exact(index * step))
  return { start, end, ticks, at: (/** @type {number} */ value) => (value - start) / (end - start) }
}

/**
 * How round a figure of a scale is: how many rounder steps it stands on, one after another, each a step two
 * figures at least stand on. A step of 2 goes to 10 where two figures are tens, and a step doubles otherwise. So
 * the figures of a scale give way to rounder ones and are never left as a lone zero: of 0 to 15 by ones the odd
 * ones go first, then all but 0 and 10; of 0 to 8,000 by 2,000, all but 0, 4,000 and 8,000, then 4,000.
 * @param {number[]} ticks @param {number} value
 */
function rounder(ticks, value) {
  let size = Math.abs(ticks[1] - ticks[0])
  if (!(size > 0)) return 0
  const on = (/** @type {number} */ number, /** @type {number} */ step) => Math.abs(number / step - Math.round(number / step)) < 1e-6
  let rank = 0
  for (; rank < 24; rank++) {
    const lead = size / 10 ** Math.floor(Math.log10(size) + 1e-9)
    const next = (Math.abs(lead - 2) < 1e-6 ? [size * 5, size * 2] : [size * 2]).find((step) => ticks.filter((tick) => on(tick, step)).length > 1)
    if (!next || !on(value, next)) break
    size = next
  }
  return rank
}

/**
 * A scale of powers of ten, each as far from the next as from the one before: for values that span orders of
 * magnitude, where a linear scale would press all but the largest against the baseline. It is marked at every power
 * of ten, and at 2 and 5 times each where it holds two powers or fewer. Zero and anything under it has no place on
 * such a scale, so `at` puts it at the scale's start, never at a place that is not a number.
 * @param {number} low The smallest value above zero. @param {number} high @param {number} [from] @param {number} [to]
 */
function logScale(low, high, from, to) {
  if (!(high > 0)) high = low > 0 ? low : 10
  if (!(low > 0)) low = high
  let start = real(from) && from > 0 ? from : 10 ** Math.floor(Math.log10(low) + epsilon)
  let end = real(to) && to > start ? to : 10 ** Math.ceil(Math.log10(high) - epsilon)
  if (!(end > start)) end = real(to) && to > 0 && !(real(from) && from > 0) ? ((start = end / 10), end) : start * 10
  const span = Math.log10(end / start)
  const exact = (/** @type {number} */ number) => Number(number.toPrecision(12))
  // Every power where there are few, every other one, or every third, where there are many.
  const stride = Math.max(1, Math.ceil(span / 8))
  const ticks = []
  for (let power = Math.floor(Math.log10(start) - epsilon); power <= Math.ceil(Math.log10(end) + epsilon); power += 1) {
    if (stride > 1 && ((power % stride) + stride) % stride) continue
    for (const lead of span <= 2 + epsilon ? [1, 2, 5] : [1]) {
      const tick = exact(lead * 10 ** power)
      if (tick >= start * (1 - epsilon) && tick <= end * (1 + epsilon)) ticks.push(tick)
    }
  }
  return { start, end, ticks, log: true, at: (/** @type {number} */ value) => (value > 0 ? Math.log10(value / start) / span : 0) }
}

/** Whether a figure is a power of ten. @param {number} value */
const decade = (value) => value > 0 && Math.abs(Math.log10(value) - Math.round(Math.log10(value))) < 1e-9

/** A moment in milliseconds: a `Date`, a timestamp or a date string; NaN for anything that is no time. @param {unknown} value */
function moment(value) {
  const time = value instanceof Date ? value.getTime() : typeof value === 'number' ? value : typeof value === 'string' && value ? Date.parse(value) : NaN
  // Past 8.64e15 milliseconds either side of 1970 there is no date, and a formatter given one throws: a timestamp in nanoseconds.
  return Math.abs(time) <= 8.64e15 ? time : NaN
}

/**
 * A date formatter that never throws: a locale or a time zone the platform does not know falls back to the default.
 * @param {string | undefined} locale @param {string | undefined} timeZone @param {Intl.DateTimeFormatOptions} options
 */
function dates(locale, timeZone, options) {
  for (const [tag, zone] of [[locale, timeZone], [locale, undefined], ['en-US', undefined]]) {
    try {
      return new Intl.DateTimeFormat(tag ?? 'en-US', { ...options, timeZone: zone })
    } catch {}
  }
  return new Intl.DateTimeFormat('en-US', options)
}

const second = 1000
const minute = 60 * second
const hour = 60 * minute
const day = 24 * hour
/** The steps a day is marked in. Each divides a day, so a step counted from midnight lands on round hours. */
const clock = [second, 5 * second, 15 * second, 30 * second, minute, 5 * minute, 15 * minute, 30 * minute, hour, 2 * hour, 3 * hour, 6 * hour, 12 * hour]

/**
 * The clock of a time zone: what its wall clock reads at a moment, as the milliseconds a UTC clock would read the
 * same figures at, and back. No date library: `Intl.DateTimeFormat` reads the wall clock, and the way back takes
 * the zone's offset at the moment, twice, so a boundary on either side of a change of clocks is found.
 * @param {string | undefined} timeZone
 */
function zone(timeZone) {
  const parts = dates('en-US', timeZone, { hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' })
  const wall = (/** @type {number} */ time) => {
    /** @type {Record<string, number>} */
    const read = {}
    for (const part of parts.formatToParts(time)) read[part.type] = Number(part.value)
    return Date.UTC(read.year, read.month - 1, read.day, read.hour % 24, read.minute, read.second) + (((time % second) + second) % second)
  }
  /** How far the wall clock stands from the UTC one at a moment. */
  const offset = (/** @type {number} */ time) => wall(time) - time
  return { wall, moment: (/** @type {number} */ read) => read - offset(read - offset(read)) }
}

/**
 * The marks of a scale of time between two moments: a dozen at most, at the boundaries people count time by. The
 * finest step that fits is taken, of seconds, minutes and hours counted from midnight, days, weeks from the
 * locale's first day, months, quarters, half years and years. A mark on a larger boundary is written as that
 * boundary, midnight as its day and January as its year, and weighs more, so it gives way last.
 * @param {number} from @param {number} to @param {string | undefined} locale @param {string | undefined} timeZone
 * @returns {{ ticks: { at: number, text: string, weight: number }[], anchor: number }}
 */
function timeScale(from, to, locale, timeZone) {
  const { wall, moment: back } = zone(timeZone)
  const [first, last] = [wall(from), wall(to)]
  const span = last - first
  const write = (/** @type {Intl.DateTimeFormatOptions} */ options) => {
    const formatter = dates(locale, timeZone, options)
    return (/** @type {number} */ time) => formatter.format(time)
  }
  const asDay = write({ month: 'short', day: 'numeric' })
  const asYear = write({ year: 'numeric' })
  /** @type {{ read: number, text: (time: number) => string, weight: number, anchor?: boolean }[]} */
  let marks = []
  const steps = [...clock, day, 2 * day]
  const step = steps.find((size) => span / size <= 12)
  if (step) {
    const asTime = write(step < minute ? { hour: 'numeric', minute: '2-digit', second: '2-digit' } : step < hour ? { hour: 'numeric', minute: '2-digit' } : { hour: 'numeric' })
    for (let read = Math.ceil(first / step - epsilon) * step; read <= last; read += step) {
      // Midnight is written as its day. Within the day, a mark weighs as many coarser steps as it stands on.
      const midnight = !(read % day)
      marks.push({ read, text: midnight ? asDay : asTime, weight: step < day ? [...clock, day].filter((size) => size > step && !(read % size)).length : 0, anchor: step >= day && new Date(read).getUTCDate() === 1 })
    }
  } else if (span / (7 * day) <= 12) {
    // Weeks begin on the locale's first day: Monday where it says nothing.
    let begins = 1
    try {
      const tag = /** @type {Intl.Locale & { getWeekInfo?: () => { firstDay?: number }, weekInfo?: { firstDay?: number } }} */ (new Intl.Locale(locale ?? 'en-US'))
      begins = (tag.getWeekInfo?.() ?? tag.weekInfo)?.firstDay ?? 1
    } catch {}
    for (let read = Math.ceil(first / day - epsilon) * day; read <= last; read += day) {
      if (new Date(read).getUTCDay() === begins % 7) marks.push({ read, text: asDay, weight: 0 })
    }
  } else {
    const months = span / (30.44 * day)
    const size = [1, 3, 6].find((count) => months / count <= 12)
    const begin = new Date(first)
    if (size) {
      const asMonth = write({ month: 'short' })
      for (let count = begin.getUTCFullYear() * 12 + begin.getUTCMonth(); ; count++) {
        const read = Date.UTC(Math.floor(count / 12), count % 12, 1)
        if (read > last) break
        // January is written as its year. A month weighs as many of a quarter, a half and a year as it begins.
        if (read >= first && !((count % 12) % size)) marks.push({ read, text: count % 12 ? asMonth : asYear, weight: [3, 6, 12].filter((every) => every > size && !((count % 12) % every)).length })
      }
    } else {
      const years = months / 12
      const every = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000].find((count) => years / count <= 12) ?? 1000
      /** @type {number[]} */
      const all = []
      for (let year = Math.ceil(begin.getUTCFullYear() / every) * every; Date.UTC(year, 0, 1) <= last; year += every) if (Date.UTC(year, 0, 1) >= first) all.push(year)
      marks = all.map((year) => ({ read: Date.UTC(year, 0, 1), text: asYear, weight: all.length > 1 ? rounder(all, year) : 0 }))
    }
  }
  const ticks = marks.map((mark) => ({ time: back(mark.read), mark })).filter(({ time }) => time >= from - 1 && time <= to + 1).map(({ time, mark }) => ({ at: (time - from) / (to - from), text: mark.text(time), weight: mark.weight, anchor: mark.anchor }))
  return { ticks: ticks.map(({ at, text, weight }) => ({ at, text, weight })), anchor: ticks.findIndex((tick) => tick.anchor) }
}

/**
 * How the moments of a chart are said, each as fine as the finest of them: a year where every one is the first
 * of January, a month where every one is the first of a month, a day where every one is midnight, and the time
 * with it otherwise. The year is said where the moments are not all of one year.
 * @param {number[]} moments @param {string | undefined} locale @param {string | undefined} timeZone
 */
function timeNames(moments, locale, timeZone) {
  const { wall } = zone(timeZone)
  const reads = moments.filter(real).map((time) => new Date(wall(time)))
  const years = new Set(reads.map((read) => read.getUTCFullYear())).size > 1
  const timed = reads.some((read) => read.getTime() % day)
  const dated = timed || reads.some((read) => read.getUTCDate() !== 1)
  const monthly = dated || reads.some((read) => read.getUTCMonth())
  const formatter = dates(locale, timeZone, {
    ...(years || !dated ? { year: 'numeric' } : null),
    ...(monthly ? { month: 'short' } : null),
    ...(dated ? { day: 'numeric' } : null),
    ...(timed ? { hour: 'numeric', minute: '2-digit', ...(reads.some((read) => read.getTime() % minute) ? { second: '2-digit' } : null) } : null),
  })
  return (/** @type {number} */ time) => formatter.format(time)
}

/** @param {number[][]} points Each an x and a y. @param {string} curve The commands that go on from the first point. */
function curve(points, curve) {
  return segments(points, curve).join('')
}

/**
 * The commands from each point to the next, one string to a step. Each is computed with the whole run in view, so a
 * line drawn in parts, some of them dashed, meets itself as one curve.
 * @param {number[][]} points Each an x and a y. @param {string} curve @returns {string[]}
 */
function segments(points, curve) {
  /** @type {string[]} */
  const path = []
  if (curve === 'step') {
    for (let index = 1; index < points.length; index++) {
      const [x, y] = points[index]
      path.push(`H${round((points[index - 1][0] + x) / 2)}V${round(y)}H${round(x)}`)
    }
    return path
  }
  if (curve !== 'smooth' || points.length < 3) {
    for (let index = 1; index < points.length; index++) path.push(`L${round(points[index][0])} ${round(points[index][1])}`)
    return path
  }
  // A monotone cubic: the tangent at each point is held under both of its slopes, so the line never passes a value.
  const count = points.length
  const run = []
  const slope = []
  for (let index = 0; index < count - 1; index++) {
    run.push(points[index + 1][0] - points[index][0])
    slope.push((points[index + 1][1] - points[index][1]) / (run[index] || epsilon))
  }
  const tangent = new Array(count)
  for (let index = 1; index < count - 1; index++) {
    const between = (slope[index - 1] * run[index] + slope[index] * run[index - 1]) / (run[index - 1] + run[index] || epsilon)
    tangent[index] = (Math.sign(slope[index - 1]) + Math.sign(slope[index])) * Math.min(Math.abs(slope[index - 1]), Math.abs(slope[index]), 0.5 * Math.abs(between)) || 0
  }
  tangent[0] = (3 * slope[0] - tangent[1]) / 2
  tangent[count - 1] = (3 * slope[count - 2] - tangent[count - 2]) / 2
  for (let index = 0; index < count - 1; index++) {
    const third = run[index] / 3
    const [x0, y0] = points[index]
    const [x1, y1] = points[index + 1]
    path.push(`C${round(x0 + third)} ${round(y0 + tangent[index] * third)} ${round(x1 - third)} ${round(y1 - tangent[index + 1] * third)} ${round(x1)} ${round(y1)}`)
  }
  return path
}

/** The runs of points between gaps. @template T @param {(T | null)[]} points @returns {T[][]} */
function runs(points) {
  /** @type {T[][]} */
  const result = []
  /** @type {T[]} */
  let current = []
  for (const point of points) {
    if (point) current.push(point)
    else if (current.length) (result.push(current), (current = []))
  }
  if (current.length) result.push(current)
  return result
}

/** A path being written: lines and arcs, as an SVG `d`. */
function pen() {
  let d = ''
  /** @type {number | null} */
  let x = null
  let y = 0
  const to = (/** @type {number} */ nextX, /** @type {number} */ nextY) => {
    if (x === null) d += `M${round(nextX, 3)} ${round(nextY, 3)}`
    else if (Math.abs(x - nextX) > 1e-6 || Math.abs(y - nextY) > 1e-6) d += `L${round(nextX, 3)} ${round(nextY, 3)}`
    x = nextX
    y = nextY
  }
  return {
    to,
    /** An arc of a circle from one angle to another. @param {number} cx @param {number} cy @param {number} r @param {number} a0 @param {number} a1 @param {boolean} [back] */
    arc(cx, cy, r, a0, a1, back = false) {
      to(cx + r * Math.cos(a0), cy + r * Math.sin(a0))
      if (!(r > epsilon)) return
      let sweep = back ? a0 - a1 : a1 - a0
      if (sweep < 0) sweep = (sweep % tau) + tau
      if (sweep < 1e-6) return
      x = cx + r * Math.cos(a1)
      y = cy + r * Math.sin(a1)
      d += `A${round(r, 3)} ${round(r, 3)} 0 ${sweep >= Math.PI ? 1 : 0} ${back ? 0 : 1} ${round(x, 3)} ${round(y, 3)}`
    },
    close: () => (d += 'Z'),
    get d() {
      return d
    },
  }
}

/** A whole circle, as two halves. @param {number} r */
const circle = (r) => `M0 ${-r}A${r} ${r} 0 1 1 0 ${r}A${r} ${r} 0 1 1 0 ${-r}`
/** The same circle drawn the other way round, which cuts a hole in the one around it. @param {number} r */
const hole = (r) => `M0 ${-r}A${r} ${r} 0 1 0 0 ${r}A${r} ${r} 0 1 0 0 ${-r}`

/**
 * Where a corner of radius `corner` touches the edge from one point to the next and the circle of radius `r`.
 * @param {number} x0 @param {number} y0 @param {number} x1 @param {number} y1 @param {number} r @param {number} corner
 */
function tangents(x0, y0, x1, y1, r, corner) {
  const x01 = x0 - x1
  const y01 = y0 - y1
  const offset = corner / Math.hypot(x01, y01)
  const ox = offset * y01
  const oy = -offset * x01
  const x11 = x0 + ox
  const y11 = y0 + oy
  const x10 = x1 + ox
  const y10 = y1 + oy
  const dx = x10 - x11
  const dy = y10 - y11
  const d2 = dx * dx + dy * dy
  const inner = r - corner
  const cross = x11 * y10 - x10 * y11
  const root = (dy < 0 ? -1 : 1) * Math.sqrt(Math.max(0, inner * inner * d2 - cross * cross))
  let cx = (cross * dy - dx * root) / d2
  let cy = (-cross * dx - dy * root) / d2
  const otherX = (cross * dy + dx * root) / d2
  const otherY = (-cross * dx + dy * root) / d2
  const midX = (x11 + x10) / 2
  const midY = (y11 + y10) / 2
  if ((cx - midX) ** 2 + (cy - midY) ** 2 > (otherX - midX) ** 2 + (otherY - midY) ** 2) (cx = otherX), (cy = otherY)
  return { cx, cy, x01: -ox, y01: -oy, x11: cx * (r / inner - 1), y11: cy * (r / inner - 1) }
}

/**
 * A slice: the part of a ring between two angles, kept `gap` from the slice beside it along its whole edge and
 * turned at its corners. With no inner radius its edges meet at a point, the gap's width from the center.
 * @param {number} r0 @param {number} r1 @param {number} a0 @param {number} a1 @param {number} gap @param {number} corner
 */
function sector(r0, r1, a0, a1, gap, corner) {
  const path = pen()
  const sweep = a1 - a0
  if (sweep > tau - 1e-6) return r0 > epsilon ? `${circle(round(r1, 3))}${hole(round(r0, 3))}` : circle(round(r1, 3))
  const half = gap / 2
  const outer = Math.asin(Math.min(1, half / r1))
  if (sweep - outer * 2 <= 1e-4) return ''
  const a01 = a0 + outer
  const a11 = a1 - outer
  const holed = r0 > epsilon
  const inside = holed ? Math.asin(Math.min(1, half / r0)) : 0
  const open = holed && sweep - inside * 2 > 1e-4
  const middle = (a0 + a1) / 2
  // Without a hole, or where the gap closes the inner edge, the two edges meet on the line through the middle.
  const reach = open ? r0 : Math.max(r0, half / Math.sin(Math.min(Math.PI / 2, sweep / 2)))
  const a00 = open ? a0 + inside : middle
  const a10 = open ? a1 - inside : middle
  const x01 = r1 * Math.cos(a01)
  const y01 = r1 * Math.sin(a01)
  const x11 = r1 * Math.cos(a11)
  const y11 = r1 * Math.sin(a11)
  const x00 = reach * Math.cos(a00)
  const y00 = reach * Math.sin(a00)
  const x10 = reach * Math.cos(a10)
  const y10 = reach * Math.sin(a10)

  const most = Math.max(0, Math.min(corner, (r1 - reach) / 2))
  let outerCorner = most
  let innerCorner = most
  if (most > epsilon && sweep < Math.PI) {
    // A narrow slice has less room for a corner than its width: hold each to what its end of the slice can turn.
    const sx = x00 - x01
    const sy = y00 - y01
    const tx = x10 - x11
    const ty = y10 - y11
    const t = ty * sx - tx * sy
    if (t * t > 1e-12) {
      const s = (tx * (y01 - y11) - ty * (x01 - x11)) / t
      const ix = x01 + s * sx
      const iy = y01 + s * sy
      const ax = x01 - ix
      const ay = y01 - iy
      const bx = x11 - ix
      const by = y11 - iy
      const k = 1 / Math.sin(Math.acos(clamp((ax * bx + ay * by) / (Math.hypot(ax, ay) * Math.hypot(bx, by)), -1, 1)) / 2)
      const length = Math.hypot(ix, iy)
      innerCorner = Math.max(0, Math.min(most, (reach - length) / (k - 1)))
      outerCorner = Math.max(0, Math.min(most, (r1 - length) / (k + 1)))
    } else outerCorner = innerCorner = 0
  }

  if (outerCorner > 1e-3) {
    const t0 = tangents(x00, y00, x01, y01, r1, outerCorner)
    const t1 = tangents(x11, y11, x10, y10, r1, outerCorner)
    path.to(t0.cx + t0.x01, t0.cy + t0.y01)
    // Corners that have met are one turn; otherwise a corner, the rim and the other corner.
    if (outerCorner < most) path.arc(t0.cx, t0.cy, outerCorner, Math.atan2(t0.y01, t0.x01), Math.atan2(t1.y01, t1.x01))
    else {
      path.arc(t0.cx, t0.cy, outerCorner, Math.atan2(t0.y01, t0.x01), Math.atan2(t0.y11, t0.x11))
      path.arc(0, 0, r1, Math.atan2(t0.cy + t0.y11, t0.cx + t0.x11), Math.atan2(t1.cy + t1.y11, t1.cx + t1.x11))
      path.arc(t1.cx, t1.cy, outerCorner, Math.atan2(t1.y11, t1.x11), Math.atan2(t1.y01, t1.x01))
    }
  } else path.arc(0, 0, r1, a01, a11)

  if (!open) path.to(x10, y10)
  else if (innerCorner > 1e-3) {
    const t0 = tangents(x10, y10, x11, y11, r0, -innerCorner)
    const t1 = tangents(x01, y01, x00, y00, r0, -innerCorner)
    path.to(t0.cx + t0.x01, t0.cy + t0.y01)
    if (innerCorner < most) path.arc(t0.cx, t0.cy, innerCorner, Math.atan2(t0.y01, t0.x01), Math.atan2(t1.y01, t1.x01))
    else {
      path.arc(t0.cx, t0.cy, innerCorner, Math.atan2(t0.y01, t0.x01), Math.atan2(t0.y11, t0.x11))
      path.arc(0, 0, r0, Math.atan2(t0.cy + t0.y11, t0.cx + t0.x11), Math.atan2(t1.cy + t1.y11, t1.cx + t1.x11), true)
      path.arc(t1.cx, t1.cy, innerCorner, Math.atan2(t1.y11, t1.x11), Math.atan2(t1.y01, t1.x01))
    }
  } else path.arc(0, 0, r0, a10, a00, true)
  path.close()
  return path.d
}

/**
 * What a chart draws, as data.
 * @param {ChartConfig} [config]
 * @returns {ChartLayout}
 */
export function chartLayout(config = {}) {
  const type = /** @type {ChartType} */ (config.type ?? 'bar')
  const form = forms.get(type)
  if (!form) throw new Error(`No form draws a "${type}" chart. Pass its module to chartForms(), or import chart.js, which has every form.`)
  const given = config.series ?? []
  // A chart of one series is ink. Several series, and the parts of a whole, are told apart by category. A quiet
  // series is context: it is a muted ink whatever it is beside, and takes no place in the order of the colors, so
  // the series it stands behind are colored as they are without it.
  const loud = given.filter((series) => !series.quiet)
  const colored = form.palette === 'always' || (form.palette !== 'never' && loud.length > 1)
  /** @type {ChartEntry[]} */
  const all = given.map((series, index) => ({ ...series, index, category: series.quiet ? undefined : series.category ?? (colored ? palette[loud.indexOf(series) % palette.length] : undefined) }))
  const hiddenNames = new Set(config.hidden ?? [])
  const shown = all.filter((series) => !hiddenNames.has(series.name))
  const whole = plain(config.locale)
  /** @type {ChartKit['format']} */
  const format = (value, series) => (series?.format ?? config.format ?? whole)(value)
  // The series the chart is about: the others step back, while one of them is shown.
  const highlighted = new Set([config.highlight ?? []].flat().filter((name) => typeof name === 'string'))
  const lit = shown.some((series) => highlighted.has(series.name))
  /** @type {ChartKit['dim']} */
  const dim = (series) => (lit && !series.quiet && !highlighted.has(series.name) ? ' chart-series-dim' : '')

  /** @type {ChartLayout} */
  const layout = {
    type,
    label: config.label ?? '',
    classes: 'chart-plot',
    radial: false,
    viewBox: '0 0 100 100',
    stretch: true,
    gutter: 0,
    tail: 0,
    middle: 0,
    free: 0,
    foot: false,
    grid: [],
    ticks: [],
    paths: [],
    points: [],
    values: [],
    rules: [],
    legend: [],
    scale: null,
    empty: '',
    toggle: config.toggle ?? true,
    legendLabel: config.legendLabel ?? 'Series',
    // A figure that is a function is the form's to fill, from the sum of what it draws.
    center: config.center ? { ...config.center, value: typeof config.center.value === 'function' ? '' : config.center.value } : null,
    hidden: all.filter((series) => hiddenNames.has(series.name)).map((series) => series.name),
  }

  /** @type {ChartKit['tickFormat']} */
  const tickFormat = (ticks, own) => own ?? figures(config.locale, ticks)

  /** @type {ChartKit['shape']} */
  const shape = (series) => shapes[all.length > 1 && !series.quiet ? loud.indexOf(given[series.index]) % shapes.length : 0]

  /** @type {ChartKit['legend']} */
  const legend = (describe, order = [...all.filter((series) => !series.quiet), ...all.filter((series) => series.quiet)]) => {
    if (!(config.legend ?? order.length > 1)) return
    // A quiet series is named last, after what it is the context of, with a mark of its own ink.
    layout.legend = order.map((series) => {
      const key = { name: series.name, category: series.category, mark: 'chart-key-mark', hidden: hiddenNames.has(series.name), ...describe?.(series, !hiddenNames.has(series.name)) }
      // A key steps back with its series, so the legend says which one the chart is about.
      return series.quiet ? { ...key, mark: `${key.mark} chart-series-quiet` } : { ...key, mark: `${key.mark}${dim(series)}` }
    })
  }

  /** @type {ChartKit['valueAxis']} */
  const valueAxis = (axis, options = {}) => {
    // A scale of powers of ten holds figures far apart: each is written in full under 10,000 and compact above it.
    const short = numbers(config.locale, { notation: 'compact', maximumFractionDigits: 1 })
    const full = numbers(config.locale, { maximumFractionDigits: 6 })
    const small = numbers(config.locale, { maximumSignificantDigits: 2 })
    const write = options.format ?? (axis.log ? config.tickFormat ?? ((/** @type {number} */ value) => (value >= 10000 ? short : value < 1e-5 ? small : full).format(value)) : tickFormat(axis.ticks, config.tickFormat))
    /** @type {{ index: number, text: string, at: number }[]} */
    const across = []
    for (const [order, step] of axis.ticks.entries()) {
      const share = clamp(axis.at(step), 0, 1)
      const base = step === 0 || (axis.start > 0 && step === axis.start) || (axis.end < 0 && step === axis.end)
      if (options.across) {
        if (options.lines !== false) layout.grid.push({ x1: percent(share), y1: '0', x2: percent(share), y2: '100%', base, ...(options.side ? { side: options.side } : null) })
        across.push({ index: order, text: write(step), at: share })
      } else {
        if (options.lines !== false) layout.grid.push({ x1: '0', y1: percent(1 - share), x2: '100%', y2: percent(1 - share), base })
        if (config.axis !== false) layout.ticks.push({ text: write(step), classes: 'chart-tick chart-tick-y', x: '0', y: percent(1 - share), at: null })
      }
    }
    // Across, the figures stand under the plot as names do, each on its hairline, and give way as names do: those on
    // the finest step first, all of them together, then those on the next rounder step, so what is left is still
    // a scale of round numbers evenly apart.
    if (across.length && config.axis !== false) foot(across, { figures: true, side: options.side, weigh: (index) => options.weigh?.(axis.ticks[index]) ?? (axis.log ? Number(decade(axis.ticks[index])) : rounder(axis.ticks, axis.ticks[index])) }, -1)
  }

  /** The names written along the plot, which stay when there is nothing to draw: the period is known, its values are not. */
  const named = new Set()

  /**
   * Writes what stands under the plot, names or the figures of a scale that runs across, each with the width of plot
   * it needs, so that those written at one width never touch.
   * @param {{ index: number, text: string, at: number }[]} kept Each with its place along the plot, from 0 to 1.
   * @param {{ edges?: boolean, figures?: boolean, whole?: boolean, side?: 'before' | 'after', weigh?: (index: number) => number }} options
   * @param {number} first The place among them of the one that never gives way; -1 for the first of the heaviest.
   */
  const foot = (kept, options, first) => {
    /**
     * Names give way by weight, all of one weight together, the lightest first: the narrowest column of a
     * marimekko, the figures on a scale's finest step, the hours between two days. Those of the heaviest weight,
     * every name where none is weighed, give way by halves as the plot narrows: every other one, counted from the
     * one that stays, then every other of those left. A name stays through as many halvings as its place can be
     * halved.
     */
    const weights = kept.map((name) => (options.weigh ? options.weigh(name.index) : 0))
    const order = [...new Set(weights)].sort((a, b) => a - b)
    const top = order.length - 1
    const heavy = kept.map((_, place) => place).filter((place) => weights[place] === order[top])
    const stays = Math.max(0, heavy.indexOf(first))
    const rank = (/** @type {number} */ place) => {
      const level = order.indexOf(weights[place])
      if (level < top) return level
      let away = Math.abs(heavy.indexOf(place) - stays)
      if (!away) return Infinity
      let halvings = 0
      while (!(away % 2)) (away /= 2), halvings++
      return top + halvings
    }
    let deepest = top
    while (2 ** (deepest - top) <= Math.max(stays, heavy.length - 1 - stays)) deepest++
    // Two names keep .4em between them, which also covers a face that sets a name wider than it is counted. Figures
    // keep a whole em: they are a letter or two each, and the last one, held inside the plot, would stand nearer its
    // neighbor than the others stand to theirs.
    const gap = options.figures ? 1 : 0.4
    /**
     * The narrowest plot, in em, in which the names of one state stand without touching, placed as the stylesheet
     * places them: along a line from edge to edge each slides back along its own width by its share of the plot, so
     * the first begins at the plot's start and the last ends at its end; under bars each is centered on its place
     * and held inside the plot.
     * @param {string[]} texts @param {number} level
     */
    const room = (texts, level) => {
      const names = kept.map((name, place) => ({ at: name.at, wide: span(texts[place]), place })).filter((name) => texts[name.place] && rank(name.place) >= level)
      const fits = (/** @type {number} */ plot) => {
        let end = -Infinity
        for (const name of names) {
          if (name.wide > plot) return false
          const from = options.edges ? name.at * (plot - name.wide) : clamp(name.at * plot - name.wide / 2, 0, plot - name.wide)
          if (from < end + gap) return false
          end = from + name.wide
        }
        return true
      }
      let low = 0
      let high = 1024
      while (high - low > 0.02) {
        const half = (low + high) / 2
        if (fits(half)) high = half
        else low = half
      }
      return Math.ceil(high * 10) / 10
    }
    // Before any name gives way, long names are cut to the room each has, as a name beside the plot is cut; the
    // point still says it whole. They are cut twice at most: for the plot of a wide card, 40rem or about 56em of
    // the names' own size, and for that of a narrow one, 27rem or about 37em. Then the shortest give way by halves.
    // A figure, and a moment of a scale of time, is written whole or not at all.
    const whole = kept.map((name) => name.text)
    /** @type {{ texts: string[], level: number, need: number }[]} */
    const states = [{ texts: whole, level: 0, need: 0 }]
    for (const plot of options.figures || options.whole ? [] : [56, 37]) {
      const share = plot / Math.max(1, kept.length) - gap
      const before = /** @type {typeof states[number]} */ (states.at(-1)).texts
      const texts = share < 3.5 ? whole : whole.map((text) => cut(text, share))
      // A share is the room of a name among names as long as itself. Beside a short neighbor a name has more: one
      // that still stands in that plot as it was is not cut.
      texts.forEach((text, place) => {
        if (text === before[place]) return
        texts[place] = before[place]
        if (room(texts, 0) > plot) texts[place] = text
      })
      if (texts.some((text, place) => text !== before[place])) states.push({ texts, level: 0, need: 0 })
    }
    const short = /** @type {typeof states[number]} */ (states.at(-1)).texts
    for (let level = 1; level <= deepest; level++) states.push({ texts: short, level, need: 0 })
    // A state is never asked for a wider plot than the one before it, so one of them is always the one shown.
    states.forEach((state, order) => (state.need = Math.min(room(state.texts, state.level), order ? states[order - 1].need : Infinity)))
    kept.forEach((name, place) => {
      if (!name.text) return
      // A name is written once for each form it takes, from the plot its state needs until the plot the form
      // before it needs: the whole one from there on, a cut one only where the longer has no room.
      let until = Infinity
      let written = ''
      for (const [order, state] of states.entries()) {
        if (state.level > rank(place)) break
        const text = state.texts[place]
        // The narrowest plot this form stands in: that of the last state that still writes it.
        let need = state.need
        for (const later of states.slice(order + 1)) if (later.level <= rank(place) && later.texts[place] === text) need = later.need
        if (text === written || need >= until) continue
        const tick = { text, classes: `chart-tick chart-tick-x${options.edges ? ' chart-tick-start' : ''}${options.side ? ` chart-tick-${options.side}` : ''}`, x: percent(name.at), y: '100%', at: /** @type {[number, number]} */ ([round(name.at, 4), 1]), need, ...(until === Infinity ? null : { until }) }
        if (!options.figures) named.add(tick)
        layout.ticks.push(tick)
        written = text
        until = need
      }
    })
  }

  /** @type {ChartKit['nameAxis']} */
  const nameAxis = (labels, middle, options = {}) => {
    const count = labels.length
    if (options.across) {
      for (let index = 0; index < count; index++) {
        const text = labels[index] ?? ''
        if (!text) continue
        const tick = { text: brief(text), classes: 'chart-tick chart-tick-y', x: '0', y: percent(middle(index)), at: null }
        named.add(tick)
        layout.ticks.push(tick)
      }
      return
    }
    // The moments of a scale of time are chosen by the form, a dozen at most, and belong to no point.
    if (options.whole) return foot(labels.map((text, index) => ({ index, text: text ?? '', at: clamp(middle(index), 0, 1) })), options, options.anchor ?? -1)
    // A dozen names at most are written. They are counted from the point in its own period, the one still running
    // or the current one, so its name is always among them: a dashed line ended on a point with none.
    const every = Math.max(1, Math.ceil(count / 12))
    const own = config.partial ?? all.map((series) => series.partial).find((index) => typeof index === 'number') ?? config.current
    const anchor = typeof own === 'number' && Number.isInteger(own) && own >= 0 && own < count ? own : 0
    /** @type {{ index: number, text: string, at: number }[]} */
    const kept = []
    for (let index = anchor % every; index < count; index += every) kept.push({ index, text: labels[index] ?? '', at: clamp(middle(index), 0, 1) })
    foot(kept, options, kept.findIndex((name) => name.index === anchor))
  }

  /** @type {ChartKit['time']} */
  const time = (values, names = []) => {
    const moments = values.map(moment)
    const known = moments.filter(real)
    const say = timeNames(moments, config.locale, config.timeZone)
    const name = (/** @type {number} */ index) => names[index] ?? (real(moments[index]) ? say(moments[index]) : '')
    const [from, to] = [Math.min(...known), Math.max(...known)]
    if (!(to > from)) return { moments, name }
    return {
      moments,
      name,
      at: (at) => (at - from) / (to - from),
      write: () => {
        const { ticks, anchor } = timeScale(from, to, config.locale, config.timeZone)
        nameAxis(ticks.map((tick) => tick.text), (index) => ticks[index].at, { whole: true, edges: true, weigh: (index) => ticks[index].weight, anchor })
      },
    }
  }

  const marked = (config.references ?? []).filter((reference) => reference && typeof reference.label === 'string' && reference.label)
  /** A word with a reference's label: after it, or put where `{label}` stands. */
  const worded = (/** @type {string} */ word, /** @type {string} */ label) => (word.includes('{label}') ? word.replaceAll('{label}', () => label) : `${word} ${label}`)
  /** What the plot's name adds: each reference that is drawn, by its label. */
  const described = new Set()

  /** @type {ChartKit['against']} */
  const against = (number, value) => marked.map((reference) => {
    const [low, high] = real(reference.value) ? [reference.value, reference.value] : real(reference.from) && real(reference.to) ? [Math.min(reference.from, reference.to), Math.max(reference.from, reference.to)] : [NaN, NaN]
    if (Number.isNaN(low) || (value && ![low, high].every((end) => value(end) >= -0.0005 && value(end) <= 1.0005))) return ''
    if (number > high) return `, ${worded(config.words?.above ?? 'above', reference.label)}`
    if (number < low) return `, ${worded(config.words?.below ?? 'below', reference.label)}`
    return high > low ? `, ${worded(config.words?.within ?? 'within', reference.label)}` : ''
  }).join('')

  /** @type {ChartKit['noted']} */
  const noted = (here) => marked.filter((reference) => !real(reference.value) && !(real(reference.from) && real(reference.to)) && reference.at !== undefined && reference.at !== null && here(reference.at)).map((reference) => reference.label).join(', ')

  /** @type {ChartKit['references']} */
  const references = ({ value, at, across = false, joined = false, hang = 0 }) => {
    // Whether a label has room turns on the plot's width, which only the stylesheet knows. So no place is judged for
    // one width: each is counted as the width of plot, in em, from which it is clear, and what is written carries
    // that for the stylesheet to compare with the plot it is in. A height is counted for the shortest plot, 10em of
    // its own size, so what is clear there is clear in any taller one.
    const tall = 0.17
    // Between a label and its line, and between a value and its bar, is a gap that nothing is written in.
    const clear = 0.03
    // No plot is narrower than this: a place clear from here on is clear, and its label carries nothing.
    const least = across ? 9 : 16
    // And a label over the plot is placed for this one, the narrowest a card gives.
    const plot = across ? 14 : 20
    const share = (/** @type {unknown} */ length) => parseFloat(String(length)) / 100 || 0
    const up = (/** @type {number} */ width) => Math.ceil(width * 100) / 100
    // What a label never stands on, nor across the edge of: a box in shares of the plot, and how many em it reaches
    // before and after that box across the plot, for what is written, which is as long as its letters.
    /** @type {{ x0: number, y0: number, x1: number, y1: number, before: number, after: number }[]} */
    const taken = []
    const hold = (/** @type {number} */ x0, /** @type {number} */ y0, /** @type {number} */ x1, /** @type {number} */ y1, before = 0, after = 0) => taken.push({ x0, y0, x1, y1, before, after })
    // And every line from dot to dot of a series.
    /** @type {Map<string, number[][]>} */
    const lines = new Map()
    for (const point of layout.points) {
      // A dot at the end of a stem is a mark of its own, not a point of a line.
      const stemmed = point.marks.some((mark) => mark.kind === 'line')
      for (const mark of point.marks) {
        if (mark.kind === 'bar') hold(share(mark.x), share(mark.y), share(mark.x) + share(mark.width), share(mark.y) + share(mark.height))
        else if (mark.kind === 'line') hold(Math.min(share(mark.x1), share(mark.x2)), Math.min(share(mark.y1), share(mark.y2)), Math.max(share(mark.x1), share(mark.x2)), Math.max(share(mark.y1), share(mark.y2)), 0.2, 0.2)
        else if (mark.kind === 'dot' && joined && !stemmed) lines.set(mark.name ?? '', [...(lines.get(mark.name ?? '') ?? []), [share(mark.cx), share(mark.cy)]])
        else if (mark.kind === 'dot') hold(share(mark.cx), share(mark.cy) - 0.04, share(mark.cx), share(mark.cy) + 0.04, 0.6, 0.6)
      }
    }
    /** Where a value stands across the plot, or down it from the top; nothing where the scale does not hold it. */
    const on = (/** @type {number} */ number) => {
      const place = value ? value(number) : NaN
      return place >= -0.0005 && place <= 1.0005 ? (across ? clamp(place, 0, 1) : 1 - clamp(place, 0, 1)) : null
    }
    // Each reference that has a place: a line at a value, a band between two, a line at a place along the other scale.
    const placed = marked.flatMap((reference) => {
      const tone = reference.tone === 'success' || reference.tone === 'warning' || reference.tone === 'danger' ? ` chart-rule-${reference.tone}` : ''
      if (real(reference.value)) {
        const place = on(reference.value)
        return place === null ? [] : [{ reference, tone, kind: 'value', level: !across, place, far: place }]
      }
      if (real(reference.from) && real(reference.to)) {
        const [low, high] = [on(Math.min(reference.from, reference.to)), on(Math.max(reference.from, reference.to))]
        return low === null || high === null ? [] : [{ reference, tone, kind: 'band', level: !across, place: Math.min(low, high), far: Math.max(low, high) }]
      }
      const place = reference.at === undefined || reference.at === null || !at ? null : at(reference.at)
      return place === null || !(place >= -0.0005 && place <= 1.0005) ? [] : [{ reference, tone, kind: 'at', level: across, place: clamp(place, 0, 1), far: clamp(place, 0, 1) }]
    })
    // What the form itself rules across its rows, a strip plot's medians, is kept clear of as a mark is.
    for (const rule of layout.rules) hold(Math.min(share(rule.x1), share(rule.x2)), Math.min(share(rule.y1), share(rule.y2)) - 0.01, Math.max(share(rule.x1), share(rule.x2)), Math.max(share(rule.y1), share(rule.y2)) + 0.01, 0.2, 0.2)
    // A label keeps clear of the other lines as well: one across the plot, one down it.
    for (const each of placed) {
      if (each.kind === 'band') continue
      if (each.level) hold(0, each.place, 1, each.place)
      else hold(each.place, 0, each.place, 1, 0.3, 0.3)
    }
    // Every value written at a bar's end, over it, or after it where the bars run across, is kept by its place and
    // its length: a label keeps clear of it, and a line at a bar's own place stops at it.
    const stands = placed.filter((each) => each.kind === 'value').map((each) => each.place)
    /** @type {{ x: number, y: number, long: number, moved: number }[]} */
    const stood = []
    // What a strip plot writes in its rows, its medians, is held where it stands and never moved. The first row's
    // stands right under the line of words over the plot, where a label over it would read as one caption with it, and
    // over the first of low rows it reaches into that line.
    /** @type {typeof row} */
    const raised = []
    for (const written of layout.values) {
      const long = span(written.text)
      if (/chart-value-(median|missing)/.test(written.classes)) {
        const [x, y] = [share(written.x), share(written.y)]
        const [before, after] = written.classes.includes('chart-value-end') ? [long, 0] : /chart-value-(start|across)/.test(written.classes) ? [0, long + 1] : [long / 2, long / 2]
        if (!across) hold(x, y - 0.08, x, y + 0.08, before, after)
        else if (y < Math.min(layout.free, 0.16)) {
          const [near, gap] = y < 0.05 ? [false, 0.4] : [true, 0]
          raised.push({ x, from: -before - gap, to: after + gap, since: 0, until: Infinity, high: 0, near })
        }
        continue
      }
      if (written.classes !== (across ? 'chart-value chart-value-across' : 'chart-value')) continue
      const [x, y] = [share(written.x), share(written.y)]
      const figure = (/** @type {number} */ x, /** @type {number} */ y) => (across ? hold(x, y - 0.08, x, y + 0.08, 0, long + 1) : hold(x, y - tall, x, y - 0.04, long / 2 + 0.4, long / 2 + 0.4))
      figure(x, y)
      // A line may stand beyond the bar's end, where the value is written, and whether it would cross the figure
      // turns on the plot's size. So the value carries how far the nearest such line is and the room it needs
      // before it, and with less it is written past the line, still at its bar. A line further than a figure is
      // long in the smallest plot is never met, and is left out.
      const gap = Math.min(...stands.map((place) => (across ? place - x : y - place)).filter((gap) => gap > 0.0005))
      const room = across ? long + 1 : 1.75
      const moved = gap * (across ? 8 : 6) < room ? gap : 0
      stood.push({ x, y, long, moved })
      if (!moved) continue
      written.rule = round(gap, 4)
      written.room = round(room, 2)
      figure(across ? x + gap : x, across ? y : y - gap)
    }

    /** What stands in a band of the plot's height, as stretches across the plot, in order, each with its reach in em. */
    const stretches = (/** @type {number} */ from, /** @type {number} */ to) => {
      const list = taken.filter((box) => box.y0 < to - 0.0005 && box.y1 > from + 0.0005).map((box) => ({ x0: box.x0, x1: box.x1, before: box.before, after: box.after }))
      for (const line of lines.values()) {
        for (let index = 0; index < line.length; index++) {
          const [px, py] = line[index]
          const next = line[index + 1]
          if (!next) {
            if (line.length === 1 && py >= from && py <= to) list.push({ x0: px, x1: px, before: 0.5, after: 0.5 })
            continue
          }
          const [qx, qy] = next
          if (Math.max(py, qy) < from || Math.min(py, qy) > to) continue
          // The part of the step from this dot to the next that is within the band.
          const along = (/** @type {number} */ y) => (qy === py ? 0 : clamp((y - py) / (qy - py), 0, 1))
          const [a, b] = qy === py ? [0, 1] : [along(from), along(to)].sort((a, b) => a - b)
          list.push({ x0: px + (qx - px) * a, x1: px + (qx - px) * b, before: 0.4, after: 0.4 })
        }
      }
      list.sort((a, b) => a.x0 - b.x0)
      /** @type {typeof list} */
      const joined = []
      for (const each of list) {
        const last = joined.at(-1)
        if (!last || each.x0 > last.x1 + 0.0005) joined.push({ ...each })
        else (last.x1 = Math.max(last.x1, each.x1)), (last.before = Math.max(last.before, each.before)), (last.after = Math.max(last.after, each.after))
      }
      return joined
    }

    /** @type {Map<unknown, { rules: ChartLayout['rules'], values: ChartLayout['values'] }>} */
    const drawn = new Map(placed.map((each) => [each.reference, { rules: [], values: [] }]))
    // A label with no clear place in the plot is written over it instead, at the end of the row a line down the
    // plot is labelled in, after a sample of its line: the line's key.
    /** @type {{ each: typeof placed[number], until: number, room: number }[]} */
    const keys = []

    // First the labels of what runs across the plot. Each stands over its line or under it, in the widest stretch
    // of it that nothing stands in: at the line's end, at its start, or anywhere along it. The stretch is clear
    // from a width of plot on, its label's length in em over the stretch's share, and the label is shown from
    // that width; under it, the key is.
    for (const each of placed) {
      if (!each.level) continue
      const wide = span(each.reference.label) + 1.1
      /** @type {{ need: number, rank: number, under: boolean, start: boolean, x: number, from: number, to: number }[]} */
      const places = []
      // A band's label reads from inside it, under its edge; a line's from over it.
      for (const under of each.kind === 'band' ? [true, false] : [false, true]) {
        const [from, to] = under ? [each.place + clear, each.place + tall] : [each.place - tall, each.place - clear]
        if (from < -0.001 || to > 1.001) continue
        const edge = { x0: 1, x1: 1, before: 0, after: 0 }
        let last = { x0: 0, x1: 0, before: 0, after: 0 }
        for (const next of [...stretches(from, to), edge]) {
          const free = next.x0 - last.x1
          if (free > 0.001) {
            const need = (wide + last.after + next.before) / free
            const fits = Math.max(need, least)
            // It ends at the plot's end, begins at its start, or begins where the stretch does.
            const [start, x] = next === edge ? [false, 1] : [true, last.x1 + last.after / fits]
            places.push({ need, rank: (next === edge ? 0 : last.x1 === 0 ? 2 : 4) + places.length / 1000 + (under === (each.kind === 'band') ? 0 : 1), under, start, x, from, to })
          }
          last = next
        }
      }
      places.sort((a, b) => Math.max(a.need, least) - Math.max(b.need, least) || a.rank - b.rank)
      const best = places[0]
      const need = best && best.need > least ? up(best.need) : undefined
      if (best) {
        drawn.get(each.reference)?.values.push({ text: each.reference.label, classes: `chart-note${best.start ? ' chart-note-start' : ''}${best.under ? ' chart-note-under' : ''}${best.under && each.kind === 'band' ? ' chart-note-wash' : ''}`, x: percent(best.x), y: percent(each.place), ...(need ? { need } : null) })
        // A label written later keeps clear of this one too.
        hold(best.x, best.from, best.x, best.to, best.start ? 0 : wide, best.start ? wide : 0)
      }
      if (!best || need) keys.push({ each, until: need ?? Infinity, room: span(each.reference.label) + 0.1 })
    }
    // The key shown in the widest plots stands at the end, and one shown only in narrower ones before it.
    keys.sort((a, b) => b.until - a.until)
    // What stands over the plot: a place across it, and its reach in em from there. Each is in the first line
    // from a plot `since` wide `until` one that wide, and a line higher from one `rise` wide, or any, until one
    // `high` wide; `top` is that width for what stands two lines higher. What is `near` stands under the first line
    // and not in it.
    /** @type {{ x: number, from: number, to: number, since: number, until: number, rise?: number, high: number, top?: number, near?: boolean }[]} */
    const row = []
    /** The width of plot, in em, from which two in one line there are apart: none where they never meet. */
    const apart = (/** @type {{ x: number, from: number, to: number }} */ a, /** @type {{ x: number, from: number, to: number }} */ b) => {
      if (Math.abs(a.x - b.x) < 0.0005) return a.from < b.to && b.from < a.to ? Infinity : 0
      const [low, high] = a.x < b.x ? [a, b] : [b, a]
      return Math.max(0, (low.to - high.from) / (high.x - low.x))
    }
    row.push(...raised)
    // A value over a tall bar reaches into the first line there.
    if (!across) for (const value of stood) if (value.y - value.moved - tall < -clear) row.push({ x: value.x, from: -value.long / 2 - 0.4, to: value.long / 2 + 0.4, since: 0, until: Infinity, high: 0 })

    // Where the label of a line down the plot stands over it, against what stands in `row`: the side that holds it
    // clear, and the width of plot from which it is in the first line. It stands there from then on.
    const over = (/** @type {typeof placed[number]} */ each, /** @type {typeof row} */ line) => {
      // It begins at the line, or ends at it where that side has room in the narrowest plot and the other has not.
      // A band's label begins at its near edge or ends at its far one.
      const long = span(each.reference.label) + 0.4
      const both = [{ x: each.place, from: 0, to: long, start: true, fits: long / Math.max(1 - each.place, 0.0001) }, { x: each.far, from: -long, to: 0, start: false, fits: (long - hang) / Math.max(each.far, 0.0001) }]
      // The side after the line is open to a label of any length where neither side holds it, since one written in the
      // plot would stand on its rows, and over a strip plot's first median: where the label is too long for the side,
      // the stylesheet, told how far the plot's end is, moves it back to end there.
      const held = both.some((side) => side.fits <= plot) && !raised.length
      const sides = both.filter((side) => side.fits <= plot || (side.start && !held))
      const end = { x: 1, from: 0.4 - long, to: 0 }
      /** The width of plot from which a label on one side is clear of another, or of a figure under it. */
      const clears = (/** @type {typeof sides[number]} */ side, /** @type {typeof row[number]} */ other) => {
        const width = Math.max(apart(side, other), side.fits > plot ? Math.min(side.fits, apart(end, other)) : 0)
        // Letters are counted about a fifth wider than most faces draw them. In one line that keeps a gap. A figure under
        // the line needs none: where only the count has the label over it, no line of room is made for that.
        return other.near && width <= plot * 1.2 ? 0 : width
      }
      // Where a value, a key or another label stands in its way it is a line higher, until the plot is wide
      // enough for them to be apart, or the other has left the first line. A line higher it must be clear of the
      // labels that are a line higher too. It takes the side that holds it clear of those in the narrowest plot,
      // and of two that do, the one it comes down first on. Where neither side is clear of them it stands two lines
      // higher, on the side that is clear there.
      const [side, until, meets] = sides.map((side) => {
        const until = Math.max(0, ...line.map((other) => (clears(side, other) > other.since ? Math.min(clears(side, other), other.until) : 0)))
        const meets = Math.max(0, ...line.map((other) => {
          const meets = Math.min(until, other.high, clears(side, other))
          return meets > (other.rise ?? 0) ? meets : 0
        }))
        const tops = meets > least ? Math.max(0, ...line.map((other) => Math.min(until, other.top ?? 0, clears(side, other)))) : 0
        return /** @type {const} */ ([side, until, meets, tops])
      }).sort((a, b) => (raised.length ? Math.max(a[2], least) - Math.max(b[2], least) || Math.max(a[1], least) - Math.max(b[1], least) : 0) || (a[2] > least && b[2] > least ? Math.max(a[3], least) - Math.max(b[3], least) : 0) || Math.max(a[0].fits, a[2], least) - Math.max(b[0].fits, b[2], least) || Math.max(a[1], least) - Math.max(b[1], least))[0]
      const since = until > least ? until : 0
      const top = meets > least
      const higher = (/** @type {number} */ width) => (top ? { high: 0, top: width } : { high: width })
      line.push({ x: side.x, from: side.from, to: side.to, since, until: Infinity, ...higher(since) })
      if (side.fits <= plot) return { side, until, top }
      line.push({ ...end, since, until: side.fits, ...higher(Math.min(since, side.fits)) })
      return { side, until, top, rule: round(1 - side.x, 4) }
    }
    // The width at which each such label comes down to the first line, were no key over the plot.
    const alone = [...row]
    /** @type {Map<typeof placed[number], number>} */
    const down = new Map()
    for (const each of placed) {
      if (each.level) continue
      const at = over(each, alone)
      if (each.kind !== 'band') down.set(each, at.until > least ? at.until : 0)
    }

    // The keys stand side by side from the plot's end.
    let before = 0
    const places = keys.map(({ each, until, room }) => {
      const place = { each, until, sample: round(before + room + 1.65, 2), label: round(before + room, 2), to: -before }
      before = place.sample + 1
      return place
    })
    // Where one would meet such a value while it is written, they all stand a line higher.
    const crowded = places.some((place) => row.some((value) => Math.min(apart({ x: 1, from: -place.sample, to: place.to }, value), place.until) > least))
    // So they do where one would stand at the top end of a line down the plot while that line's label is in the
    // first line: the label, which begins or ends on its line, would have no room beside the key and go a line
    // higher, and the line would be read up through the key to it. A line higher the keys are over that label,
    // which stays on its line. That is from the width at which the label comes down: in a narrower plot it is a
    // line higher anyway, over a value or another label, and two lines hold no other place, so the keys keep the
    // first line there. A key stands over a line from a plot `-to / (1 - x)` em wide until one `sample / (1 - x)`
    // wide.
    const under = [...down].filter(([each, from]) => places.some((place) => -place.to / Math.max(1 - each.place, epsilon) < place.until && place.sample / Math.max(1 - each.place, epsilon) > Math.max(from, least)))
    // From what width of plot the keys stand a line higher: any, one, or none.
    const highest = Math.max(0, ...under.map(([, from]) => from))
    const rise = crowded || (under.length > 0 && highest <= least) ? 0 : under.length ? highest : Infinity
    // What a key takes of the row over the plot: the first line until the keys rise, and a line higher from there, or
    // two, for as long as it is written.
    const keyed = (/** @type {boolean} */ top) => places.map(({ until, sample, to }) => {
      const high = rise < until
      return { x: 1, from: -sample, to, since: 0, until: high ? rise : until, rise: high ? rise : Infinity, high: high && !top ? until : 0, top: high && top ? until : 0 }
    })
    // They stand two lines higher where a label would have to, to clear them: over its bar's value it is a line higher
    // itself, and stays the nearer of the two to its line.
    const trial = [...row, ...keyed(false)]
    const top = Number.isFinite(rise) && !alone.some((other) => other.top) && placed.filter((each) => !each.level).map((each) => over(each, trial).top).includes(true)
    for (const { each, until, sample, label } of places) {
      const carried = { ...(Number.isFinite(until) ? { until } : null), ...(rise > 0 && Number.isFinite(rise) ? { need: up(rise) } : null) }
      drawn.get(each.reference)?.rules.push({ classes: `chart-rule chart-rule-key${each.kind === 'band' ? ' chart-rule-wash' : each.tone}`, x1: '0', y1: '0', x2: '1.25em', y2: '0', room: sample, ...carried })
      drawn.get(each.reference)?.values.push({ text: each.reference.label, classes: `chart-note chart-note-key${Number.isFinite(rise) ? ' chart-note-high' : ''}${top ? ' chart-note-top' : ''}`, x: '0', y: '0', room: label, ...carried })
    }
    row.push(...keyed(top))

    // Then the lines themselves, and the labels of those that run down the plot.
    for (const each of placed) {
      const { reference, tone, place, far } = each
      const out = drawn.get(reference)
      if (!out) continue
      /** Its line: across the plot at a level, or down it; from `from` on, or as far as `to`, where it does not run the whole way. */
      const rule = (/** @type {boolean} */ level, from = 0, to = 1, /** @type {{ classes: string, room: number, moved: number, need?: number } | null} */ part = null) => {
        const carried = part ? { room: part.room, ...(part.moved ? { rule: round(part.moved, 4) } : null), ...(part.need ? { need: part.need } : null), frame: true } : null
        if (from < to - 0.0005) out.rules.unshift(level
          ? { classes: `chart-rule${part?.classes ?? ''}${tone}`, x1: from ? percent(from) : '0', y1: percent(place), x2: percent(to), y2: percent(place), ...carried }
          : { classes: `chart-rule${part?.classes ?? ''}${tone}`, x1: percent(place), y1: from ? percent(from) : '0', x2: percent(place), y2: percent(to), ...carried })
      }
      if (each.kind === 'band') {
        // A band of the scale: a wash behind the marks.
        const [near, end] = [place * 100, far * 100].map((number) => round(number))
        layout.paths.unshift({ kind: 'band', classes: 'chart-band', d: across ? `M${near} 0H${end}V100H${near}Z` : `M0 ${near}H100V${end}H0Z` })
      } else if (each.kind === 'value') rule(each.level)
      else {
        // A line at a bar's own place runs through the middle of the bar, and of the value written at its end,
        // which has no side to step to. So it is drawn in two parts with the figure between them: one as far as
        // the bar's end, the other from there on, moved past the value by the room the value takes, which the
        // stylesheet does, in em, and cuts at the plot's edge. Where the value steps past another line, the part
        // carries how far, and steps with it.
        const met = stood.filter((value) => (across ? Math.abs(value.y - place) < 0.08 : Math.abs(value.x - place) < (value.long / 2 + 0.4) / plot))
        if (!met.length) rule(each.level)
        else if (across) {
          const [from, room, moved] = [Math.max(...met.map((value) => value.x)), Math.max(...met.map((value) => value.long)) + 1.3, Math.max(...met.map((value) => value.moved))]
          // What is left of that part past the value is a stray dash at the plot's edge until the plot is wide
          // enough for more of it: it is drawn from that width, the one at which a dash and a half is left,
          // counted for the value where it stands and for where it steps to.
          const left = (/** @type {number} */ rest) => (rest > 0.0005 ? (room + 1.5) / rest : Infinity)
          const steps = moved ? (room - 0.3) / moved : 0
          const need = left(1 - from - moved) < steps ? left(1 - from - moved) : Math.max(steps, left(1 - from))
          if (Number.isFinite(need)) rule(true, from, 1, { classes: ' chart-rule-after', room: round(room, 2), moved, ...(need > least ? { need: up(need) } : null) })
          rule(true, 0, Math.min(...met.map((value) => value.x)))
        } else {
          rule(false, Math.max(...met.map((value) => value.y)), 1)
          const end = Math.min(...met.map((value) => value.y))
          if (end > 0.02) rule(false, 0, end, { classes: ' chart-rule-before', room: 1.75, moved: Math.max(...met.map((value) => value.moved)) })
        }
      }
      if (each.level) continue
      // A line down the plot crosses every row of it, so its label stands over the plot, at the line's top end.
      const at = over(each, row)
      out.values.push({ text: reference.label, classes: `chart-note${at.side.start ? ' chart-note-start' : ''} chart-note-over${at.until > least ? ' chart-note-high' : ''}${at.top ? ' chart-note-top' : ''}`, x: percent(at.side.x), y: '0%', ...(at.rule === undefined ? null : { rule: at.rule }), ...(at.until > least && Number.isFinite(at.until) ? { until: up(at.until) } : null) })
    }
    for (const each of placed) {
      const out = drawn.get(each.reference)
      if (!out) continue
      layout.rules.push(...out.rules)
      layout.values.push(...out.values)
      described.add(each.reference)
    }
  }

  form({ type, config, layout, all, shown, format, dim, tickFormat, legend, valueAxis, nameAxis, references, against, noted, time, scale, logScale, moment, curve, segments, runs, pen, sector, circle, round, percent, clamp, real, width, brief, spread, shape, cut, add, span, numbers })

  // Values over columns stand side by side as the names under them do, but at the heights of their bars. Two that are
  // near one height and closer than they are wide would be written over each other: from the plot that parts the
  // closest pair on, all are written, and in a narrower one none, since some without the others would mislead.
  const over = layout.values.filter((value) => value.classes === 'chart-value').map((value) => ({ value, x: parseFloat(value.x) / 100, y: parseFloat(value.y) / 100, wide: span(value.text) }))
  over.sort((a, b) => a.x - b.x)
  let least = 0
  over.forEach((one, order) => {
    for (const other of over.slice(order + 1)) {
      const wide = (one.wide + other.wide) / 2 + 0.1
      if (Math.abs(other.y - one.y) < 0.1 && other.x > one.x) least = Math.max(least, wide / (other.x - one.x))
    }
  })
  if (least) for (const { value } of over) value.need = round(least)

  // Nothing to draw: no series holds a value, or none of them made a mark. The plot keeps the line it stands on, a
  // baseline or the rim of a pie, and the names along it; the scale's figures go, since a scale of nothing would
  // read as one of something. It says so in words unless the legend hid every series, which the legend shows.
  const holds = (/** @type {ChartSeries} */ series) => real(series.value)
    || [series.values, series.low, series.high].some((list) => !!list?.some(real))
    || !!series.points?.some((point) => real(config.xScale === 'time' ? moment(point?.x) : point?.x) && real(point?.y))
    || !!series.ranges?.some((range) => !!range && real(range[0]) && real(range[1]))
    || !!series.children?.some((child) => real(child?.value))
  if (!shown.some(holds) || !layout.points.some((point) => point.marks.length)) {
    const centered = !layout.stretch
    // The two halves of a pyramid stand on a line each.
    const halves = layout.grid.filter((line) => line.base && line.side)
    layout.grid = centered ? [] : halves.length ? halves : [layout.grid.find((line) => line.base) ?? { x1: '0', y1: '100%', x2: '100%', y2: '100%', base: true }]
    layout.paths = centered ? [{ kind: 'web', classes: 'chart-web', d: circle(50) }] : []
    // So do the names that stand in the plot, between a pyramid's halves or over their rows, and the room they take.
    layout.ticks = layout.ticks.filter((tick) => named.has(tick) || /chart-tick-(between|over)/.test(tick.classes))
    layout.points = []
    layout.values = []
    // A reference stands on a scale, and a scale of nothing is not written: it goes with the figures.
    layout.rules = []
    described.clear()
    layout.center = null
    layout.scale = null
    layout.gutter = 0
    layout.tail = 0
    layout.free = 0
    const hiding = hiddenNames.size > 0 && chartLayout({ ...config, hidden: [] }).points.length > 0
    layout.empty = hiding ? '' : config.empty ?? 'No data'
  }

  // The plot's name says each reference drawn on it, after what the chart shows.
  if (described.size) layout.label = [layout.label, ...[...described].map((reference) => reference.label)].filter(Boolean).join('; ')
  for (const point of layout.points) (point.x = round(point.x, 4)), (point.y = round(point.y, 4)), (point.reach = round(point.reach, 4))
  layout.foot = layout.ticks.some((tick) => tick.classes.includes('chart-tick-x'))
  layout.gutter = Math.max(layout.gutter, ...layout.ticks.filter((tick) => tick.classes.includes('chart-tick-y')).map((tick) => width(tick.text)))
  return layout
}

/** @param {string} classes @param {string | undefined} category */
const classed = (classes, category) => (category ? `${classes} category-${category}` : classes)

/**
 * An element as markup. Its attributes are escaped; one that is undefined or false is left out, and one that is
 * true is written bare. With nothing inside it closes itself.
 * @param {string} tag @param {Record<string, unknown>} attributes @param {string} [inside]
 */
function element(tag, attributes, inside) {
  let open = `<${tag}`
  for (const [name, value] of Object.entries(attributes)) {
    if (value === undefined || value === null || value === false) continue
    open += value === true ? ` ${name}` : ` ${name}="${escape(value)}"`
  }
  return inside === undefined ? `${open}/>` : `${open}>${inside}</${tag}>`
}

/**
 * What a value, a label or a reference's line carries for the stylesheet: widths of plot and lengths, in em, shares of the plot, and the tone of the cell a value is written on.
 * @param {{ rule?: number, room?: number, need?: number, until?: number, tone?: number, tall?: number }} item
 */
const carried = (item) => [item.tone === undefined ? '' : `--chart-tone: ${item.tone}%`, item.rule === undefined ? '' : `--chart-rule: ${item.rule}`, item.room === undefined ? '' : `--chart-room: ${item.room}`, item.need === undefined ? '' : `--chart-need: ${item.need}`, item.until === undefined ? '' : `--chart-until: ${item.until}`, item.tall === undefined ? '' : `--chart-tall: ${item.tall}`].filter(Boolean).join('; ') || undefined

/**
 * What a tick carries for the stylesheet: its place, and the widths of plot a name under it is written between.
 * @param {ChartLayout['ticks'][number]} tick
 */
const tickStyle = (tick) => [tick.at ? `--chart-x: ${tick.at[0]}; --chart-y: ${tick.at[1]}` : '', tick.need === undefined ? '' : `--chart-need: ${tick.need}`, tick.until === undefined ? '' : `--chart-until: ${tick.until}`].filter(Boolean).join('; ') || undefined

/**
 * Put markup in an element. A Content Security Policy without 'unsafe-inline' drops the style attributes of parsed
 * markup and leaves properties alone, so each is carried under another name and set once it is there. Words are
 * escaped, quotes included, so what is replaced is always an attribute.
 * @param {Element} target @param {string} markup
 */
function setMarkup(target, markup) {
  target.innerHTML = trusted(markup.replaceAll(' style="', ' data-style="'))
  for (const element of /** @type {NodeListOf<SVGElement>} */ (target.querySelectorAll('[data-style]'))) {
    element.style.cssText = element.getAttribute('data-style') ?? ''
    element.removeAttribute('data-style')
  }
}

/** @param {ChartLayout} layout */
function plotMarkup(layout) {
  const named = (/** @type {ChartMark} */ mark) => (mark.name === undefined ? {} : { 'data-name': mark.name, 'data-value': mark.value ?? '' })
  const mark = (/** @type {ChartMark} */ mark) => {
    const classes = classed(mark.classes, mark.category)
    // What only this mark knows, a share of its color or a bubble's size, goes on as a custom property.
    const style = [mark.tone === undefined ? '' : `--chart-tone: ${mark.tone}%`, mark.size === undefined ? '' : `--chart-dot: ${mark.size}px`].filter(Boolean).join('; ') || undefined
    if (mark.kind === 'bar') return element('rect', { class: classes, x: mark.x, y: mark.y, width: mark.width, height: mark.height, style, ...named(mark) })
    if (mark.kind === 'dot' && mark.square) return element('rect', { class: classes, x: mark.cx, y: mark.cy, width: (mark.r ?? 4) * 2, height: (mark.r ?? 4) * 2, style, ...named(mark) })
    if (mark.kind === 'dot') return element('circle', { class: classes, cx: mark.cx, cy: mark.cy, r: mark.r, style, ...named(mark) })
    if (mark.kind === 'line') return element('line', { class: classes, x1: mark.x1, y1: mark.y1, x2: mark.x2, y2: mark.y2, style, ...named(mark) })
    return element('path', { class: classes, d: mark.d, 'stroke-width': mark.stroke, pathLength: mark.kind === 'arc' ? 1 : undefined, style, ...named(mark) })
  }
  const points = layout.points.map((point) => {
    const hit = !point.hit ? '' : 'd' in point.hit ? element('path', { class: 'chart-hit', d: point.hit.d }) : 'r' in point.hit ? element('circle', { class: 'chart-hit', cx: point.hit.cx, cy: point.hit.cy, r: point.hit.r }) : element('rect', { class: 'chart-hit', x: point.hit.x, y: point.hit.y, width: point.hit.width, height: point.hit.height })
    const cursor = point.cursor ? element('line', { class: 'chart-cursor', ...point.cursor }) : ''
    const place = `--chart-x: ${point.x}; --chart-y: ${point.y}; --chart-reach: ${point.reach}; --chart-index: ${point.index}`
    return element('g', { class: 'chart-point', role: 'listitem', 'aria-label': point.text, 'aria-current': point.current ? 'true' : undefined, 'data-label': point.label, 'data-series': point.series, 'data-child': point.child, 'data-also': point.also?.join(' '), style: place }, hit + cursor + point.marks.map(mark).join(''))
  }).join('')
  const grid = layout.grid.map((line) => element('line', { class: `chart-grid${line.base ? ' chart-grid-base' : ''}${line.side ? ` chart-grid-${line.side}` : ''}`, x1: line.x1, y1: line.y1, x2: line.x2, y2: line.y2 })).join('')
  const tick = (/** @type {ChartLayout['ticks'][number]} */ tick) => element('text', { class: tick.classes, x: tick.x, y: tick.y, style: tickStyle(tick) }, escape(tick.text))
  const ticks = layout.ticks.filter((each) => !each.over).map(tick).join('')
  // A figure among the marks stands over them, under what is written on them.
  const over = layout.ticks.filter((each) => each.over).map(tick).join('')
  const paths = layout.paths.map((path) => element('path', { class: classed(path.classes, path.category), d: path.d, style: path.tone === undefined ? undefined : `--chart-tone: ${path.tone}%` })).join('')
  const values = layout.values.map((value) => element('text', { class: value.classes, x: value.x, y: value.y, style: carried(value) }, escape(value.text))).join('')
  // A reference's line stands over the marks, so it is read across a bar, and under what is written.
  const line = (/** @type {ChartLayout['rules'][number]} */ rule) => element('line', { class: rule.classes, x1: rule.x1, y1: rule.y1, x2: rule.x2, y2: rule.y2, style: carried(rule) })
  // A part of a line that is moved past a value is drawn in the plot's own box, which cuts what leaves the plot.
  const framed = layout.rules.filter((rule) => rule.frame).map(line).join('')
  const rules = layout.rules.filter((rule) => !rule.frame).map(line).join('') + (framed ? element('svg', { class: 'chart-rule-frame', width: '100%', height: '100%' }, framed) : '')
  const canvas = element('svg', { class: 'chart-canvas', viewBox: layout.viewBox, preserveAspectRatio: layout.stretch ? 'none' : undefined, ...(layout.radial ? { role: 'presentation' } : { 'aria-hidden': 'true' }) }, paths + (layout.radial ? points : ''))
  // A list of nothing is no list: with no point to read, the plot is a picture with the chart's name.
  return element('svg', { class: layout.classes, role: layout.points.length ? 'list' : 'img', 'aria-label': layout.label || undefined }, element('g', { 'aria-hidden': 'true' }, grid + ticks) + canvas + (layout.radial ? '' : points) + (over || rules || values ? element('g', { 'aria-hidden': 'true' }, over + rules + values) : ''))
}

/** @param {ChartLayout} layout */
function bodyMarkup(layout) {
  const center = !layout.center ? '' : element('div', { class: 'chart-center' }, (layout.center.value ? element('p', { class: 'chart-center-value' }, escape(layout.center.value)) : '') + (layout.center.label ? element('p', { class: 'chart-center-label' }, escape(layout.center.label)) : ''))
  const empty = layout.empty ? element('p', { class: 'chart-empty' }, escape(layout.empty)) : ''
  return plotMarkup(layout) + center + empty + element('div', { class: 'chart-tip', 'aria-hidden': 'true', hidden: true }, '')
}

/** @param {ChartLayout} layout */
function legendMarkup(layout) {
  return layout.legend.map((key) => {
    const entry = element('span', { class: key.mark, style: key.tone === undefined ? undefined : `--chart-tone: ${key.tone}%` }, '') + escape(key.name) + (key.value === undefined ? '' : element('span', { class: 'chart-key-value' }, escape(key.value)))
    const classes = classed('chart-key', key.category)
    return layout.toggle ? element('label', { class: classes }, element('input', { type: 'checkbox', class: 'chart-key-input', value: key.name, checked: !key.hidden }) + entry) : element('li', { class: classes }, entry)
  }).join('')
}

/**
 * The legend, or nothing where the chart has none. A scale of tone is one picture named with its two ends: the
 * cells already say their values, so its swatches are not read one by one.
 * @param {ChartLayout} layout
 */
function legendElement(layout) {
  if (layout.scale) {
    const { low, high, steps, label, category, under } = layout.scale
    const step = (/** @type {number} */ tone, /** @type {string} */ own = '') => element('span', { class: classed('chart-scale-step', own), style: `--chart-tone: ${tone}%` }, '')
    const ramp = element('span', { class: 'chart-scale' }, (under?.steps ?? []).map((tone) => step(tone, under?.category)).join('') + steps.map((tone) => step(tone)).join(''))
    return element('div', { class: 'chart-legend', role: 'img', 'aria-label': label }, element('span', { class: classed('chart-key', category) }, escape(low) + ramp + (low === high ? '' : escape(high))))
  }
  if (!layout.legend.length) return ''
  return layout.toggle
    ? element('div', { class: 'chart-legend', role: 'group', 'aria-label': layout.legendLabel }, legendMarkup(layout))
    : element('ul', { class: 'chart-legend', 'aria-label': layout.legendLabel }, legendMarkup(layout))
}

/**
 * A chart as markup: what stands inside the element with the class `chart`.
 * @param {ChartConfig | ChartLayout} chart A chart's series and options, or the layout made from them.
 */
export function chartMarkup(chart) {
  const layout = 'points' in chart && 'paths' in chart ? /** @type {ChartLayout} */ (chart) : chartLayout(/** @type {ChartConfig} */ (chart))
  return element('div', { class: 'chart-body', style: `--chart-gutter: ${layout.gutter}; --chart-tail: ${layout.tail}${layout.middle ? `; --chart-middle: ${layout.middle}` : ''}${layout.free ? `; --chart-free: ${layout.free}` : ''}` }, bodyMarkup(layout)) + legendElement(layout)
}

/**
 * @typedef {object} ChartOptions
 * @property {(hidden: string[]) => void} [draw] Takes over the writing: called with the names of the hidden series.
 * @property {boolean} [select] A point can be chosen with a press, Enter or Space, and the root says so with `chartselect`.
 * @property {number | null} [selected] The index of the point chosen to begin with, counted as `current` is.
 */

/**
 * @typedef {object} ChartSelectDetail What `chartselect` says: the point chosen. Once it is let go, `values` is empty and the rest are null.
 * @property {number | null} index Its index, counted as `current` is: a label's place along the scale, a slice's or a ring's place among the series as given, a dot's or a cell's place in the data, a strip plot's reading counted through every series. It does not move when the legend hides another series.
 * @property {string | null} label Its name as the readout's title says it: a step's label, a box's or a line's series. Empty where the readout has no title: a slice, a ring, a stage, a unit of a waffle, a tile, a dot with no label.
 * @property {string | null} name What the point is called, whatever its form: its label where it has one, and otherwise the name of the series or the part it is, `Chrome` for a slice, `iOS` for a slice of a sunburst's outer ring.
 * @property {number | null} series The index, in the series as given, hidden ones counted, of the one series the point belongs to. Null for a step of a scale, which holds a value of every series.
 * @property {number | null} child In a sunburst, the index of the part's child the point is, among its children as given; in a Sankey diagram, that of the band among its stage's. In a strip plot, that of the reading in its series' `values` or `children`, the first of them where several share the value. Null for any other point.
 * @property {{ name: string, value: string }[]} values What the readout says of the point: each series, or figure, by name with its value as it is written.
 */

/**
 * Work a chart: its readout, its keys and its legend.
 * @param {HTMLElement} root The element with the class `chart`.
 * @param {ChartConfig & ChartOptions} [options] With `series`, the chart is written from them.
 */
export function chartCore(root, options = {}) {
  const before = attached.get(root)
  before?.controller.abort()
  // Found again with nothing to draw from, as `attach()` finds it, a chart keeps the series it was given, those
  // the reader hid and the point chosen.
  if (before && options.series === undefined && !options.draw) options = { ...before.options, hidden: before.hidden(), selected: before.selected() }
  const controller = new AbortController()
  const { signal } = controller
  const { draw, select = false, selected: first = null, ...config } = options
  const writes = !draw && config.series !== undefined
  /** @type {number | null} The index of the chosen point, with `select`. */
  let selected = select ? first : null
  let hidden = [...(config.hidden ?? [])]
  /** @type {Element | null} */
  let shown = null
  /** @type {Element | null} The point under the pointer whose readout Escape closed: it stays closed until the pointer leaves the point. */
  let dismissed = null
  /** @type {number | null} What `chartpoint` last said. */
  let said = before?.said() ?? null
  /** While the points are written again: a browser says the focus left one that is taken away, and it comes back. */
  let writing = false

  const points = () => /** @type {SVGElement[]} */ ([...root.querySelectorAll('.chart-point')])
  const boxes = () => /** @type {HTMLInputElement[]} */ ([...root.querySelectorAll('.chart-key-input')])
  const tip = () => /** @type {HTMLElement | null} */ (root.querySelector('.chart-tip'))

  /** @type {WeakMap<Element, Record<string, string | null>>} Each attribute the script wrote, as the page had it, given back on detach. A chart that takes the place of another knows what the page had before both. */
  const original = before?.original ?? new WeakMap()
  attached.set(root, { controller, options, original, hidden: () => [...hidden], said: () => said, selected: () => selected, point: (index) => read(index) })
  /**
   * Write an attribute the script owns, keeping what the page had. Asked after every change a renderer makes, it
   * writes only what differs.
   * @param {Element} element @param {string} name @param {string} value
   */
  function keep(element, name, value) {
    const had = original.get(element) ?? {}
    if (!(name in had)) original.set(element, { ...had, [name]: element.getAttribute(name) })
    if (element.getAttribute(name) !== value) element.setAttribute(name, value)
  }

  /** Give an element the attributes the page had. @param {Element} element @param {string[]} [names] */
  function restore(element, names) {
    const had = original.get(element)
    if (!had) return
    for (const name of names ?? Object.keys(had)) {
      if (!(name in had)) continue
      const value = had[name]
      if (value === null) element.removeAttribute(name)
      else element.setAttribute(name, value)
      delete had[name]
    }
  }

  /** A point's index, counted as `current` is, which the point carries for its stagger. @param {Element} point */
  const indexOf = (point) => {
    const index = /** @type {SVGElement} */ (point).style.getPropertyValue('--chart-index')
    return index === '' ? points().indexOf(/** @type {SVGElement} */ (point)) : Number(index)
  }
  /** Whether an index is a point's: its own, or one of those it says besides, as a strip plot's readings of one value do. @param {Element} point @param {number | null} index */
  const answers = (point, index) => index !== null && (indexOf(point) === index || (point.getAttribute('data-also')?.split(' ').includes(String(index)) ?? false))
  /** The point the focus is on, also where the chart stands in a shadow root, whose document names only the host. */
  const focusedPoint = () => pointOf(/** @type {Document | ShadowRoot} */ (root.getRootNode()).activeElement ?? null)
  const chosen = () => points().find((point) => answers(point, selected))

  /**
   * One point is a stop in the tab order: the one last visited, or the first, and of those the first that is not
   * all a quiet series', which is context and not where a reader begins.
   * @param {Element} [stop]
   */
  function rove(stop) {
    const all = points()
    const next = stop && all.includes(/** @type {SVGElement} */ (stop)) ? stop : all.find((point) => point.getAttribute('tabindex') === '0') ?? all.find((point) => !point.querySelector('.chart-series-quiet') || point.querySelector('[data-name]:not(.chart-series-quiet)')) ?? all[0]
    // A point is written only when its place in the tab order changes.
    for (const point of all) keep(point, 'tabindex', point === next ? '0' : '-1')
  }

  /** With `select`, the plot is a listbox and its points options, and the chosen one is marked. */
  function mark() {
    const plot = root.querySelector('.chart-plot')
    if (!select) {
      // A chart before this one may have made the plot a listbox: it is what the page wrote again.
      for (const element of [plot, ...points()]) if (element) restore(element, ['role', 'aria-selected'])
      return
    }
    // A plot with nothing to choose from stays the picture it is.
    if (plot && points().length) keep(plot, 'role', 'listbox')
    for (const point of points()) {
      keep(point, 'role', 'option')
      keep(point, 'aria-selected', String(answers(point, selected)))
    }
  }

  /** Choose a point, or let it go when it is the one chosen, and say so. @param {Element} point */
  function pick(point) {
    selected = answers(point, selected) ? null : indexOf(point)
    mark()
    rove(point)
    const marks = selected === null ? [] : [...point.querySelectorAll('[data-name]')]
    const values = marks.map((mark) => ({ name: mark.getAttribute('data-name') ?? '', value: mark.getAttribute('data-value') ?? '' }))
    const label = selected === null ? null : point.getAttribute('data-label') ?? ''
    const place = (/** @type {string} */ name) => (selected === null || !point.hasAttribute(name) ? null : Number(point.getAttribute(name)))
    /** @type {ChartSelectDetail} */
    const detail = { index: selected, label, name: selected === null ? null : label || values[0]?.name || '', series: place('data-series'), child: place('data-child'), values }
    root.dispatchEvent(new CustomEvent('chartselect', { bubbles: true, detail }))
  }

  function write() {
    if (!writes) return
    const layout = chartLayout({ ...config, hidden })
    const document = root.ownerDocument
    let body = /** @type {HTMLElement | null} */ (root.querySelector('.chart-body'))
    if (!body) {
      body = document.createElement('div')
      body.className = 'chart-body'
      root.prepend(body)
    }
    // Writing takes the points away, and with them the reader's place: the focus and the readout go to the point
    // that now stands where theirs did.
    const focused = focusedPoint()
    const opened = reading()
    const place = focused ?? opened
    const index = place ? indexOf(place) : null
    body.style.setProperty('--chart-gutter', String(layout.gutter))
    body.style.setProperty('--chart-tail', String(layout.tail))
    if (layout.middle) body.style.setProperty('--chart-middle', String(layout.middle))
    else body.style.removeProperty('--chart-middle')
    if (layout.free) body.style.setProperty('--chart-free', String(layout.free))
    else body.style.removeProperty('--chart-free')
    writing = true
    setMarkup(body, bodyMarkup(layout))
    writing = false
    shown = null
    // A legend is kept while it names the same series, so a checkbox keeps the focus through the writing. What
    // stands beside each checkbox is written again: a share of what is shown, a color, a mark that steps back.
    const legend = root.querySelector('.chart-legend')
    const holder = document.createElement('div')
    setMarkup(holder, legendElement(layout))
    const next = holder.firstElementChild
    const names = boxes().map((box) => box.value).join('\n')
    if (legend && layout.toggle && !layout.scale && layout.legend.length && names === layout.legend.map((key) => key.name).join('\n')) {
      legend.setAttribute('aria-label', layout.legendLabel)
      boxes().forEach((box, at) => {
        box.checked = !hidden.includes(box.value)
        const key = box.closest('.chart-key')
        const drawn = next?.children[at]
        if (!key || !drawn) return
        key.className = drawn.className
        // The box itself never leaves the page, or it would lose the focus.
        for (const node of [...key.childNodes]) if (node !== box) node.remove()
        key.append(...[...drawn.childNodes].slice(1))
      })
    } else {
      if (!next) legend?.remove()
      else if (legend) legend.replaceWith(next)
      else root.append(next)
    }
    const point = points().find((each) => indexOf(each) === index)
    rove(point ?? chosen())
    mark()
    if (point && focused) point.focus({ preventScroll: true })
    if (point && opened) show(point)
    else hide()
    // A point that is gone closes the readout, which the charts kept on the same point are told.
    if (said !== null) tell()
  }

  /** Fill the readout from a point's marks and stand it by the point. @param {Element} point */
  function show(point) {
    const readout = tip()
    if (!readout) return
    if (shown !== point || readout.hidden) {
      const document = root.ownerDocument
      const part = (/** @type {string} */ tag, /** @type {string} */ classes, /** @type {string} */ text = '') => {
        const element = document.createElement(tag)
        element.className = classes
        element.textContent = text
        return element
      }
      const rows = [...point.querySelectorAll('[data-name]')].map((mark) => {
        // The row takes its series' color with it: a category's, or the muted ink of a quiet one.
        const category = [...mark.classList].find((name) => name.startsWith('category-') || name === 'chart-series-quiet')
        const row = part('p', category ? `chart-tip-row ${category}` : 'chart-tip-row')
        // Where the parts of one bar are steps of a color, the row's key is a block of the step its part is drawn in.
        const stepped = mark.classList.contains('chart-bar-part')
        if (stepped) row.style.setProperty('--chart-tone', /** @type {SVGElement} */ (mark).style.getPropertyValue('--chart-tone') || '100%')
        row.append(part('span', stepped ? 'chart-tip-key chart-tip-key-part' : 'chart-tip-key'), part('span', 'chart-tip-name', mark.getAttribute('data-name') ?? ''), part('span', 'chart-tip-value', mark.getAttribute('data-value') ?? ''))
        return row
      })
      const label = point.getAttribute('data-label')
      readout.replaceChildren(...(label ? [part('p', 'chart-tip-title', label)] : []), ...rows)
      for (const name of ['--chart-x', '--chart-y', '--chart-reach']) readout.style.setProperty(name, /** @type {SVGElement} */ (point).style.getPropertyValue(name) || '0')
      shown = point
    }
    // A point with no name and no value, a gap in readings with no names, has nothing to say: no empty box for it.
    readout.hidden = !readout.childElementCount
    // The point the readout is open for is the stop in the tab order, which the stylesheet reads to mark it
    // where neither the pointer nor the focus is on it: a point another chart moved this one to.
    rove(point)
  }

  function hide() {
    const readout = tip()
    if (readout) readout.hidden = true
    // The keys come back to the chosen point.
    const point = chosen()
    if (point && !focusedPoint()) rove(point)
  }

  /** The index of the point the readout is open for; null while it is closed. */
  const open = () => {
    const readout = tip()
    return readout && !readout.hidden && shown && root.contains(shown) ? indexOf(shown) : null
  }
  /** The point an open readout is for, as the page shows it: the stop in the tab order. */
  const reading = () => {
    const readout = tip()
    return (readout && !readout.hidden && points().find((point) => point.getAttribute('tabindex') === '0')) || null
  }
  /** Say where the readout is now, when the reader moved it. */
  function tell() {
    const index = open()
    if (index === said) return
    said = index
    root.dispatchEvent(new CustomEvent('chartpoint', { bubbles: true, detail: { index, label: index === null ? null : shown?.getAttribute('data-label') ?? '' } }))
  }
  /** Open the readout at a point from outside, or close it: nothing is said, and the focus stays where it is. @param {number | null} index */
  function read(index) {
    // With no point to open it at, the readout goes back to the point that has the focus, as it does when the pointer leaves.
    const point = points().find((each) => answers(each, index)) ?? focusedPoint()
    if (point) show(point)
    else hide()
    said = open()
  }

  const pointOf = (/** @type {EventTarget | null} */ target) => {
    const point = target instanceof Element ? target.closest('.chart-point') : null
    return point && root.contains(point) ? point : null
  }

  root.addEventListener('pointerover', (event) => {
    const point = pointOf(event.target)
    if (!point || point === dismissed) return
    dismissed = null
    const focused = focusedPoint()
    // A finger has no hover: the point it is on takes the focus, which marks it as the pointer would.
    if (event.pointerType === 'touch') /** @type {SVGElement} */ (point).focus({ preventScroll: true })
    else if (focused && focused !== point) /** @type {SVGElement} */ (focused).blur()
    show(point)
    tell()
  }, { signal })
  root.addEventListener('pointerdown', (event) => {
    // A finger that goes on along the chart is followed from point to point.
    if (pointOf(event.target) && event.target instanceof Element && event.target.hasPointerCapture?.(event.pointerId)) event.target.releasePointerCapture(event.pointerId)
  }, { signal })
  root.addEventListener('pointerleave', () => {
    dismissed = null
    const focused = focusedPoint()
    if (focused) show(focused)
    else hide()
    tell()
  }, { signal })
  root.addEventListener('pointerout', (event) => {
    if (!pointOf(event.target) || pointOf(event.relatedTarget)) return
    dismissed = null
    const focused = focusedPoint()
    if (focused) show(focused)
    else hide()
    tell()
  }, { signal })
  // A press is not a way into the chart: the keys are, and a pressed point would keep its readout open.
  root.addEventListener('mousedown', (event) => {
    if (pointOf(event.target)) event.preventDefault()
  }, { signal })
  root.addEventListener('click', (event) => {
    const point = select ? pointOf(event.target) : null
    if (point) pick(point)
  }, { signal })
  root.addEventListener('focusin', (event) => {
    const point = pointOf(event.target)
    if (!point) return
    rove(point)
    show(point)
    tell()
  }, { signal })
  root.addEventListener('focusout', (event) => {
    if (writing || !pointOf(event.target) || pointOf(event.relatedTarget)) return
    hide()
    tell()
  }, { signal })
  root.addEventListener('keydown', (event) => {
    const point = pointOf(event.target)
    if (!point || event.altKey || event.ctrlKey || event.metaKey) return
    if (select && (event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault()
      // A key that is held chooses once: repeated, it would choose the point and let it go by turns.
      return event.repeat ? undefined : pick(point)
    }
    const all = points()
    const index = all.indexOf(/** @type {SVGElement} */ (point))
    const column = (/** @type {Element} */ each) => Number(/** @type {SVGElement} */ (each).style.getPropertyValue('--chart-x'))
    // In a grid of cells, a heatmap's, up and down go to the cell above or below in the same column, as in a table.
    const grid = (event.key === 'ArrowDown' || event.key === 'ArrowUp') && !!point.querySelector('.chart-cell')
    // In a strip plot a row holds dozens of readings: two of the arrows run along it, by value, and the other two go to
    // the reading nearest in value in the row beside it. Stood up, a row is a column and its values rise.
    const tick = point.querySelector('.chart-reading')
    const upright = !!tick && !tick.classList.contains('chart-reading-across')
    const [ahead, back, after, before] = upright ? ['ArrowUp', 'ArrowDown', 'ArrowRight', 'ArrowLeft'] : ['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp']
    const beside = (/** @type {SVGElement[]} */ rest) => {
      const row = rest.find((each) => each.getAttribute('data-series') !== point.getAttribute('data-series'))?.getAttribute('data-series')
      const place = (/** @type {SVGElement} */ each) => Number(each.style.getPropertyValue(upright ? '--chart-y' : '--chart-x'))
      const away = (/** @type {SVGElement} */ each) => Math.abs(place(each) - place(all[index]))
      return rest.filter((each) => each.getAttribute('data-series') === row).sort((a, b) => away(a) - away(b))[0]
    }
    const next = grid ? (event.key === 'ArrowDown' ? all.slice(index + 1) : all.slice(0, index).reverse()).find((each) => column(each) === column(point))
      : tick && event.key === after ? beside(all.slice(index + 1))
        : tick && event.key === before ? beside(all.slice(0, index).reverse())
          : event.key === ahead || event.key === after ? all[index + 1]
            : event.key === back || event.key === before ? all[index - 1]
              : event.key === 'Home' ? all[0]
                : event.key === 'End' ? all[all.length - 1]
                  : null
    if (event.key === 'Escape' && tip() && !/** @type {HTMLElement} */ (tip()).hidden) {
      event.preventDefault()
      dismissed = all.find((each) => each.matches(':hover')) ?? null
      hide()
      return tell()
    }
    if (next === null) return
    event.preventDefault()
    if (next && next !== point) {
      rove(next)
      next.focus()
    }
  }, { signal })
  // Under the pointer the readout closes with Escape as well, wherever the focus is: it lies over the plot.
  root.ownerDocument.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || event.defaultPrevented || !tip() || /** @type {HTMLElement} */ (tip()).hidden || focusedPoint()) return
    const point = points().find((each) => each.matches(':hover'))
    if (!point) return
    // The Escape that closes the readout closes nothing around the chart.
    event.preventDefault()
    dismissed = point
    hide()
    tell()
  }, { signal })
  /** Draw the series whose boxes are checked. */
  function toggled() {
    hidden = boxes().filter((box) => !box.checked).map((box) => box.value)
    if (draw) draw([...hidden])
    else write()
  }
  root.addEventListener('change', (event) => {
    if (event.target instanceof Element && event.target.matches('.chart-key-input')) toggled()
  }, { signal })
  // A form that is reset puts the legend's boxes back, after its event and with no word to the chart.
  root.closest('form')?.addEventListener('reset', (event) => {
    setTimeout(() => {
      const checked = boxes()
      if (!signal.aborted && !event.defaultPrevented && checked.some((box) => box.checked === hidden.includes(box.value))) toggled()
    })
  }, { signal })

  if (writes) write()
  // A chart found again with its readout open goes on from there.
  else shown = reading()
  rove(shown ?? reading() ?? focusedPoint() ?? chosen())
  mark()

  // A renderer may write the points again at any time. Whatever it wrote, one point is still a stop in the tab
  // order, and a readout that is open says what its point says now.
  if (typeof MutationObserver === 'function') {
    const observer = new MutationObserver((records) => {
      if (records.every((record) => record.target instanceof Element && record.target.closest('.chart-tip'))) return
      rove()
      mark()
      const readout = tip()
      if (!readout || readout.hidden || !shown) return
      const point = shown
      shown = null
      if (root.contains(point)) show(point)
      else {
        hide()
        tell()
      }
    })
    observer.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-name', 'data-value', 'data-label'] })
    signal.addEventListener('abort', () => observer.disconnect())
  }

  const detach = () => {
    controller.abort()
    hide()
    // The charts kept on the same point close theirs too: no pointer will leave this one now.
    tell()
    // The points the page wrote get back the tabindex they had, as the rows of a tree and the tabs do, and a
    // chart that could be chosen from is a list again.
    for (const element of [root.querySelector('.chart-plot'), ...points()]) if (element) restore(element)
    if (attached.get(root)?.controller === controller) attached.delete(root)
  }
  return /** @type {(() => void) & { value: string[], selected: number | null, point: number | null }} */ (Object.defineProperties(detach, {
    point: { enumerable: true, get: open, set: read },
    value: {
      enumerable: true,
      get: () => (boxes().length ? boxes().filter((box) => !box.checked).map((box) => box.value) : [...hidden]),
      set(/** @type {string[]} */ value) {
        const next = [...(value ?? [])]
        if (next.length === hidden.length && next.every((name) => hidden.includes(name))) return
        hidden = next
        for (const box of boxes()) box.checked = !hidden.includes(box.value)
        if (draw) draw([...hidden])
        else write()
      },
    },
    selected: {
      enumerable: true,
      get: () => selected,
      set(/** @type {number | null} */ index) {
        const next = select && Number.isInteger(index) ? index : null
        if (next === selected) return
        selected = next
        mark()
        // The keys come back to the chosen point, unless they are on another one now.
        const point = chosen()
        if (point && !focusedPoint()) rove(point)
      },
    },
  }))
}

/**
 * Keep several charts on one point: small multiples that share the names along their scale. When the reader moves
 * the readout of one, with the pointer, a finger or the keys, the others open theirs at the point with the same
 * index, and close it when that one closes. It listens for `chartpoint` on each root and sets the `point` of the
 * others, so the focus stays in the chart the reader is in, and each chart's tab stop is the point they are all on.
 * A root may be given before its chart is worked or drawn again later: the chart is found when the readout moves.
 * @param {Iterable<Element>} roots The elements with the class `chart`.
 * @returns {() => void} Stops it, and closes the readouts it opened.
 */
export function chartSync(roots) {
  const all = [...roots]
  const controller = new AbortController()
  for (const root of all) {
    root.addEventListener('chartpoint', (event) => {
      // A chart inside one of these says its own points: only the root's own are passed on.
      if (event.target !== root) return
      const index = /** @type {CustomEvent<{ index: number | null }>} */ (event).detail.index
      for (const other of all) if (other !== root) attached.get(other)?.point(index)
    }, { signal: controller.signal })
  }
  return () => {
    controller.abort()
    for (const root of all) if (!root.contains(/** @type {Document | ShadowRoot} */ (root.getRootNode()).activeElement ?? null)) attached.get(root)?.point(null)
  }
}

/**
 * A chart's data as the rows of a table: what a table beside the chart shows, and what a file of it holds. It is
 * read from the series and the options the chart is drawn from, never from a mark, so it needs no chart on the page
 * and a server writes the same. Each form gives the rows that suit it: a row to a label and a column to a series for
 * lines and bars, a row to a slice with its share, a heatmap's rows as its rows, a box plot's five figures, a
 * histogram's bins, a waterfall's steps with the running total. A series the legend hides is still in the table.
 * A cell holds the value as the data has it and the text as the chart writes it, with `format`.
 * @param {ChartConfig} [config]
 * @returns {ChartTable}
 */
export function chartRows(config = {}) {
  const type = /** @type {ChartType} */ (config.type ?? 'bar')
  const form = forms.get(type)
  if (!form) throw new Error(`No form draws a "${type}" chart. Pass its module to chartForms(), or import chart.js, which has every form.`)
  const whole = plain(config.locale)
  /** @type {ChartData['format']} */
  const format = (value, series) => (series?.format ?? config.format ?? whole)(value)
  const shares = numbers(config.locale, { style: 'percent', maximumFractionDigits: 1 })
  const words = /** @type {Record<string, string | undefined>} */ (config.words ?? {})
  /** @type {ChartData} */
  const data = {
    type,
    config,
    series: (config.series ?? []).map((series, index) => ({ ...series, index })),
    format,
    word: (key, fallback) => words[key] ?? fallback,
    name: (text) => ({ value: text === undefined || text === null ? null : String(text), text: text === undefined || text === null ? '' : String(text) }),
    figure: (number, write = (value) => format(value)) => (real(number) ? { value: number, text: write(number) } : { value: null, text: '' }),
    share: (share) => (real(share) ? { value: round(share, 4), text: shares.format(share) } : { value: null, text: '' }),
    running: (text) => {
      const word = words.partial ?? 'so far'
      return word.includes('{label}') ? word.replaceAll('{label}', () => text) : `${text} (${word})`
    },
    time: (values) => {
      const moments = values.map(moment)
      const say = timeNames(moments, config.locale, config.timeZone)
      return { moments, name: (index) => (real(moments[index]) ? say(moments[index]) : '') }
    },
    when: (time) => (real(time) ? { value: new Date(time).toISOString(), text: '' } : { value: null, text: '' }),
    matrix: (own) => matrix(own ? { ...data, series: /** @type {ChartData['series']} */ (own) } : data),
    tickFormat: (ticks, own) => own ?? figures(config.locale, ticks),
    scale,
    moment,
    clamp,
    real,
    add,
  }
  return { caption: config.label ?? '', ...(form.rows ?? matrix)(data) }
}

/**
 * The table of a chart that holds a value of every series at every label: a row to a label, or to a moment, and a
 * column to a series, with two more for the ends of what its values may be. A period still running says so as the
 * chart does: in the row's name where it is every series', and after the value of the series whose own it is.
 * @param {ChartData} data
 * @returns {Pick<ChartTable, 'columns' | 'rows'>}
 */
function matrix({ config, series, format, word, name, figure, running, time, when }) {
  const labels = config.labels ?? []
  const timed = config.times ? time(config.times) : null
  const moments = timed?.moments ?? null
  const count = Math.max(labels.length, moments?.length ?? 0, ...series.map((each) => each.values?.length ?? 0), 0)
  const place = (/** @type {unknown} */ given) => (typeof given === 'number' && Number.isInteger(given) && given >= 0 ? given : -1)
  const partial = (/** @type {ChartSeries} */ each) => (each.partial === false ? -1 : place(each.partial) >= 0 ? place(each.partial) : place(config.partial))
  const banded = series.map((each) => !!(each.low?.some(real) && each.high?.some(real)))
  const columns = [{ name: moments ? word('time', 'Time') : word('label', 'Label'), numeric: false }]
  series.forEach((each, order) => {
    columns.push({ name: each.name, numeric: true })
    if (banded[order]) columns.push({ name: `${each.name} ${word('low', 'low')}`, numeric: true }, { name: `${each.name} ${word('high', 'high')}`, numeric: true })
  })
  const rows = Array.from({ length: count }, (_, index) => {
    const every = series.length ? series.every((each) => partial(each) === index) : place(config.partial) === index
    const called = labels[index] ?? timed?.name(index) ?? ''
    // A moment is its ISO 8601 string in the data and its name in words; a label is its name in both.
    // A period still running is said in the words, as the chart says it; the data keeps the label as it was given.
    const first = { ...(moments && real(moments[index]) ? when(moments[index]) : name(called)), text: every && called ? running(called) : called }
    const cells = [first]
    series.forEach((each, order) => {
      const still = !every && partial(each) === index
      // A series that writes its values its own way writes them so here too.
      const own = (/** @type {number} */ value) => format(value, each)
      cells.push(figure(each.values?.[index], still ? (value) => running(own(value)) : own))
      if (banded[order]) cells.push(figure(each.low?.[index], own), figure(each.high?.[index], own))
    })
    return cells
  })
  return { columns, rows }
}

/**
 * A chart's data as comma-separated values, for a file a reader downloads and a spreadsheet or a script opens: the
 * rows of `chartRows()` under a line of their headings. It is written for a program, not for reading: a number is
 * the number itself with a point for its decimals, whatever the locale and whatever `format` writes, a moment is an
 * ISO 8601 string, and a cell with no value is empty. Lines end in CRLF and a cell that holds a comma, a quote or a
 * line break is quoted, as RFC 4180 has it. A name that begins with `=`, `+`, `-` or `@`, which a spreadsheet would
 * run as a formula, is written after an apostrophe.
 * @param {ChartConfig} [config]
 */
export function chartCsv(config = {}) {
  const { columns, rows } = chartRows(config)
  const cell = (/** @type {string | number | null} */ value) => {
    if (value === null) return ''
    if (typeof value === 'number') return String(value)
    const text = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value
    return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text
  }
  return [columns.map((column) => cell(column.name)), ...rows.map((row) => row.map((each) => cell(each.value)))].map((line) => line.join(',')).join('\r\n') + '\r\n'
}
