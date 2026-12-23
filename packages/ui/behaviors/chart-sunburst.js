/**
 * Chart form: a sunburst. Each series is a slice of an inner ring, its share of the whole, and its `children`
 * are the slices of an outer ring over it, so a whole, its parts and the parts of each part are read from the
 * middle outward. A part's children take its color in lighter steps. The middle is kept for the readout.
 */

/** @typedef {import('./chart-core.js').ChartKit} ChartKit */
/** @typedef {import('./chart-core.js').ChartData} ChartData */

const tau = Math.PI * 2

/** @param {ChartKit} kit */
function form({ config, layout, all, shown, format, legend, sector, numbers, real, add }) {
  layout.classes = 'chart-plot chart-plot-radial'
  layout.radial = true
  layout.stretch = false
  layout.viewBox = '-50 -50 100 100'
  layout.center ??= { value: '' }
  // A part is the sum of its children, unless it gives a value of its own.
  const parts = shown.map((series) => {
    const children = (series.children ?? []).map((child, order) => ({ ...child, order })).filter((child) => real(child.value) && child.value > 0)
    return { series, children, value: real(series.value) && series.value > 0 ? series.value : children.reduce((sum, child) => add(sum, child.value), 0) }
  }).filter((part) => part.value > 0)
  const total = parts.reduce((sum, part) => add(sum, part.value), 0)
  const share = numbers(config.locale, { style: 'percent', maximumFractionDigits: 1 })
  const gap = parts.length > 1 ? 1.1 : 0
  let angle = -Math.PI / 2
  // The slices are counted as the data holds them, a part and then its children, so an index holds when the legend
  // hides a part before it.
  /** @type {Map<number, number>} */
  const places = new Map()
  let next = 0
  for (const series of all) (places.set(series.index, next), (next += 1 + (series.children?.length ?? 0)))
  if (typeof config.center?.value === 'function') layout.center.value = config.center.value(total)

  for (const part of parts) {
    const sweep = (part.value / total) * tau
    const text = format(part.value, part.series)
    const middle = angle + sweep / 2
    const index = /** @type {number} */ (places.get(part.series.index))
    layout.points.push({
      index,
      series: part.series.index,
      label: '',
      text: `${part.series.name}: ${text} (${share.format(part.value / total)})`,
      current: config.current === index,
      x: 0.5 + (28 * Math.cos(middle)) / 100,
      y: 0.5 + (28 * Math.sin(middle)) / 100,
      reach: 0,
      hit: null,
      cursor: null,
      marks: [{ kind: 'slice', classes: 'chart-slice', category: part.series.category, name: part.series.name, value: text, d: sector(21, 34.4, angle, angle + sweep, gap, 1.6) }],
    })
    // The children share the part's own sweep, in the order they are given, each a step lighter than the last.
    const sum = part.children.reduce((all, child) => all + child.value, 0)
    let from = angle
    part.children.forEach((child, order) => {
      const turn = (child.value / sum) * sweep
      const value = format(child.value, part.series)
      const half = from + turn / 2
      layout.points.push({
        index: index + 1 + child.order,
        series: part.series.index,
        child: child.order,
        label: '',
        text: `${part.series.name}, ${child.name}: ${value} (${share.format(child.value / total)})`,
        current: config.current === index + 1 + child.order,
        x: 0.5 + (43 * Math.cos(half)) / 100,
        y: 0.5 + (43 * Math.sin(half)) / 100,
        reach: 0,
        hit: null,
        cursor: null,
        marks: [{ kind: 'slice', classes: 'chart-slice', category: part.series.category, name: child.name, value, tone: Math.round(78 - (part.children.length > 1 ? (order / (part.children.length - 1)) * 44 : 0)), d: sector(35.6, 50, from, from + turn, gap, 1.6) }],
      })
      from += turn
    })
    angle += sweep
  }
  legend((series, visible) => {
    const part = parts.find((each) => each.series === series)
    return visible && part ? { value: share.format(part.value / total) } : {}
  })
}

/**
 * The table: a row to each part that holds no other, the leaves of the tree, so the values add up to the whole.
 * A child is named by its path, `Compute / Functions`, and a part with no children by its own name.
 * @param {ChartData} data
 */
function rows({ series, format, word, name, figure, share, real }) {
  const leaves = series.flatMap((each) => {
    const children = (each.children ?? []).filter((child) => real(child?.value) && child.value > 0)
    // A part that gives a value of its own is that value, as it is drawn; its children are still its rows.
    return children.length ? children.map((child) => ({ path: `${each.name} / ${child.name}`, value: child.value, each })) : [{ path: each.name, value: /** @type {number} */ (each.value), each }]
  })
  // The whole is the sum of the parts as they are drawn, so a share here is the share the slice says.
  const total = series.reduce((sum, each) => sum + (real(each.value) && each.value > 0 ? each.value : (each.children ?? []).reduce((all, child) => all + (real(child?.value) && child.value > 0 ? child.value : 0), 0)), 0)
  return {
    columns: [{ name: word('name', 'Name'), numeric: false }, { name: word('value', 'Value'), numeric: true }, { name: word('share', 'Share'), numeric: true }],
    rows: leaves.map((leaf) => [name(leaf.path), figure(leaf.value, (value) => format(value, leaf.each)), share(real(leaf.value) && leaf.value >= 0 && total ? leaf.value / total : NaN)]),
  }
}

export const chartSunburst = Object.assign(form, { types: ['sunburst'], palette: /** @type {const} */ ('always'), rows })
