/**
 * Chart form: a Sankey diagram. Each series is a stage of a flow, and its `children` are where the flow goes from
 * there: `{ name: 'Sign-up', value: 1200 }` is a band to the stage of that name, as tall as its value. A stage is
 * a bar as tall as all that reaches it or all that leaves it, whichever is more, so what goes in is seen to come
 * out, and what stops there is seen to stop. A name no series has is an end of its own.
 *
 * A stage stands one step after the last of those that lead to it, so a column is a step of the flow. The first
 * stages stand in the order they are given and the others in the order their flow reaches them, which keeps the
 * bands from crossing where they need not. A band that passes over a step has a lane of its own there: it never
 * runs behind a stage or a name. The flow goes one way: a band that would lead back to a stage before it has no
 * place in the drawing, and is left to the table.
 *
 * Every stage says its name and its value over its bar, in as many words as the plot's width has room for. The
 * chart is ink until the page gives a stage a `category`; a band takes the category of the stage it leaves, or of
 * the one it reaches where that has none.
 */

/** @typedef {import('./chart-core.js').ChartKit} ChartKit */
/** @typedef {import('./chart-core.js').ChartData} ChartData */
/** @typedef {import('./chart-core.js').ChartMark} ChartMark */
/** @typedef {ChartKit['all'][number]} Entry */
/** @typedef {{ size: number, y: number, depth: number, into: Flow[], out: Flow[] }} Place A stage, or the lane a band has on a step it passes over. */
/** @typedef {Place & { name: string, index: number, series?: Entry, value: number }} Stage */
/** @typedef {{ from: Stage, to: Stage, value: number, index: number, child: number, lanes: Place[], start: number, end: number }} Flow */

/**
 * The stages and the bands between them, with a stage's value and its step.
 * @param {Entry[]} all Every series, so that an index holds when one is hidden.
 * @param {Entry[]} shown
 * @param {string[]} hidden
 * @param {Pick<ChartKit, 'real' | 'add'>} kit
 */
function read(all, shown, hidden, { real, add }) {
  /** @type {Map<string, Stage>} */
  const stages = new Map()
  /** @type {Map<number, number>} */
  const places = new Map()
  /** @type {Map<string, number>} */
  const ends = new Map()
  const names = new Set(all.map((series) => series.name))
  // A stage is counted and then its bands, as the data holds them; the ends no series names are counted after.
  let next = 0
  for (const series of all) (places.set(series.index, next), (next += 1 + (series.children?.length ?? 0)))
  for (const series of all) for (const child of series.children ?? []) if (!names.has(child.name) && !ends.has(child.name)) ends.set(child.name, next++)
  const stage = (/** @type {string} */ name, /** @type {number} */ index, /** @type {Entry | undefined} */ series) => {
    const known = stages.get(name)
    if (known) return known
    /** @type {Stage} */
    const made = { name, index, series, value: 0, size: 0, y: 0, depth: 0, into: [], out: [] }
    stages.set(name, made)
    return made
  }
  for (const series of shown) stage(series.name, /** @type {number} */ (places.get(series.index)), series)

  /** @type {Flow[]} */
  const flows = []
  // Whether a stage is reached from another by the bands read so far: a band back to one would close a loop.
  const leads = (/** @type {Stage} */ from, /** @type {Stage} */ to) => {
    const reached = new Set([from])
    for (const each of reached) for (const flow of each.out) reached.add(flow.to)
    return reached.has(to)
  }
  for (const series of shown) {
    const from = /** @type {Stage} */ (stages.get(series.name))
    series.children?.forEach((child, order) => {
      if (!real(child?.value) || child.value <= 0 || hidden.includes(child.name)) return
      const to = stages.get(child.name) ?? stage(child.name, /** @type {number} */ (ends.get(child.name)), undefined)
      if (leads(to, from)) return
      /** @type {Flow} */
      const flow = { from, to, value: child.value, index: /** @type {number} */ (places.get(series.index)) + 1 + order, child: order, lanes: [], start: 0, end: 0 }
      from.out.push(flow)
      to.into.push(flow)
      flows.push(flow)
    })
  }
  const sum = (/** @type {Flow[]} */ list) => list.reduce((total, flow) => add(total, flow.value), 0)
  for (const each of stages.values()) each.value = Math.max(sum(each.into), sum(each.out), real(each.series?.value) ? each.series.value : 0)
  const settle = (/** @type {Stage} */ from) => {
    for (const { to } of from.out) if (to.depth <= from.depth) (to.depth = from.depth + 1), settle(to)
  }
  for (const each of stages.values()) if (!each.into.length) settle(each)
  return { stages: [...stages.values()].filter((each) => each.value > 0), flows }
}

/** @param {ChartKit} kit */
function form({ config, layout, all, shown, format, percent, real, round, span, cut, numbers, add }) {
  const { stages, flows } = read(all, shown, config.hidden ?? [], { real, add })
  layout.radial = true
  if (!stages.length) return
  const last = Math.max(...stages.map((stage) => stage.depth))
  const share = numbers(config.locale, { style: 'percent', maximumFractionDigits: 0 })
  const written = config.words?.flow ?? '{from} to {to}'
  const called = (/** @type {Flow} */ flow) => written.replace(/\{(from|to)\}/g, (_, side) => (side === 'from' ? flow.from.name : flow.to.name))
  const across = (/** @type {number} */ depth) => (last ? depth / last : 0)

  // The stages of each step, and a lane for every band that passes over it.
  /** @type {Place[][]} */
  const columns = Array.from({ length: last + 1 }, (_, depth) => stages.filter((stage) => stage.depth === depth))
  for (const flow of flows) {
    for (let depth = flow.from.depth + 1; depth < flow.to.depth; depth++) {
      /** @type {Place} */
      const lane = { size: 0, y: 0, depth, into: [flow], out: [flow] }
      flow.lanes.push(lane)
      columns[depth].push(lane)
    }
  }
  const lane = (/** @type {Place} */ place) => !('name' in place)
  const amount = (/** @type {Place} */ place) => (lane(place) ? place.into[0].value : /** @type {Stage} */ (place).value)
  // Over each stage stands the line its name is written on, a share of the plot's height; a lane keeps half of it.
  const line = Math.min(0.1, 0.5 / Math.max(...columns.map((column) => column.filter((place) => !lane(place)).length)))
  const above = (/** @type {Place} */ place) => (lane(place) ? line / 2 : line)
  // One unit is as tall everywhere: as tall as the fullest step allows.
  const unit = Math.min(...columns.map((column) => (1 - column.reduce((sum, place) => sum + above(place), 0)) / column.reduce((sum, place) => sum + amount(place), 0)))
  for (const place of columns.flat()) place.size = amount(place) * unit

  // Where a band stands on the step before or after a place: at a lane, or at the stage it leaves or reaches.
  const middle = (/** @type {Place} */ place) => place.y + place.size / 2
  const before = (/** @type {Place} */ place, /** @type {Flow} */ flow) => [flow.from, ...flow.lanes][place.depth - 1 - flow.from.depth]
  const after = (/** @type {Place} */ place, /** @type {Flow} */ flow) => [...flow.lanes, flow.to][place.depth - flow.from.depth]
  /**
   * Where the places a place is joined to on one side stand, each by its band's value: its own where it has none.
   * @param {Place} place @param {'into' | 'out'} side @param {(place: Place) => number} [at]
   */
  const toward = (place, side, at = middle) => {
    const sum = place[side].reduce((total, flow) => total + flow.value, 0)
    return sum ? place[side].reduce((total, flow) => total + at((side === 'into' ? before : after)(place, flow)) * flow.value, 0) / sum : at(place)
  }
  /** Places of one step as near to where they would stand as their neighbors allow, all of them within the plot. */
  const stand = (/** @type {Place[]} */ column, /** @type {(place: Place) => number} */ wish) => {
    const wishes = new Map(column.map((place) => [place, wish(place) - place.size / 2]))
    let edge = 0
    for (const place of column) (place.y = Math.max(/** @type {number} */ (wishes.get(place)), edge + above(place))), (edge = place.y + place.size)
    let foot = 1
    for (const place of [...column].reverse()) (place.y = Math.min(place.y, foot - place.size)), (foot = place.y - above(place))
  }

  // The order down each step. The first keeps the order given; the others are sorted by where their flow comes from
  // and where it goes, back and forth, and the order in which the least of the flow crosses is the one drawn.
  const rank = (/** @type {Place} */ place) => columns[place.depth].indexOf(place)
  const sort = (/** @type {number} */ depth, /** @type {'into' | 'out'} */ side) => {
    const wishes = new Map(columns[depth].map((place) => [place, toward(place, side, rank)]))
    columns[depth].sort((a, b) => /** @type {number} */ (wishes.get(a)) - /** @type {number} */ (wishes.get(b)))
  }
  const crossed = () => {
    let sum = 0
    for (let depth = 0; depth < last; depth++) {
      const joins = flows.filter((flow) => flow.from.depth <= depth && flow.to.depth > depth).map((flow) => {
        const stops = [flow.from, ...flow.lanes, flow.to].slice(depth - flow.from.depth)
        return { from: rank(stops[0]), to: rank(stops[1]), value: flow.value }
      })
      joins.forEach((one, index) => {
        for (const other of joins.slice(index + 1)) if ((one.from - other.from) * (one.to - other.to) < 0) sum += Math.min(one.value, other.value)
      })
    }
    return sum
  }
  for (let depth = 1; depth <= last; depth++) sort(depth, 'into')
  let best = { sum: crossed(), columns: columns.map((column) => [...column]) }
  for (let turn = 0; turn < 4 && best.sum; turn++) {
    for (let depth = last - 1; depth > 0; depth--) sort(depth, 'out')
    for (let depth = 1; depth <= last; depth++) sort(depth, 'into')
    const sum = crossed()
    if (sum < best.sum) best = { sum, columns: columns.map((column) => [...column]) }
  }
  columns.splice(0, columns.length, ...best.columns)

  columns.forEach((column, depth) => {
    // The first step is spread over the plot's middle; each step after it stands where its flow comes from.
    const room = 1 - column.reduce((sum, place) => sum + place.size + above(place), 0)
    let edge = room / 2
    for (const place of column) (place.y = edge + above(place)), (edge = place.y + place.size)
    if (depth) stand(column, (place) => toward(place, 'into'))
  })
  // Back and forth, each time a little nearer to both of its sides, so the bands run as level as they can.
  for (let turn = 0; turn < 6; turn++) {
    for (const column of [...columns].reverse()) stand(column, (place) => (place.out.length ? toward(place, 'out') : middle(place)))
    for (const column of columns) stand(column, (place) => (place.into.length ? toward(place, 'into') : middle(place)))
  }

  // At a stage its bands stand under each other in the order of the places they come from and go to.
  for (const stage of stages) {
    let edge = stage.y
    for (const flow of [...stage.out].sort((a, b) => middle(after(stage, a)) - middle(after(stage, b)))) (flow.start = edge), (edge += flow.value * unit)
    edge = stage.y
    for (const flow of [...stage.into].sort((a, b) => middle(before(stage, a)) - middle(before(stage, b)))) (flow.end = edge), (edge += flow.value * unit)
  }
  /** A band: along its upper edge to where it ends, and back along the lower one, level at every step. */
  const band = (/** @type {Flow} */ flow) => {
    const tall = flow.value * unit
    const stops = [[flow.from.depth, flow.start], ...flow.lanes.map((lane) => [lane.depth, lane.y]), [flow.to.depth, flow.end]].map(([depth, y]) => [across(depth) * 100, y * 100])
    const edge = (/** @type {number[][]} */ points, /** @type {number} */ down) => points.slice(1).map(([x, y], index) => {
      const half = round((points[index][0] + x) / 2)
      return `C${half} ${round(points[index][1] + down)} ${half} ${round(y + down)} ${round(x)} ${round(y + down)}`
    }).join('')
    const [x, y] = stops[stops.length - 1]
    return `M${round(stops[0][0])} ${round(stops[0][1])}${edge(stops, 0)}L${round(x)} ${round(y + tall * 100)}${edge([...stops].reverse(), tall * 100)}Z`
  }
  const lit = [config.highlight ?? []].flat().filter((name) => stages.some((stage) => stage.name === name))
  const dim = (/** @type {string[]} */ ...names) => (lit.length && !names.some((name) => lit.includes(name)) ? ' chart-series-dim' : '')
  const drawn = new Map(flows.map((flow) => [flow, /** @type {ChartMark} */ ({
    kind: 'path',
    classes: `chart-flow${dim(flow.from.name, flow.to.name)}`,
    category: flow.from.series?.category ?? flow.to.series?.category,
    name: called(flow),
    value: `${format(flow.value, flow.from.series)} (${share.format(flow.value / flow.from.value)})`,
    d: band(flow),
  })]))

  for (const stage of [...stages].sort((a, b) => a.index - b.index)) {
    const x = across(stage.depth)
    const value = format(stage.value, stage.series)
    const d = `M${round(x * 100)} ${round(stage.y * 100)}V${round((stage.y + stage.size) * 100)}`
    layout.points.push({
      index: stage.index,
      series: stage.series?.index,
      label: `${stage.name}: ${value}`,
      text: `${stage.name}: ${value}`,
      current: config.current === stage.index,
      x,
      y: stage.y,
      reach: 0,
      hit: null,
      cursor: null,
      marks: [
        { kind: 'path', classes: 'chart-hit chart-hit-line', d },
        // The bands that reach the stage and leave it, drawn over the others while the stage is read.
        ...[...stage.into, ...stage.out].map((flow) => ({ .../** @type {ChartMark} */ (drawn.get(flow)), classes: 'chart-flow chart-flow-joined', value: format(flow.value, flow.from.series) })),
      ],
    })
    // The bar itself stands over every band, or one of another color would tint the half of it that it leaves from.
    const at = percent(x)
    layout.rules.push({ classes: `chart-node${stage.series?.category ? ` category-${stage.series.category}` : ''}`, x1: at, y1: percent(stage.y), x2: at, y2: percent(stage.y + stage.size) })
    for (const flow of stage.out) {
      const mark = /** @type {ChartMark} */ (drawn.get(flow))
      const half = (flow.from.depth + flow.to.depth) / 2
      layout.points.push({
        index: flow.index,
        series: stage.series?.index,
        child: flow.child,
        label: '',
        text: `${mark.name}: ${mark.value}`,
        current: config.current === flow.index,
        x: across(half),
        y: flow.lanes.length ? middle(flow.lanes[Math.floor((flow.lanes.length - 1) / 2)]) : (flow.start + flow.end + flow.value * unit) / 2,
        reach: 0,
        hit: null,
        cursor: null,
        marks: [mark],
      })
    }
  }

  // The names over the stages. A name at the first step begins at its bar and one at the last ends at it; between
  // them it stands over the middle. Two that share a line need the room of both between their steps, and none
  // reaches the next step's bar: from that width of plot, counted in em, each is written whole with its value, then
  // alone, and at the least cut after a word.
  const reach = (/** @type {Stage} */ stage) => (stage.depth === 0 ? [0, 1] : stage.depth === last ? [1, 0] : [0.5, 0.5])
  const needs = (/** @type {Map<Stage, string>} */ texts) => new Map(stages.map((stage) => {
    const [left, right] = reach(stage).map((part) => part * span(/** @type {string} */ (texts.get(stage))))
    let need = last ? (Math.max(left, right) + 0.75) * last : left + right
    for (const other of stages) {
      if (other.depth === stage.depth || Math.abs(other.y - stage.y) >= line) continue
      const wide = span(/** @type {string} */ (texts.get(other)))
      const [start, end] = reach(other)
      need = Math.max(need, ((other.depth > stage.depth ? right + start * wide : left + end * wide) + 0.75) / Math.abs(across(other.depth) - across(stage.depth)))
    }
    return [stage, round(need)]
  }))
  // The narrowest plot is about sixteen em wide: a name is cut to its part of that.
  const room = last ? (16 / last - 0.75) / 1.5 : 16
  const names = new Map(stages.map((stage) => [stage, stage.name]))
  const short = new Map(stages.map((stage) => [stage, cut(stage.name, room)]))
  const whole = new Map(stages.map((stage) => [stage, `${stage.name}  ${format(stage.value, stage.series)}`]))
  const [least, named, valued] = [needs(short), needs(names), needs(whole)]
  // The values come and go together: a chart that writes some of them reads as one that has no others.
  const values = config.values === false ? Infinity : Math.max(...valued.values())
  for (const stage of stages) {
    const classes = `chart-value chart-value-stage${stage.depth === 0 ? ' chart-value-first' : stage.depth === last ? ' chart-value-last' : ''}`
    const write = (/** @type {string} */ text, /** @type {number} */ need, /** @type {number} */ until) => {
      if (need < until) layout.values.push({ text, classes, x: percent(across(stage.depth)), y: percent(stage.y), need, tall: round(line, 4), ...(until === Infinity ? {} : { until }) })
    }
    // A name that is not cut is written from where its neighbors are, once those are cut.
    const name = /** @type {number} */ ((short.get(stage) === stage.name ? least : named).get(stage))
    write(/** @type {string} */ (short.get(stage)), /** @type {number} */ (least.get(stage)), name)
    write(stage.name, name, values)
    if (values !== Infinity) write(/** @type {string} */ (whole.get(stage)), values, Infinity)
  }
}

/**
 * The table: a row to a band, from which stage to which, with its value and its share of the stage it leaves. A
 * stage that gives a value and leads nowhere is a row of its own.
 * @param {ChartData} data
 */
function rows({ series, format, word, name, figure, share, real, add }) {
  const list = /** @type {Entry[]} */ (series)
  const holds = (/** @type {Entry} */ each) => {
    const out = (each.children ?? []).reduce((sum, child) => (real(child?.value) && child.value > 0 ? add(sum, child.value) : sum), 0)
    const into = list.reduce((sum, other) => (other.children ?? []).reduce((all, child) => (child?.name === each.name && real(child.value) && child.value > 0 ? add(all, child.value) : all), sum), 0)
    return Math.max(out, into, real(each.value) ? each.value : 0)
  }
  return {
    columns: [{ name: word('from', 'From'), numeric: false }, { name: word('to', 'To'), numeric: false }, { name: word('value', 'Value'), numeric: true }, { name: word('share', 'Share'), numeric: true }],
    rows: list.flatMap((each) => {
      const write = (/** @type {number} */ value) => format(value, each)
      const whole = holds(each)
      if (!each.children?.length) return real(each.value) ? [[name(each.name), name(null), figure(each.value, write), share(NaN)]] : []
      return each.children.map((child) => [name(each.name), name(child?.name), figure(child?.value, write), share(real(child?.value) && child.value >= 0 && whole ? child.value / whole : NaN)])
    }),
  }
}

export const chartSankey = Object.assign(form, { types: ['sankey'], palette: /** @type {const} */ ('never'), rows })
