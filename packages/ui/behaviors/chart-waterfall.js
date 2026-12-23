/**
 * Chart form: a waterfall. The first value is where the count begins and each one after it is a step up or down
 * from where the last left off, so the bars walk from the opening figure to the closing one. A step up and a step
 * down are told apart by a status ink and by the sign written with their value; `total` names a closing bar that
 * stands on the baseline at the sum.
 *
 * `subtotals` names the labels, by their index, where a whole bar stands on the baseline at the count so far, a
 * result part of the way along such as gross profit before the costs under it. Its own value is not read, so it
 * never says other than its steps do. Where up is not good, as with costs, `good: 'down'` turns the inks: a step
 * up carries chart-bar-reversed beside chart-bar-rise and takes the danger ink. With `horizontal`, the labels run
 * down and the steps across, for long names or many steps.
 */

/** @typedef {import('./chart-core.js').ChartKit} ChartKit */
/** @typedef {import('./chart-core.js').ChartData} ChartData */
/** @typedef {import('./chart-core.js').ChartMark} ChartMark */
/** @typedef {import('./chart-core.js').ChartConfig} ChartConfig */

/** The labels, by index, where a subtotal stands. The first is the opening bar already. @param {ChartConfig} config */
const subtotalsOf = (config) => new Set((config.subtotals ?? []).filter((index) => Number.isInteger(index) && index > 0))

/** @param {ChartKit} kit */
function form({ config, layout, shown, format, valueAxis, nameAxis, scale, round, percent, clamp, real, width, add }) {
  const series = shown[0]
  const across = !!config.horizontal
  const subtotals = subtotalsOf(config)
  // A step with no value is missing, not a step of nothing: it draws no bar and the count stands where it was.
  const steps = (series?.values ?? []).map((number) => (real(number) ? number : null))
  const labels = [...(config.labels ?? []).slice(0, steps.length), ...(config.total && steps.length ? [config.total] : [])]
  // Each bar's two ends: the opening, a subtotal and the closing bar stand on the baseline, a step between them floats.
  /** @type {{ from: number, to: number, whole: boolean, step: number, missing: boolean }[]} */
  const bars = []
  let level = 0
  steps.forEach((step, index) => {
    if (subtotals.has(index)) return void bars.push({ from: 0, to: level, whole: true, step: level, missing: false })
    const next = add(level, step ?? 0)
    bars.push({ from: index ? level : 0, to: next, whole: index === 0, step: step ?? 0, missing: step === null })
    level = next
  })
  if (config.total && steps.length) bars.push({ from: 0, to: level, whole: true, step: level, missing: false })
  const count = bars.length
  const drawn = bars.filter((bar) => !bar.missing)
  const axis = scale(Math.min(0, ...drawn.map((bar) => Math.min(bar.from, bar.to))), Math.max(0, ...drawn.map((bar) => Math.max(bar.from, bar.to)), drawn.length ? 0 : 1), config.ticks ?? 4, config.min, config.max)
  const at = (/** @type {number} */ number) => clamp(axis.at(number), 0, 1)
  const band = 1 / Math.max(1, count)
  const middle = (/** @type {number} */ index) => (index + 0.5) * band
  const thick = Math.min(band * 0.62, 0.16)
  valueAxis(axis, { across })
  nameAxis(Array.from({ length: count }, (_, index) => labels[index] ?? ''), middle, { across })

  // A hairline carries each bar's end to the next bar, so the eye follows the count from one to the other, across
  // a missing step at the level the count stood at.
  let links = ''
  bars.forEach((bar, index) => {
    const next = bars.findIndex((other, after) => after > index && !other.missing)
    if (bar.missing || next === -1) return
    links += across
      ? `M${round(at(bar.to) * 100)} ${round((middle(index) + thick / 2) * 100)}V${round((middle(next) - thick / 2) * 100)}`
      : `M${round((middle(index) + thick / 2) * 100)} ${round((1 - at(bar.to)) * 100)}H${round((middle(next) - thick / 2) * 100)}`
  })
  if (links) layout.paths.push({ kind: 'link', classes: 'chart-link', d: links })

  bars.forEach((bar, index) => {
    const low = at(Math.min(bar.from, bar.to))
    const high = at(Math.max(bar.from, bar.to))
    const signed = `${bar.step > 0 && !bar.whole ? '+' : ''}${format(bar.step, series)}`
    // A step of nothing went neither up nor down: it is a tick of ink, not of a status.
    const tone = bar.whole || !bar.step ? '' : bar.step < 0 ? ' chart-bar-fall' : ' chart-bar-rise'
    const classes = `chart-bar${across ? ' chart-bar-across' : ''}${bar.to < bar.from ? ' chart-bar-down' : ''}${tone}${tone && config.good === 'down' ? ' chart-bar-reversed' : ''}`
    const label = labels[index] ?? ''
    const said = bar.missing ? '' : bar.whole ? signed : `${signed} (${format(bar.to, series)})`
    if (config.values && !bar.missing) {
      if (across) layout.tail = Math.max(layout.tail, width(signed))
      layout.values.push(across ? { text: signed, classes: 'chart-value chart-value-across', x: percent(high), y: percent(middle(index)) } : { text: signed, classes: 'chart-value', x: percent(middle(index)), y: percent(1 - high) })
    }
    // A bar of nothing at the foot of the plot is a tick on it, not one under it.
    const length = Math.max(high - low, 0.006)
    const start = clamp(low, 0, 1 - length)
    layout.points.push({
      index,
      label,
      text: [label, said].filter(Boolean).join(': '),
      current: config.current === index,
      x: across ? high : middle(index),
      y: across ? middle(index) : 1 - high,
      reach: thick / 2,
      hit: across ? { x: '0', y: percent(index * band), width: '100%', height: percent(band) } : { x: percent(index * band), y: '0', width: percent(band), height: '100%' },
      cursor: null,
      marks: bar.missing ? [] : [{
        kind: 'bar',
        classes,
        category: bar.whole ? series?.category : undefined,
        name: series?.name ?? '',
        value: said,
        ...(across
          ? { x: percent(start), y: percent(middle(index) - thick / 2), width: percent(length), height: percent(thick) }
          : { x: percent(middle(index) - thick / 2), y: percent(1 - start - length), width: percent(thick), height: percent(length) }),
      }],
    })
  })
}

/**
 * The table: a row to a step, with its change and the count it leaves, the running total; a step with no value
 * leaves the count where it stood. A subtotal is the count so far alone, and so is the closing bar, the last row,
 * where the chart has one.
 * @param {ChartData} data
 */
function rows({ config, series, format, word, name, figure, real, add }) {
  const each = series[0]
  const own = (/** @type {number} */ value) => format(value, each)
  const subtotals = subtotalsOf(config)
  const steps = each?.values ?? []
  let level = 0
  const lines = steps.map((step, index) => {
    if (subtotals.has(index)) return [name(config.labels?.[index] ?? ''), figure(null), figure(level, own)]
    if (real(step)) level = add(level, step)
    return [name(config.labels?.[index] ?? ''), figure(step, own), figure(level, own)]
  })
  if (config.total && steps.length) lines.push([name(config.total), figure(null), figure(level, own)])
  return { columns: [{ name: word('label', 'Label'), numeric: false }, { name: word('change', 'Change'), numeric: true }, { name: word('level', 'Running total'), numeric: true }], rows: lines }
}

export const chartWaterfall = Object.assign(form, { types: ['waterfall'], palette: /** @type {const} */ ('never'), rows })
