/**
 * Chart form: a waffle. A square of a hundred cells, each one percent of the whole, filled row by row from the
 * foot with each series' share. A share is read by counting, which a reader does more truly than they judge the
 * angle of a slice; shares are rounded so that they fill the hundred exactly.
 *
 * With `unit`, a cell is that many of what is counted instead of a percent: 1,240 deployments at `unit: 20` are
 * 62 cells. The cells are the whole's count of units, rounded as the shares are, in rows as near a square as they
 * make, filled from the foot, and the legend says each series' value instead of its share. Say what a cell is
 * worth in the chart's title, as a scale's unit is said. With `max` as well the grid has room for that many, as
 * near a square as they make, so two waffles given one `max` and one `unit` have cells of one size and the
 * smaller whole fills fewer rows.
 */

/** @typedef {import('./chart-core.js').ChartKit} ChartKit */
/** @typedef {import('./chart-core.js').ChartData} ChartData */
/** @typedef {import('./chart-core.js').ChartMark} ChartMark */

/** @param {ChartKit} kit */
function form({ config, layout, shown, format, legend, percent, real, numbers }) {
  const items = shown.filter((series) => real(series.value) && series.value > 0)
  const total = items.reduce((sum, series) => sum + /** @type {number} */ (series.value), 0)
  const share = numbers(config.locale, { style: 'percent', maximumFractionDigits: 1 })
  // A cell is a percent of the whole, or `unit` of what is counted: then the whole is as many cells as it has units.
  const unit = real(config.unit) && config.unit > 0 ? config.unit : null
  // A whole smaller than half a unit still fills one cell: with none the chart would say it has no data.
  const whole = unit ? Math.max(total ? 1 : 0, Math.round(total / unit)) : 100
  // In rows of ten, or as near a square as the cells make, or as `max` would make: the last row short.
  const room = unit && real(config.max) ? Math.max(whole, Math.round(config.max / unit)) : whole
  const columns = unit ? Math.max(1, Math.ceil(Math.sqrt(room))) : 10
  const side = 1 / columns
  // Whole cells by the largest remainder: every share rounded down, then the cells left over go to the largest fractions.
  const exact = items.map((series) => (total ? (/** @type {number} */ (series.value) / total) * whole : 0))
  const cells = exact.map(Math.floor)
  const spare = items.length ? whole - cells.reduce((sum, count) => sum + count, 0) : 0
  exact.map((value, index) => ({ index, rest: value - Math.floor(value) })).sort((a, b) => b.rest - a.rest).slice(0, spare).forEach(({ index }) => cells[index]++)

  layout.classes = 'chart-plot chart-plot-radial'
  let cell = 0
  items.forEach((series, index) => {
    const value = /** @type {number} */ (series.value)
    const text = `${format(value, series)} (${share.format(total ? value / total : 0)})`
    /** @type {ChartMark[]} */
    const marks = []
    let sumX = 0
    let sumY = 0
    for (let count = 0; count < cells[index]; count++, cell++) {
      const column = cell % columns
      const row = columns - 1 - Math.floor(cell / columns)
      sumX += column + 0.5
      sumY += row + 0.5
      marks.push({ kind: 'bar', classes: 'chart-unit', category: series.category, ...(count ? {} : { name: series.name, value: text }), x: percent(column * side), y: percent(row * side), width: percent(side), height: percent(side) })
    }
    // A share that rounds to no cell has nothing to point at, and the keys still stop at it: a mark of no length says it.
    if (!marks.length) marks.push({ kind: 'line', classes: 'chart-whisker', category: series.category, name: series.name, value: text, x1: '0', y1: '0', x2: '0', y2: '0' })
    layout.points.push({
      index: series.index,
      series: series.index,
      label: '',
      text: `${series.name}: ${text}`,
      current: config.current === series.index,
      x: cells[index] ? (sumX / cells[index]) * side : 0.5,
      y: cells[index] ? (sumY / cells[index]) * side : 0.5,
      reach: 0,
      hit: null,
      cursor: null,
      marks,
    })
  })
  legend((series, visible) => (visible && real(series.value) ? { value: unit ? format(series.value, series) : share.format(total ? Math.max(0, series.value) / total : 0) } : {}))
}

/**
 * The table: a row to a series, with its value and its share of the whole. With `unit` too: the cells are the
 * drawing's rounding, and the share is what they stand for.
 * @param {ChartData} data
 */
function rows({ series, format, word, name, figure, share, real }) {
  const total = series.reduce((sum, each) => sum + (real(each.value) && each.value > 0 ? each.value : 0), 0)
  return {
    columns: [{ name: word('name', 'Name'), numeric: false }, { name: word('value', 'Value'), numeric: true }, { name: word('share', 'Share'), numeric: true }],
    rows: series.map((each) => [name(each.name), figure(each.value, (value) => format(value, each)), share(real(each.value) && each.value >= 0 && total ? each.value / total : NaN)]),
  }
}

export const chartWaffle = Object.assign(form, { types: ['waffle'], palette: /** @type {const} */ ('always'), rows })
