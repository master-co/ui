/**
 * Chart form: a pyramid. Two groups counted in the same steps, ages, years of service, levels, stand back to back:
 * a row to a step, the first series to the left of the steps' names and the second to the right, both from zero and
 * on one scale, so a row is compared across the names and a side is read down as a shape.
 *
 * Where one side of a row reaches further than the other, what it has more is drawn a step nearer the text's ink, so
 * the difference is seen without measuring across the middle. `change` says it in the readout too, and as a column of
 * the table: the larger less the smaller, with no sign, as `format` writes a value or as the function given writes
 * it, and named by `words.change`, `Difference` by default. `values` writes each row's two values at the outer ends
 * of its bars, on a chart wide enough to keep the bars readable beside them; with `axis: false` as well, the bars
 * stand on their two baselines alone and the longest takes its whole half. The rows run down in the order of the
 * labels: a pyramid of ages has the oldest first. A series after the second is neither drawn nor named.
 */

/** @typedef {import('./chart-core.js').ChartKit} ChartKit */
/** @typedef {import('./chart-core.js').ChartData} ChartData */
/** @typedef {import('./chart-core.js').ChartMark} ChartMark */
/** @typedef {import('./chart-core.js').ChartConfig} ChartConfig */
/** @typedef {import('./chart-core.js').ChartSeries} ChartSeries */

/**
 * How much more one side of a row holds than the other, and the same in words; null where either is missing.
 * @param {ChartSeries[]} sides @param {number} index @param {ChartConfig['change']} write
 * @param {ChartKit['format']} format @param {ChartKit['real']} real @param {ChartKit['add']} add
 */
const apart = (sides, index, write, format, real, add) => {
  const [first, second] = sides.map((series) => series.values?.[index])
  if (!real(first) || !real(second)) return null
  const value = Math.abs(add(first, -second))
  return { value, text: typeof write === 'function' ? write(value) : format(value, sides[0]) }
}

/** @param {ChartKit} kit */
function form({ config, layout, all, shown, format, legend, valueAxis, scale, percent, clamp, real, width, cut, add, span }) {
  // A side is a series' place among all of them, so hiding one leaves the other where it stands.
  const sides = all.slice(0, 2)
  const labels = config.labels ?? []
  const count = Math.max(labels.length, ...sides.map((series) => series.values?.length ?? 0), 0)
  /** What a side holds in a row, where the legend shows it and it has a value. @returns {number | null} */
  const value = (/** @type {number} */ side, /** @type {number} */ index) => {
    const number = sides[side]?.values?.[index]
    return shown.includes(sides[side]) && real(number) ? number : null
  }
  const given = sides.flatMap((_, side) => Array.from({ length: count }, (_, index) => value(side, index))).filter(real)
  legend(undefined, sides)
  layout.classes += ' chart-plot-pyramid'

  const band = 1 / Math.max(1, count)
  const middle = (/** @type {number} */ index) => (index + 0.5) * band
  // The names take their room from both sides, so one of more than about 15 letters is cut, after a word. They
  // stand whether or not there is a value yet, so the halves are as far apart before the data comes as after.
  for (let index = 0; index < count; index++) {
    if (!labels[index]) continue
    const text = cut(labels[index], 8.5)
    layout.ticks.push({ text, classes: 'chart-tick chart-tick-between', x: '50%', y: percent(middle(index)), at: null })
    layout.middle = Math.max(layout.middle, Math.ceil(span(text) / 0.64))
  }

  // One scale, from zero, to both sides: a scale of its own to each would make unequal bars look alike. With each
  // value written and no figures under the plot, a hairline would only run through what is written: the bars stand
  // on their two baselines, and the longest reaches the end of its half.
  const bare = !!config.values && config.axis === false
  const most = Math.max(0, ...given)
  const axis = scale(0, most, config.ticks ?? 3, 0, config.max ?? (bare && most > 0 ? most : undefined), given.every((number) => Number.isInteger(number)))
  if (bare || !given.length) axis.ticks = [0]
  /** How far from the middle a value reaches, and where that is on its side, as shares of the plot. */
  const reach = (/** @type {number} */ number) => clamp(axis.at(number), 0, 1) / 2
  const at = (/** @type {number} */ side, /** @type {number} */ number) => 0.5 + (side ? reach(number) : -reach(number))
  // The figures are read from the start of the plot, so those before the names run down to zero.
  valueAxis({ ...axis, ticks: [...axis.ticks].reverse(), at: (number) => at(0, number) }, { across: true, side: 'before' })
  valueAxis({ ...axis, at: (number) => at(1, number) }, { across: true, side: 'after' })

  /** A bar's place, from one distance from the middle to another. */
  const stretch = (/** @type {number} */ side, /** @type {number} */ near, /** @type {number} */ far, /** @type {number} */ center) =>
    ({ x: percent(side ? 0.5 + near : 0.5 - far), y: percent(center - thick / 2), width: percent(far - near), height: percent(thick) })

  // Many rows are read as one outline, so they stand nearer each other than a few bars do.
  const thick = Math.min(band * (count > 10 ? 0.78 : 0.62), 0.16)
  const called = config.words?.change ?? 'Difference'

  for (let index = 0; index < count; index++) {
    const center = middle(index)
    const label = labels[index] ?? ''
    /** @type {ChartMark[]} */
    const marks = []
    /** @type {string[]} */
    const said = []
    const held = sides.map((_, side) => value(side, index))
    const both = held.every(real) && held.length > 1
    const shared = both ? Math.min(.../** @type {number[]} */ (held)) : 0
    sides.forEach((series, side) => {
      const number = held[side]
      if (!real(number)) return
      const text = format(number, series)
      const classes = `chart-bar chart-bar-across${side ? '' : ' chart-bar-down'}${series.quiet ? ' chart-series-quiet' : ''}`
      const whole = { kind: /** @type {const} */ ('bar'), category: series.category, name: series.name, value: text }
      // Of the longer of two, what the other reaches too is in its color, and what it has beyond that a step nearer the
      // ink, begun a hair under the first so no seam of the surface shows between them. A difference of about a pixel is
      // no mark, and would only take the bar's turned end.
      const more = both && reach(number) - reach(shared) >= 0.004
      const parted = more && shared > 0
      if (parted) marks.push({ kind: 'bar', classes: `${classes} chart-bar-surplus`, category: series.category, ...stretch(side, Math.max(0, reach(shared) - 0.003), reach(number), center) })
      marks.push({ ...whole, classes: `${classes}${parted ? ' chart-bar-shared' : more ? ' chart-bar-surplus' : ''}`, ...stretch(side, 0, Math.max(reach(parted ? shared : number), 0.003), center) })
      said.push(`${series.name} ${text}`)
      if (config.values) {
        layout.values.push({ text, classes: side ? 'chart-value chart-value-across' : 'chart-value chart-value-before', x: percent(at(side, number)), y: percent(center) })
        // As much room on either side, so the names stay in the middle. The stylesheet gives it, with the figures, only
        // where the halves keep room enough beside it.
        layout.gutter = layout.tail = Math.max(layout.tail, width(text))
      }
    })
    const gap = both && config.change ? apart(sides, index, config.change, format, real, add) : null
    if (gap) {
      said.push(`${called} ${gap.text}`)
      marks.push({ kind: 'line', classes: 'chart-whisker', x1: '0', y1: '0', x2: '0', y2: '0', name: called, value: gap.text })
    }
    layout.points.push({
      index,
      label,
      text: [label, said.join(', ')].filter(Boolean).join(': '),
      current: config.current === index,
      x: 0.5,
      y: center,
      reach: thick / 2,
      hit: { x: '0', y: percent(index * band), width: '100%', height: percent(band) },
      cursor: null,
      marks,
    })
  }
}

/**
 * The table: a row to a step with a column to each side, and with `change` one more of the difference between them.
 * @param {ChartData} data
 */
function rows({ config, series, format, word, matrix, figure, real, add }) {
  const sides = series.slice(0, 2)
  const table = matrix(sides)
  if (!config.change || sides.length < 2) return table
  return {
    columns: [...table.columns, { name: word('change', 'Difference'), numeric: true }],
    rows: table.rows.map((row, index) => [...row, apart(sides, index, config.change, format, real, add) ?? figure(null)]),
  }
}

export const chartPyramid = Object.assign(form, { types: ['pyramid'], rows })
