/**
 * Chart form: a box plot. Each series is a group of readings drawn as five figures: a box from the first
 * quartile to the third with a line at the median, and whiskers to the lowest and the highest reading within one
 * and a half boxes of it. A reading further out is a dot of its own. The scale fits the readings and does not
 * start at zero. `words` names the five figures in the page's language.
 */

/** @typedef {import('./chart-core.js').ChartKit} ChartKit */
/** @typedef {import('./chart-core.js').ChartData} ChartData */
/** @typedef {import('./chart-core.js').ChartMark} ChartMark */

/**
 * A series' readings as a box plot reads them: sorted, the three quartiles, the lowest and the highest within a
 * box and a half of the box's own height, and the readings beyond, which are marked one by one.
 * @template {{ values?: (number | null)[] }} T
 * @param {T} series @param {(value: unknown) => value is number} real
 */
function summary(series, real) {
  /** A share of the way through sorted readings, between the two nearest. @param {number[]} sorted @param {number} share */
  const quantile = (sorted, share) => {
    const place = (sorted.length - 1) * share
    const under = Math.floor(place)
    // Read to twelve figures: halfway from 1.1 to 1.3 is 1.2, not 1.2000000000000002.
    return Number((sorted[under] + (sorted[Math.min(sorted.length - 1, under + 1)] - sorted[under]) * (place - under)).toPrecision(12))
  }
  const sorted = (series.values ?? []).filter(real).sort((a, b) => a - b)
  if (!sorted.length) return { series, sorted, q1: 0, median: 0, q3: 0, low: 0, high: 0, outliers: /** @type {number[]} */ ([]) }
  const q1 = quantile(sorted, 0.25)
  const q3 = quantile(sorted, 0.75)
  const fence = (q3 - q1) * 1.5
  const inside = sorted.filter((reading) => reading >= q1 - fence && reading <= q3 + fence)
  return { series, sorted, q1, median: quantile(sorted, 0.5), q3, low: inside[0], high: inside[inside.length - 1], outliers: sorted.filter((reading) => reading < q1 - fence || reading > q3 + fence) }
}

/** @param {ChartKit} kit */
function form({ config, layout, shown, format, valueAxis, nameAxis, scale, percent, clamp, real }) {
  const words = { min: 'Min', q1: 'Q1', median: 'Median', q3: 'Q3', max: 'Max', ...config.words }
  const across = !!config.horizontal
  const groups = shown.map((series) => summary(series, real))
  const all = groups.flatMap((group) => group.sorted)
  const axis = scale(all.length ? Math.min(...all) : 0, all.length ? Math.max(...all) : 1, config.ticks ?? 4, config.min, config.max)
  const at = (/** @type {number} */ number) => clamp(axis.at(number), 0, 1)
  const band = 1 / Math.max(1, groups.length)
  const middle = (/** @type {number} */ index) => (index + 0.5) * band
  const thick = Math.min(band * 0.5, 0.14)
  valueAxis(axis, { across })
  nameAxis(groups.map((group) => group.series.name), middle, { across })
  for (const line of layout.grid) line.base = axis.start <= 0 && line.base

  groups.forEach((group, index) => {
    const center = middle(index)
    const { series } = group
    const own = (/** @type {number} */ value) => format(value, series)
    /** A stroke along the scale at the group's middle, or across the box at one reading. @returns {ChartMark} */
    const line = (/** @type {string} */ classes, /** @type {number} */ from, /** @type {number} */ to, /** @type {number} */ half) => (across
      ? { kind: 'line', classes, category: series.category, x1: percent(at(from)), y1: percent(center - half), x2: percent(at(to)), y2: percent(center + half) }
      : { kind: 'line', classes, category: series.category, x1: percent(center - half), y1: percent(1 - at(from)), x2: percent(center + half), y2: percent(1 - at(to)) })
    /** @type {ChartMark[]} */
    const marks = []
    // Quartiles that are one value leave a box a line tall, within the plot where that value is its edge.
    const tall = Math.max(at(group.q3) - at(group.q1), 0.004)
    const foot = clamp(at(group.q1), 0, 1 - tall)
    if (group.sorted.length) {
      // The whiskers stop at the box, so neither shows through it when the box steps back under the pointer.
      marks.push(
        { ...line('chart-whisker', group.q3, group.high, 0), name: words.max, value: own(group.high) },
        across
          ? { kind: 'bar', classes: 'chart-box', category: series.category, name: words.q3, value: own(group.q3), x: percent(foot), y: percent(center - thick / 2), width: percent(tall), height: percent(thick) }
          : { kind: 'bar', classes: 'chart-box', category: series.category, name: words.q3, value: own(group.q3), x: percent(center - thick / 2), y: percent(1 - foot - tall), width: percent(thick), height: percent(tall) },
        { ...line('chart-median', group.median, group.median, thick / 2), name: words.median, value: own(group.median) },
        // The first quartile has no mark of its own: the box's foot says it. The lower whisker says the lowest.
        { kind: 'line', classes: 'chart-whisker', x1: '0', y1: '0', x2: '0', y2: '0', name: words.q1, value: own(group.q1) },
        { ...line('chart-whisker', group.low, group.q1, 0), name: words.min, value: own(group.low) },
        ...group.outliers.map((reading) => /** @type {ChartMark} */ ({ kind: 'dot', classes: 'chart-dot chart-dot-outlier', category: series.category, cx: percent(across ? at(reading) : center), cy: percent(across ? center : 1 - at(reading)), r: 2.5 })),
      )
    }
    const far = group.sorted.length ? at(Math.max(group.high, ...group.outliers)) : 0
    layout.points.push({
      index: series.index,
      series: series.index,
      label: series.name,
      text: group.sorted.length ? `${series.name}: ${words.min} ${own(group.low)}, ${words.q1} ${own(group.q1)}, ${words.median} ${own(group.median)}, ${words.q3} ${own(group.q3)}, ${words.max} ${own(group.high)}` : series.name,
      current: config.current === series.index,
      x: across ? far : center,
      y: across ? center : 1 - far,
      reach: thick / 2,
      hit: across ? { x: '0', y: percent(index * band), width: '100%', height: percent(band) } : { x: percent(index * band), y: '0', width: percent(band), height: '100%' },
      cursor: null,
      marks,
    })
  })
}

/**
 * The table: a row to a box, with the five figures the box draws, named as `words` names them, and how many
 * readings stand beyond its whiskers. A series with no reading has an empty row.
 * @param {ChartData} data
 */
function rows({ series, format, word, name, figure, real }) {
  return {
    columns: [{ name: word('name', 'Name'), numeric: false }, ...[word('min', 'Min'), word('q1', 'Q1'), word('median', 'Median'), word('q3', 'Q3'), word('max', 'Max'), word('outliers', 'Outliers')].map((heading) => ({ name: heading, numeric: true }))],
    rows: series.map((each) => {
      const box = summary(each, real)
      const five = box.sorted.length ? [box.low, box.q1, box.median, box.q3, box.high] : [null, null, null, null, null]
      return [name(each.name), ...five.map((number) => figure(number, (value) => format(value, each))), box.sorted.length ? { value: box.outliers.length, text: String(box.outliers.length) } : figure(null)]
    }),
  }
}

export const chartBox = Object.assign(form, { types: ['box'], palette: /** @type {const} */ ('never'), rows })
