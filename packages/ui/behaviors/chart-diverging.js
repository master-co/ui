/**
 * Chart form: diverging bars. Each label is a statement, a question, a team, and the series are the answers it got,
 * in order from one end of the scale to the other: strongly disagree, disagree, neutral, agree, strongly agree. A
 * row is one bar of shares, and it is slid along until the middle of the answers stands at zero, so a row that
 * leans to one end is seen to lean, and the rows are compared by how far each reaches.
 *
 * With an odd count of series the one in the middle is neutral: it is a muted ink and is split on zero, half of it
 * to either side. `neutral: 'apart'` stands it in a column of its own after the others, under its name, so what leans
 * to each side begins at zero and no share of the undecided is lent to it; it is then last in the legend and the
 * readout too. With an even count there is no neutral.
 *
 * The two sides are two colors, blue for the last answers and orange for the first by default, or the `category`
 * of the last series and of the first; within a side an answer is as strong as it is far from the middle, so the
 * order is read without the legend. `values` writes each share on its part, where the plot is wide enough for it.
 *
 * A part is its value's share of the row's sum, over every series, those the legend hides too, so every row is as
 * long as the next and hiding an answer changes no share. Values are counts, said with their share, unless every row
 * adds up to about a hundred and one of them to a hundred: then they are percentages already, each rounded by
 * itself, and are said as they were given.
 *
 * Names of a dozen letters stand beside the rows. Where one is longer they all stand over their rows, whole
 * where the plot holds them: a statement is a sentence, and one cut in half is another statement.
 */

/** @typedef {import('./chart-core.js').ChartKit} ChartKit */
/** @typedef {import('./chart-core.js').ChartMark} ChartMark */
/** @typedef {import('./chart-core.js').ChartEntry} ChartEntry */

/** @param {ChartKit} kit */
function form({ config, layout, all, shown, format, legend, valueAxis, nameAxis, scale, percent, clamp, real, width, brief, cut, span, numbers }) {
  const labels = config.labels ?? []
  const count = Math.max(labels.length, ...all.map((series) => series.values?.length ?? 0), 0)
  const share = numbers(config.locale, { style: 'percent', maximumFractionDigits: 0 })
  const exact = numbers(config.locale, { style: 'percent', maximumFractionDigits: 1 })
  const half = Math.floor(all.length / 2)
  /** The answer in the middle, where there is one. */
  const neutral = all.length % 2 && all.length > 1 ? all[half] : undefined
  const alone = config.neutral === 'apart' ? neutral : undefined
  /** The answers as they stand from left to right: one set apart is the last. */
  const inOrder = (/** @type {ChartEntry[]} */ list) => (alone && list.includes(alone) ? [...list.filter((series) => series !== alone), alone] : list)
  /** Which side of the middle a series leans to: -1, 1, or 0 for the neutral one. */
  const lean = (/** @type {ChartEntry} */ series) => (series === neutral ? 0 : series.index < half ? -1 : 1)
  // Within a side, the further an answer is from the middle the stronger its color, up to all of it at the end. A
  // share is written on it in the ink that is read there, and in the dark scheme neither ink is read well on a color
  // of more than about half its strength and less than three quarters: no answer takes a step between the two.
  const tone = (/** @type {ChartEntry} */ series) => {
    if (series === neutral) return 30
    const steps = Math.max(1, half) - 1
    if (!steps) return 100
    const out = lean(series) < 0 ? half - 1 - series.index : series.index - (all.length - half)
    const least = steps > 1 ? 38 : 50
    const step = Math.round(least + ((100 - least) * out) / steps)
    return step > 54 && step < 74 ? (step < 64 ? 54 : 74) : step
  }
  const color = (/** @type {ChartEntry} */ series) => (lean(series) ? series.category ?? (lean(series) < 0 ? all[0].category ?? 'orange' : all[all.length - 1].category ?? 'blue') : series.category)
  const value = (/** @type {ChartEntry} */ series, /** @type {number} */ index) => {
    const number = series.values?.[index]
    return real(number) && number > 0 ? number : 0
  }

  const sums = Array.from({ length: count }, (_, index) => all.reduce((sum, series) => sum + value(series, index), 0))
  const answered = sums.filter((sum) => sum > 0)
  // Percentages rounded one by one add up to 99 or 101 as often as not, by at most half a point to an answer. What a
  // row holds is decided once for the chart, so a question that happens to have 99 answers is counted as the others.
  const percentages = answered.every((sum) => Math.abs(sum - 100) <= all.length / 2 + 1e-6) && answered.some((sum) => Math.abs(sum - 100) < 1e-6)
  const part = (/** @type {ChartEntry} */ series, /** @type {number} */ index) => (sums[index] ? value(series, index) / sums[index] : 0)
  const reach = (/** @type {number} */ side, /** @type {number} */ index) => shown.reduce((sum, series) => sum + (lean(series) === side ? part(series, index) : series === neutral && !alone ? part(series, index) / 2 : 0), 0)
  const rows = Array.from({ length: count }, (_, index) => index)
  const drawn = answered.length > 0
  const furthest = [-1, 1].map((side) => Math.max(0, ...rows.map((index) => reach(side, index) * 100)))
  // Both sides run to a round share, so zero stands where the rows have it, not in the middle of an empty half.
  const axis = drawn ? scale(-furthest[0], furthest[1], config.ticks ?? 6, config.min, config.max) : scale(0, 100, 4, 0, 100)
  // Set apart, the neutral answers stand after the scale on one of the same size: a gap, then their longest.
  const undecided = alone && shown.includes(alone) ? Math.max(0, ...rows.map((index) => part(alone, index) * 100)) : 0
  const length = axis.end - axis.start
  const column = axis.end + length * 0.08
  const at = (/** @type {number} */ number) => (number - axis.start) / (length + (undecided ? length * 0.08 + undecided : 0))
  const zero = at(0)
  layout.classes += ' chart-plot-diverging'

  // A function given for the figures is told how far from zero a step is, as the chart's own writing says it.
  valueAxis({ ...axis, at }, { across: true, format: (step) => (config.tickFormat ? config.tickFormat(Math.abs(step)) : share.format(Math.abs(step) / 100)) })
  // The column of those set apart stands on a line of its own: it is another scale, not a part of this one.
  if (undecided) layout.grid.push({ x1: percent(at(column)), y1: '0', x2: percent(at(column)), y2: '100%', base: true })

  const band = 1 / Math.max(1, count)
  // Statements stand over their rows, and short names beside them.
  const over = labels.slice(0, count).some((label) => width(label ?? '') > 12)
  const thick = over ? band * 0.46 : Math.min(band * 0.62, 0.16)
  const middle = (/** @type {number} */ index) => (index + (over ? 0.72 : 0.5)) * band
  if (!over) nameAxis(rows.map((index) => labels[index] ?? ''), middle, { across: true })
  else {
    for (const index of rows) {
      // Whole from the width of plot that holds it, and under it cut after the last word that fits: for the plot
      // of a wide card, a narrow one, a phone's and the least there is.
      const text = labels[index] ?? ''
      let until = Infinity
      for (const plot of [Math.ceil(span(text)), 46, 37, 30, 24, 19, 0]) {
        const written = plot ? cut(text, plot) : cut(text, 15)
        if (!text || plot >= until) continue
        const last = layout.ticks.at(-1)
        const goes = last && last.classes.includes('chart-tick-over') && last.y === percent(middle(index) - thick / 2)
        if (goes && last.text === written) (last.need = plot)
        else layout.ticks.push({ text: written, classes: 'chart-tick chart-tick-over', x: '0', y: percent(middle(index) - thick / 2), at: null, need: plot, ...(until === Infinity ? null : { until }) })
        until = plot
      }
    }
  }

  for (const index of rows) {
    const center = middle(index)
    /** @type {ChartMark[]} */
    const marks = []
    /** @type {string[]} */
    const said = []
    const present = inOrder(shown.filter((series) => part(series, index) > 0))
    const leaning = present.filter((series) => series !== alone)
    let level = -reach(-1, index) * 100
    present.forEach((series) => {
      const size = part(series, index) * 100
      const side = lean(series)
      const from = series === alone ? column : level
      if (series !== alone) level += size
      const [near, far] = [clamp(at(from), 0, 1), clamp(at(from + size), 0, 1)]
      // The two ends of a row are turned, wherever they fall, but for one that stands on its line at zero.
      const first = series === leaning[0] && side < 1
      const last = series === alone || (series === leaning[leaning.length - 1] && side > -1)
      const turned = first ? (last ? ' chart-bar-floating' : ' chart-bar-down') : last ? '' : ` chart-bar-inner${side < 0 ? ' chart-bar-down' : ''}`
      const of = exact.format(percentages ? value(series, index) / 100 : size / 100)
      const text = percentages ? of : `${format(value(series, index), series)} (${of})`
      marks.push({ kind: 'bar', classes: `chart-bar chart-bar-across${turned} chart-bar-part`, tone: tone(series), category: color(series), name: series.name, value: text, x: percent(near), y: percent(center - thick / 2), width: percent(far - near), height: percent(thick) })
      said.push(`${series.name} ${text}`)
      if (!config.values) return
      const written = share.format(percentages ? value(series, index) / 100 : size / 100)
      if (series === alone) {
        // The column's end is free, so its shares stand after its bars, where a short one has room for its own too.
        layout.values.push({ text: written, classes: 'chart-value chart-value-across', x: percent(far), y: percent(center) })
        layout.tail = Math.max(layout.tail, width(written))
      } else layout.values.push({ text: written, classes: `chart-value chart-value-cell${color(series) ? ` chart-value-hue category-${color(series)}` : ''}`, x: percent((near + far) / 2), y: percent(center), tone: tone(series), need: Math.ceil(((span(written) + 0.9) / Math.max(far - near, 0.001)) * 10) / 10 })
    })
    const label = labels[index] ?? ''
    layout.points.push({
      index,
      label,
      text: [label, said.join(', ')].filter(Boolean).join(': '),
      current: config.current === index,
      x: zero,
      // Where the names stand over the rows the readout clears the name as it does the bar.
      y: over ? (index + 0.5) * band : center,
      reach: over ? band / 2 : thick / 2,
      hit: { x: '0', y: percent(index * band), width: '100%', height: percent(band) },
      cursor: null,
      marks,
    })
  }
  if (alone && undecided) {
    // It is named over its line, or, where the name is longer than the least plot a card gives has room for after the
    // line, up to the plot's end.
    const text = brief(alone.name)
    const held = span(text) <= (1 - at(column)) * 14 + (layout.tail ? layout.tail * 0.64 + 0.9 : 0)
    layout.values.push({ text, classes: `chart-note${held ? ' chart-note-start' : ''} chart-note-over`, x: held ? percent(at(column)) : '100%', y: '0%' })
  }
  legend((series) => ({ category: color(/** @type {ChartEntry} */ (series)), tone: tone(/** @type {ChartEntry} */ (series)) }), inOrder(all))
}

export const chartDiverging = Object.assign(form, { types: ['diverging'], palette: /** @type {const} */ ('never') })
