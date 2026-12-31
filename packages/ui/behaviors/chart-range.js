/**
 * Chart form: ranges and dumbbells.
 *
 * A `range` chart draws each of a series' `ranges` as a bar from where it begins to where it ends: the lowest and
 * the highest temperature of a day, the first and the last quartile of a pay band. A `dumbbell` chart reads the
 * `values` of two or more series at each label and joins them with a stem, so the gap between them is the mark.
 * Neither starts at zero: the scale fits the spans. With `horizontal`, the labels run down and the scale across.
 *
 * With `change`, a dumbbell writes the signed change from its first series to its last beyond the end further
 * along the scale, past the right dot or over the top one, and its readout says it last, as `words.change` names
 * it. The table has a column of it. A function given as `change` writes it in place of `format`.
 */

/** @typedef {import('./chart-core.js').ChartKit} ChartKit */
/** @typedef {import('./chart-core.js').ChartData} ChartData */
/** @typedef {import('./chart-core.js').ChartMark} ChartMark */
/** @typedef {import('./chart-core.js').ChartEntry} ChartEntry */
/** @typedef {import('./chart-core.js').ChartConfig} ChartConfig */

/** @param {ChartKit} kit */
function form({ type, config, layout, shown, format, legend, valueAxis, nameAxis, scale, percent, clamp, real, width, shape, add }) {
  const labels = config.labels ?? []
  const dumbbell = type === 'dumbbell'
  const across = !!config.horizontal
  const count = Math.max(labels.length, ...shown.map((series) => (dumbbell ? series.values?.length : series.ranges?.length) ?? 0), 0)
  /** A series' span at a label: its range, or its one value as both ends. @returns {[number, number] | null} */
  const span = (/** @type {typeof shown[number]} */ series, /** @type {number} */ index) => {
    if (dumbbell) {
      const number = series.values?.[index]
      return real(number) ? [number, number] : null
    }
    const range = series.ranges?.[index]
    return range && real(range[0]) && real(range[1]) ? [Math.min(range[0], range[1]), Math.max(range[0], range[1])] : null
  }
  const ends = shown.flatMap((series) => Array.from({ length: count }, (_, index) => span(series, index) ?? [])).flat()
  const axis = scale(ends.length ? Math.min(...ends) : 0, ends.length ? Math.max(...ends) : 1, config.ticks ?? 4, config.min, config.max)
  const at = (/** @type {number} */ number) => clamp(axis.at(number), 0, 1)
  const band = 1 / Math.max(1, count)
  const middle = (/** @type {number} */ index) => (index + 0.5) * band
  const group = Math.min(band * 0.56, 0.14)
  const slots = dumbbell ? 1 : Math.max(1, shown.length)
  const space = slots > 1 ? group * 0.08 : 0
  const thick = (group - space * (slots - 1)) / slots
  const called = config.words?.change ?? 'Change'
  valueAxis(axis, { across })
  nameAxis(Array.from({ length: count }, (_, index) => labels[index] ?? ''), middle, { across })
  // A scale that does not start at zero has no baseline: its first hairline is a hairline like the others.
  for (const line of layout.grid) line.base = axis.start <= 0 && line.base

  for (let index = 0; index < count; index++) {
    const center = middle(index)
    /** @type {ChartMark[]} */
    const marks = []
    /** @type {string[]} */
    const said = []
    let lowest = 1
    let highest = 0
    shown.forEach((series, slot) => {
      const ends = span(series, index)
      if (!ends) return
      const from = at(ends[0])
      const to = at(ends[1])
      lowest = Math.min(lowest, from)
      highest = Math.max(highest, to)
      const text = dumbbell ? format(ends[0], series) : `${format(ends[0], series)}–${format(ends[1], series)}`
      said.push(shown.length > 1 ? `${series.name} ${text}` : text)
      if (dumbbell) return marks.push({ kind: 'dot', classes: `chart-dot${shape(series).dot}`, square: shape(series).square, category: series.category, name: series.name, value: text, cx: percent(across ? from : center), cy: percent(across ? center : 1 - from), r: 4 })
      const start = center - group / 2 + slot * (thick + space)
      const length = Math.max(to - from, 0.006)
      marks.push(across
        ? { kind: 'bar', classes: 'chart-bar chart-bar-floating', category: series.category, name: series.name, value: text, x: percent(clamp(from, 0, 1 - length)), y: percent(start), width: percent(length), height: percent(thick) }
        : { kind: 'bar', classes: 'chart-bar chart-bar-floating', category: series.category, name: series.name, value: text, x: percent(start), y: percent(1 - clamp(from, 0, 1 - length) - length), width: percent(thick), height: percent(length) })
    })
    // The stem under a dumbbell's dots: the gap between its ends, in the ink of a line.
    if (dumbbell && marks.length > 1) {
      marks.unshift(across
        ? { kind: 'line', classes: 'chart-stem', x1: percent(lowest), y1: percent(center), x2: percent(highest), y2: percent(center) }
        : { kind: 'line', classes: 'chart-stem', x1: percent(center), y1: percent(1 - lowest), x2: percent(center), y2: percent(1 - highest) })
    }
    // The change from the first end to the last, where both are read: beyond the end further along, as a value
    // stands at a bar's end, and last in the readout, which a mark of no length orders there.
    const delta = dumbbell && config.change ? change(shown, index, format, real, add, config.change) : null
    if (delta !== null) {
      said.push(`${called} ${delta}`)
      marks.push({ kind: 'line', classes: 'chart-whisker', x1: '0', y1: '0', x2: '0', y2: '0', name: called, value: delta })
      if (across) layout.tail = Math.max(layout.tail, width(delta) + 1)
      layout.values.push(across ? { text: delta, classes: 'chart-value chart-value-across', x: percent(highest), y: percent(center) } : { text: delta, classes: 'chart-value', x: percent(center), y: percent(1 - highest) })
    }
    const label = labels[index] ?? ''
    layout.points.push({
      index,
      label,
      text: [label, said.join(', ')].filter(Boolean).join(': '),
      current: config.current === index,
      x: across ? highest : center,
      y: across ? center : 1 - highest,
      reach: group / 2,
      hit: across ? { x: '0', y: percent(index * band), width: '100%', height: percent(band) } : { x: percent(index * band), y: '0', width: percent(band), height: '100%' },
      cursor: null,
      marks,
    })
  }
  legend((series) => (dumbbell ? { mark: `chart-key-mark chart-key-dot${shape(series).key}` } : {}))
}

/**
 * A dumbbell's change at a label, from its first series' value to its last's, signed and written as the first
 * series writes its values; null where either end is missing or there is one series.
 * @param {ChartEntry[]} series @param {number} index @param {ChartKit['format']} format @param {ChartKit['real']} real @param {ChartKit['add']} add
 * @param {ChartConfig['change']} [write] The chart's `change`: a function writes the change itself.
 */
const change = (series, index, format, real, add, write = /** @type {ChartConfig['change']} */ (true)) => {
  const first = series[0]
  const last = series[series.length - 1]
  const from = first?.values?.[index]
  const to = last?.values?.[index]
  if (series.length < 2 || !real(from) || !real(to)) return null
  const delta = add(to, -from)
  return `${delta > 0 ? '+' : ''}${typeof write === 'function' ? write(delta) : format(delta, first)}`
}

/**
 * The table: a row to a label, with where each series' span begins and where it ends. A dumbbell's two series are
 * its two ends already: a column to each, and with `change` one more of the change between them.
 * @param {ChartData} data
 */
function rows({ type, config, series, format, word, name, figure, matrix, real, add }) {
  if (type === 'dumbbell') {
    const table = matrix()
    if (!config.change || series.length < 2) return table
    const first = series[0]
    const last = series[series.length - 1]
    return {
      columns: [...table.columns, { name: word('change', 'Change'), numeric: true }],
      rows: table.rows.map((row, index) => {
        const from = first.values?.[index]
        const to = last.values?.[index]
        return [...row, real(from) && real(to) ? { value: add(to, -from), text: /** @type {string} */ (change(series, index, format, real, add, config.change)) } : figure(null)]
      }),
    }
  }
  const labels = config.labels ?? []
  const count = Math.max(labels.length, ...series.map((each) => each.ranges?.length ?? 0), 0)
  const [from, to] = [word('from', 'From'), word('to', 'To')]
  // One series needs no name over its two columns; several say whose each is.
  const heading = (/** @type {string} */ whose, /** @type {string} */ end) => (series.length > 1 ? `${whose} ${end.toLowerCase()}` : end)
  return {
    columns: [{ name: word('label', 'Label'), numeric: false }, ...series.flatMap((each) => [{ name: heading(each.name, from), numeric: true }, { name: heading(each.name, to), numeric: true }])],
    rows: Array.from({ length: count }, (_, index) => [name(labels[index] ?? ''), ...series.flatMap((each) => {
      const range = each.ranges?.[index]
      const own = (/** @type {number} */ value) => format(value, each)
      // A span with one end is none, here as on the plot: its other end would read as zero.
      return range && real(range[0]) && real(range[1]) ? [figure(Math.min(range[0], range[1]), own), figure(Math.max(range[0], range[1]), own)] : [figure(null), figure(null)]
    })]),
  }
}

export const chartRange = Object.assign(form, { types: ['range', 'dumbbell'], rows })
