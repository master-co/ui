/**
 * Chart form: lines, areas and bars, which share one scale and may stand in one chart.
 *
 * Bars stand in the middle of a band, side by side or stacked; a line with no bars runs from one edge of the plot
 * to the other. `stacked: 'percent'` makes every stack a whole, and `stacked: 'stream'` centers stacked areas on a
 * middle line, where their thickness is read and their height is not. A series with `low` and `high` carries what
 * its values may be: a band around a line, a whisker on a bar. `mark: 'lollipop'` draws a bar as a stem with a
 * dot at its end. A `partial` point is a period still running: its bars are hatched and the line into and out of
 * it is dashed, so a month half over is not read as a month that fell. Its name says so, `Dec (so far)`:
 * `words.partial` is that word, or the whole name when it holds `{label}`. A series may hold a `partial` of its
 * own, or `false` to stand whole beside the others: where only some of the series at a point are still running,
 * each of those says so after its own name, `This year (so far)`, and the point's name is left as it is.
 *
 * A `quiet` series is context: its marks carry `chart-series-quiet`, a muted ink, its line and its area are drawn
 * behind the others', its dots show only under the pointer, and it is read last at every point. `highlight` names
 * the series the chart is about instead: the marks of the others carry `chart-series-dim` and step back, as they
 * do beside the pointer, keeping their colors, their order and their places in the legend and the readout.
 *
 * Two lines or more, and two areas, are each named where they end, beside the plot, as a slope's are, so none is told
 * by its color alone: a layer of a stack is named at its middle. `names: false` leaves the names to the legend.
 *
 * `references` are drawn over the marks: a dashed line at a value of the scale, a band between two, a line at a
 * label. The scale grows to hold them. Where one series is drawn, each point says which side of a value it is on,
 * and the point at a label a reference names says that label after its own.
 *
 * With `times` in place of `labels`, the points of a chart with no bars stand where their moments fall, uneven
 * moments unevenly apart, over a scale marked at the boundaries of time. Each point is named by its moment, and
 * is still reached in the order it was given. Bars are periods, not moments: under them `times` only names.
 *
 * `scale: 'log'` marks the scale in powers of ten. A stack has no meaning on it, so stacked series keep the
 * linear scale, and a value of zero or under stands at the foot of the plot and still says what it is.
 */

/** @typedef {import('./chart-core.js').ChartKit} ChartKit */
/** @typedef {import('./chart-core.js').ChartMark} ChartMark */
/** @typedef {import('./chart-core.js').ChartEntry} ChartEntry */

/** @param {ChartKit} kit */
function form({ type, config, layout, all, shown, format, dim, legend, valueAxis, nameAxis, references, against, noted, time, scale, logScale, moment, curve, segments, runs, round, percent, clamp, real, width, brief, spread, numbers }) {
  const kindOf = (/** @type {ChartEntry} */ series) => series.type ?? (type === 'area' ? 'area' : type === 'bar' ? 'bar' : 'line')
  const given = config.labels ?? []
  // Moments name the points, each as fine as the finest of them, unless the page gave a name of its own.
  const when = config.times ? time(config.times, given) : null
  const count = Math.max(given.length, when?.moments.length ?? 0, ...shown.map((series) => series.values?.length ?? 0), 0)
  const labels = when ? Array.from({ length: count }, (_, index) => when.name(index)) : given
  const bars = shown.filter((series) => kindOf(series) === 'bar')
  const lines = shown.filter((series) => kindOf(series) !== 'bar')
  const areas = lines.filter((series) => kindOf(series) === 'area')
  const across = !!config.horizontal && !lines.length
  const stacked = !!config.stacked
  const whole = config.stacked === 'percent'
  const stream = config.stacked === 'stream' && areas.length > 0 && !bars.length
  const lollipop = config.mark === 'lollipop' && !stacked
  const place = (/** @type {unknown} */ given) => (typeof given === 'number' && Number.isInteger(given) && given >= 0 ? given : -1)
  /** The point of a series whose period is still running: its own, or the chart's; -1 with none. */
  const partialOf = (/** @type {ChartEntry} */ series) => (series.partial === false ? -1 : place(series.partial) >= 0 ? place(series.partial) : place(config.partial))
  /** What a series' marks carry beside their own classes: the muted ink of a quiet one, or the step back of one the chart's `highlight` leaves out. */
  const hush = (/** @type {ChartEntry} */ series) => (series.quiet ? ' chart-series-quiet' : dim(series))
  /**
   * The name of a period still running, or of a series in one. `words.partial` is the word that follows the name in brackets, `Dec (so far)`,
   * or, when it holds `{label}`, the whole name with the label put there: a language that brackets or spaces
   * another way writes its own, as `{label}（至今）` does.
   */
  const running = (/** @type {string} */ label) => {
    const word = config.words?.partial ?? 'so far'
    return word.includes('{label}') ? word.replaceAll('{label}', () => label) : `${label} (${word})`
  }
  const value = (/** @type {ChartEntry} */ series, /** @type {number} */ index) => {
    const number = series.values?.[index]
    return real(number) ? number : null
  }
  /** What a value may be, when its series says: its lower and upper end. */
  const limits = (/** @type {ChartEntry} */ series, /** @type {number} */ index) => {
    const low = series.low?.[index]
    const high = series.high?.[index]
    return !stacked && real(low) && real(high) ? [low, high] : null
  }

  // Where each value stands on the scale: a stacked bar and a stacked area begin where the one before ended.
  /** @type {Map<number, { from: number, to: number }[]>} */
  const spans = new Map()
  let low = 0
  let high = 0
  for (const series of shown) spans.set(series.index, [])
  for (let index = 0; index < count; index++) {
    // As shares of a whole, a stack is read against the sum of its own kind; a stream begins half its sum under the middle.
    const sum = (/** @type {ChartEntry[]} */ list) => list.reduce((total, series) => total + Math.abs(value(series, index) ?? 0), 0)
    const barSum = sum(bars)
    const areaSum = sum(areas)
    let above = 0
    let below = 0
    let level = stream ? -areaSum / 2 : 0
    for (const series of shown) {
      const kind = kindOf(series)
      const raw = value(series, index)
      const number = raw === null || !whole || kind === 'line' ? raw : ((kind === 'bar' ? barSum : areaSum) ? (raw / (kind === 'bar' ? barSum : areaSum)) * 100 : 0)
      let from = 0
      let to = number ?? 0
      if (number !== null && stacked && kind === 'bar') {
        from = number < 0 ? below : above
        to = from + number
        if (number < 0) below = to
        else above = to
      } else if (number !== null && stacked && kind === 'area') {
        from = level
        to = level += number
      }
      /** @type {{ from: number, to: number }[]} */ (spans.get(series.index))[index] = { from, to }
      if (number !== null) (low = Math.min(low, from, to)), (high = Math.max(high, from, to))
      const limit = limits(series, index)
      if (limit) (low = Math.min(low, ...limit)), (high = Math.max(high, ...limit))
    }
  }
  // The scale holds what the page names on it, a target above every bar or a floor under every point.
  if (!stream && !whole) {
    for (const reference of config.references ?? []) {
      for (const number of [reference?.value, reference?.from, reference?.to]) if (real(number)) (low = Math.min(low, number)), (high = Math.max(high, number))
    }
  }
  if (!shown.length || !count) high = 1
  // Counts of things, and amounts kept in whole units, are not marked between whole numbers.
  const counted = shown.every((series) => [...(series.values ?? []), ...(series.low ?? []), ...(series.high ?? [])].every((number) => !real(number) || Number.isInteger(number)))
  // On a scale of powers of ten only what is above zero has a place: it runs from the power under the smallest such
  // value. A chart with none keeps the linear scale.
  /** @type {number[]} */
  const above = []
  if (config.scale === 'log' && !stacked) {
    for (const number of [...shown.flatMap((series) => [...(series.values ?? []), ...(series.low ?? []), ...(series.high ?? [])]), ...(config.references ?? []).flatMap((reference) => [reference?.value, reference?.from, reference?.to])]) if (real(number) && number > 0) above.push(number)
  }
  const log = above.length > 0
  const axis = whole ? scale(0, 100, 4, 0, 100) : stream ? scale(low, high, 4, low, high) : log ? logScale(Math.min(...above), Math.max(...above), config.min, config.max) : scale(low, high, config.ticks ?? 4, config.min, config.max, counted)
  // Where a reference stands on the scale. Zero and under has no place on a scale of powers of ten, and neither has a line there.
  const measure = (/** @type {number} */ number) => (log && !(number > 0) ? NaN : axis.at(number))
  const base = clamp(axis.at(clamp(0, axis.start, axis.end)), 0, 1)
  const at = (/** @type {number} */ number) => clamp(axis.at(number), 0, 1)

  // Bars stand in the middle of a band; a line with no bars runs from one edge of the plot to the other. A bar chart
  // with no series yet keeps its bands, so its names stand where they will when the bars arrive.
  const banded = bars.length > 0 || count < 2 || (!lines.length && type === 'bar')
  const band = banded ? 1 / Math.max(1, count) : 1 / (count - 1)
  // With moments, and no bars, a point stands where its moment falls between the first and the last.
  const timed = !banded && when?.at ? when : null
  const middle = (/** @type {number} */ index) => (timed ? clamp(/** @type {(moment: number) => number} */ (timed.at)(timed.moments[index]), 0, 1) : banded ? (index + 0.5) * band : index * band)
  /** Whether a point has a place: under a scale of time, one whose moment is no time has none. */
  const placed = (/** @type {number} */ index) => !timed || real(timed.moments[index])
  // Each point takes the pointer from halfway to the one before it to halfway to the one after, however far they are.
  const order = Array.from({ length: count }, (_, index) => index).filter(placed).sort((a, b) => middle(a) - middle(b))
  /** @type {Map<number, number[]>} */
  const reach = new Map(order.map((index, place) => [index, [place ? (middle(order[place - 1]) + middle(index)) / 2 : 0, place < order.length - 1 ? (middle(index) + middle(order[place + 1])) / 2 : 1]]))
  const group = Math.min(band * (count > 24 ? 0.78 : count > 12 ? 0.72 : 0.62), 0.16)
  const slots = stacked ? 1 : Math.max(1, bars.length)
  const space = slots > 1 ? group * 0.07 : 0
  const thick = (group - space * (slots - 1)) / slots

  // A stream has no scale to read: its thickness is the value, wherever it stands.
  if (!stream) {
    const share = numbers(config.locale, { style: 'percent', maximumFractionDigits: 0 })
    valueAxis(axis, { across, format: whole ? (step) => share.format(step / 100) : undefined })
  }
  if (timed) /** @type {() => void} */ (timed.write)()
  else nameAxis(Array.from({ length: count }, (_, index) => labels[index] ?? ''), middle, { across, edges: !banded })

  // Areas under lines, so that a line is never covered by another series' wash.
  const shape = config.curve ?? 'smooth'
  /** @type {Map<number, (number[] | null)[]>} */
  const tops = new Map()
  /** @type {(number[] | null)[]} */
  let floor = Array.from({ length: count }, (_, index) => [middle(index) * 100, (1 - base) * 100])
  // A stream's first layer stands on the line half the sum under the middle, not on the baseline.
  if (stream && areas.length) floor = Array.from({ length: count }, (_, index) => [middle(index) * 100, (1 - at(/** @type {{ from: number, to: number }[]} */ (spans.get(areas[0].index))[index]?.from ?? 0)) * 100])
  /** The path between an upper edge and the edge under it, run by run. @param {(number[] | null)[]} top @param {(number[] | null)[]} under @param {string} return_ */
  const between = (top, under, return_) => {
    let d = ''
    for (let index = 0; index < count; index++) {
      if (!top[index]) continue
      const first = index
      while (index + 1 < count && top[index + 1]) index++
      const run = /** @type {number[][]} */ (top.slice(first, index + 1))
      const back = run.map((point, offset) => under[first + offset] ?? [point[0], (1 - base) * 100]).reverse()
      d += `M${round(run[0][0])} ${round(run[0][1])}${curve(run, shape)}L${round(back[0][0])} ${round(back[0][1])}${curve(back, return_)}Z`
    }
    return d
  }
  // A quiet series is drawn first, behind the others. A stack keeps its order: there a layer stands on the one before.
  const drawn = stacked ? lines : [...lines.filter((series) => series.quiet), ...lines.filter((series) => !series.quiet)]
  for (const series of drawn) {
    const span = /** @type {{ from: number, to: number }[]} */ (spans.get(series.index))
    const top = Array.from({ length: count }, (_, index) => (value(series, index) === null || !placed(index) ? null : [middle(index) * 100, (1 - at(span[index].to)) * 100]))
    tops.set(series.index, top)
    // What the values may be: a band between the upper and the lower end, behind the line.
    const upper = Array.from({ length: count }, (_, index) => {
      const limit = limits(series, index)
      return limit ? [middle(index) * 100, (1 - at(limit[1])) * 100] : null
    })
    if (upper.some(Boolean)) {
      const lower = Array.from({ length: count }, (_, index) => {
        const limit = limits(series, index)
        return limit ? [middle(index) * 100, (1 - at(limit[0])) * 100] : null
      })
      layout.paths.push({ kind: 'band', classes: `chart-band${hush(series)}`, d: between(upper, lower, shape), category: series.category })
    }
    if (kindOf(series) !== 'area') continue
    layout.paths.push({ kind: 'area', classes: `chart-area${stacked && areas.length > 1 ? ' chart-area-stacked' : ''}${hush(series)}`, d: between(top, floor, stacked ? shape : 'linear'), category: series.category })
    if (stacked) floor = top.map((point, index) => point ?? floor[index])
  }
  for (const series of drawn) {
    // In a stream the layers are read by their thickness: an edge between them would say a value it does not hold.
    if (stream) continue
    const top = /** @type {(number[] | null)[]} */ (tops.get(series.index))
    const partial = partialOf(series)
    if (!top[partial]) {
      const d = runs(top).map((run) => `M${round(run[0][0])} ${round(run[0][1])}${curve(run, shape)}${run.length === 1 ? 'h0' : ''}`).join('')
      layout.paths.push({ kind: 'line', classes: `chart-line${hush(series)}`, d, category: series.category })
      continue
    }
    // A period still running: the steps into it and out of it are a dashed line of their own, cut from the one curve.
    const parts = { solid: '', dashed: '' }
    /** Where each pen last stopped, so a step that goes on from there needs no move. */
    const ends = { solid: -1, dashed: -1 }
    for (let index = 0; index < count; index++) {
      if (!top[index]) continue
      const first = index
      while (index + 1 < count && top[index + 1]) index++
      const run = /** @type {number[][]} */ (top.slice(first, index + 1))
      const move = (/** @type {number} */ at) => `M${round(run[at - first][0])} ${round(run[at - first][1])}`
      if (run.length === 1) parts[first === partial ? 'dashed' : 'solid'] += `${move(first)}h0`
      segments(run, shape).forEach((step, offset) => {
        const from = first + offset
        const pen = from === partial || from + 1 === partial ? 'dashed' : 'solid'
        parts[pen] += `${ends[pen] === from ? '' : move(from)}${step}`
        ends[pen] = from + 1
      })
    }
    if (parts.solid) layout.paths.push({ kind: 'line', classes: `chart-line${hush(series)}`, d: parts.solid, category: series.category })
    layout.paths.push({ kind: 'line', classes: `chart-line chart-line-partial${hush(series)}`, d: parts.dashed, category: series.category })
  }

  const share = numbers(config.locale, { style: 'percent', maximumFractionDigits: 1 })
  /** A value as it is said: with its share where stacks are wholes, and with what it may be where the series says. */
  const say = (/** @type {ChartEntry} */ series, /** @type {number} */ index, /** @type {number} */ number) => {
    const span = /** @type {{ from: number, to: number }[]} */ (spans.get(series.index))[index]
    const limit = limits(series, index)
    return `${format(number, series)}${whole && kindOf(series) !== 'line' ? ` (${share.format(Math.abs(span.to - span.from) / 100)})` : ''}${limit ? ` (${format(limit[0], series)}–${format(limit[1], series)})` : ''}`
  }

  /** Under a scale of time, the point a moment belongs to: the one it is nearest. */
  const nearest = (/** @type {unknown} */ at) => {
    const place = typeof at === 'number' && Number.isInteger(at) && at >= 0 && at < count ? NaN : moment(at)
    if (!timed || !real(place)) return -1
    const share = /** @type {(moment: number) => number} */ (timed.at)(place)
    return share < 0 || share > 1 ? -1 : order.reduce((best, index) => (Math.abs(middle(index) - share) < Math.abs(middle(best) - share) ? index : best), order[0] ?? -1)
  }
  for (let index = 0; index < count; index++) {
    if (!placed(index)) continue
    const center = middle(index)
    /** @type {ChartMark[]} */
    const marks = []
    /** @type {string[]} */
    const said = []
    // What a quiet series holds here is read after the others: its marks last in the readout, its words last in the sentence.
    /** @type {ChartMark[]} */
    const quietMarks = []
    /** @type {string[]} */
    const quietSaid = []
    // A period still running is said once, in the point's name, where it is every series'; where it is only some
    // series', each of them says so after its own name.
    const still = (/** @type {ChartEntry} */ series) => partialOf(series) === index
    const every = shown.length ? shown.every(still) : index === partialOf(/** @type {ChartEntry} */ ({}))
    const called = (/** @type {ChartEntry} */ series) => (!every && still(series) ? running(series.name) : series.name)
    const alone = shown.length === 1 && !whole && !stream
    let far = across ? base : 1 - base
    bars.forEach((series, slot) => {
      const number = value(series, index)
      if (number === null) return
      const span = /** @type {{ from: number, to: number }[]} */ (spans.get(series.index))[index]
      const from = at(span.from)
      const to = at(span.to)
      // The bar furthest from the baseline in its stack is the one whose end is turned.
      const outer = !stacked || !bars.slice(slot + 1).some((later) => {
        const next = value(later, index)
        return next !== null && next !== 0 && next < 0 === number < 0
      })
      const start = center - group / 2 + (stacked ? 0 : slot * (thick + space))
      // A bar too short to see leaves a tick, as a zero does: one of a thousand is not nothing. It stands on the
      // baseline, on the side its value goes, and within the plot where the baseline is the plot's own edge. A value
      // under zero has no side to go to on a scale of powers of ten, and draws none.
      const length = Math.max(Math.abs(to - from), stacked || (log && number < 0) ? 0 : 0.006)
      const near = clamp(number < 0 ? from - length : from, 0, 1 - length)
      const mid = start + thick / 2
      const text = say(series, index, number)
      const named = { category: series.category, name: called(series), value: text }
      const into = series.quiet ? quietMarks : marks
      if (lollipop) {
        // A stem from the baseline with a dot at the value: less ink than a bar, for many values or long ones.
        into.push(across
          ? { kind: 'line', classes: `chart-stem${hush(series)}`, category: series.category, x1: percent(from), y1: percent(mid), x2: percent(to), y2: percent(mid) }
          : { kind: 'line', classes: `chart-stem${hush(series)}`, category: series.category, x1: percent(mid), y1: percent(1 - from), x2: percent(mid), y2: percent(1 - to) })
        into.push({ kind: 'dot', classes: `chart-dot${hush(series)}`, ...named, cx: percent(across ? to : mid), cy: percent(across ? mid : 1 - to), r: 4 })
      } else {
        const classes = `chart-bar${across ? ' chart-bar-across' : ''}${number < 0 ? ' chart-bar-down' : ''}${outer ? '' : ' chart-bar-inner'}${still(series) ? ' chart-bar-partial' : ''}${hush(series)}`
        into.push(across
          ? { kind: 'bar', classes, ...named, x: percent(near), y: percent(start), width: percent(length), height: percent(thick) }
          : { kind: 'bar', classes, ...named, x: percent(start), y: percent(1 - near - length), width: percent(thick), height: percent(length) })
      }
      const limit = limits(series, index)
      if (limit) {
        into.push(across
          ? { kind: 'line', classes: `chart-whisker${dim(series)}`, x1: percent(at(limit[0])), y1: percent(mid), x2: percent(at(limit[1])), y2: percent(mid) }
          : { kind: 'line', classes: `chart-whisker${dim(series)}`, x1: percent(mid), y1: percent(1 - at(limit[0])), x2: percent(mid), y2: percent(1 - at(limit[1])) })
      }
      // One series alone is read against the references: with several, which is above a line is read value by value.
      ;(series.quiet ? quietSaid : said).push(shown.length > 1 ? `${called(series)} ${text}` : `${text}${alone ? against(number, measure) : ''}`)
      const end = limit ? Math.max(to, at(limit[1])) : Math.max(from, to)
      far = across ? Math.max(far, end) : Math.min(far, 1 - end)
      if (config.values && !stacked) {
        const written = format(number, series)
        // After a lollipop's dot the value stands a dot further out, which takes a digit more room.
        layout.values.push(across
          ? ((layout.tail = Math.max(layout.tail, width(written) + (lollipop ? 1 : 0))), { text: written, classes: 'chart-value chart-value-across', x: percent(end), y: percent(mid) })
          : { text: written, classes: 'chart-value', x: percent(mid), y: percent(1 - end) })
      }
    })
    // A stack is read from its top, as it is seen.
    if (stacked && !across) marks.reverse(), quietMarks.reverse()
    for (const series of lines) {
      const point = /** @type {(number[] | null)[]} */ (tops.get(series.index))[index]
      const number = value(series, index)
      if (!point || number === null) continue
      const text = say(series, index, number)
      // A stream's point is marked in the middle of its layer, where the layer is.
      const span = /** @type {{ from: number, to: number }[]} */ (spans.get(series.index))[index]
      const cy = stream ? 1 - at((span.from + span.to) / 2) : point[1] / 100
      ;(series.quiet ? quietMarks : marks).push({ kind: 'dot', classes: `chart-dot${config.dots && !series.quiet ? '' : ' chart-dot-quiet'}${hush(series)}`, category: series.category, name: called(series), value: text, cx: percent(point[0] / 100), cy: percent(cy), r: 4 })
      // One series alone is read against the references: with several, which is above a line is read value by value.
      ;(series.quiet ? quietSaid : said).push(shown.length > 1 ? `${called(series)} ${text}` : `${text}${alone ? against(number, measure) : ''}`)
      far = Math.min(far, point[1] / 100)
    }
    marks.push(...quietMarks)
    said.push(...quietSaid)
    const [from, to] = timed ? /** @type {number[]} */ (reach.get(index)) : [clamp(center - band / 2, 0, 1), clamp(center + band / 2, 0, 1)]
    // A period still running says so wherever its name is read: in the readout and in the point's sentence.
    const own = every && labels[index] ? running(labels[index]) : labels[index] ?? ''
    // What the page marks at this label is said with its name: `Wed (Incident began)`.
    const note = noted((at) => at === index || (typeof at === 'string' && at === labels[index]) || (!!timed && nearest(at) === index))
    const label = note ? (own ? `${own} (${note})` : note) : own
    layout.points.push({
      index,
      label,
      text: [label, said.join(', ')].filter(Boolean).join(': '),
      current: config.current === index,
      x: across ? far : center,
      y: across ? center : far,
      reach: bars.length ? group / 2 : 0,
      hit: across ? { x: '0', y: percent(from), width: '100%', height: percent(to - from) } : { x: percent(from), y: '0', width: percent(to - from), height: '100%' },
      cursor: lines.length ? { x1: percent(center), y1: '0', x2: percent(center), y2: '100%' } : null,
      marks,
    })
  }

  // Each line and area says its name where it ends: in the room beside the plot, or after its last point where it
  // ends sooner. The room is that of every name, so the plot keeps its width as the legend hides one.
  const naming = all.filter((series) => kindOf(series) !== 'bar')
  if (config.names !== false && naming.length > 1) {
    /** @type {{ y: number, text: string }[]} */
    const ends = []
    for (const series of lines) {
      const last = order.findLast((index) => value(series, index) !== null)
      if (last === undefined) continue
      const span = /** @type {{ from: number, to: number }[]} */ (spans.get(series.index))[last]
      const y = 1 - at(stacked && kindOf(series) === 'area' ? (span.from + span.to) / 2 : span.to)
      if (last === order[order.length - 1]) ends.push({ y, text: brief(series.name) })
      else layout.values.push({ text: brief(series.name), classes: 'chart-value chart-value-across chart-value-name', x: percent(middle(last)), y: percent(y) })
    }
    for (const end of spread(ends, 1, Math.min(0.09, 1 / ends.length))) layout.values.push({ text: end.text, classes: 'chart-value chart-value-across chart-value-name', x: '100%', y: percent(end.y) })
    layout.tail = Math.max(layout.tail, ...naming.map((series) => width(brief(series.name))))
  }

  references({
    value: stream ? undefined : measure,
    at: (place) => {
      const index = typeof place === 'number' ? place : typeof place === 'string' ? labels.indexOf(place) : -1
      if (Number.isInteger(index) && index >= 0 && index < count && placed(index)) return middle(index)
      // Under a scale of time a reference stands at its own moment, between two points or on one.
      return timed && real(moment(place)) ? /** @type {(moment: number) => number} */ (timed.at)(moment(place)) : null
    },
    across,
    joined: true,
  })

  legend((series) => (kindOf(series) === 'line' ? { mark: 'chart-key-mark chart-key-line' } : {}))
}

export const chartCartesian = Object.assign(form, { types: ['line', 'area', 'bar'] })
