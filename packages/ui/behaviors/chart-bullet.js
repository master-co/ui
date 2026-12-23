/**
 * Chart form: a bullet. Each series is a row: one measure against what it is held to. Its `value` is a bar that
 * runs over the bands of what the measure reads as, poor to good, and its `target` a rule across the bar, so a row
 * says at a glance whether it reached its target and how good that is. The bands are steps of one muted ink, the
 * darkest first, so the bar and the rule read on every one of them; `grades` names them, and a row's value says
 * the band it stands in. The rows share one scale that starts at zero, as a bar's does: give them one unit, or a
 * share of each target, and draw a measure of another unit as a chart of its own.
 *
 * The rows run across, their names beside the plot and the scale's figures under it; `horizontal: false` stands
 * them up, their names under the plot. `values` writes each row's value after the plot, or over it.
 */

/** @typedef {import('./chart-core.js').ChartKit} ChartKit */
/** @typedef {import('./chart-core.js').ChartData} ChartData */
/** @typedef {import('./chart-core.js').ChartMark} ChartMark */
/** @typedef {import('./chart-core.js').ChartSeries} ChartSeries */

/** Where each of a row's bands ends, in order. @param {ChartSeries} series */
const bandsOf = (series) => (series.bands ?? []).filter((end) => typeof end === 'number' && Number.isFinite(end)).sort((a, b) => a - b)

/**
 * The band a value stands in: the first that ends past it, or the last for a value at its end or beyond it; -1
 * where the row has none. A value on the end of a band has reached the next.
 * @param {number[]} bands @param {number} value
 */
const bandOf = (bands, value) => {
  if (!bands.length) return -1
  const found = bands.findIndex((end) => value < end)
  return found === -1 ? bands.length - 1 : found
}

/** @param {ChartKit} kit */
function form({ config, layout, shown, format, valueAxis, nameAxis, scale, percent, clamp, real, width }) {
  const across = config.horizontal !== false
  const count = shown.length
  const ends = shown.flatMap((series) => [series.value, series.target, ...bandsOf(series)]).filter(real)
  const axis = scale(Math.min(0, ...ends), Math.max(0, ...ends), config.ticks ?? 4, config.min, config.max, ends.every((number) => Number.isInteger(number)))
  const at = (/** @type {number} */ number) => clamp(axis.at(number), 0, 1)
  const base = at(clamp(0, axis.start, axis.end))
  const band = 1 / Math.max(1, count)
  const middle = (/** @type {number} */ index) => (index + 0.5) * band
  // The bands take most of a row's room; the bar is a third of them, and the rule across it twice the bar.
  const thick = band * 0.62
  const bar = thick * 0.34
  valueAxis(axis, { across })
  nameAxis(shown.map((series) => series.name), middle, { across })

  const grades = config.grades ?? []
  const missing = config.words?.missing ?? 'No data'
  const called = { value: config.words?.value ?? 'Value', target: config.words?.target ?? 'Target' }
  /** A span of a row from one share of the scale to another, `size` of the plot across it. */
  const span = (/** @type {number} */ from, /** @type {number} */ to, /** @type {number} */ center, /** @type {number} */ size) => across
    ? { x: percent(Math.min(from, to)), y: percent(center - size / 2), width: percent(Math.abs(to - from)), height: percent(size) }
    : { x: percent(center - size / 2), y: percent(1 - Math.max(from, to)), width: percent(size), height: percent(Math.abs(to - from)) }

  shown.forEach((series, order) => {
    const center = middle(order)
    const value = real(series.value) ? series.value : null
    const target = real(series.target) ? series.target : null
    const bands = bandsOf(series)
    // A quiet row is context, a benchmark beside the measures: its bar and its rule take the muted ink.
    const hush = series.quiet ? ' chart-series-quiet' : ''
    /** @type {ChartMark[]} */
    const marks = []
    // From the scale's start, each band a step lighter than the one before it.
    let from = axis.start
    bands.forEach((end, step) => {
      if (end > from) marks.push({ kind: 'bar', classes: 'chart-zone', tone: bands.length > 1 ? Math.round(30 - (step / (bands.length - 1)) * 20) : 20, ...span(at(from), at(end), center, thick) })
      from = Math.max(from, end)
    })
    const grade = value === null ? undefined : grades[bandOf(bands, value)]
    const text = value === null ? missing : `${format(value, series)}${grade ? ` (${grade})` : ''}`
    // A row with no reading keeps its place in the readout, with nothing drawn: its bar is as long as nothing. A
    // value too small to see leaves a tick, as a zero does.
    const length = value === null ? 0 : Math.max(Math.abs(at(value) - base), 0.006)
    const to = value !== null && (value < 0 || base + length > 1) ? base - length : base + length
    marks.push({ kind: 'bar', classes: `chart-bar${across ? ' chart-bar-across' : ''}${value !== null && value < 0 ? ' chart-bar-down' : ''}${hush}`, category: series.category, name: called.value, value: text, ...span(base, to, center, bar) })
    if (target !== null) {
      const place = at(target)
      marks.push(across
        ? { kind: 'line', classes: `chart-target${hush}`, category: series.category, name: called.target, value: format(target, series), x1: percent(place), y1: percent(center - bar), x2: percent(place), y2: percent(center + bar) }
        : { kind: 'line', classes: `chart-target${hush}`, category: series.category, name: called.target, value: format(target, series), x1: percent(center - bar), y1: percent(1 - place), x2: percent(center + bar), y2: percent(1 - place) })
    }
    if (config.values && value !== null) {
      const written = format(value, series)
      if (across) layout.tail = Math.max(layout.tail, width(written))
      layout.values.push(across ? { text: written, classes: 'chart-value chart-value-across', x: '100%', y: percent(center) } : { text: written, classes: 'chart-value', x: percent(center), y: '0%' })
    }
    // The readout stands past the bar's end or the rule, whichever is further.
    const far = Math.max(value === null ? base : Math.max(base, to), target === null ? base : at(target))
    layout.points.push({
      index: series.index,
      series: series.index,
      label: series.name,
      text: `${series.name}: ${called.value} ${text}${target === null ? '' : `, ${called.target} ${format(target, series)}`}`,
      current: config.current === series.index,
      x: across ? far : center,
      y: across ? center : 1 - far,
      reach: thick / 2,
      hit: across ? { x: '0', y: percent(order * band), width: '100%', height: percent(band) } : { x: percent(order * band), y: '0', width: percent(band), height: '100%' },
      cursor: null,
      marks,
    })
  })
}

/**
 * The table: a row to a series, with its value and its target, and the band its value stands in where `grades`
 * names them.
 * @param {ChartData} data
 */
function rows({ config, series, format, word, name, figure, real }) {
  const grades = config.grades ?? []
  const columns = [{ name: word('name', 'Name'), numeric: false }, { name: word('value', 'Value'), numeric: true }, { name: word('target', 'Target'), numeric: true }]
  if (grades.length) columns.push({ name: word('grade', 'Grade'), numeric: false })
  return {
    columns,
    rows: series.map((each) => {
      const own = (/** @type {number} */ value) => format(value, each)
      const cells = [name(each.name), figure(each.value, own), figure(each.target, own)]
      if (grades.length) cells.push(name(real(each.value) ? grades[bandOf(bandsOf(each), each.value)] : undefined))
      return cells
    }),
  }
}

export const chartBullet = Object.assign(form, { types: ['bullet'], palette: /** @type {const} */ ('never'), rows })
