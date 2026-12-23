/**
 * Chart form: rings. Each series is a ring inside the one before, filled from the top to its share of `max` on a
 * track of its own tint, with round ends. A value above `max` fills the ring, a dot marks how far round it has gone
 * again, and its value is said against the whole: `130 / 100`, and `(130%)` in its sentence.
 */

/** @typedef {import('./chart-core.js').ChartKit} ChartKit */
/** @typedef {import('./chart-core.js').ChartData} ChartData */
/** @typedef {import('./chart-core.js').ChartMark} ChartMark */

const tau = Math.PI * 2

/** @param {ChartKit} kit */
function form({ config, layout, shown, format, legend, pen, circle, round, clamp, real, add, numbers }) {
  layout.classes = 'chart-plot chart-plot-radial'
  layout.radial = true
  layout.stretch = false
  layout.viewBox = '-50 -50 100 100'
  layout.center ??= { value: '' }
  const items = shown.filter((series) => real(series.value))
  const count = Math.max(1, items.length)
  // Many rings share the same room: the space between them narrows with them, or it would leave them none.
  const space = Math.min(2.4, 19.2 / count)
  const thick = Math.min(8, (38 - (count - 1) * space) / count)
  if (typeof config.center?.value === 'function') layout.center.value = config.center.value(items.reduce((sum, series) => add(sum, /** @type {number} */ (series.value)), 0))
  const percentage = numbers(config.locale, { style: 'percent', maximumFractionDigits: 0 })
  items.forEach((series, index) => {
    const full = series.max ?? config.max ?? 100
    const part = /** @type {number} */ (series.value) / (full || 1)
    const share = clamp(part, 0, 1)
    // A value above what the ring is full at fills it and goes round again: the picture alone would say "full".
    const over = part > 1
    const r = round(50 - thick / 2 - index * (thick + space), 3)
    // A round end reaches half the ring's width past the path's end: the path is drawn that much shorter at both.
    const cap = thick / 2 / r
    const from = -Math.PI / 2 + cap
    const to = Math.max(from, -Math.PI / 2 + share * tau - cap)
    const path = pen()
    if (to - from > 1e-6) path.arc(0, 0, r, from, to)
    else path.to(r * Math.cos(from), r * Math.sin(from))
    // Over the whole, the value is said against it wherever it is read, since a full ring looks the same at any excess.
    const text = over ? `${format(/** @type {number} */ (series.value), series)} / ${format(full, series)}` : format(/** @type {number} */ (series.value), series)
    /** @type {ChartMark[]} */
    const marks = [{ kind: 'track', classes: 'chart-track', category: series.category, d: circle(r), stroke: round(thick, 3) }]
    if (share > 0) marks.push({ kind: 'arc', classes: 'chart-arc', category: series.category, name: series.name, value: text, d: share >= 1 ? circle(r) : to - from > 1e-6 ? path.d : `${path.d}h0`, stroke: round(thick, 3) })
    else marks[0] = { ...marks[0], name: series.name, value: text }
    // A dot of the ring's color, ringed with the surface, stands where the second time round has reached; twice the whole and more is a second full circle, and the dot is back at the top.
    if (over) {
      const lap = -Math.PI / 2 + Math.min(part - 1, 1) * tau
      marks.push({ kind: 'dot', classes: 'chart-dot', category: series.category, cx: round(r * Math.cos(lap), 3) + 0, cy: round(r * Math.sin(lap), 3) + 0, r: 1.7 })
    }
    layout.points.push({ index: series.index, series: series.index, label: '', text: over ? `${series.name}: ${text} (${percentage.format(part)})` : `${series.name}: ${text} / ${format(full, series)}`, current: config.current === series.index, x: 0.5, y: (50 - r) / 100, reach: 0, hit: null, cursor: null, marks })
  })
  legend((series) => {
    if (!real(series.value)) return {}
    const full = series.max ?? config.max ?? 100
    return { value: series.value > full && full > 0 ? `${format(series.value, series)} / ${format(full, series)}` : format(series.value, series) }
  })
}

/**
 * The table: a row to a ring, with its value and what it is full at.
 * @param {ChartData} data
 */
function rows({ config, series, format, word, name, figure }) {
  return {
    columns: [{ name: word('name', 'Name'), numeric: false }, { name: word('value', 'Value'), numeric: true }, { name: word('max', 'Max'), numeric: true }],
    rows: series.map((each) => [name(each.name), figure(each.value, (value) => format(value, each)), figure(each.max ?? config.max ?? 100, (value) => format(value, each))]),
  }
}

export const chartRings = Object.assign(form, { types: ['rings'], palette: /** @type {const} */ ('always'), rows })
