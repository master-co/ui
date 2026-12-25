/**
 * Chart form: a strip plot. Every reading of each series is a short tick at its value, with a rule at the median, so
 * what a summary hides is seen: two clusters, a gap, a group of four. Each value is a point of its own that says its
 * reading.
 *
 * The readings are `values`, or `children` where each has a name, a service, a person, a build, and the point says
 * which it is. Readings of one value share a point, which says them all, or how many there are, and answers to the
 * index of each. A tick that stands alone is drawn whole, and the nearer its neighbors are the lighter it is, so
 * readings that crowd darken where they meet and one far from the rest is never the faintest mark. A series with no
 * reading keeps its row, which says so in words, `No data` or `words.missing`.
 *
 * The rows run across unless `horizontal` is false, and `values` writes each median beside its rule where the rows
 * leave it the room. `references` name a limit or a target on the scale, and each point then says which side of it
 * its reading is on. The scale fits the readings and the references, and need not start at zero.
 */

/** @typedef {import('./chart-core.js').ChartKit} ChartKit */
/** @typedef {import('./chart-core.js').ChartData} ChartData */
/** @typedef {import('./chart-core.js').ChartMark} ChartMark */

/**
 * A series' readings as the data holds them, each with its name where it has one.
 * @param {{ values?: (number | null)[], children?: { name: string, value: number }[] }} series @param {ChartKit['real']} real
 * @returns {{ order: number, value: number, name?: string }[]}
 */
const readings = (series, real) => (series.children ? series.children.map((child, order) => ({ order, value: child?.value, name: child?.name })) : (series.values ?? []).map((value, order) => ({ order, value: /** @type {number} */ (value) }))).filter((reading) => real(reading.value))

/** The middle of the readings, or halfway between the two there are: read to twelve figures, so 1.1 and 1.3 give 1.2. @param {number[]} values */
const middlemost = (values) => {
  const sorted = [...values].sort((a, b) => a - b)
  const half = (sorted.length - 1) / 2
  return Number(((sorted[Math.floor(half)] + sorted[Math.ceil(half)]) / 2).toPrecision(12))
}

/** @param {ChartKit} kit */
function form({ config, layout, all, shown, format, valueAxis, nameAxis, references, against, scale, percent, clamp, real, width, brief, span }) {
  const across = config.horizontal !== false
  const words = { reading: 'Reading', count: 'Count', median: 'Median', missing: 'No data', ...config.words }
  const groups = shown.map((series) => ({ series, list: readings(series, real) }))
  const named = (config.references ?? []).flatMap((reference) => [reference?.value, reference?.from, reference?.to]).filter(real)
  const given = groups.flatMap((group) => group.list.map((reading) => reading.value))
  const ends = given.length ? [...given, ...named] : [0, 1]
  const axis = scale(Math.min(...ends), Math.max(...ends), config.ticks ?? 4, config.min, config.max)
  const at = (/** @type {number} */ number) => clamp(axis.at(number), 0, 1)
  const band = 1 / Math.max(1, groups.length)
  const middle = (/** @type {number} */ index) => (index + 0.5) * band
  const thick = Math.min(band * 0.4, 0.14)
  /** How far a median's rule reaches to either side of its row's middle: past the ticks, so it is told from them. */
  const reach = thick * 0.72
  valueAxis(axis, { across })
  nameAxis(groups.map((group) => group.series.name), middle, { across })
  for (const line of layout.grid) line.base = axis.start <= 0 && line.base

  // A reading is counted through every series as given, so its index does not move when another is hidden.
  /** @type {Map<number, number>} */
  const places = new Map()
  let next = 0
  for (const series of all) (places.set(series.index, next), (next += (series.children ?? series.values ?? []).length))

  /** @type {string[]} */
  const said = []
  /** @type {{ text: string, center: number, value: number }[]} */
  const medians = []
  groups.forEach(({ series, list }, order) => {
    const center = middle(order)
    if (!list.length) {
      // A row of its own that says why it is bare, written at its start, and in the plot's name. Where no group has a
      // reading the chart says so once, for all of them.
      if (!given.length) return
      said.push(`${series.name} ${words.missing}`)
      layout.values.push({ text: words.missing, classes: `chart-value${across ? ' chart-value-across' : ''} chart-value-missing`, x: percent(across ? 0 : center), y: percent(across ? center : 1), ...(across ? null : { need: Math.ceil(((span(words.missing) + 0.6) / band) * 10) / 10 }) })
      return
    }
    const own = (/** @type {number} */ value) => format(value, series)
    /** A stroke across the row at one value, `half` of the plot to either side of its middle. */
    const stroke = (/** @type {number} */ value, /** @type {number} */ half) => (across
      ? { x1: percent(at(value)), y1: percent(center - half), x2: percent(at(value)), y2: percent(center + half) }
      : { x1: percent(center - half), y1: percent(1 - at(value)), x2: percent(center + half), y2: percent(1 - at(value)) })
    const median = middlemost(list.map((reading) => reading.value))
    said.push(`${series.name} ${words.median} ${own(median)}`)
    medians.push({ text: own(median), center, value: median })
    // The medians belong to no point: their rules are drawn over the ticks and the plot's name says them.
    layout.rules.push({ classes: 'chart-median chart-median-rule', ...stroke(median, reach) })

    // Each value takes the pointer from halfway to the one before it to halfway to the one after, so the reading
    // nearest the pointer is the one that is read, and no further than about a finger's width from its tick.
    const values = [...new Set(list.map((reading) => reading.value))].sort((a, b) => a - b)
    const whole = series.category ? 100 : 88
    values.forEach((value, place) => {
      const same = list.filter((reading) => reading.value === value)
      const from = Math.max(at(value) - 0.08, place ? (at(values[place - 1]) + at(value)) / 2 : 0)
      const to = Math.min(at(value) + 0.08, place < values.length - 1 ? (at(value) + at(values[place + 1])) / 2 : 1)
      // A tick is whole where it stands alone and lighter the more others stand within a fiftieth of the scale, so
      // where they crowd they darken and do not close up. One that several readings share is as dark as they would be.
      const crowd = values.reduce((sum, other) => sum + (other === value ? 0 : Math.max(0, 1 - Math.abs(at(other) - at(value)) / 0.02)), 0)
      const tone = Math.round(100 - 100 * (1 - clamp(whole / (1 + crowd / 2), 36, whole) / 100) ** same.length)
      const called = same.filter((reading) => reading.name)
      /** What the readout says and no tick draws. @returns {ChartMark} */
      const row = (/** @type {string} */ name, /** @type {string} */ text) => ({ kind: 'line', classes: 'chart-whisker', x1: '0', y1: '0', x2: '0', y2: '0', name, value: text })
      const [index, ...also] = same.map((reading) => /** @type {number} */ (places.get(series.index)) + reading.order)
      layout.points.push({
        index,
        ...(also.length ? { also } : null),
        series: series.index,
        child: same[0].order,
        label: series.name,
        text: `${series.name}: ${called.length ? called.map((reading) => `${reading.name} ${own(value)}`).join(', ') : `${own(value)}${same.length > 1 ? `, ${words.count} ${same.length}` : ''}`}${against(value, axis.at)}`,
        current: [index, ...also].some((each) => each === config.current),
        x: across ? at(value) : center,
        y: across ? center : 1 - at(value),
        reach,
        hit: across ? { x: percent(from), y: percent(center - band * 0.44), width: percent(to - from), height: percent(band * 0.88) } : { x: percent(center - band * 0.44), y: percent(1 - to), width: percent(band * 0.88), height: percent(to - from) },
        cursor: null,
        marks: [
          { kind: 'line', classes: `chart-reading${across ? ' chart-reading-across' : ''}`, tone, category: series.category, name: called[0]?.name ?? words.reading, value: own(value), ...stroke(value, thick / 2) },
          ...called.slice(1).map((reading) => row(/** @type {string} */ (reading.name), own(value))),
          ...(!called.length && same.length > 1 ? [row(words.count, String(same.length))] : []),
          row(words.median, own(median)),
        ],
      })
    })
  })

  if (config.values && medians.length) {
    const lines = (config.references ?? []).map((reference) => reference?.value).filter(real).map(at)
    // What stands free between a rule and the next row, or group, is a share of the plot, whose size only the stylesheet
    // knows: it writes the figures of all of them or of none, and keeps their room clear while they are written.
    layout.free = Math.round((band - reach * 2) * 1e4) / 1e4
    if (across) {
      // Over its rule, in the room between it and the row above. A figure ends at its rule, or begins there, where it
      // would leave the plot or a reference's line would run through it, in the least plot a card gives, 14em.
      for (const { text, center, value } of medians) {
        const [x, long] = [at(value), (span(text) + 0.4) / 14]
        const line = lines.filter((line) => Math.abs(line - x) < long / 2).sort((a, b) => Math.abs(a - x) - Math.abs(b - x))[0]
        const side = 1 - x < long / 2 || (line !== undefined && line >= x && x > long) ? ' chart-value-end' : x < long / 2 || (line !== undefined && line < x && 1 - x > long) ? ' chart-value-start' : ''
        layout.values.push({ text, classes: `chart-value chart-value-median${side}`, x: percent(x), y: percent(center - reach) })
      }
    } else {
      // After its rule, in the room between it and the next group, from the width of plot that gives the longest of
      // them that room. The last has it after the plot.
      for (const { text, center, value } of medians) {
        layout.values.push({ text, classes: 'chart-value chart-value-across chart-value-median', x: percent(center + reach), y: percent(1 - at(value)) })
        layout.tail = Math.max(layout.tail, width(text))
      }
    }
  }
  // The first row's words stand at the top of the plot, so a limit's label stays over it: where it is longer than the
  // plot before its line, it reaches over the room of the names.
  references({ value: (number) => axis.at(number), across, hang: across ? Math.max(0, ...groups.map((group) => width(brief(group.series.name)))) * 0.64 + 0.8 : 0 })
  layout.label = [layout.label, ...said].filter(Boolean).join('; ')
}

/**
 * The table of a strip plot: a row to a reading, with its series and its name where the readings have them.
 * @param {ChartData} data @returns {Pick<import('./chart-core.js').ChartTable, 'columns' | 'rows'>}
 */
function rows({ series, format, word, name, figure, real }) {
  const list = series.flatMap((each) => readings(each, real).map((reading) => ({ each, reading })))
  const labelled = list.some(({ reading }) => reading.name)
  return {
    columns: [{ name: word('series', 'Series'), numeric: false }, ...(labelled ? [{ name: word('name', 'Name'), numeric: false }] : []), { name: word('value', 'Value'), numeric: true }],
    rows: list.map(({ each, reading }) => [name(each.name), ...(labelled ? [name(reading.name ?? '')] : []), figure(reading.value, (value) => format(value, each))]),
  }
}

export const chartStrip = Object.assign(form, { types: ['strip'], palette: /** @type {const} */ ('never'), rows })
