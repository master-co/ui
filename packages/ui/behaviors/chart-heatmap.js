/**
 * Chart form: a heatmap. Each series is a row and each label a column, and the cell where they meet is as dark
 * as its value between the lowest and the highest: the hours of a week, the months of several years. Tone is the
 * only channel, so a heatmap shows where the high and the low values lie, not what they are; each cell says its
 * value in words and in the readout.
 *
 * Its legend is the scale of that tone: the value the lightest cell stands for, five steps of the cells' own tones,
 * and the value the darkest stands for, both written as `format` writes a value. `legend: false` leaves it out.
 *
 * With `values`, each cell's value is written on it, in the color that is read on the cell, wherever the plot is
 * wide enough for the widest of them; in a narrower plot none is written, and the readout still says each. The
 * stylesheet picks that color from the cell's tone, which the value carries, and from whether the cell is ink or a
 * category's color, which a value on a category's color says by `chart-value-hue`.
 *
 * A reading that is `null` is one nobody took: its cell is an outline with no tone, told at a glance from the
 * lightest cell, which holds the lowest value, and it says so in words, `No data` or `words.missing`. A row that
 * is shorter than the others simply ends.
 *
 * With `midpoint`, the values are read on both sides of one that means neither, a change of zero or no
 * correlation: a cell is as dark as its value is far from it, in one color above it and another under it, blue and
 * orange unless the row names its own `category` for the side above. The scale reaches as far under the midpoint
 * as over it, so two cells as far from it are as dark, and its legend runs from the one end through the lightest
 * step to the other.
 */

/** @typedef {import('./chart-core.js').ChartKit} ChartKit */
/** @typedef {import('./chart-core.js').ChartData} ChartData */

/** @param {ChartKit} kit */
function form({ config, layout, shown, format, nameAxis, percent, clamp, real, round, span, add }) {
  const labels = config.labels ?? []
  const columns = Math.max(labels.length, ...shown.map((series) => series.values?.length ?? 0), 0)
  const rows = shown.length
  const numbers = shown.flatMap((series) => (series.values ?? []).filter(real))
  const least = config.min ?? (numbers.length ? Math.min(...numbers) : 0)
  const most = config.max ?? (numbers.length ? Math.max(...numbers) : 1)
  // Around a midpoint the scale reaches as far under it as over it: the further of the two ends, on both sides.
  const middle = real(config.midpoint) ? config.midpoint : null
  const reach = middle === null ? 0 : Math.max(Math.abs(add(most, -middle)), Math.abs(add(least, -middle)))
  const [low, high] = middle === null ? [least, most] : [add(middle, -reach), add(middle, reach)]
  /** The color of a row's cells over the midpoint, and under it: two that every common kind of color blindness tells apart. */
  const over = (/** @type {typeof shown[number]} */ series) => (middle === null ? series.category : series.category ?? 'blue')
  const under = (/** @type {typeof shown[number]} */ series) => (over(series) === 'orange' ? 'blue' : 'orange')
  const wide = 1 / Math.max(1, columns)
  const tall = 1 / Math.max(1, rows)
  nameAxis(Array.from({ length: columns }, (_, index) => labels[index] ?? ''), (index) => (index + 0.5) * wide)
  nameAxis(shown.map((series) => series.name), (index) => (index + 0.5) * tall, { across: true })

  // The lowest value keeps a trace of ink, so a cell that holds a value is told from one that holds none.
  const tone = (/** @type {number} */ share) => Math.round(8 + 92 * share)
  /** How far along the scale a value stands: from its start, or from the midpoint to either end. */
  const share = (/** @type {number} */ number) => (middle === null ? (high > low ? clamp((number - low) / (high - low), 0, 1) : 1) : reach ? clamp(Math.abs(number - middle) / reach, 0, 1) : 0)
  // The scale of the tone, in the legend's place: its two ends and the steps between, in the rows' color where
  // they share one. Where every value is the same there is one tone to show. Around a midpoint it runs from the
  // darkest step of the color under it, through the lightest, to the darkest of the color over it.
  if (numbers.length && config.legend !== false) {
    const categories = new Set(shown.map(over))
    const category = categories.size === 1 ? over(shown[0]) : middle === null ? undefined : 'blue'
    // An end under zero is parted from the other by a dash with room around it, which is not read as its sign.
    // Hebrew, Arabic and Persian write a mark of direction before the sign.
    const ends = high > low ? `${format(low)}${/^[\u061c\u200e\u200f]*[-−]/.test(format(low)) ? ' – ' : '–'}${format(high)}` : format(low)
    layout.legendLabel = config.legendLabel ?? 'Scale'
    layout.scale = middle === null || !reach
      ? { low: format(low), high: format(high), steps: high > low ? [0, 0.25, 0.5, 0.75, 1].map(tone) : [tone(1)], label: `${layout.legendLabel}: ${ends}`, category }
      : { low: format(low), high: format(high), steps: [0, 0.5, 1].map(tone), under: { steps: [1, 0.5].map(tone), category: category === 'orange' ? 'blue' : 'orange' }, label: `${layout.legendLabel}: ${ends}`, category }
  }
  const missing = config.words?.missing ?? 'No data'
  // With `values` each cell's value is written on it. A value needs its cell as wide as the widest of them and a
  // little room, so all of them carry one width of plot, the columns' count of that, and the stylesheet writes
  // them all from there and none in a narrower plot: a grid that says some of its values reads as one that lacks
  // the others.
  const widest = config.values ? Math.max(0, ...shown.flatMap((series) => (series.values ?? []).slice(0, columns).filter(real).map((number) => span(format(number, series))))) : 0
  const need = round((widest + 0.75) * columns, 2)

  shown.forEach((series, row) => {
    for (let column = 0; column < columns; column++) {
      const number = series.values?.[column]
      // A reading nobody took is still a place in the grid: an outline that says so. Past a row's end there is none.
      if (!real(number) && number !== null) continue
      // A cell is counted as the data holds it, row after row, so its index holds when a row is hidden or a cell is missing.
      const index = series.index * columns + column
      const text = real(number) ? format(number, series) : missing
      const label = [series.name, labels[column]].filter(Boolean).join(', ')
      layout.points.push({
        index,
        series: series.index,
        label: labels[column] ?? '',
        text: `${label}: ${text}`,
        current: config.current === index,
        x: (column + 0.5) * wide,
        y: row * tall,
        reach: wide / 2,
        hit: null,
        cursor: null,
        marks: [real(number)
          ? { kind: 'bar', classes: 'chart-cell', category: middle !== null && number < middle ? under(series) : over(series), name: series.name, value: text, tone: tone(share(number)), x: percent(column * wide), y: percent(row * tall), width: percent(wide), height: percent(tall) }
          : { kind: 'bar', classes: 'chart-cell chart-cell-empty', name: series.name, value: text, x: percent(column * wide), y: percent(row * tall), width: percent(wide), height: percent(tall) }],
      })
      if (config.values && real(number)) {
        const category = middle !== null && number < middle ? under(series) : over(series)
        // The stylesheet writes it in the color read on its cell, from the cell's tone, and a category's color
        // turns that color at another tone than the ink does: a value on one is marked so.
        layout.values.push({ text, classes: `chart-value chart-value-cell${category ? ` chart-value-hue category-${category}` : ''}`, x: percent((column + 0.5) * wide), y: percent((row + 0.5) * tall), need, tone: tone(share(number)) })
      }
    }
  })
}

/**
 * The table: the heatmap's own rows and columns, a row to a series and a column to a label, each cell its value.
 * @param {ChartData} data
 */
function rows({ config, series, format, word, name, figure }) {
  const labels = config.labels ?? []
  const columns = Math.max(labels.length, ...series.map((each) => each.values?.length ?? 0), 0)
  return {
    columns: [{ name: word('series', 'Series'), numeric: false }, ...Array.from({ length: columns }, (_, column) => ({ name: labels[column] ?? '', numeric: true }))],
    rows: series.map((each) => [name(each.name), ...Array.from({ length: columns }, (_, column) => figure(each.values?.[column], (value) => format(value, each)))]),
  }
}

export const chartHeatmap = Object.assign(form, { types: ['heatmap'], palette: /** @type {const} */ ('never'), rows })
