/**
 * Chart form: a histogram. The readings of the first series are sorted into bins between round numbers, and
 * each bin is a bar as tall as the count of readings in it, so the shape of the readings is read: where most
 * lie, how far they spread, whether they lean. Bins touch, since the scale under them runs on without a break.
 *
 * No reading is left out and none is drawn short. Every bin is one whole step wide: `xMin` and `xMax` hold the
 * scale to the steps that contain them, so an end between two steps runs on to the next one. The scale grows past
 * either to hold a reading beyond it, and past `max` to hold a count above it, since a bin cut at the plot's top
 * would read as a count the readings never had.
 */

/** @typedef {import('./chart-core.js').ChartKit} ChartKit */
/** @typedef {import('./chart-core.js').ChartData} ChartData */

/**
 * A series' readings sorted into bins: the scale across them, the edges of the bins and the count in each.
 * @param {{ values?: (number | null)[] } | undefined} series @param {import('./chart-core.js').ChartConfig} config
 * @param {ChartKit['scale']} scale @param {ChartKit['clamp']} clamp @param {ChartKit['real']} real
 */
function bins(series, config, scale, clamp, real) {
  const readings = (series?.values ?? []).filter(real)
  // About as many bins as Sturges' rule gives for the count of readings, between five and twenty.
  const wanted = config.bins ?? clamp(Math.ceil(Math.log2(Math.max(1, readings.length))) + 1, 5, 20)
  // The given ends widen the scale and never cut it, and it runs from a round step to a round step.
  // A reference along the readings, a median or a limit, is held by the scale as a reading is.
  const places = (config.references ?? []).map((reference) => reference?.at).filter(real)
  const least = Math.min(...readings, ...places, real(config.xMin) ? config.xMin : Infinity)
  const most = Math.max(...readings, ...places, real(config.xMax) ? config.xMax : -Infinity)
  // Readings that are all zero, as no readings are, stand on a scale from zero to one: a bin has two ends.
  const across = scale(Number.isFinite(least) ? least : 0, Number.isFinite(most) && (least || most) ? most : 1, wanted)
  const edges = across.ticks
  const counts = Array.from({ length: Math.max(1, edges.length - 1) }, () => 0)
  // A reading on an edge belongs to the bin that begins there; the last bin holds its upper edge too.
  for (const reading of readings) {
    let bin = edges.findIndex((edge, index) => index + 1 < edges.length && reading >= edge && reading < edges[index + 1])
    if (bin === -1 && reading === edges[edges.length - 1]) bin = counts.length - 1
    if (bin !== -1) counts[bin]++
  }
  return { across, edges, counts }
}

/** @param {ChartKit} kit */
function form({ config, layout, shown, format, tickFormat, valueAxis, references, noted, scale, percent, clamp, real }) {
  const series = shown[0]
  const { across, edges, counts } = bins(series, config, scale, clamp, real)
  // A count is a whole number: the scale is never marked in steps finer than one reading, as 0.5 or 1.5.
  const tallest = Math.max(1, ...counts, ...(config.references ?? []).flatMap((reference) => [reference?.value, reference?.from, reference?.to]).filter(real))
  const axis = scale(0, tallest, Math.min(config.ticks ?? 4, tallest), 0, real(config.max) && config.max >= tallest ? config.max : undefined)
  const at = (/** @type {number} */ number) => clamp(axis.at(number), 0, 1)
  const write = tickFormat(edges, config.xFormat)
  valueAxis(axis)
  valueAxis(across, { across: true, format: write, lines: false })

  counts.forEach((count, index) => {
    const from = clamp(across.at(edges[index]), 0, 1)
    const to = clamp(across.at(edges[index + 1] ?? edges[index]), 0, 1)
    const range = `${write(edges[index])}–${write(edges[index + 1] ?? edges[index])}`
    // A bin that holds a reference along the readings says it with its edges: `4–5 (Median 4.2)`.
    const note = noted((at) => typeof at === 'number' && at >= edges[index] && (at < (edges[index + 1] ?? edges[index]) || (index === counts.length - 1 && at === edges[index + 1])))
    const label = note ? `${range} (${note})` : range
    const text = format(count)
    layout.points.push({
      index,
      label,
      text: `${label}: ${text}`,
      current: config.current === index,
      x: (from + to) / 2,
      y: 1 - at(count),
      reach: (to - from) / 2,
      hit: { x: percent(from), y: '0', width: percent(to - from), height: '100%' },
      cursor: null,
      marks: [{ kind: 'bar', classes: 'chart-bar chart-bar-bin', category: series?.category, name: series?.name ?? '', value: text, x: percent(from), y: percent(1 - at(count)), width: percent(to - from), height: percent(at(count)) }],
    })
  })
  references({ value: (number) => axis.at(number), at: (place) => (typeof place === 'number' ? across.at(place) : null) })
}

/**
 * The table: a row to a bin, with the reading it begins at, the one it ends before, and how many readings it
 * holds. The last bin holds its upper edge too. The readings themselves are the page's own data.
 * @param {ChartData} data
 */
function rows({ config, series, word, figure, tickFormat, scale, clamp, real }) {
  const { edges, counts } = bins(series[0], config, scale, clamp, real)
  const write = tickFormat(edges, config.xFormat)
  return {
    columns: [{ name: word('from', 'From'), numeric: true }, { name: word('to', 'To'), numeric: true }, { name: word('count', 'Count'), numeric: true }],
    rows: series[0]?.values?.some(real) ? counts.map((count, index) => [figure(edges[index], write), figure(edges[index + 1] ?? edges[index], write), figure(count)]) : [],
  }
}

export const chartHistogram = Object.assign(form, { types: ['histogram'], palette: /** @type {const} */ ('never'), rows })
