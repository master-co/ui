/**
 * Chart form: a Pareto chart. The counts of one series, by cause, stand as bars from the largest to the smallest,
 * and a line over them climbs through the running share of the whole, so the few causes that make most of it are
 * read where the line crosses a share: four causes of eleven, eighty percent of the tickets.
 *
 * It has one scale, the share of the whole: a bar is as tall as its part of the total, and the line reaches the
 * share of all the bars up to its own. The two are the same measure written two ways, so the plot needs no second
 * scale, and nothing is read against the wrong side. A bar's count is in its readout, its sentence and the table.
 * A reference's `value` is a share in percent: `{ value: 80, label: '80%' }`.
 *
 * A cause is a label, and its count the series' value there; a value that is no count, missing or under zero, is
 * left out. The bars are counted as the labels are given, so a point's index is its label's place whatever its
 * place in the order. Causes are not periods, and the chart reads one series: `partial` and `quiet` are not read.
 */

/** @typedef {import('./chart-core.js').ChartKit} ChartKit */
/** @typedef {import('./chart-core.js').ChartData} ChartData */
/** @typedef {import('./chart-core.js').ChartSeries} ChartSeries */

/**
 * The causes, from the largest count to the smallest, each with its label's index and its count. Two of one count
 * keep the order they were given in.
 * @param {ChartSeries | undefined} series @param {number} labels How many labels there are.
 */
const causes = (series, labels) => Array.from({ length: Math.max(labels, series?.values?.length ?? 0) }, (_, index) => ({ index, count: series?.values?.[index] }))
  .filter((cause) => typeof cause.count === 'number' && Number.isFinite(cause.count) && cause.count >= 0)
  .map((cause) => ({ index: cause.index, count: /** @type {number} */ (cause.count) }))
  .sort((a, b) => b.count - a.count || a.index - b.index)

/** @param {ChartKit} kit */
function form({ config, layout, shown, format, valueAxis, nameAxis, references, against, noted, scale, numbers, round, percent }) {
  const series = shown[0]
  const labels = config.labels ?? []
  const order = causes(series, labels.length)
  const count = order.length
  const total = order.reduce((sum, cause) => sum + cause.count, 0)
  const share = numbers(config.locale, { style: 'percent', maximumFractionDigits: 0 })
  const exact = numbers(config.locale, { style: 'percent', maximumFractionDigits: 1 })
  const axis = scale(0, 100, 4, 0, 100)
  const band = 1 / Math.max(1, count)
  const middle = (/** @type {number} */ place) => (place + 0.5) * band
  const group = Math.min(band * (count > 24 ? 0.78 : count > 12 ? 0.72 : 0.62), 0.16)
  valueAxis(axis, { format: (step) => share.format(step / 100) })
  nameAxis(order.map((cause) => labels[cause.index] ?? ''), middle)

  const running = config.words?.cumulative ?? 'Cumulative'
  let sum = 0
  /** @type {number[][]} */
  const line = []
  order.forEach((cause, place) => {
    const part = total ? cause.count / total : 0
    sum += cause.count
    // A share too small to see leaves a tick on the baseline, as nothing does.
    const tall = Math.max(part, 0.006)
    const reached = total ? sum / total : 0
    const center = middle(place)
    line.push([center * 100, (1 - reached) * 100])
    const text = `${format(cause.count, series)} (${exact.format(part)})`
    const climbed = exact.format(reached)
    const name = labels[cause.index] ?? ''
    // What the page marks at this cause is said with its name, as a bar chart's label says it.
    const note = noted((at) => at === cause.index || (typeof at === 'string' && at === name))
    const label = note ? (name ? `${name} (${note})` : note) : name
    layout.points.push({
      index: cause.index,
      label,
      text: `${[label, `${text}, ${running} ${climbed}`].filter(Boolean).join(': ')}${against(reached * 100, (number) => number / 100)}`,
      current: config.current === cause.index,
      x: center,
      y: 1 - reached,
      reach: group / 2,
      hit: { x: percent(place * band), y: '0', width: percent(band), height: '100%' },
      cursor: null,
      marks: [
        { kind: 'bar', classes: 'chart-bar', category: series?.category, name: series?.name ?? '', value: text, x: percent(center - group / 2), y: percent(1 - tall), width: percent(group), height: percent(tall) },
        { kind: 'dot', classes: 'chart-dot', name: running, value: climbed, cx: percent(center), cy: percent(1 - reached), r: 4 },
      ],
    })
  })
  if (line.length) layout.paths.push({ kind: 'line', classes: 'chart-line', d: `M${line.map(([x, y]) => `${round(x)} ${round(y)}`).join('L')}${line.length === 1 ? 'h0' : ''}` })

  references({
    value: (number) => number / 100,
    at: (place) => {
      const index = typeof place === 'number' ? place : typeof place === 'string' ? labels.indexOf(place) : -1
      const found = order.findIndex((cause) => cause.index === index)
      return found === -1 ? null : middle(found)
    },
    joined: true,
  })
}

/**
 * The table: a row to a cause, from the largest count to the smallest, with its count, its share of the whole and
 * the running share up to it. A label whose value is left out of the chart follows, with its value alone.
 * @param {ChartData} data
 */
function rows({ config, series, format, word, name, figure, share }) {
  const each = series[0]
  const labels = config.labels ?? []
  const order = causes(each, labels.length)
  const total = order.reduce((sum, cause) => sum + cause.count, 0)
  let sum = 0
  const drawn = order.map((cause) => {
    sum += cause.count
    return [name(labels[cause.index] ?? ''), figure(cause.count, (value) => format(value, each)), share(total ? cause.count / total : 0), share(total ? sum / total : 0)]
  })
  const kept = new Set(order.map((cause) => cause.index))
  const left = Array.from({ length: Math.max(labels.length, each?.values?.length ?? 0) }, (_, index) => index).filter((index) => !kept.has(index)).map((index) => [name(labels[index] ?? ''), figure(each?.values?.[index], (value) => format(value, each)), share(NaN), share(NaN)])
  return {
    columns: [{ name: word('label', 'Label'), numeric: false }, { name: each?.name ?? word('value', 'Value'), numeric: true }, { name: word('share', 'Share'), numeric: true }, { name: word('cumulative', 'Cumulative'), numeric: true }],
    rows: [...drawn, ...left],
  }
}

export const chartPareto = Object.assign(form, { types: ['pareto'], palette: /** @type {const} */ ('never'), rows })
