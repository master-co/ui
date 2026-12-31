/**
 * Chart form: a scatter. Each point of a series is a dot placed by its `x` and its `y`, on two scales that fit
 * the dots between round numbers. A point with a `size` is a bubble: its area, not its radius, is its size, and
 * the pointer lands on the room around a dot, not only on the dot.
 *
 * `scale: 'log'` marks the scale up the plot in powers of ten and `xScale: 'log'` the one across it; a dot at zero
 * or under stands at that scale's start and still says what it is. With `xScale: 'time'` each `x` is a moment, a
 * `Date`, a timestamp or a date string, and the scale across is marked at the boundaries of time.
 */

/** @typedef {import('./chart-core.js').ChartKit} ChartKit */
/** @typedef {import('./chart-core.js').ChartData} ChartData */

/** @param {ChartKit} kit */
function form({ config, layout, all, shown, format, tickFormat, legend, valueAxis, references, time, scale, logScale, moment, round, percent, clamp, real, shape }) {
  // A dot is counted as the data holds it, series after series, so its index holds when the legend hides a series.
  /** @type {Map<number, number>} */
  const places = new Map()
  let next = 0
  for (const series of all) (places.set(series.index, next), (next += series.points?.length ?? 0))
  // Across a scale of time a dot's `x` is a moment, read as its milliseconds.
  const timed = config.xScale === 'time'
  const dots = shown.flatMap((series) => (series.points ?? []).map((point, order) => ({ series, point, x: /** @type {number} */ (timed ? moment(point?.x) : point?.x), index: /** @type {number} */ (places.get(series.index)) + order })).filter(({ point, x }) => real(x) && real(point?.y)))
  /** A dot's place on a scale, as a number. */
  const place = (/** @type {typeof dots[number]} */ dot, /** @type {'x' | 'y'} */ key) => (key === 'x' ? dot.x : dot.point.y)
  // Each scale holds its dots and what the page names on it: a `value` up the plot, a place `at` across it.
  const named = (/** @type {'x' | 'y'} */ key) => (dots.length ? (config.references ?? []).flatMap((reference) => (key === 'x' ? [timed ? moment(reference?.at) : reference?.at] : [reference?.value, reference?.from, reference?.to])).filter(real) : [])
  const extent = (/** @type {'x' | 'y'} */ key) => (dots.length ? [Math.min(...dots.map((dot) => place(dot, key)), ...named(key)), Math.max(...dots.map((dot) => place(dot, key)), ...named(key))] : [0, 1])
  const [lowX, highX] = extent('x')
  const [lowY, highY] = extent('y')
  /** A scale of powers of ten, where it is asked for and a value above zero stands on it. */
  const measure = (/** @type {'x' | 'y'} */ key, /** @type {number} */ low, /** @type {number} */ high, /** @type {number} */ ticks, /** @type {number | undefined} */ from, /** @type {number | undefined} */ to) => {
    const above = [...dots.map((dot) => place(dot, key)), ...named(key)].filter((number) => number > 0)
    return (key === 'x' ? config.xScale : config.scale) === 'log' && above.length ? logScale(Math.min(...above), Math.max(...above), from, to) : scale(low, high, ticks, from, to)
  }
  const y = measure('y', lowY, highY, config.ticks ?? 4, config.min, config.max)
  valueAxis(y)
  // The scale of time runs from the first moment to the last; a single moment has no scale, and stands in the middle.
  // With no dot there is no moment to mark: a scale between two made-up ones would read as 1970.
  const clock = timed && dots.length ? time([lowX, highX, ...named('x')]) : null
  const x = clock?.at ? { at: clock.at } : timed ? { at: () => 0.5 } : measure('x', lowX, highX, config.xTicks ?? 5, config.xMin, config.xMax)
  if (clock?.write) clock.write()
  else if ('ticks' in x) valueAxis(x, { across: true, format: 'log' in x && !config.xFormat ? undefined : tickFormat(x.ticks, config.xFormat) })
  /** A moment as a dot says it: each as fine as the finest of them. */
  const said = timed ? time(dots.map((dot) => dot.x)) : null
  // The plot's own edges are the lowest hairline of each scale: only the one under the dots is the baseline.
  for (const line of layout.grid) line.base = line.y1 === '100%' && line.y2 === '100%'
  layout.grid = layout.grid.filter((line) => !(line.x1 === '0%' && line.x2 === '0%'))

  // A bubble's area is its size: the largest is 20px in radius, and none is smaller than a dot.
  const sizes = dots.map((dot) => dot.point.size).filter(real)
  const largest = Math.max(0, ...sizes)
  const radius = (/** @type {number | undefined} */ size) => (real(size) && largest > 0 ? round(Math.max(4, 20 * Math.sqrt(Math.max(0, size) / largest)), 1) : undefined)

  dots.forEach(({ series, point, x: across, index }, order) => {
    const cx = clamp(x.at(across), 0, 1)
    const cy = 1 - clamp(y.at(point.y), 0, 1)
    const size = radius(point.size)
    const text = `${said && !config.xFormat ? said.name(order) : (config.xFormat ?? format)(across)}, ${format(point.y, series)}${size === undefined ? '' : `, ${format(/** @type {number} */ (point.size), series)}`}`
    layout.points.push({
      index,
      series: series.index,
      label: point.label ?? '',
      text: `${[point.label, series.name].filter(Boolean).join(', ')}: ${text}`,
      current: config.current === index,
      x: cx,
      y: cy,
      reach: 0,
      hit: { cx: percent(cx), cy: percent(cy), r: Math.max(12, (size ?? 0) + 4) },
      cursor: null,
      marks: [{ kind: 'dot', classes: `chart-dot${size === undefined ? '' : ' chart-dot-bubble'}${shape(series).dot}`, square: shape(series).square, category: series.category, name: series.name, value: text, cx: percent(cx), cy: percent(cy), r: size ?? 4, size }],
    })
  })
  // Large bubbles are drawn first, so a small one over a large one can still be reached.
  if (sizes.length) layout.points.sort((a, b) => (b.marks[0].size ?? 0) - (a.marks[0].size ?? 0))

  // Zero and under has no place on a scale of powers of ten, and neither has a line there.
  references({
    value: (number) => ('log' in y && !(number > 0) ? NaN : y.at(number)),
    at: (place) => {
      const number = timed ? moment(place) : place
      return typeof number === 'number' && real(number) && !('log' in x && !(number > 0)) ? x.at(number) : null
    },
  })

  legend((series) => ({ mark: `chart-key-mark chart-key-dot${shape(series).key}` }))
}

/**
 * The table: a row to a dot, with the series it belongs to, its name where it has one, its place along both
 * scales, and its size where the dots are bubbles. A moment along the scale across is an ISO 8601 string.
 * @param {ChartData} data
 */
function rows({ config, series, format, word, name, figure, time, when, real }) {
  const dots = series.flatMap((each) => (each.points ?? []).map((point) => ({ series: each, point })))
  const labelled = dots.some(({ point }) => !!point?.label)
  const sized = dots.some(({ point }) => real(point?.size))
  const timed = config.xScale === 'time' ? time(dots.map(({ point }) => point?.x)) : null
  return {
    columns: [
      { name: word('series', 'Series'), numeric: false },
      ...(labelled ? [{ name: word('name', 'Name'), numeric: false }] : []),
      { name: word('x', 'X'), numeric: !timed },
      { name: word('y', 'Y'), numeric: true },
      ...(sized ? [{ name: word('size', 'Size'), numeric: true }] : []),
    ],
    rows: dots.map(({ series: each, point }, order) => [
      name(each.name),
      ...(labelled ? [name(point?.label ?? '')] : []),
      timed ? { ...when(timed.moments[order]), text: config.xFormat && real(timed.moments[order]) ? config.xFormat(timed.moments[order]) : timed.name(order) } : figure(point?.x, config.xFormat ?? format),
      figure(point?.y, (value) => format(value, each)),
      ...(sized ? [figure(point?.size, (value) => format(value, each))] : []),
    ]),
  }
}

export const chartScatter = Object.assign(form, { types: ['scatter'], rows })
