/**
 * Chart form: a funnel. Each series is a stage of one flow, in order: as wide as its value against the widest
 * stage's, which is the first in a flow that only thins, and narrowing to the width of the stage after it, so
 * where the flow thins is where the shape steps in. Its name stands beside it, and its value and what is left of
 * the first stage after it.
 *
 * `share` says what each value is written with: `'first'`, the share of the first stage, what is left of the flow;
 * `'previous'`, the share of the stage before it, each step's conversion, the first stage with its value alone; or
 * `false`, the value alone. `max` is the value the plot's width stands for, where it is more than the widest
 * stage, so funnels side by side that are given one `max` are drawn to one scale and the smaller flow is narrower.
 */

/** @typedef {import('./chart-core.js').ChartKit} ChartKit */
/** @typedef {import('./chart-core.js').ChartData} ChartData */

/** @param {ChartKit} kit */
function form({ config, layout, shown, format, nameAxis, round, percent, real, width, numbers }) {
  const stages = shown.filter((series) => real(series.value) && series.value >= 0)
  const count = stages.length
  // The widest stage fills the plot; what is left is counted against the first stage, where the flow begins.
  const widest = Math.max(...stages.map((series) => /** @type {number} */ (series.value)), real(config.max) ? config.max : 0, 0) || 1
  const first = /** @type {number} */ (stages[0]?.value) || widest
  const share = numbers(config.locale, { style: 'percent', maximumFractionDigits: 0 })
  const mode = config.share === false || config.share === 'previous' ? config.share : 'first'
  const tall = 1 / Math.max(1, count)
  // A sliver of the plot parts each stage from the next.
  const gap = count > 1 ? 0.014 : 0
  nameAxis(stages.map((series) => series.name), (index) => (index + 0.5) * tall, { across: true })

  stages.forEach((series, index) => {
    const value = /** @type {number} */ (series.value)
    const top = value / widest
    const next = stages[index + 1]
    const foot = next ? /** @type {number} */ (next.value) / widest : top
    const from = index * tall + gap / 2
    const to = (index + 1) * tall - gap / 2
    const x = (/** @type {number} */ part, /** @type {1 | -1} */ side) => round(50 + side * part * 50)
    const d = `M${x(top, -1)} ${round(from * 100)}H${x(top, 1)}L${x(foot, 1)} ${round(to * 100)}H${x(foot, -1)}Z`
    const before = /** @type {number | undefined} */ (stages[index - 1]?.value)
    const part = mode === 'previous' ? (index && before ? value / before : null) : mode === 'first' ? value / first : null
    const text = `${format(value, series)}${part === null ? '' : ` (${share.format(part)})`}`
    layout.values.push({ text, classes: 'chart-value chart-value-across', x: '100%', y: percent((index + 0.5) * tall) })
    layout.tail = Math.max(layout.tail, width(text))
    layout.points.push({
      index: series.index,
      series: series.index,
      label: '',
      text: `${series.name}: ${text}`,
      current: config.current === series.index,
      x: 0.5,
      y: (index + 0.5) * tall,
      reach: 0,
      hit: null,
      cursor: null,
      // Each stage is a step lighter than the one before, so the flow reads from full ink to a tint.
      marks: [{ kind: 'path', classes: 'chart-stage', category: series.category, name: series.name, value: text, tone: Math.round(100 - (count > 1 ? (index / (count - 1)) * 62 : 0)), d }],
    })
  })
  layout.radial = true
}

/**
 * The table: a row to a stage, with its value and the share the stage says, of the first stage or, as
 * `Conversion`, of the stage before it; with `share: false`, its value alone.
 * @param {ChartData} data
 */
function rows({ config, series, format, word, name, figure, share, real }) {
  const stages = series.filter((each) => real(each.value) && each.value >= 0)
  const first = /** @type {number} */ (stages[0]?.value) || Math.max(...stages.map((each) => /** @type {number} */ (each.value)), 0) || 1
  const mode = config.share === false || config.share === 'previous' ? config.share : 'first'
  const columns = [{ name: word('name', 'Name'), numeric: false }, { name: word('value', 'Value'), numeric: true }]
  if (mode) columns.push({ name: mode === 'previous' ? word('conversion', 'Conversion') : word('share', 'Share'), numeric: true })
  return {
    columns,
    rows: series.map((each) => {
      const cells = [name(each.name), figure(each.value, (value) => format(value, each))]
      if (!mode) return cells
      const value = real(each.value) && each.value >= 0 ? each.value : null
      const at = stages.indexOf(each)
      const before = /** @type {number | undefined} */ (stages[at - 1]?.value)
      cells.push(share(value === null ? NaN : mode === 'previous' ? (at > 0 && before ? value / before : NaN) : value / first))
      return cells
    }),
  }
}

export const chartFunnel = Object.assign(form, { types: ['funnel'], palette: /** @type {const} */ ('never'), rows })
