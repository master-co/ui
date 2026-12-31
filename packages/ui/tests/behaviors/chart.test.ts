import { test } from 'node:test'
import assert from '../assert.ts'
import { dom } from './dom.ts'
import { chart, chartCsv, chartForms, chartLayout, chartMarkup, chartRows, chartSync, type ChartConfig } from '../../behaviors/chart.js'
import { check, createIndex } from '../../check/index.js'
import { contracts, utilities } from '../support.ts'

const week = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const regions = [
  { name: 'Tokyo', values: [42, 58, 36, 71, 64, 22, 18] },
  { name: 'Osaka', values: [30, 44, 28, 49, 78, 91, 66] },
]

type Layout = ReturnType<typeof chartLayout>
/** The names under the plot, each a tick with the width of plot it needs. */
const under = (layout: Layout) => layout.ticks.filter(tick => tick.classes.includes('chart-tick-x') && tick.need !== undefined)
/** The names written under a plot so many em wide, as the stylesheet reads `--chart-need` and `--chart-until`. */
const written = (layout: Layout, plot: number) => under(layout).filter(tick => tick.need! <= plot && (tick.until === undefined || plot < tick.until)).map(tick => tick.text)
/** The names that give way first: those that need the widest plot. */
const first = (layout: Layout) => under(layout).filter((tick, _, all) => tick.need === Math.max(...all.map(other => other.need!))).map(tick => tick.text)

test('chartLayout: the scale runs between round numbers, with a tick at each round step', () => {
  const layout = chartLayout({ type: 'bar', labels: week, series: [regions[0]] })
  assert.deepEqual(layout.ticks.filter(tick => tick.classes.includes('chart-tick-y')).map(tick => tick.text), ['0', '20', '40', '60', '80'])
  assert.deepEqual(layout.grid.map(line => line.y1), ['100%', '75%', '50%', '25%', '0%'])
  assert.equal(layout.grid[0].base, true, 'the hairline at zero is the baseline')
  assert.equal(layout.gutter, 2, 'the room beside the plot is as wide as the widest figure')

  const fixed = chartLayout({ type: 'bar', labels: week, series: [regions[0]], max: 100 })
  assert.deepEqual(fixed.ticks.filter(tick => tick.classes.includes('chart-tick-y')).map(tick => tick.text), ['0', '25', '50', '75', '100'], 'a given end is kept, and a quarter is a round step of a hundred')
  assert.deepEqual(chartLayout({ type: 'bar', labels: week, series: [regions[0]], max: 100, ticks: 5 }).ticks.filter(tick => tick.classes.includes('chart-tick-y')).map(tick => tick.text), ['0', '20', '40', '60', '80', '100'])

  const large = chartLayout({ type: 'line', labels: ['a', 'b'], series: [{ name: 'Requests', values: [12000, 48000] }] })
  assert.deepEqual(large.ticks.filter(tick => tick.classes.includes('chart-tick-y')).map(tick => tick.text), ['0', '10K', '20K', '30K', '40K', '50K'], 'a scale that reaches 10,000 is written compact')

  const y = (config: Parameters<typeof chartLayout>[0]) => chartLayout(config).ticks.filter(tick => tick.classes.includes('chart-tick-y')).map(tick => tick.text)
  assert.deepEqual(y({ type: 'bar', labels: ['a', 'b', 'c'], series: [{ name: 'Invoices', values: [0, 2, 1] }] }), ['0', '1', '2'], 'counts are not marked between whole numbers')
  assert.deepEqual(y({ type: 'line', labels: ['a', 'b', 'c'], series: [{ name: 'Hours', values: [0, 1.5, 1] }] }), ['0', '0.5', '1', '1.5'], 'a value between whole numbers keeps the finer steps')
  const nothing = chartLayout({ type: 'bar', labels: ['a', 'b', 'c'], series: [{ name: 'Invoices', values: [0, 0, 0] }] })
  assert.deepEqual(nothing.ticks.filter(tick => tick.classes.includes('chart-tick-y')).map(tick => tick.text), ['0'], 'nothing but zeros is marked at zero alone')
  assert.deepEqual(nothing.grid.map(line => line.y1), ['100%'], 'the baseline is the one hairline, at the foot of the plot')

  const bare = chartLayout({ type: 'bar', labels: week, series: [regions[0]], axis: false })
  assert.equal(bare.gutter, 0, 'with no figures the plot takes the whole width')
  assert.equal(bare.grid.length, 5, 'the hairlines stay')

  const below = chartLayout({ type: 'bar', labels: ['a', 'b'], series: [{ name: 'Net', values: [12, -8] }] })
  assert.equal(below.grid.find(line => line.base)?.y1, '60%', 'the baseline is where zero is, not the foot of the plot')
  assert.match(below.points[1].marks[0].classes, /chart-bar-down/)
})

test('chartLayout: one series is ink, several take the categories in a fixed order, and a named category is kept', () => {
  assert.equal(chartLayout({ type: 'line', labels: week, series: [regions[0]] }).paths[0].category, undefined)
  const two = chartLayout({ type: 'line', labels: week, series: regions })
  assert.deepEqual(two.paths.map(path => path.category), ['blue', 'orange'])
  assert.deepEqual(two.legend.map(key => [key.name, key.category, key.mark]), [['Tokyo', 'blue', 'chart-key-mark chart-key-line'], ['Osaka', 'orange', 'chart-key-mark chart-key-line']])
  const named = chartLayout({ type: 'bar', labels: week, series: [{ ...regions[0], category: 'teal' }] })
  assert.equal(named.points[0].marks[0].category, 'teal')
  assert.equal(named.legend.length, 0, 'one series needs no legend')
  const hidden = chartLayout({ type: 'line', labels: week, series: regions, hidden: ['Tokyo'] })
  assert.deepEqual(hidden.paths.map(path => path.category), ['orange'], 'a series keeps its color when another is hidden')
  assert.deepEqual(hidden.legend.map(key => key.hidden), [true, false])
  assert.deepEqual(hidden.hidden, ['Tokyo'])
})

test('chartLayout: a line runs from edge to edge, a gap parts it, and each point says its values', () => {
  const layout = chartLayout({ type: 'line', label: 'Latency', labels: week, series: [regions[0], { name: 'Osaka', values: [30, 44, null, 49, 78, 91, 66] }], curve: 'linear' })
  assert.equal(layout.points.length, 7)
  assert.equal(layout.points[0].x, 0)
  assert.equal(layout.points[6].x, 1)
  assert.equal(layout.points[0].text, 'Mon: Tokyo 42, Osaka 30')
  assert.equal(layout.points[2].text, 'Wed: Tokyo 36', 'a missing value is not said')
  assert.equal(layout.points[2].marks.length, 1)
  assert.equal(layout.paths[1].d.match(/M/g)?.length, 2, 'the line breaks at the gap')
  assert.match(layout.paths[0].d, /^M0 58L16\.67 42L/)
  assert.deepEqual(layout.points[0].cursor, { x1: '0%', y1: '0', x2: '0%', y2: '100%' })
  // Every name begins at its place and carries it, so the stylesheet slides it back along its own width: the
  // first begins at the plot's start and the last ends at its end.
  assert.ok(under(layout).every(tick => tick.classes === 'chart-tick chart-tick-x chart-tick-start'))
  assert.deepEqual(under(layout).map(tick => tick.at), [[0, 1], [0.1667, 1], [0.3333, 1], [0.5, 1], [0.6667, 1], [0.8333, 1], [1, 1]])
  assert.ok(under(chartLayout({ type: 'bar', labels: week, series: [regions[0]] })).every(tick => tick.classes === 'chart-tick chart-tick-x'), 'under bars a name is centered on its band')
})

test('chartLayout: a smooth line never passes a value, and a step turns halfway', () => {
  const smooth = chartLayout({ type: 'line', labels: week, series: [{ name: 'Load', values: [0, 100, 100, 0, 0, 50, 50] }], max: 100 })
  const numbers = smooth.paths[0].d.match(/-?\d+(\.\d+)?/g)!.map(Number)
  const ys = numbers.filter((_, index) => index % 2 === 1)
  assert.ok(ys.every(y => y >= 0 && y <= 100), 'no control point leaves the scale')
  const step = chartLayout({ type: 'line', labels: ['a', 'b'], series: [{ name: 'Load', values: [0, 100] }], curve: 'step', max: 100 })
  assert.equal(step.paths[0].d, 'M0 100H50V0H100')
})

test('chartLayout: a period still running is hatched, the line into and out of it is dashed, and its name says so', () => {
  const whole = chartLayout({ type: 'line', labels: ['a', 'b', 'c', 'd', 'e'], series: [{ name: 'Sign-ups', values: [1, 3, 2, 5, 4] }] })
  const line = chartLayout({ type: 'line', labels: ['a', 'b', 'c', 'd', 'e'], series: [{ name: 'Sign-ups', values: [1, 3, 2, 5, 4] }], partial: 2 })
  assert.deepEqual(line.paths.map(path => path.classes), ['chart-line', 'chart-line chart-line-partial'])
  const steps = (d: string) => d.split(/(?=[MC])/).filter(step => step.startsWith('C'))
  assert.deepEqual([...steps(line.paths[0].d), ...steps(line.paths[1].d)].sort(), steps(whole.paths[0].d).sort(), 'the two pens draw the one curve between them')
  assert.equal(line.paths[1].d.match(/M/g)?.length, 1, 'the steps into and out of the point are one dashed stroke')
  assert.equal(line.paths[0].d.match(/M/g)?.length, 2, 'the solid line stops before it and goes on after it')
  assert.equal(line.points[2].label, 'c (so far)')
  assert.equal(line.points[2].text, 'c (so far): 2')
  assert.equal(line.points[1].label, 'b', 'only the period still running says so')

  const last = chartLayout({ type: 'line', labels: ['Nov', 'Dec'], series: [{ name: 'Revenue', values: [4, 2] }], partial: 1, curve: 'linear', max: 4 })
  assert.deepEqual(last.paths.map(path => path.d), ['M0 0L100 50'], 'with two points, the only step is dashed')
  assert.match(last.paths[0].classes, /chart-line-partial/)

  const bars = chartLayout({ type: 'bar', labels: ['Nov', 'Dec'], series: [{ name: 'Revenue', values: [40, 24] }], partial: 1, words: { partial: 'até agora' } })
  assert.doesNotMatch(bars.points[0].marks[0].classes, /chart-bar-partial/)
  assert.match(bars.points[1].marks[0].classes, /chart-bar-partial/)
  assert.equal(bars.points[1].text, 'Dec (até agora): 24', 'the words are in the page\'s language')
  // A language that brackets another way gives the whole name, with the label put where `{label}` stands.
  const named = chartLayout({ type: 'bar', labels: ['11 月', '12 月'], series: [{ name: '營收', values: [40, 24] }], partial: 1, words: { partial: '{label}（至今）' } })
  assert.equal(named.points[0].label, '11 月', 'only the period still running is named so')
  assert.equal(named.points[1].label, '12 月（至今）')
  assert.equal(named.points[1].text, '12 月（至今）: 24')
  assert.equal(chartLayout({ type: 'line', labels: ['$& Nov', '$1 Dec'], series: [{ name: 'Revenue', values: [4, 2] }], partial: 1, words: { partial: 'So far: {label}, {label}' } }).points[1].label, 'So far: $1 Dec, $1 Dec', 'the label is put in as it is, wherever it stands')

  const gap = chartLayout({ type: 'line', labels: ['a', 'b', 'c'], series: [{ name: 'Sign-ups', values: [1, 2, null] }], partial: 2 })
  assert.deepEqual(gap.paths.map(path => path.classes), ['chart-line'], 'a period with no value yet leaves the line whole')
  const far = chartLayout({ type: 'line', labels: ['a', 'b'], series: [{ name: 'Sign-ups', values: [1, 2] }], partial: 9 })
  assert.deepEqual(far.paths.map(path => path.classes), ['chart-line'], 'an index past the labels changes nothing')
})

test('chartLayout: an area closes on the baseline, and a stacked one on the area under it', () => {
  const area = chartLayout({ type: 'area', labels: ['a', 'b', 'c'], series: [{ name: 'Web', values: [10, 20, 10] }], curve: 'linear', max: 20 })
  assert.deepEqual(area.paths.map(path => path.kind), ['area', 'line'])
  assert.equal(area.paths[0].d, 'M0 50L50 0L100 50L100 100L50 100L0 100Z')
  const stacked = chartLayout({ type: 'area', stacked: true, labels: ['a', 'b'], series: [{ name: 'Web', values: [10, 10] }, { name: 'App', values: [10, 30] }], curve: 'linear', max: 40 })
  assert.equal(stacked.paths[1].d, 'M0 50L100 0L100 75L0 75Z', 'the second area stands on the first')
  assert.match(stacked.paths[0].classes, /chart-area-stacked/)
  assert.equal(stacked.points[1].text, 'b: Web 10, App 30', 'a point says each value, not the running total')
})

test('chartLayout: bars stand in bands, side by side or stacked, and only the outermost of a stack is turned', () => {
  const grouped = chartLayout({ type: 'bar', labels: ['Q1', 'Q2'], series: [{ name: 'Plan', values: [40, 60] }, { name: 'Actual', values: [30, 80] }], max: 80 })
  const [plan, actual] = grouped.points[0].marks
  assert.equal(plan.height, '50%')
  assert.equal(plan.y, '50%')
  assert.ok(parseFloat(actual.x!) > parseFloat(plan.x!) + parseFloat(plan.width!), 'the second bar stands after the first, with a space')
  assert.equal(grouped.points[0].hit && 'width' in grouped.points[0].hit && grouped.points[0].hit.width, '50%', 'the pointer lands on the whole band')

  const stacked = chartLayout({ type: 'bar', stacked: true, labels: ['a'], series: [{ name: 'Low', values: [10] }, { name: 'High', values: [30] }, { name: 'None', values: [0] }], max: 40 })
  const marks = stacked.points[0].marks
  assert.deepEqual(marks.map(mark => mark.name), ['None', 'High', 'Low'], 'a stack is read from its top')
  assert.match(marks[2].classes, /chart-bar-inner/)
  assert.doesNotMatch(marks[1].classes, /chart-bar-inner/, 'a bar of nothing over it does not take the turned end')
  assert.equal(marks[1].y, '0%')
  assert.equal(marks[1].height, '75%')

  const across = chartLayout({ type: 'bar', horizontal: true, values: true, labels: ['/guide/installation', '/a'], series: [{ name: 'Visitors', values: [4820, 412] }] })
  assert.match(across.points[0].marks[0].classes, /chart-bar-across/)
  assert.equal(across.points[0].marks[0].x, '0%')
  assert.equal(across.gutter, 18, 'the names stand beside the rows, and a long one is cut')
  assert.equal(across.tail, 5)
  assert.deepEqual(across.values.map(value => value.text), ['4,820', '412'])
  assert.match(across.values[0].classes, /chart-value-across/)
})

test('chartLayout: a dozen names at most stand under the plot, and they give way by halves as it narrows', () => {
  const month = chartLayout({ type: 'bar', labels: Array.from({ length: 30 }, (_, index) => `Nov ${index + 1}`), series: [{ name: 'Requests', values: Array.from({ length: 30 }, (_, index) => index) }] })
  const names = under(month)
  assert.deepEqual(names.map(tick => tick.text).slice(0, 3), ['Nov 1', 'Nov 4', 'Nov 7'])
  assert.equal(names.length, 10)
  assert.equal(month.points.length, 30, 'every bar is still a point')
  assert.deepEqual(written(month, 60), names.map(tick => tick.text), 'a wide plot writes all ten')
  assert.deepEqual(written(month, 30), ['Nov 1', 'Nov 7', 'Nov 13', 'Nov 19', 'Nov 25'], 'a narrower one every other')
  assert.deepEqual(written(month, 16), ['Nov 1', 'Nov 13', 'Nov 25'], 'then every other of those')
  assert.deepEqual(written(month, 8), ['Nov 1', 'Nov 25'])
  assert.deepEqual(written(month, 5), ['Nov 1'], 'the first is the last to go')
  assert.ok(names.every(tick => tick.until === undefined), 'a short name has one form')
})

test('chartLayout: the name of a period still running, or of the current one, is not the one that gives way', () => {
  const labels = ['6 Oct', '13 Oct', '20 Oct', '27 Oct', '3 Nov', '10 Nov', '17 Nov', '24 Nov']
  const series = [{ name: 'Builds', values: [12, 18, 15, 21, 19, 24, 22, 9] }]
  assert.deepEqual(first(chartLayout({ type: 'line', labels, series })), ['13 Oct', '27 Oct', '10 Nov', '24 Nov'], 'every other name gives way, counted from the first')
  assert.deepEqual(first(chartLayout({ type: 'line', labels, partial: 7, series })), ['6 Oct', '20 Oct', '3 Nov', '17 Nov'], 'counted from the week still running, its name stays')
  assert.deepEqual(first(chartLayout({ type: 'bar', labels, current: 7, series })), ['6 Oct', '20 Oct', '3 Nov', '17 Nov'])
  assert.deepEqual(first(chartLayout({ type: 'line', labels, partial: 6, series })), ['13 Oct', '27 Oct', '10 Nov', '24 Nov'], 'a point the first count keeps changes nothing')
  assert.deepEqual(written(chartLayout({ type: 'line', labels, partial: 7, series }), 4), ['24 Nov'], 'and it is the last name left')
  // Thirty-one days, three apart, are counted from the day still running too.
  const month = chartLayout({ type: 'bar', labels: Array.from({ length: 31 }, (_, index) => `Dec ${index + 1}`), partial: 30, series: [{ name: 'Orders', values: Array.from({ length: 31 }, (_, index) => index) }] })
  assert.deepEqual(written(month, 16), ['Dec 7', 'Dec 19', 'Dec 31'])
})

test('chartLayout: names under the plot never meet, whatever its width', () => {
  // The names of one width, placed as the stylesheet places them: along a line each slides back along its own
  // width by its share of the plot; under bars each is centered on its band and held inside the plot. A letter
  // and a digit are taken as .62em here and a space or a mark as .34em, wider than the theme's face sets them; a
  // browser test measures the names as they are set.
  const meet = (layout: Layout, plot: number, edges: boolean) => {
    const boxes = under(layout).filter(tick => tick.need! <= plot && (tick.until === undefined || plot < tick.until)).map((tick) => {
      const wide = [...tick.text].reduce((sum, character) => sum + (/[\s:.,]/.test(character) ? 0.34 : 0.62), 0)
      const start = edges ? tick.at![0] * (plot - wide) : Math.min(Math.max(tick.at![0] * plot - wide / 2, 0), plot - wide)
      return { text: tick.text, start, end: start + wide }
    })
    assert.ok(boxes.length > 0, `a plot ${plot}em wide writes a name`)
    assert.ok(boxes[0].start >= 0 && boxes.at(-1)!.end <= plot + 0.001, `no name leaves a plot ${plot}em wide`)
    return boxes.some((box, index) => index > 0 && box.start < boxes[index - 1].end)
  }
  const hours = Array.from({ length: 24 }, (_, index) => `${String(index).padStart(2, '0')}:00`)
  const days = Array.from({ length: 31 }, (_, index) => `Dec ${index + 1}`)
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  for (const labels of [week, months, hours, days]) {
    const series = [{ name: 'Requests', values: labels.map((_, index) => index) }]
    for (const type of ['line', 'bar'] as const) {
      const layout = chartLayout({ type, labels, series })
      for (let plot = 6; plot <= 110; plot += 0.5) assert.equal(meet(layout, plot, type === 'line'), false, `${labels.length} names under a ${type} chart ${plot}em wide`)
    }
  }
})

test('chartLayout: long names are cut before any gives way, and the point says the whole name', () => {
  const labels = ['Research and development', 'Sales and marketing', 'Customer success', 'General and administrative', 'Infrastructure', 'People operations']
  const layout = chartLayout({ type: 'bar', labels, series: [{ name: 'Spend', values: [42, 31, 18, 12, 27, 9] }] })
  assert.deepEqual(written(layout, 90), labels, 'a wide plot writes them whole')
  assert.deepEqual(written(layout, 60), ['Research and…', 'Sales and…', 'Customer success', 'General and…', 'Infrastructure', 'People operations'], 'a narrower one cuts those with no room, after a word, and leaves whole a name that stands beside a short neighbor')
  assert.deepEqual(written(layout, 40), ['Research…', 'Sales…', 'Customer…', 'General…', 'Infrastru…', 'People…'], 'then all of them, shorter: a first word that fits is kept whole, and only a word with no room is cut inside')
  assert.deepEqual(written(layout, 24), ['Research…', 'Customer…', 'Infrastru…'], 'and only then every other gives way')
  assert.deepEqual(written(layout, 14), ['Research…', 'Infrastru…'])
  for (let plot = 6; plot <= 120; plot += 0.5) assert.equal(new Set(written(layout, plot).map(text => text.slice(0, 5))).size, written(layout, plot).length, `one form of a name at ${plot}em`)
  assert.deepEqual(layout.points.map(point => point.label), labels, 'every point keeps its whole name for the readout')
  assert.match(layout.points[0].text, /^Research and development: /)
  assert.match(chartMarkup(layout), /<text class="chart-tick chart-tick-x" x="8\.333%" y="100%" style="--chart-x: 0\.0833; --chart-y: 1; --chart-need: [\d.]+; --chart-until: [\d.]+">Research and…<\/text>/)
  const across = chartLayout({ type: 'bar', horizontal: true, labels, series: [{ name: 'Spend', values: [42, 31, 18, 12, 27, 9] }] })
  assert.deepEqual(across.ticks.filter(tick => tick.classes.includes('chart-tick-y')).map(tick => tick.text), ['Research and deve…', 'Sales and marketi…', 'Customer success', 'General and admin…', 'Infrastructure', 'People operations'], 'bars that run across write every name beside its bar')
})

test('chartLayout: a pie\'s slices are shares of the whole, parted by a gap and turned at their corners', () => {
  const pie = chartLayout({ type: 'pie', label: 'Browsers', series: [{ name: 'Chrome', value: 75 }, { name: 'Safari', value: 25 }, { name: 'None', value: 0 }] })
  assert.equal(pie.classes, 'chart-plot chart-plot-radial')
  assert.equal(pie.radial, true)
  assert.equal(pie.points.length, 2, 'a slice of nothing is not drawn')
  assert.equal(pie.points[0].text, 'Chrome: 75 (75%)')
  assert.deepEqual(pie.legend.map(key => key.value), ['75%', '25%', '0%'])
  assert.deepEqual(pie.points.map(point => point.marks[0].category), ['blue', 'orange'])
  assert.match(pie.points[0].marks[0].d!, /^M[\d.-]+ [\d.-]+A1\.8 1\.8/, 'the slice begins with its turned corner')
  assert.ok(pie.points[0].x > 0.5 && pie.points[1].x < 0.5, 'the readout stands on the slice')

  const whole = chartLayout({ type: 'donut', series: [{ name: 'All', value: 10 }], hole: 0.6 })
  assert.equal(whole.points[0].marks[0].d, 'M0 -50A50 50 0 1 1 0 50A50 50 0 1 1 0 -50M0 -30A30 30 0 1 0 0 30A30 30 0 1 0 0 -30', 'one slice is a whole ring, its hole drawn the other way')
  assert.deepEqual(whole.center, { value: '' }, 'a donut keeps its middle for the readout')
})

test('chartLayout: rings fill from the top to their share, each inside the one before', () => {
  const rings = chartLayout({ type: 'rings', series: [{ name: 'Move', value: 50 }, { name: 'Stand', value: 12, max: 12 }, { name: 'Rest', value: 0 }], center: { value: '50%', label: 'Move' } })
  assert.deepEqual(rings.points.map(point => point.marks.map(mark => mark.kind)), [['track', 'arc'], ['track', 'arc'], ['track']])
  assert.equal(rings.points[0].text, 'Move: 50 / 100')
  assert.equal(rings.points[1].marks[1].d, rings.points[1].marks[0].d, 'a full ring is the whole circle')
  assert.equal(rings.points[2].marks[0].name, 'Rest', 'a ring of nothing is still read from its track')
  const [outer, inner] = rings.points.map(point => Number(/A([\d.]+)/.exec(point.marks[0].d!)![1]))
  assert.ok(inner < outer)
  assert.deepEqual(rings.center, { value: '50%', label: 'Move' })
})

test('chartLayout: a ring over its whole says so in numbers and marks how far round it has gone again', () => {
  const rings = chartLayout({ type: 'rings', series: [{ name: 'Move', value: 130 }, { name: 'Stand', value: 12, max: 12 }, { name: 'Steps', value: 25000, max: 10000 }] })
  assert.deepEqual(rings.points.map(point => point.text), ['Move: 130 / 100 (130%)', 'Stand: 12 / 12', 'Steps: 25,000 / 10,000 (250%)'])
  assert.deepEqual(rings.points.map(point => point.marks.map(mark => mark.classes)), [['chart-track', 'chart-arc', 'chart-dot'], ['chart-track', 'chart-arc'], ['chart-track', 'chart-arc', 'chart-dot']])
  assert.equal(rings.points[0].marks[1].value, '130 / 100', 'the readout says the value against the whole')
  assert.deepEqual(rings.legend.map(key => key.value), ['130 / 100', '12', '25,000 / 10,000'])
  const [dot, twice] = [rings.points[0].marks[2], rings.points[2].marks[2]]
  assert.ok(Number(dot.cx) > 0 && Number(dot.cy) > 0, 'three tenths round again, the dot stands just past the first quarter')
  assert.deepEqual([twice.cx, Number(twice.cy) < 0], [0, true], 'twice the whole and more, it is back at the top')
  assert.equal(dot.name, undefined, 'the dot adds no row to the readout')
})

test('chartLayout: a figure in the middle that is a function says the sum of what is shown', () => {
  const series = [{ name: 'Photos', value: 4 }, { name: 'Video', value: 2 }, { name: 'Mail', value: 1.5 }]
  const center = { value: (total: number) => `${total} GB`, label: 'Used' }
  assert.deepEqual(chartLayout({ type: 'donut', series, center }).center, { value: '7.5 GB', label: 'Used' })
  assert.deepEqual(chartLayout({ type: 'donut', series, center, hidden: ['Video'] }).center, { value: '5.5 GB', label: 'Used' }, 'it follows the legend')
  assert.equal(chartLayout({ type: 'donut', series, center, hidden: ['Photos', 'Video', 'Mail'] }).center, null, 'and goes with the last slice')
  assert.deepEqual(chartLayout({ type: 'rings', series, center }).center, { value: '7.5 GB', label: 'Used' })
  assert.deepEqual(chartLayout({ type: 'sunburst', series: [{ name: 'Mobile', children: [{ name: 'iOS', value: 30 }, { name: 'Android', value: 20 }] }, { name: 'Desktop', value: 50 }], center: { value: total => String(total) }, hidden: ['Desktop'] }).center, { value: '50' })
  assert.match(chartMarkup({ type: 'donut', series, center }), /<p class="chart-center-value">7\.5 GB<\/p><p class="chart-center-label">Used<\/p>/)
})

test('chartLayout: a point that is a series keeps its index when the legend hides another', () => {
  const parts = [{ name: 'Chrome', value: 58 }, { name: 'None', value: 0 }, { name: 'Safari', value: 24 }, { name: 'Firefox', value: 9 }]
  for (const type of ['pie', 'donut', 'waffle', 'funnel', 'treemap', 'rings'] as const) {
    const all = chartLayout({ type, series: parts })
    const fewer = chartLayout({ type, series: parts, hidden: ['Chrome'], current: 3 })
    const index = (layout: Layout, name: string) => layout.points.find(point => point.text.startsWith(name))!
    assert.deepEqual([index(all, 'Safari').index, index(all, 'Safari').series, index(fewer, 'Safari').index, index(fewer, 'Firefox').series], [2, 2, 2, 3], type)
    assert.equal(index(fewer, 'Firefox').current, true, `${type}: current is counted the same way`)
  }
  const lines = { labels: ['2019', '2024'], series: [{ name: 'Chrome', values: [50, 60] }, { name: 'Edge', values: [10, 11] }, { name: 'Opera', values: [10, 10] }] }
  for (const type of ['slope', 'bump'] as const) assert.deepEqual(chartLayout({ type, ...lines, hidden: ['Chrome'] }).points.map(point => [point.label, point.index, point.series]), [['Edge', 1, 1], ['Opera', 2, 2]], type)
  assert.deepEqual(chartLayout({ type: 'box', series: [{ name: 'Tokyo', values: [1, 2, 3] }, { name: 'Osaka', values: [2, 3, 4] }], hidden: ['Tokyo'] }).points.map(point => [point.index, point.series]), [[1, 1]])
  const sun = { type: 'sunburst' as const, series: [{ name: 'Mobile', children: [{ name: 'iOS', value: 30 }, { name: 'Other', value: 0 }, { name: 'Android', value: 20 }] }, { name: 'Desktop', value: 50, children: [{ name: 'Windows', value: 30 }, { name: 'macOS', value: 20 }] }] }
  assert.deepEqual(chartLayout(sun).points.map(point => [point.index, point.series, point.child]), [[0, 0, undefined], [1, 0, 0], [3, 0, 2], [4, 1, undefined], [5, 1, 0], [6, 1, 1]], 'a sunburst counts a part and then its children, as the data holds them')
  assert.deepEqual(chartLayout({ ...sun, hidden: ['Mobile'] }).points.map(point => [point.index, point.series, point.child]), [[4, 1, undefined], [5, 1, 0], [6, 1, 1]])
  const dots = { type: 'scatter' as const, series: [{ name: 'API', points: [{ x: 1, y: 2 }, { x: 2, y: 3 }] }, { name: 'Pages', points: [{ x: 2, y: 1 }] }] }
  assert.deepEqual(chartLayout({ ...dots, hidden: ['API'] }).points.map(point => [point.index, point.series]), [[2, 1]])
  const cells = chartLayout({ type: 'heatmap', labels: ['09', '12'], series: [{ name: 'Mon', values: [0, 10] }, { name: 'Tue', values: [null, 5] }], hidden: ['Mon'] })
  assert.deepEqual(cells.points.map(point => [point.index, point.series]), [[2, 1], [3, 1]])
  assert.equal(chartLayout({ type: 'bar', labels: week, series: regions }).points[0].series, undefined, 'a step of a scale holds every series and belongs to none')
  assert.match(chartMarkup({ type: 'pie', series: parts, hidden: ['Chrome'] }), /<g class="chart-point" role="listitem" aria-label="Safari: 24 \(72\.7%\)" data-label="" data-series="2" style="[^"]*--chart-index: 2">/)
  assert.match(chartMarkup(sun), /data-series="0" data-child="2"/)
})

test('chartLayout: two lines or areas are named where they end, so none is told by its color alone', () => {
  const labels = ['Mon', 'Tue', 'Wed']
  const series = [{ name: 'API', values: [10, 20, 40] }, { name: 'Pages', values: [30, 35, 39] }]
  const ends = (config: ChartConfig) => chartLayout({ labels, max: 40, ...config }).values.filter(value => value.classes.includes('chart-value-name')).map(value => [value.text, value.x, value.y])
  assert.deepEqual(ends({ type: 'line', series }), [['API', '100%', '0%'], ['Pages', '100%', '9%']], 'two that would meet are parted')
  assert.equal(chartLayout({ type: 'line', labels, series }).tail, 5, 'the plot leaves them their room')
  assert.equal(chartLayout({ type: 'line', labels, series, hidden: ['Pages'] }).tail, 5, 'and keeps its width as the legend hides one')
  assert.deepEqual(ends({ type: 'area', stacked: true, max: 80, series }), [['Pages', '100%', '25.625%'], ['API', '100%', '75%']], 'a layer of a stack is named at its middle')
  assert.deepEqual(ends({ type: 'line', series: [{ name: 'API', values: [10, 20, null] }, series[1]] }), [['API', '50%', '50%'], ['Pages', '100%', '2.5%']], 'one that ends sooner is named after its last point')
  assert.deepEqual(ends({ type: 'line', series, names: false }), [])
  assert.deepEqual(ends({ type: 'line', series: [series[0]] }), [], 'one line is what the title says')
  assert.deepEqual(ends({ series: [series[0], { ...series[1], type: 'line' }] }), [], 'and a line over bars is told by its form')
})

test('chartLayout: the dots of several series take a shape each, and so do their keys', () => {
  const series = ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((name, index) => ({ name, points: [{ x: index, y: index }] }))
  const drawn = (config: ChartConfig) => {
    const layout = chartLayout(config)
    return [layout.points.map(point => point.marks[0].classes.replace(/^chart-dot ?/, '')), layout.legend.map(key => key.mark.replace(/^chart-key-mark chart-key-dot ?/, ''))]
  }
  assert.deepEqual(drawn({ type: 'scatter', series }), [
    ['', 'chart-dot-hollow', 'chart-dot-diamond', 'chart-dot-diamond chart-dot-hollow', 'chart-dot-square', 'chart-dot-square chart-dot-hollow', ''],
    ['', 'chart-key-hollow', 'chart-key-diamond', 'chart-key-diamond chart-key-hollow', 'chart-key-square', 'chart-key-square chart-key-hollow', ''],
  ])
  assert.deepEqual(drawn({ type: 'scatter', series: series.slice(0, 2), hidden: ['a'] })[0], ['chart-dot-hollow'], 'a series keeps its shape as the legend hides another')
  assert.deepEqual(drawn({ type: 'scatter', series: [series[1]] })[0], [''], 'one series is round')
  assert.match(chartMarkup({ type: 'scatter', series: series.slice(0, 3) }), /<rect class="chart-dot chart-dot-diamond category-teal" x="100%" y="0%" width="8" height="8"/)
  const radar = chartLayout({ type: 'radar', labels: ['x', 'y', 'z'], series: [{ name: 'a', values: [1, 2, 3] }, { name: 'b', values: [2, 2, 2] }] })
  assert.deepEqual(radar.points[0].marks.map(mark => mark.classes), ['chart-dot', 'chart-dot chart-dot-hollow'], 'the corners of a radar\'s shapes are marked')
})

test('chartLayout: a radar has a spoke to each name, a shape to each series and a point to each spoke', () => {
  const radar = chartLayout({ type: 'radar', max: 100, labels: ['Speed', 'Size', 'Docs', 'Safety'], series: [{ name: '2.4', values: [100, 50, 0, 50] }, { name: '2.3', values: [50, 50, 50, 50] }] })
  assert.equal(radar.classes, 'chart-plot chart-plot-radar')
  assert.deepEqual(radar.paths.map(path => path.kind), ['web', 'shape', 'shape'])
  assert.equal(radar.paths[1].d, 'M0 -40L20 0L0 0L-20 0Z')
  assert.equal(radar.points.length, 4)
  assert.equal(radar.points[0].text, 'Speed: 2.4 100, 2.3 50')
  assert.ok(radar.points[0].hit && 'd' in radar.points[0].hit)
  const names = radar.ticks.filter(tick => !tick.classes.includes('chart-tick-scale'))
  assert.deepEqual(names.map(tick => tick.text), ['Speed', 'Size', 'Docs', 'Safety'])
  assert.match(names[1].classes, /chart-tick-start/, 'a name to the right begins at its place')
  assert.match(names[3].classes, /chart-tick-end/)
  assert.deepEqual(radar.ticks.filter(tick => tick.classes.includes('chart-tick-scale')).map(tick => tick.text), ['25', '50', '75'])
  assert.ok(radar.ticks.every(tick => Boolean(tick.over) === tick.classes.includes('chart-tick-scale')), 'only the figures of the scale stand among the marks')
  // An outline passes the figures wherever its value falls: they are written after the canvas, over the outlines.
  const markup = chartMarkup({ type: 'radar', max: 100, labels: ['Speed', 'Size', 'Docs', 'Safety'], series: [{ name: '2.4', values: [100, 50, 0, 50] }] })
  assert.ok(markup.indexOf('Speed</text>') < markup.indexOf('class="chart-canvas"'), 'a name around the web is written under the marks')
  assert.ok(markup.indexOf('>75</text>') > markup.lastIndexOf('</svg><g aria-hidden="true">'), 'a figure of the scale is written over them')
})

test('chartLayout: a scatter scales both ways around its points, and every dot is a point', () => {
  const scatter = chartLayout({ type: 'scatter', series: [{ name: 'API', points: [{ x: 12, y: 38, label: 'GET /users' }, { x: 81, y: 171 }] }] })
  assert.equal(scatter.points.length, 2)
  assert.equal(scatter.points[0].text, 'GET /users, API: 12, 38')
  assert.equal(scatter.points[0].label, 'GET /users')
  assert.ok(scatter.points[0].hit && 'r' in scatter.points[0].hit && scatter.points[0].hit.r === 12, 'the pointer lands on more than the dot')
  assert.deepEqual(scatter.ticks.filter(tick => tick.classes.includes('chart-tick-x')).map(tick => tick.text), ['0', '20', '40', '60', '80', '100'])
  assert.equal(scatter.legend.length, 0)
  assert.equal(chartLayout({ type: 'scatter', series: [{ name: 'A', points: [] }, { name: 'B', points: [] }] }).legend[0].mark, 'chart-key-mark chart-key-dot')
})

test('chartForms: the core draws only the forms it is given', async () => {
  const core = await import('../../behaviors/chart-core.js')
  const { chartCartesian } = await import('../../behaviors/chart-cartesian.js')
  assert.equal(typeof core.chartCore, 'function')
  assert.deepEqual(chartCartesian.types, ['line', 'area', 'bar'])
  assert.ok(core.chartForms(chartCartesian).includes('line'), 'taking a form returns the types that can be drawn')
})

test('chartLayout: stacks as shares of a whole, and a stream around its middle', () => {
  const whole = chartLayout({ type: 'bar', stacked: 'percent', labels: ['a', 'b'], series: [{ name: 'Free', values: [1, 3] }, { name: 'Pro', values: [3, 1] }] })
  assert.deepEqual(whole.ticks.filter(tick => tick.classes.includes('chart-tick-y')).map(tick => tick.text), ['0%', '25%', '50%', '75%', '100%'])
  assert.equal(whole.points[0].text, 'a: Free 1 (25%), Pro 3 (75%)', 'a value is said with its share')
  assert.deepEqual(whole.points[0].marks.map(mark => [mark.name, mark.y, mark.height]), [['Pro', '0%', '75%'], ['Free', '75%', '25%']])

  const stream = chartLayout({ type: 'area', stacked: 'stream', labels: ['a', 'b', 'c'], series: [{ name: 'Rock', values: [2, 4, 2] }, { name: 'Jazz', values: [2, 4, 2] }], curve: 'linear' })
  assert.deepEqual(stream.paths.map(path => path.kind), ['area', 'area'], 'a stream has no edges between its layers')
  assert.equal(stream.ticks.some(tick => tick.classes.includes('chart-tick-y')), false, 'and no scale: its thickness is the value')
  assert.equal(stream.paths[0].d, 'M0 50L50 50L100 50L100 75L50 100L0 75Z', 'the first layer hangs under the middle line')
  assert.equal(stream.points[1].marks[0].cy, '75%', 'a point is marked in the middle of its layer')
})

test('chartLayout: what a value may be is a band around a line and a whisker on a bar', () => {
  const line = chartLayout({ type: 'line', labels: ['a', 'b'], series: [{ name: 'Sessions', values: [10, 20], low: [5, 10], high: [15, 30] }], curve: 'linear', max: 40 })
  assert.deepEqual(line.paths.map(path => path.kind), ['band', 'line'])
  assert.equal(line.paths[0].d, 'M0 62.5L100 25L100 75L0 87.5Z')
  assert.equal(line.points[0].text, 'a: 10 (5–15)')
  const bar = chartLayout({ type: 'bar', labels: ['a'], series: [{ name: 'Score', values: [20], low: [10], high: [30] }], max: 40 })
  const whisker = bar.points[0].marks.find(mark => mark.classes === 'chart-whisker')!
  assert.deepEqual([whisker.kind, whisker.y1, whisker.y2], ['line', '75%', '25%'])
  assert.equal(bar.points[0].y, 0.25, 'the readout clears the whisker, not only the bar')
})

test('chartLayout: a lollipop is a stem with a dot at the value', () => {
  const layout = chartLayout({ type: 'bar', mark: 'lollipop', labels: ['a', 'b'], series: [{ name: 'Median', values: [10, 20] }], max: 20 })
  assert.deepEqual(layout.points[1].marks.map(mark => [mark.kind, mark.classes]), [['line', 'chart-stem'], ['dot', 'chart-dot']])
  assert.deepEqual([layout.points[1].marks[0].y1, layout.points[1].marks[0].y2, layout.points[1].marks[1].cy], ['100%', '0%', '0%'])
  assert.equal(layout.points[1].marks[1].value, '20', 'the dot carries the value for the readout')
})

test('chartLayout: a bubble is as large in area as its size, and the largest are drawn first', () => {
  const layout = chartLayout({ type: 'scatter', series: [{ name: 'Markets', points: [{ x: 1, y: 1, size: 25, label: 'Small' }, { x: 2, y: 2, size: 100, label: 'Large' }] }] })
  assert.deepEqual(layout.points.map(point => [point.label, point.marks[0].size, point.marks[0].classes]), [['Large', 20, 'chart-dot chart-dot-bubble'], ['Small', 10, 'chart-dot chart-dot-bubble']])
  assert.equal(layout.points[1].text, 'Small, Markets: 1, 1, 25')
  assert.ok(layout.points[0].hit && 'r' in layout.points[0].hit && layout.points[0].hit.r === 24)
})

test('chartLayout: a waterfall walks from its first figure to its sum', () => {
  const layout = chartLayout({ type: 'waterfall', total: 'June', values: true, labels: ['January', 'Sales', 'Refunds'], series: [{ name: 'Cash', values: [400, 200, -100] }], max: 800 })
  assert.deepEqual(layout.points.map(point => point.text), ['January: 400', 'Sales: +200 (600)', 'Refunds: -100 (500)', 'June: 500'])
  assert.deepEqual(layout.points.map(point => point.marks[0].classes), ['chart-bar', 'chart-bar chart-bar-rise', 'chart-bar chart-bar-down chart-bar-fall', 'chart-bar'])
  assert.deepEqual(layout.points.map(point => [point.marks[0].y, point.marks[0].height]), [['50%', '50%'], ['25%', '25%'], ['25%', '12.5%'], ['37.5%', '62.5%']])
  assert.equal(layout.paths[0].classes, 'chart-link')
  assert.equal(layout.paths[0].d.match(/M/g)?.length, 3, 'a hairline carries each bar\'s end to the next')
  assert.deepEqual(layout.values.map(value => value.text), ['400', '+200', '-100', '500'])
})

test('chartLayout: a range is a bar between two values and a dumbbell two dots on a stem; neither starts at zero', () => {
  const range = chartLayout({ type: 'range', labels: ['a', 'b'], series: [{ name: 'Tokyo', ranges: [[10, 20], [30, 15]] }], min: 10, max: 30 })
  assert.deepEqual(range.points.map(point => point.text), ['a: 10–20', 'b: 15–30'])
  assert.deepEqual(range.points.map(point => [point.marks[0].classes, point.marks[0].y, point.marks[0].height]), [['chart-bar chart-bar-floating', '50%', '50%'], ['chart-bar chart-bar-floating', '0%', '75%']])
  assert.equal(range.grid.some(line => line.base), false, 'a scale that does not start at zero has no baseline')

  const dumbbell = chartLayout({ type: 'dumbbell', horizontal: true, labels: ['Design'], series: [{ name: '2019', values: [60] }, { name: '2024', values: [80] }], min: 40, max: 80 })
  assert.deepEqual(dumbbell.points[0].marks.map(mark => [mark.kind, mark.classes, mark.cx ?? `${mark.x1} ${mark.x2}`]), [['line', 'chart-stem', '50% 100%'], ['dot', 'chart-dot', '50%'], ['dot', 'chart-dot chart-dot-hollow', '100%']])
  assert.equal(dumbbell.points[0].text, 'Design: 2019 60, 2024 80')
  assert.deepEqual(dumbbell.legend.map(key => key.mark), ['chart-key-mark chart-key-dot', 'chart-key-mark chart-key-dot chart-key-hollow'])
})

test('chartLayout: a slope is a line to a series, named at its last end, and its labels are kept apart', () => {
  const layout = chartLayout({ type: 'slope', labels: ['2019', '2024'], series: [{ name: 'Chrome', values: [50, 60] }, { name: 'Edge', values: [10, 11] }, { name: 'Opera', values: [10, 10] }] })
  assert.equal(layout.radial, true, 'the points stand in the canvas, where a line is a path')
  assert.equal(layout.stretch, true)
  assert.deepEqual(layout.points.map(point => point.text), ['Chrome: 2019 50, 2024 60', 'Edge: 2019 10, 2024 11', 'Opera: 2019 10, 2024 10'])
  assert.deepEqual(layout.points[0].marks.map(mark => mark.classes), ['chart-hit chart-hit-line', 'chart-line', 'chart-knot', 'chart-knot'])
  assert.deepEqual(layout.points[0].marks.slice(2).map(mark => [mark.name, mark.value]), [['2019', '50'], ['2024', '60']])
  const last = layout.values.filter(value => value.classes.includes('chart-value-across'))
  assert.deepEqual(last.map(value => value.text), ['60  Chrome', '11  Edge', '10  Opera'])
  const ys = last.map(value => parseFloat(value.y))
  assert.ok(ys[2] - ys[1] >= 7.4, 'two ends that would meet are nudged apart')
  assert.ok(ys[2] <= 94, 'and the lowest is not pushed past the foot of the lines, off the plot')
  const crowded = chartLayout({ type: 'slope', labels: ['2019', '2024'], series: [50, 3, 2, 1, 0].map((value, at) => ({ name: `S${at}`, values: [value, value] })) })
  const feet = crowded.values.filter(value => value.classes.includes('chart-value-across')).map(value => parseFloat(value.y))
  assert.ok(Math.max(...feet) <= 94, `every label stays on the plot: ${feet}`)
  assert.ok(feet.every((y, at) => at === 0 || y - feet[at - 1] >= 7.4), `and they stay apart: ${feet}`)
  assert.equal(layout.gutter, 2)
  assert.equal(layout.tail, 9)
})

test('chartLayout: a bump ranks the series at each label', () => {
  const layout = chartLayout({ type: 'bump', labels: ['Q1', 'Q2'], series: [{ name: 'Atlas', values: [90, 100] }, { name: 'Beacon', values: [140, 80] }] })
  assert.deepEqual(layout.points.map(point => point.text), ['Atlas: Q1 2, Q2 1', 'Beacon: Q1 1, Q2 2'])
  assert.equal(layout.points[0].marks[1].d, 'M0 75C50 75 50 25 100 25', 'from rank to rank the line leaves and arrives level')
  assert.deepEqual(layout.ticks.filter(tick => tick.classes.includes('chart-tick-y')).map(tick => tick.text), ['1', '2'])
  assert.deepEqual(layout.values.map(value => [value.text, value.y]), [['Atlas', '25%'], ['Beacon', '75%']])
  assert.equal(layout.points[0].marks[2].value, '2 (90)', 'a knot says its rank and the value behind it')
  assert.equal(chartLayout({ type: 'bump', ascending: true, labels: ['Q1'], series: [{ name: 'Atlas', values: [90] }, { name: 'Beacon', values: [140] }] }).points[0].text, 'Atlas: Q1 1')
})

test('chartLayout: a marimekko\'s columns are as wide as their totals', () => {
  const layout = chartLayout({ type: 'marimekko', labels: ['Americas', 'Asia'], series: [{ name: 'Hardware', values: [30, 10] }, { name: 'Software', values: [30, 30] }] })
  const [first, second] = layout.points
  assert.ok(Math.abs(parseFloat(first.marks[0].width!) / parseFloat(second.marks[0].width!) - 1.5) < 0.01, '60 against 40')
  assert.equal(first.text, 'Americas: Hardware 30 (50%), Software 30 (50%)')
  assert.equal(first.label, 'Americas: 60 (60%)', 'the readout\'s title says the column\'s share of the whole')
  assert.deepEqual(second.marks.map(mark => [mark.name, mark.y, mark.height, mark.classes]), [['Software', '0%', '75%', 'chart-bar'], ['Hardware', '75%', '25%', 'chart-bar chart-bar-inner']])
})

test('chartLayout: a histogram sorts readings into bins between round numbers', () => {
  const layout = chartLayout({ type: 'histogram', bins: 4, series: [{ name: 'Requests', values: [0, 1, 9, 10, 11, 25, 39, 40] }] })
  assert.deepEqual(layout.points.map(point => point.text), ['0–10: 3', '10–20: 2', '20–30: 1', '30–40: 2'], 'an edge belongs to the bin it begins, and the last bin holds its upper edge')
  assert.deepEqual(layout.points.map(point => [point.marks[0].x, point.marks[0].width]), [['0%', '25%'], ['25%', '25%'], ['50%', '25%'], ['75%', '25%']])
  assert.equal(layout.points[0].marks[0].classes, 'chart-bar chart-bar-bin')
  assert.deepEqual(layout.ticks.filter(tick => tick.classes.includes('chart-tick-x')).map(tick => tick.text), ['0', '10', '20', '30', '40'])
})

test('chartLayout: a histogram leaves no reading out: its ends run on to a round step, and its scales grow to hold what is beyond them', () => {
  const edges = (layout: Layout) => layout.ticks.filter(tick => tick.classes.includes('chart-tick-x')).map(tick => tick.text)
  const count = (layout: Layout) => layout.points.reduce((sum, point) => sum + Number(point.marks[0].value), 0)
  const readings = [0, 1, 5, 9, 11, 12, 13, 13.5, 14]
  const tail = chartLayout({ type: 'histogram', bins: 4, xMin: 0, xMax: 14, series: [{ name: 'Builds', values: readings }] })
  assert.deepEqual(tail.points.map(point => point.text), ['0–5: 2', '5–10: 2', '10–15: 5'], 'an end between two steps runs on to the next, so the last bin is a whole one')
  assert.deepEqual(tail.points.map(point => point.marks[0].width), ['33.333%', '33.333%', '33.333%'], 'every bin is as wide as the others')
  assert.equal(count(tail), readings.length, 'and every reading is counted')
  const beyond = chartLayout({ type: 'histogram', bins: 5, xMin: 4, xMax: 10, max: 2, series: [{ name: 'Builds', values: [...readings, 26] }] })
  assert.deepEqual([edges(beyond).at(0), edges(beyond).at(-1)], ['0', '30'], 'the scale grows past a given end to hold a reading beyond it')
  assert.equal(count(beyond), readings.length + 1)
  assert.ok(Math.max(...beyond.ticks.filter(tick => tick.classes.includes('chart-tick-y')).map(tick => Number(tick.text))) >= Math.max(...beyond.points.map(point => Number(point.marks[0].value))), 'and past max to hold a count above it')
  assert.ok(beyond.points.every(point => parseFloat(point.marks[0].height!) <= 100 && parseFloat(point.marks[0].y!) >= 0))
  const held = chartLayout({ type: 'histogram', bins: 10, xMin: 0, xMax: 20, max: 100, ticks: 2, series: [{ name: 'Builds', values: readings }] })
  assert.deepEqual([edges(held).length, edges(held).at(-1)], [11, '20'], 'ends on a step, and a max above every count, are kept, so two histograms share a scale')
  assert.deepEqual(held.ticks.filter(tick => tick.classes.includes('chart-tick-y')).map(tick => tick.text), ['0', '50', '100'])
})

test('chartLayout: the figures of a scale that runs across give way as names do, the finest step first', () => {
  const layout = chartLayout({ type: 'histogram', bins: 15, xMin: 0, xMax: 15, series: [{ name: 'Builds', values: [1, 2, 3, 14.5] }] })
  const figures = layout.ticks.filter(tick => tick.classes.includes('chart-tick-x'))
  assert.equal(figures.length, 16, 'every edge is written once')
  assert.ok(figures.every(tick => tick.classes === 'chart-tick chart-tick-x' && tick.at && tick.need !== undefined && tick.until === undefined), 'centered on its edge and held inside the plot, with the plot it needs; a figure is never cut')
  assert.deepEqual(written(layout, 60).length, 16)
  assert.deepEqual(written(layout, 30), ['0', '2', '4', '6', '8', '10', '12', '14'], 'the odd minutes give way together')
  assert.deepEqual(written(layout, 10), ['0', '10'], 'then all but the tens, so what is left is a scale of round numbers')
  assert.deepEqual(written(layout, 2), ['0'])
  for (let plot = 4; plot <= 80; plot += 0.5) {
    const boxes = figures.filter(tick => tick.need! <= plot).map((tick) => {
      const wide = tick.text.length * 0.64
      const start = Math.min(Math.max(tick.at![0] * plot - wide / 2, 0), plot - wide)
      return [start, start + wide]
    })
    assert.ok(boxes.every((box, index) => !index || box[0] >= boxes[index - 1][1] + 0.39), `no two figures meet under a plot ${plot}em wide`)
  }
  const scatter = chartLayout({ type: 'scatter', series: [{ name: 'API', points: [{ x: 12, y: 38 }, { x: 81, y: 171 }] }] })
  assert.deepEqual(written(scatter, 40), ['0', '20', '40', '60', '80', '100'])
  assert.deepEqual(written(scatter, 8), ['0', '100'], 'a scatter\'s scale across is thinned the same way')
  assert.equal(chartLayout({ type: 'histogram', series: [] }).ticks.length, 0, 'figures are not names: with nothing to draw they go')
})

test('chartLayout: a reference is a dashed line at a value with its label beside it, and each point says which side it is on', () => {
  const layout = chartLayout({ type: 'bar', label: 'Deployments', labels: week, series: [regions[0]], references: [{ value: 50, label: 'Target 50' }] })
  assert.deepEqual(layout.rules[0], { classes: 'chart-rule', x1: '0', y1: '37.5%', x2: '100%', y2: '37.5%' }, 'across the whole plot, at its value on the scale')
  // The label ends at the line's end and stands over it, in the stretch past the last tall bar: a stretch long
  // enough for it from a plot 19.6em wide. It carries that width, and under it the line's key is written instead,
  // over the plot at its end, after a sample of the line.
  assert.deepEqual(layout.values, [{ text: 'Target 50', classes: 'chart-note', x: '100%', y: '37.5%', need: 19.6 }, { text: 'Target 50', classes: 'chart-note chart-note-key', x: '0', y: '0', room: 5.13, until: 19.6 }])
  assert.deepEqual(layout.rules[1], { classes: 'chart-rule chart-rule-key', x1: '0', y1: '0', x2: '1.25em', y2: '0', room: 6.78, until: 19.6 }, 'the sample stands before the key, as far from the plot\'s end as the key is long')
  // A stretch that is clear in the narrowest plot carries nothing, and has no key.
  const clear = chartLayout({ type: 'line', labels: week, series: [{ name: 'Low', values: [10, 10, 10, 10, 10, 10, 10] }], min: 0, max: 100, references: [{ value: 60, label: 'Target 60' }] })
  assert.deepEqual([clear.rules, clear.values], [[{ classes: 'chart-rule', x1: '0', y1: '40%', x2: '100%', y2: '40%' }], [{ text: 'Target 60', classes: 'chart-note', x: '100%', y: '40%' }]])
  // With no stretch of the line clear at any width, only the key is written. Two keys stand side by side, the
  // one that is written in the widest plots at the end. A line down the plot ends under them, so they stand a
  // line higher and its own label stays on it, in the first line: a line is never read up through a key.
  const full = chartLayout({ type: 'histogram', bins: 4, series: [{ name: 'Builds', values: [1, 1, 1, 3, 3, 3, 5, 5, 5, 7, 7, 7] }], references: [{ value: 1, label: 'Floor 1' }, { value: 2, label: 'Target 2' }, { at: 7, label: 'Slow' }] })
  assert.deepEqual(full.values, [{ text: 'Floor 1', classes: 'chart-note chart-note-key chart-note-high', x: '0', y: '0', room: 3.78 }, { text: 'Target 2', classes: 'chart-note chart-note-key chart-note-high', x: '0', y: '0', room: 10.92 }, { text: 'Slow', classes: 'chart-note chart-note-over', x: '87.5%', y: '0%' }])
  assert.deepEqual(full.rules.filter(rule => rule.classes === 'chart-rule chart-rule-key').map(rule => [rule.room, rule.until]), [[5.43, undefined], [12.57, undefined]])
  assert.equal(layout.label, 'Deployments; Target 50', 'the plot\'s name says it')
  assert.deepEqual(layout.points.map(point => point.text), ['Mon: 42, below Target 50', 'Tue: 58, above Target 50', 'Wed: 36, below Target 50', 'Thu: 71, above Target 50', 'Fri: 64, above Target 50', 'Sat: 22, below Target 50', 'Sun: 18, below Target 50'])
  assert.equal(chartLayout({ type: 'bar', labels: week, series: [regions[0]], references: [{ value: 58, label: 'Target' }] }).points[1].text, 'Tue: 58', 'a value on the line is neither side of it')

  // The scale grows to hold a reference, as it does a value.
  const far = chartLayout({ type: 'bar', labels: week, series: [regions[0]], references: [{ value: 120, label: 'Quota 120', tone: 'danger' }] })
  assert.deepEqual(far.ticks.filter(tick => tick.classes.includes('chart-tick-y')).map(tick => tick.text).at(-1), '125')
  assert.equal(far.rules[0].classes, 'chart-rule chart-rule-danger')
  assert.equal(far.rules[0].y1, '4%')

  // With several series, which is above the line is read value by value: the sentences stay as they were.
  const two = chartLayout({ type: 'line', label: 'Requests', labels: week, series: regions, references: [{ value: 60, label: 'Target 60' }] })
  assert.equal(two.points[0].text, 'Mon: Tokyo 42, Osaka 30')
  assert.equal(two.label, 'Requests; Target 60')

  // In another tongue the words are the page's, with the label put where it reads.
  const words = chartLayout({ type: 'bar', labels: week, series: [regions[0]], references: [{ value: 50, label: '目標 50' }], words: { above: '高於{label}', below: '低於{label}' } })
  assert.deepEqual(words.points.slice(0, 2).map(point => point.text), ['Mon: 42, 低於目標 50', 'Tue: 58, 高於目標 50'])

  // A reference with no label, or with no place, is not drawn: a line nothing names is a line nobody can read.
  const none = chartLayout({ type: 'bar', labels: week, series: [regions[0]], references: [{ value: 50, label: '' }, { label: 'Nowhere' }, { at: 'Never', label: 'No such day' }] })
  assert.deepEqual([none.rules.length, none.values.length, none.label], [0, 0, ''])
})

test('chartLayout: a reference is a band between two values, or a line at a label, and its label keeps clear of the marks', () => {
  const layout = chartLayout({ type: 'line', label: 'Latency', labels: week, series: [{ name: 'Tokyo', values: [182, 195, 240, 310, 262, 201, 188] }], references: [{ from: 150, to: 250, label: 'Normal range' }, { at: 'Thu', label: 'Deploy' }] })
  assert.deepEqual(layout.paths[0], { kind: 'band', classes: 'chart-band', d: 'M0 37.5H100V62.5H0Z' }, 'the band is the first path, behind every mark')
  assert.deepEqual(layout.rules.at(-1), { classes: 'chart-rule', x1: '50%', y1: '0', x2: '50%', y2: '100%' }, 'a line down the plot at the label')
  // The band's label stands over its edge at the start, where the series is low, from a plot 21.6em wide; its key
  // is a swatch of the wash, a line higher: in the narrowest plots it would stand at the top end of the line at Thu.
  assert.deepEqual(layout.values.filter(value => value.text === 'Normal range'), [{ text: 'Normal range', classes: 'chart-note chart-note-start', x: '0%', y: '37.5%', need: 21.6 }, { text: 'Normal range', classes: 'chart-note chart-note-key chart-note-high', x: '0', y: '0', room: 6.93, until: 21.6 }])
  assert.equal(layout.rules[0].classes, 'chart-rule chart-rule-key chart-rule-wash')
  // Where the series rises past the band's top, its label reads from inside, under the edge, in a halo of the wash.
  const inside = chartLayout({ type: 'line', label: 'Latency', labels: week, series: [{ name: 'Tokyo', values: [182, 195, 240, 310, 262, 201, 188] }], references: [{ from: 150, to: 250, label: 'Normal range' }, { at: 'Wed', label: 'Release' }, { value: 300, label: 'Limit 300 ms', tone: 'danger' }] })
  assert.equal(inside.values.find(value => value.text === 'Normal range')?.classes, 'chart-note chart-note-start chart-note-under chart-note-wash')
  assert.equal(layout.points[3].label, 'Thu (Deploy)', 'the point there says it with its name')
  assert.equal(layout.points[3].text, 'Thu (Deploy): 310, above Normal range')
  assert.deepEqual(layout.points.map(point => point.text.split(', ')[1]), ['within Normal range', 'within Normal range', 'within Normal range', 'above Normal range', 'above Normal range', 'within Normal range', 'within Normal range'])
  assert.equal(layout.label, 'Latency; Normal range; Deploy')
  const note = layout.values.find(value => value.text === 'Deploy')!
  assert.deepEqual([note.classes, note.x, note.y, note.until], ['chart-note chart-note-start chart-note-over', '50%', '0%', undefined], 'over the plot, from the top end of its line: the line crosses every row, so no place beside it is free of them. It stays on its line at every width, and the key is the one that stands a line higher')
  // Wherever the series runs, and near the plot's end the label ends at the line instead of beginning at it.
  const high = chartLayout({ type: 'line', labels: week, series: [{ name: 'Up', values: [99, 99, 99, 99, 99, 99, 99] }], min: 0, max: 100, references: [{ at: 'Thu', label: 'Deploy' }, { at: 'Sun', label: 'Freeze' }] })
  assert.deepEqual(high.values.map(value => [value.classes, value.x, value.y]), [['chart-note chart-note-start chart-note-over', '50%', '0%'], ['chart-note chart-note-over', '100%', '0%']])
  assert.equal(chartLayout({ type: 'line', labels: week, series: [regions[0]], references: [{ at: 3, label: 'Deploy' }] }).rules[0].x1, '50%', 'a label is named by its index too')

  // Bars that run across: the value's line runs down the plot, and the label stands at the end no bar reaches.
  const across = chartLayout({ type: 'bar', horizontal: true, labels: ['Platform', 'Data', 'Web'], series: [{ name: 'Spend', values: [6900, 4300, 900] }], references: [{ value: 5000, label: 'Budget' }] })
  assert.deepEqual(across.rules, [{ classes: 'chart-rule', x1: '62.5%', y1: '0', x2: '62.5%', y2: '100%' }])
  assert.deepEqual(across.values.map(value => [value.classes, value.x, value.y]), [['chart-note chart-note-over', '62.5%', '0%']], 'over the first row, ending at the line: the side that holds it in the narrowest plot')
  assert.equal(across.points[0].text, 'Platform: 6,900, above Budget')

  // A histogram's median stands among the readings, and the bin that holds it says so.
  const builds = chartLayout({ type: 'histogram', label: 'Build time', bins: 5, series: [{ name: 'Builds', values: [1, 2, 2, 3, 3, 3, 4, 4, 8, 9] }], references: [{ at: 3, label: 'Median 3' }] })
  assert.deepEqual(builds.rules, [{ classes: 'chart-rule', x1: '30%', y1: '0', x2: '30%', y2: '100%' }])
  assert.deepEqual(builds.points.map(point => point.label), ['0–2', '2–4 (Median 3)', '4–6', '6–8', '8–10'])
  assert.equal(chartLayout({ type: 'histogram', bins: 5, series: [{ name: 'Builds', values: [1, 2, 3] }], references: [{ at: 12, label: 'Limit 12' }] }).rules.length, 1, 'the scale grows to hold a reference past every reading')

  // A scatter takes a value up the plot and a place across it.
  const scatter = chartLayout({ type: 'scatter', series: [{ name: 'API', points: [{ x: 12, y: 38 }, { x: 81, y: 171 }] }], references: [{ value: 100, label: 'Budget 100 ms' }, { at: 50, label: 'Half' }] })
  assert.deepEqual(scatter.rules.filter(rule => !rule.classes.includes('chart-rule-key')).map(rule => [rule.x1, rule.y1, rule.x2, rule.y2]), [['0', '50%', '100%', '50%'], ['50%', '0', '50%', '100%']])

  // Shares of a whole and a stream have no scale a value stands on.
  assert.equal(chartLayout({ type: 'area', stacked: 'percent', labels: week, series: regions, references: [{ value: 50, label: 'Half' }] }).rules.length <= 1, true)
  assert.equal(chartLayout({ type: 'pie', series: regions.map(region => ({ name: region.name, value: region.values[0] })), references: [{ value: 50, label: 'Half' }] }).rules.length, 0, 'a form with no scale draws none')
})

test('chartLayout: a label of a line down the plot stands over it, and a bar\'s value never stands on a line', () => {
  // Bars that run across with their values written: the line of a value runs down every row.
  const spend = { type: 'bar', horizontal: true, values: true, labels: ['Design', 'Build', 'Run', 'Ads'], series: [{ name: 'Spend', values: [4300, 5200, 900, 4800] }] } as const
  const budget = chartLayout({ ...spend, references: [{ value: 5000, label: 'Budget 5,000' }] })
  assert.deepEqual(budget.rules, [{ classes: 'chart-rule', x1: '83.333%', y1: '0', x2: '83.333%', y2: '100%' }])
  assert.deepEqual(budget.values.at(-1), { text: 'Budget 5,000', classes: 'chart-note chart-note-over', x: '83.333%', y: '0%' }, 'the label ends at the line where beginning at it has no room, over the plot: the room is the body\'s, kept by the stylesheet for a chart-note-over')
  // A value before the line carries how far the line is and the room it needs: the stylesheet writes it past the
  // line where the plot gives it less. One past the line, or far before it, carries nothing.
  assert.deepEqual(budget.values.slice(0, 4).map(value => [value.text, value.x, value.rule, value.room]), [['4,300', '71.667%', 0.1167, 3.9], ['5,200', '86.667%', undefined, undefined], ['900', '15%', undefined, undefined], ['4,800', '80%', 0.0333, 3.9]])
  assert.match(chartMarkup({ ...spend, references: [{ value: 5000, label: 'Budget 5,000' }] }), /<text class="chart-value chart-value-across" x="71.667%" y="12.5%" style="--chart-rule: 0.1167; --chart-room: 3.9">4,300<\/text>/)
  assert.ok(chartLayout(spend).values.every(value => value.rule === undefined), 'with no reference no value carries any')
  // A band down the plot is labelled the same way, from its near edge.
  assert.deepEqual(chartLayout({ ...spend, references: [{ from: 1000, to: 3000, label: 'Usual' }] }).values.at(-1), { text: 'Usual', classes: 'chart-note chart-note-start chart-note-over', x: '16.667%', y: '0%' })

  // Bars that stand: a value under the line of a value steps over it, by a share of the plot's height.
  const deploys = { type: 'bar', values: true, labels: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'], series: [{ name: 'Deploys', values: [42, 58, 36, 47, 61] }] } as const
  const target = chartLayout({ ...deploys, references: [{ value: 50, label: 'Target 50' }] })
  assert.deepEqual(target.values.slice(0, 5).map(value => [value.text, value.rule, value.room]), [['42', 0.1, 1.75], ['58', undefined, undefined], ['36', 0.175, 1.75], ['47', 0.0375, 1.75], ['61', undefined, undefined]])
  // Its label stands on no bar and no value, not where the 36 or the 47 may step over the line: between the two,
  // from the width of plot at which that stretch holds it, and as the line's key in a narrower one.
  assert.deepEqual(target.values.slice(5), [{ text: 'Target 50', classes: 'chart-note chart-note-start', x: '52.533%', y: '37.5%', need: 41.05 }, { text: 'Target 50', classes: 'chart-note chart-note-key', x: '0', y: '0', room: 5.13, until: 41.05 }])
  // The label of a line down the plot shares the line of room with the values over the bars, and stands a line
  // higher where one of them is under it.
  const marks = chartLayout({ ...deploys, max: 64, references: [{ at: 'Wed', label: 'Release' }, { at: 'Fri', label: 'Freeze' }] })
  assert.deepEqual(marks.values.slice(5).map(value => [value.text, value.classes, value.x]), [['Release', 'chart-note chart-note-start chart-note-over', '50%'], ['Freeze', 'chart-note chart-note-over chart-note-high', '90%']], 'over a short bar on the values\' line, over the tallest a line above its value')
  // A line at a bar's own place would run through the middle of its value, which has no side to step to: the
  // line is drawn in two parts, down to over the value and from the bar's end on, or in one where the value
  // stands at the top of the plot.
  assert.ok(marks.values.slice(0, 5).every(value => value.rule === undefined))
  // The part over the value ends at the bar's end and carries the room the value takes: the stylesheet moves it
  // up by that, in em, inside the plot's own box, so the gap is the value's at any size of plot.
  assert.deepEqual(marks.rules, [{ classes: 'chart-rule chart-rule-before', x1: '50%', y1: '0', x2: '50%', y2: '43.75%', room: 1.75, frame: true }, { classes: 'chart-rule', x1: '50%', y1: '43.75%', x2: '50%', y2: '100%' }, { classes: 'chart-rule chart-rule-before', x1: '90%', y1: '0', x2: '90%', y2: '4.688%', room: 1.75, frame: true }, { classes: 'chart-rule', x1: '90%', y1: '4.688%', x2: '90%', y2: '100%' }])
  const row = chartLayout({ type: 'bar', horizontal: true, values: true, labels: ['Platform', 'Data', 'Web'], series: [{ name: 'Spend', values: [6900, 4300, 900] }], references: [{ at: 'Web', label: 'Frozen' }] })
  assert.deepEqual(row.rules, [{ classes: 'chart-rule', x1: '0', y1: '83.333%', x2: '11.25%', y2: '83.333%' }, { classes: 'chart-rule chart-rule-after', x1: '11.25%', y1: '83.333%', x2: '100%', y2: '83.333%', room: 3.22, frame: true }], 'along a row it stops at the bar\'s end and goes on past the value, by the value\'s room')
  assert.match(chartMarkup({ type: 'bar', horizontal: true, values: true, labels: ['Platform', 'Data', 'Web'], series: [{ name: 'Spend', values: [6900, 4300, 900] }], references: [{ at: 'Web', label: 'Frozen' }] }), /<svg class="chart-rule-frame" width="100%" height="100%"><line class="chart-rule chart-rule-after" x1="11.25%" y1="83.333%" x2="100%" y2="83.333%" style="--chart-room: 3.22"\/><\/svg><text class="chart-value/, 'the moved part is drawn in the plot\'s own box, which cuts it at the plot\'s edge')
  assert.equal(chartLayout({ type: 'bar', labels: ['Mon', 'Tue'], series: [{ name: 'Deploys', values: [42, 58] }], references: [{ at: 'Tue', label: 'Release' }] }).rules.length, 1, 'with no value written the line is whole')
  // Two labels over the plot keep clear of each other as well.
  const close = chartLayout({ type: 'line', labels: ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i'], series: [{ name: 'Up', values: [1, 2, 3, 4, 5, 6, 7, 8, 9] }], references: [{ at: 'd', label: 'Incident began' }, { at: 'e', label: 'Rolled back' }] })
  assert.deepEqual(close.values.map(value => [value.classes, value.until]), [['chart-note chart-note-start chart-note-over', undefined], ['chart-note chart-note-start chart-note-over chart-note-high', 62.56]], 'the second is a line higher until the plot is 62.56em wide, where the first ends before it begins')
  // A key never stands at the top end of a line down the plot while that line's label is in the first line. Here
  // the key of `Target 50` would stand over the line at Sat, whose label would then be a line higher with the key
  // between it and its line: the key is the one a line higher from a plot 17.4em wide, where `Freeze` comes down
  // to its line, clear of the value beside it. In a narrower plot `Freeze` is a line higher over that value
  // anyway, and the key keeps the first line: the two change places at one width. `Release` is always a line
  // higher, over its own bar's value, and ends at its line, clear of the key.
  const pair = chartLayout({ type: 'bar', values: true, labels: week, series: [{ name: 'Deployments', values: [42, 58, 36, 71, 64, 22, 49] }], references: [{ value: 50, label: 'Target 50' }, { at: 'Thu', label: 'Release' }, { at: 'Sat', label: 'Freeze' }] })
  assert.deepEqual(pair.values.filter(value => value.classes.includes('chart-note-over')).map(value => [value.text, value.classes, value.until]), [['Release', 'chart-note chart-note-over chart-note-high', undefined], ['Freeze', 'chart-note chart-note-over chart-note-high', 17.4]])
  assert.deepEqual(pair.values.filter(value => value.classes.includes('chart-note-key')).map(value => [value.classes, value.until, value.need]), [['chart-note chart-note-key chart-note-high', 52.3, 17.4]])
  assert.deepEqual(pair.rules.filter(rule => rule.classes.includes('chart-rule-key')).map(rule => [rule.until, rule.need]), [[52.3, 17.4]], 'its sample rises with it')
  // Where that label is in the first line at every width, the key is a line higher at every width, and carries no width.
  const free = chartLayout({ type: 'bar', values: true, labels: week, series: [{ name: 'Deployments', values: [42, 58, 36, 47, 52, 22, 18] }], references: [{ value: 50, label: 'Target 50' }, { at: 'Sat', label: 'Freeze' }] })
  assert.deepEqual(free.values.filter(value => value.classes.includes('chart-note-key') || value.classes.includes('chart-note-over')).map(value => [value.classes, value.need, value.until]), [['chart-note chart-note-key chart-note-high', undefined, 30.01], ['chart-note chart-note-start chart-note-over', undefined, undefined]])
  // A key that no line ends under, at any width it is written in, stays in the first line.
  const apart = chartLayout({ type: 'bar', labels: week, series: [{ name: 'Deployments', values: [42, 58, 36, 47, 52, 49, 44] }], references: [{ value: 50, label: 'Target 50' }, { at: 'Mon', label: 'Freeze' }] })
  assert.deepEqual(apart.values.filter(value => value.classes.includes('chart-note-key') || value.classes.includes('chart-note-over')).map(value => value.classes), ['chart-note chart-note-key', 'chart-note chart-note-start chart-note-over'])
  // A value over a tall bar at the plot's end stands where a key would: the key is a line higher, and its sample with it.
  const tall = chartLayout({ type: 'bar', values: true, labels: week, series: [{ name: 'Deployments', values: [42, 58, 36, 47, 52, 49, 78] }], references: [{ value: 50, label: 'Target 50' }, { at: 'Sat', label: 'Freeze' }] })
  assert.deepEqual(tall.values.filter(value => value.classes.includes('chart-note')).map(value => [value.classes, value.need, value.until]), [['chart-note chart-note-start', 57.47, undefined], ['chart-note chart-note-key chart-note-high', undefined, 57.47], ['chart-note chart-note-over', undefined, undefined]])
  // The part of a row's line past a value that steps over another line steps with it, and is drawn from the width
  // of plot that leaves more than a stray dash of it.
  const stepped = chartLayout({ type: 'bar', horizontal: true, values: true, labels: ['Design', 'Build'], series: [{ name: 'Spend', values: [4300, 5200] }], references: [{ value: 5000, label: 'Budget 5,000' }, { at: 'Design', label: 'Frozen' }] })
  assert.deepEqual(stepped.rules.find(rule => rule.frame), { classes: 'chart-rule chart-rule-after', x1: '71.667%', y1: '25%', x2: '100%', y2: '25%', room: 4.2, rule: 0.1167, need: 33.43, frame: true })
  // A label too long for either side of its line stands over the plot too, clear of what the plot holds: it begins at
  // the line and carries how far the plot's end is, and the stylesheet moves it back to end there.
  const long = chartLayout({ type: 'line', labels: week, series: [regions[0]], references: [{ at: 'Thu', label: 'The release that changed how the queue drains' }] })
  assert.deepEqual([long.values[0].classes, long.values[0].x, long.values[0].rule], ['chart-note chart-note-start chart-note-over', '50%', 0.5])
  // The label of a line under the tallest bar's value is a line higher at every width, and so is a key while a value
  // stands at the plot's end: the key goes two lines higher, over the label, and its sample with it.
  const three = chartLayout({ type: 'bar', values: true, labels: week, series: [{ name: 'Deployments', values: [82, 21, 58, 48, 99, 79, 94] }], references: [{ at: 'Sun', label: 'Release' }, { value: 34, label: 'Average' }] })
  assert.deepEqual(three.values.filter(value => value.classes.includes('chart-note-high')).map(value => [value.text, value.classes]), [['Release', 'chart-note chart-note-over chart-note-high'], ['Average', 'chart-note chart-note-key chart-note-high chart-note-top']])
  // Of four lines side by side, two sides and two lines hold three labels: the fourth is two lines higher.
  const beside = chartLayout({ type: 'bar', horizontal: true, labels: week, series: [{ name: 'Spend', values: [8, 76, 54, 100, 81, 43, 50] }], references: [{ value: 37, label: 'Last year' }, { value: 34, label: 'Plan' }, { value: 19, label: 'Limit 300 ms' }, { value: 31, label: 'Budget' }] })
  assert.deepEqual(beside.values.map(value => value.classes.split(' ').filter(name => /high|top/.test(name)).length).sort(), [0, 0, 1, 2])
})

test('chartLayout: with nothing to draw a reference goes with the scale, and the markup writes it over the marks', () => {
  const empty = chartLayout({ type: 'bar', label: 'Deployments', labels: week, series: [], references: [{ value: 50, label: 'Target 50' }, { from: 10, to: 20, label: 'Normal' }, { at: 'Wed', label: 'Deploy' }] })
  assert.deepEqual([empty.rules.length, empty.values.length, empty.paths.length], [0, 0, 0])
  assert.equal(empty.label.includes('Target'), false, 'and the plot\'s name does not say a line that is not there')
  const markup = chartMarkup({ type: 'bar', label: 'Deployments', labels: week, series: [regions[0]], references: [{ value: 50, label: 'Target <50>', tone: 'success' }] })
  assert.match(markup, /<g aria-hidden="true"><line class="chart-rule chart-rule-success" x1="0" y1="37.5%" x2="100%" y2="37.5%"\/><line class="chart-rule chart-rule-key chart-rule-success" x1="0" y1="0" x2="1.25em" y2="0" style="--chart-room: 8.46; --chart-until: 24.97"\/><text class="chart-note" x="100%" y="37.5%" style="--chart-need: 24.97">Target &lt;50&gt;<\/text><text class="chart-note chart-note-key" x="0" y="0" style="--chart-room: 6.81; --chart-until: 24.97">Target &lt;50&gt;<\/text><\/g>/, 'the line, the sample of its key in its tone, the label with the width it is clear from, and the key')
  assert.match(markup, /data-name="Tokyo" data-value="42"/, 'the readout writes the value alone: the line is there to read it against')
  assert.ok(markup.indexOf('chart-rule') > markup.lastIndexOf('chart-bar'), 'after the bars, so it is read across them')
  assert.match(markup, /aria-label="Deployments; Target &lt;50&gt;"/)
})

test('chartLayout: with times the points stand where their moments fall, over a scale marked at the boundaries of time', () => {
  const times = ['2026-12-01T09:12:00Z', '2026-12-01T13:40:00Z', '2026-12-02T02:05:00Z', '2026-12-02T18:30:00Z', '2026-12-03T08:00:00Z']
  const deploys = { type: 'line', label: 'Deploy duration', timeZone: 'UTC', times, series: [{ name: 'Duration', values: [4.2, 5.1, 3.8, 6.4, 4.9] }] } as const
  const layout = chartLayout(deploys)
  assert.deepEqual(layout.points.map(point => point.x), [0, 0.0954, 0.3608, 0.7115, 1], 'uneven moments stand unevenly apart, the first at the plot\'s start and the last at its end')
  assert.deepEqual(layout.points.map(point => point.index), [0, 1, 2, 3, 4], 'and are still reached in the order they were given')
  assert.deepEqual(layout.points.map(point => point.label), ['Dec 1, 9:12 AM', 'Dec 1, 1:40 PM', 'Dec 2, 2:05 AM', 'Dec 2, 6:30 PM', 'Dec 3, 8:00 AM'], 'each point is named by its moment, as fine as the finest of them')
  assert.equal(layout.points[2].text, 'Dec 2, 2:05 AM: 3.8')
  // Each takes the pointer from halfway to the one before it to halfway to the one after.
  assert.deepEqual(layout.points.map(point => [point.hit.x, point.hit.width]), [['0%', '4.772%'], ['4.772%', '18.038%'], ['22.81%', '30.805%'], ['53.615%', '31.962%'], ['85.577%', '14.423%']])
  // Six hours is the finest step that marks 47 hours a dozen times at most. Midnight is written as its day.
  const marks = under(layout)
  assert.deepEqual(marks.map(tick => tick.text), ['12 PM', '6 PM', 'Dec 2', '6 AM', '12 PM', '6 PM', 'Dec 3', '6 AM'])
  assert.deepEqual(marks.map(tick => tick.at![0]), [0.0598, 0.188, 0.3162, 0.4444, 0.5726, 0.7009, 0.8291, 0.9573], 'each where its moment falls, not under a point')
  assert.ok(marks.every(tick => tick.classes === 'chart-tick chart-tick-x chart-tick-start' && tick.until === undefined), 'a moment is written whole or not at all')
  assert.deepEqual(written(layout, 20), ['12 PM', 'Dec 2', '12 PM', 'Dec 3'], 'the quarters of a day give way first, all of them together')
  assert.deepEqual(written(layout, 12), ['Dec 2', 'Dec 3'], 'then noon: the days stay last')
  assert.deepEqual(written(layout, 4), ['Dec 2'])

  // The same moments in another zone: its own midnights, and its own names.
  const tokyo = chartLayout({ ...deploys, timeZone: 'Asia/Tokyo' })
  assert.deepEqual(under(tokyo).map(tick => tick.text), ['Dec 2', '6 AM', '12 PM', '6 PM', 'Dec 3', '6 AM', '12 PM'])
  assert.equal(under(tokyo)[0].at![0], 0.1239, 'midnight in Tokyo is 15:00 UTC')
  assert.equal(tokyo.points[0].label, 'Dec 1, 6:12 PM')
  assert.deepEqual(tokyo.points.map(point => point.x), layout.points.map(point => point.x), 'a zone moves the marks, never the points')
  // A zone the platform does not know falls back to the reader's own, and a locale writes in its own way.
  assert.equal(chartLayout({ ...deploys, timeZone: 'Mars/Olympus' }).points.length, 5)
  assert.equal(chartLayout({ ...deploys, locale: 'de-DE' }).points[0].label, '1. Dez., 9:12')
  assert.deepEqual(under(chartLayout({ ...deploys, locale: 'ja-JP' })).map(tick => tick.text).slice(0, 3), ['12時', '18時', '12月2日'])

  // A name the page gives a point is kept; a moment that is no time has no place, and its point is not drawn.
  const named = chartLayout({ ...deploys, labels: ['First', undefined as unknown as string, 'Third'], times: [times[0], times[1], 'yesterday-ish', times[3], times[4]] })
  assert.deepEqual(named.points.map(point => [point.index, point.label]), [[0, 'First'], [1, 'Dec 1, 1:40 PM'], [3, 'Dec 2, 6:30 PM'], [4, 'Dec 3, 8:00 AM']])
  assert.ok(named.paths.every(path => !path.d.includes('NaN')) && !chartMarkup({ ...deploys, times: [times[0], NaN, 'nope', times[3], times[4]] }).includes('NaN'))

  // A value that is missing is a gap, as under names: the line stops and begins again.
  const gap = chartLayout({ ...deploys, series: [{ name: 'Duration', values: [4.2, 5.1, null, 6.4, 4.9] }] })
  assert.equal(gap.paths.find(path => path.kind === 'line')!.d.match(/M/g)!.length, 2)
  assert.deepEqual(gap.points.map(point => point.marks.length), [1, 1, 0, 1, 1])

  // A reference stands at its own moment, between two points, and the point nearest says it.
  const marked = chartLayout({ ...deploys, references: [{ at: '2026-12-02T00:00:00Z', label: 'Release' }, { at: new Date('2027-01-01T00:00:00Z'), label: 'Next year' }] })
  assert.deepEqual(marked.rules.map(rule => rule.x1), ['31.624%'], 'one outside the chart\'s time is not drawn')
  assert.deepEqual(marked.points.map(point => point.label)[2], 'Dec 2, 2:05 AM (Release)')
  assert.equal(marked.label, 'Deploy duration; Release')

  // Bars are periods, not moments: under them the times only name, evenly apart. One moment alone has no scale.
  const bars = chartLayout({ ...deploys, type: 'bar' })
  assert.deepEqual(bars.points.map(point => point.x), [0.1, 0.3, 0.5, 0.7, 0.9])
  assert.deepEqual(written(bars, 80), ['Dec 1, 9:12 AM', 'Dec 1, 1:40 PM', 'Dec 2, 2:05 AM', 'Dec 2, 6:30 PM', 'Dec 3, 8:00 AM'], 'and give way as names do')
  assert.deepEqual(chartLayout({ ...deploys, times: [times[0]], series: [{ name: 'Duration', values: [4.2] }] }).points.map(point => [point.x, point.label]), [[0.5, 'Dec 1, 9:12 AM']])
  // With nothing to draw the scale of time stays, as names do: the period is known, its values are not.
  assert.deepEqual(under(chartLayout({ ...deploys, series: [] })).map(tick => tick.text), marks.map(tick => tick.text))
})

test('chartLayout: a scale of time is marked by the hour, the day, the week, the month or the year, as its span asks', () => {
  const span = (times: (string | number | Date)[], more = {}) => under(chartLayout({ type: 'line', timeZone: 'UTC', times, series: [{ name: 'A', values: times.map((_, index) => index + 1) }], ...more }))
  const texts = (times: (string | number | Date)[], more = {}) => span(times, more).map(tick => tick.text)
  assert.deepEqual(texts(['2026-12-01T09:00:00Z', '2026-12-01T09:42:00Z']), ['9:00 AM', '9:05 AM', '9:10 AM', '9:15 AM', '9:20 AM', '9:25 AM', '9:30 AM', '9:35 AM', '9:40 AM'])
  assert.deepEqual(texts(['2026-12-01T00:00:00Z', '2026-12-01T23:00:00Z']), ['Dec 1', '2 AM', '4 AM', '6 AM', '8 AM', '10 AM', '12 PM', '2 PM', '4 PM', '6 PM', '8 PM', '10 PM'])
  assert.deepEqual(texts([new Date(Date.UTC(2026, 11, 1)), new Date(Date.UTC(2026, 11, 9))]), ['Dec 1', 'Dec 2', 'Dec 3', 'Dec 4', 'Dec 5', 'Dec 6', 'Dec 7', 'Dec 8', 'Dec 9'])
  // Weeks begin on the locale's first day: Sunday in the United States, Monday in Germany.
  assert.deepEqual(texts(['2026-01-05', '2026-02-11']), ['Jan 11', 'Jan 18', 'Jan 25', 'Feb 1', 'Feb 8'])
  assert.deepEqual(texts(['2026-01-05', '2026-02-11'], { locale: 'de-DE' }), ['5. Jan.', '12. Jan.', '19. Jan.', '26. Jan.', '2. Feb.', '9. Feb.'])
  assert.deepEqual(texts([Date.UTC(2026, 2, 1), Date.UTC(2026, 11, 1)]), ['Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'])
  assert.deepEqual(texts([Date.UTC(2025, 0, 1), Date.UTC(2027, 1, 1)]), ['2025', 'Apr', 'Jul', 'Oct', '2026', 'Apr', 'Jul', 'Oct', '2027'], 'past a year by the quarter, with January written as its year')
  assert.deepEqual(texts([Date.UTC(2019, 0, 1), Date.UTC(2040, 0, 1)]), ['2020', '2022', '2024', '2026', '2028', '2030', '2032', '2034', '2036', '2038', '2040'])

  // The larger boundary stays last: quarters before months, the year before quarters, the decade before years.
  const year = chartLayout({ type: 'line', timeZone: 'UTC', times: [Date.UTC(2026, 0, 1), Date.UTC(2026, 11, 1)], series: [{ name: 'A', values: [1, 2] }] })
  assert.deepEqual(written(year, 60).length, 12)
  assert.deepEqual(written(year, 20), ['2026', 'Apr', 'Jul', 'Oct'])
  assert.deepEqual(written(year, 8), ['2026', 'Jul'])
  assert.deepEqual(written(year, 3), ['2026'])
  const decades = chartLayout({ type: 'line', timeZone: 'UTC', times: [Date.UTC(2019, 0, 1), Date.UTC(2040, 0, 1)], series: [{ name: 'A', values: [1, 2] }] })
  assert.deepEqual(written(decades, 12), ['2020', '2030', '2040'])
  // Days give way by halves counted from the first of a month, so the month's first day is the last to go.
  const days = chartLayout({ type: 'line', timeZone: 'UTC', times: [Date.UTC(2026, 10, 24), Date.UTC(2026, 11, 4)], series: [{ name: 'A', values: [1, 2] }] })
  assert.deepEqual(written(days, 60).length, 11)
  assert.deepEqual(written(days, 24), ['Nov 25', 'Nov 27', 'Nov 29', 'Dec 1', 'Dec 3'])
  assert.deepEqual(written(days, 13), ['Nov 27', 'Dec 1'])
  assert.deepEqual(written(days, 3), ['Dec 1'])

  // How a point says its moment follows the moments: a year, a month, a day, or the time with it.
  const said = (times: (string | number)[]) => chartLayout({ type: 'line', timeZone: 'UTC', times, series: [{ name: 'A', values: times.map(() => 1) }] }).points.map(point => point.label)
  assert.deepEqual(said([Date.UTC(2025, 0, 1), Date.UTC(2026, 0, 1)]), ['2025', '2026'])
  assert.deepEqual(said([Date.UTC(2025, 10, 1), Date.UTC(2026, 0, 1)]), ['Nov 2025', 'Jan 2026'])
  assert.deepEqual(said([Date.UTC(2026, 10, 3), Date.UTC(2026, 11, 1)]), ['Nov 3', 'Dec 1'])
  assert.deepEqual(said([Date.UTC(2025, 11, 31), Date.UTC(2026, 0, 2)]), ['Dec 31, 2025', 'Jan 2, 2026'], 'the year is said where the moments are not all of one year')
  assert.deepEqual(said(['2026-12-01T09:12:30Z', '2026-12-01T09:13:00Z']), ['Dec 1, 9:12:30 AM', 'Dec 1, 9:13:00 AM'])

  // Where the clocks change, a day is still marked at its own midnight: 23 hours after the one before it.
  const spring = under(chartLayout({ type: 'line', timeZone: 'America/New_York', times: ['2026-03-07T05:00:00Z', '2026-03-10T04:00:00Z'], series: [{ name: 'A', values: [1, 2] }] }))
  assert.deepEqual(spring.filter(tick => !/M$/.test(tick.text)).map(tick => tick.text), ['Mar 7', 'Mar 8', 'Mar 9', 'Mar 10'])
  const hours = spring.filter(tick => !/M$/.test(tick.text)).map(tick => Math.round(tick.at![0] * 71))
  assert.deepEqual(hours, [0, 24, 47, 71], 'March 8 is 23 hours long in New York')
})

test('chartLayout: a log scale is marked in powers of ten, and zero and under stand at its foot', () => {
  const y = (layout: Layout) => layout.ticks.filter(tick => tick.classes.includes('chart-tick-y')).map(tick => [tick.text, tick.y])
  const latency = chartLayout({ type: 'line', scale: 'log', labels: week, series: [{ name: 'p50', values: [12, 14, 13, 18, 15, 11, 12] }, { name: 'p99', values: [480, 620, 950, 12000, 2200, 540, 510] }] })
  assert.deepEqual(y(latency), [['10', '100%'], ['100', '75%'], ['1,000', '50%'], ['10K', '25%'], ['100K', '0%']], 'each power as far from the next')
  assert.equal(latency.grid[0].base, true, 'the lowest power is the line the chart stands on')
  const dots = latency.points[3].marks.filter(mark => mark.kind === 'dot').map(mark => mark.cy)
  assert.deepEqual(dots, ['93.618%', '23.02%'], '18 a quarter of the way to 100, 12,000 just past 10K')
  assert.equal(latency.points[3].text, 'Thu: p50 18, p99 12,000', 'a value is said as it is')

  // Two powers or fewer are marked at 2 and 5 as well; many powers every other one.
  assert.deepEqual(y(chartLayout({ type: 'line', scale: 'log', labels: ['a', 'b'], series: [{ name: 'A', values: [3, 40] }] })).map(tick => tick[0]), ['1', '2', '5', '10', '20', '50', '100'])
  assert.deepEqual(y(chartLayout({ type: 'line', scale: 'log', labels: ['a', 'b'], series: [{ name: 'A', values: [0.02, 0.5] }] })).map(tick => tick[0]), ['0.01', '0.02', '0.05', '0.1', '0.2', '0.5', '1'])
  assert.deepEqual(y(chartLayout({ type: 'line', scale: 'log', labels: ['a', 'b'], series: [{ name: 'A', values: [1, 5e11] }] })).map(tick => tick[0]), ['1', '100', '10K', '1M', '100M', '10B', '1T'])
  // `min` and `max` hold the ends, where they are above zero.
  assert.deepEqual(y(chartLayout({ type: 'line', scale: 'log', min: 1, max: 20000, labels: ['a', 'b'], series: [{ name: 'A', values: [30, 4000] }] })).map(tick => tick[0]), ['1', '10', '100', '1,000', '10K'])
  assert.deepEqual(y(chartLayout({ type: 'line', scale: 'log', min: 0, labels: ['a', 'b'], series: [{ name: 'A', values: [30, 4000] }] })).map(tick => tick[0]), ['10', '100', '1,000', '10K'], 'a scale of powers cannot begin at zero')

  // Zero and a value under it have no place on the scale: they stand at its foot, say what they are, and nothing is NaN.
  const zero = { type: 'line', scale: 'log', labels: ['a', 'b', 'c', 'd'], series: [{ name: 'Errors', values: [120, 0, -4, 9] }], references: [{ value: 0, label: 'None' }, { value: 50, label: 'Budget 50' }] } as const
  const refused = chartLayout(zero)
  assert.deepEqual(refused.points.map(point => point.marks[0].cy), ['30.694%', '100%', '100%', '68.192%'])
  assert.deepEqual(refused.points.map(point => point.text), ['a: 120, above Budget 50', 'b: 0, below Budget 50', 'c: -4, below Budget 50', 'd: 9, below Budget 50'])
  assert.deepEqual(refused.rules.map(rule => rule.y1), ['43.368%'], 'and a reference at zero is neither drawn nor said')
  assert.ok(!chartMarkup(zero).includes('NaN') && !chartMarkup({ ...zero, type: 'bar' }).includes('NaN') && !chartMarkup({ ...zero, type: 'area' }).includes('Infinity'))
  const bars = chartLayout({ ...zero, type: 'bar' })
  assert.deepEqual(bars.points.map(point => point.marks[0].height), ['69.306%', '0.6%', '0%', '31.808%'], 'a bar stands on the lowest power; nothing is a tick, and under nothing no bar')
  // With no value above zero there is no power to begin at: the scale stays linear.
  assert.deepEqual(y(chartLayout({ type: 'line', scale: 'log', labels: ['a', 'b'], series: [{ name: 'A', values: [0, -4] }] })).map(tick => tick[0]), ['-4', '-3', '-2', '-1', '0'])
  // A stack has no meaning on powers of ten: stacked series keep the linear scale.
  assert.deepEqual(y(chartLayout({ type: 'bar', scale: 'log', stacked: true, labels: week, series: regions })).map(tick => tick[0]), ['0', '50', '100', '150'])

  // Across, the figures give way as names do: the powers between first.
  const across = chartLayout({ type: 'bar', horizontal: true, scale: 'log', labels: ['a', 'b', 'c'], series: [{ name: 'A', values: [3, 40000, 800] }] })
  assert.deepEqual(written(across, 60), ['1', '10', '100', '1,000', '10K', '100K'])
  assert.deepEqual(written(across, 12), ['1', '100', '10K'])
  const fine = chartLayout({ type: 'bar', horizontal: true, scale: 'log', labels: ['a', 'b'], series: [{ name: 'A', values: [3, 40] }] })
  assert.deepEqual(written(fine, 60), ['1', '2', '5', '10', '20', '50', '100'])
  assert.deepEqual(written(fine, 9), ['1', '10', '100'], '2 and 5 go before any power does')

  // A scatter takes a scale of powers on either side, and a scale of time across.
  const scatter = chartLayout({ type: 'scatter', scale: 'log', xScale: 'log', series: [{ name: 'API', points: [{ x: 0.5, y: 38 }, { x: 81, y: 17100 }, { x: 0, y: 5 }] }] })
  assert.deepEqual(y(scatter).map(tick => tick[0]), ['1', '10', '100', '1,000', '10K', '100K'])
  assert.deepEqual(written(scatter, 60), ['0.1', '1', '10', '100'])
  assert.deepEqual(scatter.points.map(point => [point.x, point.text]), [[0.233, 'API: 0.5, 38'], [0.9695, 'API: 81, 17,100'], [0, 'API: 0, 5']], 'a dot at zero stands at the scale\'s start')
  const timed = chartLayout({ type: 'scatter', xScale: 'time', timeZone: 'UTC', series: [{ name: 'API', points: [{ x: '2026-12-01T00:00:00Z', y: 38 }, { x: new Date('2026-12-03T00:00:00Z'), y: 171 }, { x: 'never', y: 3 }] }], references: [{ at: '2026-12-02T00:00:00Z', label: 'Release' }] })
  assert.deepEqual(timed.points.map(point => [point.x, point.text]), [[0, 'API: Dec 1, 38'], [1, 'API: Dec 3, 171']])
  assert.deepEqual(written(timed, 60), ['Dec 1', '6 AM', '12 PM', '6 PM', 'Dec 2', '6 AM', '12 PM', '6 PM', 'Dec 3'])
  assert.equal(timed.rules[0].x1, '50%')
})

test('chartLayout: a box plot is five figures, with a reading far from the others as a dot of its own', () => {
  const layout = chartLayout({ type: 'box', series: [{ name: 'Tokyo', values: [1, 2, 3, 4, 5, 6, 7, 8, 9, 40] }], words: { median: 'Middle' } })
  assert.equal(layout.points[0].text, 'Tokyo: Min 1, Q1 3.25, Middle 5.5, Q3 7.75, Max 9')
  const marks = layout.points[0].marks
  assert.deepEqual(marks.filter(mark => mark.name).map(mark => [mark.name, mark.value]), [['Max', '9'], ['Q3', '7.75'], ['Middle', '5.5'], ['Q1', '3.25'], ['Min', '1']], 'the readout lists them from the top')
  assert.deepEqual(marks.filter(mark => mark.classes.includes('chart-dot-outlier')).length, 1)
  const whiskers = marks.filter(mark => mark.classes === 'chart-whisker' && mark.y1 !== mark.y2).map(mark => [mark.y1, mark.y2])
  const box = marks.find(mark => mark.classes === 'chart-box')!
  assert.equal(whiskers.length, 2, 'a whisker on either side of the box')
  assert.equal(whiskers[0][0], box.y, 'the upper whisker begins at the box\'s top')
  assert.ok(Math.abs(parseFloat(whiskers[1][1]!) - parseFloat(box.y!) - parseFloat(box.height!)) < 0.01, 'and the lower one ends at its foot, so neither shows through the box when it steps back')
  assert.deepEqual(layout.ticks.filter(tick => tick.classes.includes('chart-tick-x')).map(tick => tick.text), ['Tokyo'])
  assert.equal(layout.legend.length, 0)
})

test('chartLayout: a heatmap\'s cell is as dark as its value in the range', () => {
  const layout = chartLayout({ type: 'heatmap', labels: ['09', '12'], series: [{ name: 'Mon', values: [0, 10] }, { name: 'Tue', values: [5, null] }] })
  // A reading nobody took is a cell too: an outline with no tone that says so, never the lightest tone, which is the lowest value.
  assert.deepEqual(layout.points.map(point => [point.text, point.marks[0].classes, point.marks[0].tone]), [['Mon, 09: 0', 'chart-cell', 8], ['Mon, 12: 10', 'chart-cell', 100], ['Tue, 09: 5', 'chart-cell', 54], ['Tue, 12: No data', 'chart-cell chart-cell-empty', undefined]])
  assert.equal(layout.points[3].marks[0].value, 'No data', 'and its readout says so')
  assert.equal(chartLayout({ type: 'heatmap', labels: ['09', '12'], series: [{ name: 'Tue', values: [5, null] }], words: { missing: '無資料' } }).points[1].text, 'Tue, 12: 無資料')
  assert.equal(chartLayout({ type: 'heatmap', labels: ['09', '12'], series: [{ name: 'Mon', values: [0, 10] }, { name: 'Tue', values: [5] }] }).points.length, 3, 'past the end of a shorter row there is no cell')
  assert.deepEqual([layout.points[2].marks[0].x, layout.points[2].marks[0].y, layout.points[2].marks[0].width, layout.points[2].marks[0].height], ['0%', '50%', '50%', '50%'])
  assert.deepEqual(layout.ticks.map(tick => [tick.text, tick.classes]), [['09', 'chart-tick chart-tick-x'], ['12', 'chart-tick chart-tick-x'], ['Mon', 'chart-tick chart-tick-y'], ['Tue', 'chart-tick chart-tick-y']])
  assert.deepEqual(layout.points.map(point => point.current), [false, false, false, false])
  const marked = chartLayout({ type: 'heatmap', labels: ['09', '12'], series: [{ name: 'Mon', values: [0, 10] }, { name: 'Tue', values: [5, null] }], current: 1 })
  assert.deepEqual(marked.points.map(point => [point.index, point.current]), [[0, false], [1, true], [2, false], [3, false]], 'current marks a cell, as it marks a point in every form')
})

test('chartLayout: around a midpoint a heatmap\'s cells take one color over it and another under it', () => {
  const layout = chartLayout({ type: 'heatmap', labels: ['W1', 'W2', 'W3'], series: [{ name: 'Tokyo', values: [-2, 0, 8] }, { name: 'Osaka', values: [4, -8, null] }], midpoint: 0 })
  // A cell is as dark as its value is far from the midpoint, whichever side it is on: 8 and -8 are the darkest.
  assert.deepEqual(layout.points.map(point => [point.marks[0].category, point.marks[0].tone]), [['orange', 31], ['blue', 8], ['blue', 100], ['blue', 54], ['orange', 100], [undefined, undefined]])
  assert.deepEqual(layout.scale, { low: '-8', high: '8', steps: [8, 54, 100], under: { steps: [100, 54], category: 'orange' }, label: 'Scale: -8 – 8', category: 'blue' }, 'the scale reaches as far under the midpoint as over it')
  // The scale holds the further end on both sides, so two cells as far from the midpoint are as dark.
  const lopsided = chartLayout({ type: 'heatmap', labels: ['a', 'b'], series: [{ name: 'r', values: [-1, 10] }], midpoint: 0 })
  assert.deepEqual([lopsided.scale?.low, lopsided.scale?.high, lopsided.points[0].marks[0].tone], ['-10', '10', 17])
  // A row's own category is the color over the midpoint; orange under it, or blue under a row that is orange.
  const named = chartLayout({ type: 'heatmap', labels: ['a', 'b'], series: [{ name: 'r', category: 'orange', values: [-1, 1] }], midpoint: 0 })
  assert.deepEqual([named.points.map(point => point.marks[0].category), named.scale?.category, named.scale?.under?.category], [['blue', 'orange'], 'orange', 'blue'])
  const markup = chartMarkup({ type: 'heatmap', labels: ['a', 'b'], series: [{ name: 'r', values: [-1, 1] }], midpoint: 0 })
  assert.match(markup, /<span class="chart-key category-blue">-1<span class="chart-scale"><span class="chart-scale-step category-orange" style="--chart-tone: 100%"><\/span><span class="chart-scale-step category-orange" style="--chart-tone: 54%"><\/span><span class="chart-scale-step" style="--chart-tone: 8%"><\/span>/)
  assert.equal(chartLayout({ type: 'heatmap', labels: ['a'], series: [{ name: 'r', values: [-5, 5] }] }).scale?.label, 'Scale: -5 – 5', 'an end under zero is parted from the other by a dash with room around it')
})

test('chartLayout: with values a heatmap writes each cell\'s value on it, all from one width of plot', () => {
  const layout = chartLayout({ type: 'heatmap', values: true, labels: ['09', '12'], series: [{ name: 'Mon', values: [0, 1200] }, { name: 'Tue', category: 'teal', values: [600, null] }] })
  // The widest value, 1,200, sets the width every value is written from: no grid says some of its values and not the others.
  assert.deepEqual(layout.values.map(value => [value.text, value.classes, value.x, value.y, value.tone, value.need]), [
    ['0', 'chart-value chart-value-cell', '25%', '25%', 8, 7.3],
    ['1,200', 'chart-value chart-value-cell', '75%', '25%', 100, 7.3],
    ['600', 'chart-value chart-value-cell chart-value-hue category-teal', '25%', '75%', 54, 7.3],
  ], 'a cell with no reading has nothing written on it')
  // Each carries its cell's tone, from which the stylesheet picks the color read on it, and one on a category's
  // color says so: a category turns that color at another tone than the ink.
  assert.match(chartMarkup({ type: 'heatmap', values: true, labels: ['09'], series: [{ name: 'Mon', values: [3] }] }), /<text class="chart-value chart-value-cell" x="50%" y="50%" style="--chart-tone: 100%; --chart-need: 1\.39">3<\/text>/)
  assert.deepEqual(chartLayout({ type: 'heatmap', labels: ['09'], series: [{ name: 'Mon', values: [3] }] }).values, [], 'without values nothing is written')
  // Around a midpoint a value carries the color of its side.
  const change = chartLayout({ type: 'heatmap', values: true, midpoint: 0, labels: ['a', 'b'], series: [{ name: 'r', values: [-4, 8] }] })
  assert.deepEqual(change.values.map(value => value.classes), ['chart-value chart-value-cell chart-value-hue category-orange', 'chart-value chart-value-cell chart-value-hue category-blue'])
})

test('chartLayout: a heatmap\'s legend is the scale of its tone, between the values its ends stand for', () => {
  const series = [{ name: 'Mon', values: [0, 10] }, { name: 'Tue', values: [5, null] }]
  const layout = chartLayout({ type: 'heatmap', labels: ['09', '12'], series })
  assert.deepEqual(layout.scale, { low: '0', high: '10', steps: [8, 31, 54, 77, 100], label: 'Scale: 0–10', category: undefined })
  assert.deepEqual(layout.legend, [], 'the rows are named beside the plot, not in the legend')
  assert.ok(layout.scale!.steps.includes(layout.points[0].marks[0].tone!) && layout.scale!.steps.includes(layout.points[1].marks[0].tone!), 'its ends are the tones of the lowest and the highest cell')
  const timed = chartLayout({ type: 'heatmap', labels: ['09', '12'], series: series.map(row => ({ ...row, category: 'teal' })), min: 0, max: 20, format: value => `${value} ms`, legendLabel: 'Median response' })
  assert.deepEqual(timed.scale, { low: '0 ms', high: '20 ms', steps: [8, 31, 54, 77, 100], label: 'Median response: 0 ms–20 ms', category: 'teal' }, 'the ends are those of the scale, written as a value is, in the rows\' color where they share one')
  assert.equal(chartLayout({ type: 'heatmap', labels: ['09', '12'], series, legend: false }).scale, null, 'legend: false leaves it out')
  assert.deepEqual(chartLayout({ type: 'heatmap', labels: ['09'], series: [{ name: 'Mon', values: [3] }] }).scale, { low: '3', high: '3', steps: [100], label: 'Scale: 3', category: undefined }, 'one value is one tone')
  const markup = chartMarkup(layout)
  assert.match(markup, /<div class="chart-legend" role="img" aria-label="Scale: 0–10"><span class="chart-key">0<span class="chart-scale"><span class="chart-scale-step" style="--chart-tone: 8%"><\/span>/, 'one picture, named with both ends: the cells already say their values')
  assert.equal(markup.match(/chart-scale-step/g)?.length, 5)
  assert.match(markup, /<\/span><\/span>10<\/span><\/div>$/)
})

test('chartLayout: a funnel\'s stage narrows to the stage after it', () => {
  const layout = chartLayout({ type: 'funnel', series: [{ name: 'Visits', value: 1000 }, { name: 'Paid', value: 250 }] })
  assert.deepEqual(layout.points.map(point => point.text), ['Visits: 1,000 (100%)', 'Paid: 250 (25%)'])
  assert.equal(layout.points[0].marks[0].d, 'M0 0.7H100L62.5 49.3H37.5Z')
  assert.equal(layout.points[1].marks[0].d, 'M37.5 50.7H62.5L62.5 99.3H37.5Z', 'the last stage keeps its width')
  assert.deepEqual(layout.points.map(point => point.marks[0].tone), [100, 38])
  assert.equal(layout.radial, true)
  assert.equal(layout.tail, 11)
  const growing = chartLayout({ type: 'funnel', series: [{ name: 'Visits', value: 800 }, { name: 'Returns', value: 1000 }, { name: 'Paid', value: 200 }] })
  assert.deepEqual(growing.points.map(point => point.text), ['Visits: 800 (100%)', 'Returns: 1,000 (125%)', 'Paid: 200 (25%)'], 'what is left is counted against the first stage')
  assert.equal(growing.points[1].marks[0].d.slice(0, 9), 'M0 34.03H', 'the widest stage still fills the plot')
})

test('chartLayout: a waffle fills a hundred cells exactly', () => {
  const layout = chartLayout({ type: 'waffle', series: [{ name: 'Chrome', value: 58.4 }, { name: 'Safari', value: 24.3 }, { name: 'Other', value: 17.3 }] })
  assert.deepEqual(layout.points.map(point => point.marks.length), [59, 24, 17], 'the cell left over goes to the largest fraction')
  assert.equal(layout.classes, 'chart-plot chart-plot-radial')
  assert.deepEqual([layout.points[0].marks[0].x, layout.points[0].marks[0].y, layout.points[0].marks[0].classes], ['0%', '90%', 'chart-unit'], 'it fills from the foot')
  assert.equal(layout.points[0].marks.filter(mark => mark.name).length, 1, 'one cell carries the series for the readout')
  assert.deepEqual(layout.legend.map(key => key.value), ['58.4%', '24.3%', '17.3%'])
})

test('chartLayout: a treemap\'s tiles share the plot by their values, the largest first', () => {
  const layout = chartLayout({ type: 'treemap', series: [{ name: 'icons', value: 10 }, { name: 'react-dom', value: 60 }, { name: 'editor', value: 30 }] })
  assert.deepEqual(layout.points.map(point => point.text), ['react-dom: 60 (60%)', 'editor: 30 (30%)', 'icons: 10 (10%)'])
  const areas = layout.points.map(point => parseFloat(point.marks[0].width!) * parseFloat(point.marks[0].height!) / 100)
  assert.deepEqual(areas.map(area => Math.round(area)), [60, 30, 10])
  assert.deepEqual([layout.points[0].marks[0].x, layout.points[0].marks[0].y, layout.points[0].marks[0].height], ['0%', '0%', '100%'])
  // Whether a tile holds its words turns on the plot's size: each carries the width of plot its tile holds it from
  // and the tile's share of the plot's height, and the stylesheet shows it from there.
  assert.deepEqual(layout.values.map(value => value.text), ['react-dom', '60', 'editor', '30', 'icons', '10'])
  assert.deepEqual(layout.values.map(value => [value.need, value.tall]), [[10.77, 1], [10.77, 1], [10.42, 0.75], [10.42, 0.75], [9.88, 0.25], [9.88, 0.25]], 'a value is shown only where its name is')
  const narrow = chartLayout({ type: 'treemap', series: [{ name: 'react-dom', value: 90 }, { name: 'react-dom', value: 10 }] })
  assert.ok(narrow.values[2].need! > narrow.values[0].need! * 5, 'a narrower tile needs a wider plot for the same name')
  assert.match(chartMarkup({ type: 'treemap', series: [{ name: 'react-dom', value: 60 }, { name: 'editor', value: 30 }] }), /<text class="chart-value chart-value-tile" x="0%" y="0%" style="--chart-need: [\d.]+; --chart-tall: 1">react-dom<\/text>/)
  assert.equal(layout.points[0].marks[0].category, undefined, 'tiles are a wash of ink unless a series names a category')
})

test('chartLayout: a Sankey diagram stands each stage a step after those that lead to it', () => {
  const flow = (name: string, ...to: [string, number][]) => ({ name, children: to.map(([name, value]) => ({ name, value })) })
  const visits = { type: 'sankey' as const, label: 'Visits', series: [flow('Search', ['Docs', 60], ['Pricing', 40]), flow('Direct', ['Pricing', 100]), flow('Docs', ['Signed up', 20], ['Left', 40]), flow('Pricing', ['Signed up', 70], ['Left', 70]), { name: 'Signed up', category: 'blue' }] }
  const layout = chartLayout(visits)
  assert.deepEqual(layout.points.map(point => [point.index, point.series, point.child, point.text]), [
    [0, 0, undefined, 'Search: 100'], [1, 0, 0, 'Search to Docs: 60 (60%)'], [2, 0, 1, 'Search to Pricing: 40 (40%)'],
    [3, 1, undefined, 'Direct: 100'], [4, 1, 0, 'Direct to Pricing: 100 (100%)'],
    [5, 2, undefined, 'Docs: 60'], [6, 2, 0, 'Docs to Signed up: 20 (33%)'], [7, 2, 1, 'Docs to Left: 40 (67%)'],
    [8, 3, undefined, 'Pricing: 140'], [9, 3, 0, 'Pricing to Signed up: 70 (50%)'], [10, 3, 1, 'Pricing to Left: 70 (50%)'],
    [11, 4, undefined, 'Signed up: 90'], [12, undefined, undefined, 'Left: 110'],
  ], 'a stage is counted and then its bands, and an end with no series after all of them')
  const stage = (from: typeof layout, name: string) => from.points.find(point => point.label.startsWith(`${name}: `))!
  assert.deepEqual(['Search', 'Direct', 'Docs', 'Pricing', 'Signed up', 'Left'].map(name => stage(layout, name).x), [0, 0, 0.5, 0.5, 1, 1])
  // One unit is as tall everywhere, and nothing leaves the plot.
  const bars = layout.rules.map(rule => [parseFloat(rule.y1), parseFloat(rule.y2)])
  assert.ok(bars.every(([from, to]) => from >= 0 && to <= 100.001 && to > from))
  assert.ok(Math.abs((bars[0][1] - bars[0][0]) / 100 - (bars[3][1] - bars[3][0]) / 140) < 0.001)
  assert.deepEqual(layout.rules.map(rule => rule.classes), ['chart-node', 'chart-node', 'chart-node', 'chart-node', 'chart-node category-blue', 'chart-node'])
  // A band takes the category of the stage it leaves, or of the one it reaches where that has none.
  assert.deepEqual(layout.points.filter(point => point.child !== undefined).map(point => point.marks[0].category), [undefined, undefined, undefined, 'blue', undefined, 'blue', undefined])
  // A stage's readout lists every band that reaches it or leaves it.
  assert.deepEqual(stage(layout, 'Pricing').marks.filter(mark => mark.name).map(mark => [mark.name, mark.value]), [['Search to Pricing', '40'], ['Direct to Pricing', '100'], ['Pricing to Signed up', '70'], ['Pricing to Left', '70']])
  assert.equal(chartLayout({ ...visits, words: { flow: '{from}から{to}へ' } }).points[1].text, 'SearchからDocsへ: 60 (60%)')
  // Names are written over the stages, with their values where two steps are far enough apart for both.
  const written = layout.values.filter(value => value.y === layout.rules[0].y1)
  assert.deepEqual(written.map(value => [value.text, value.classes, value.x]), [
    ['Search', 'chart-value chart-value-stage chart-value-first', '0%'], ['Search  100', 'chart-value chart-value-stage chart-value-first', '0%'],
    ['Docs', 'chart-value chart-value-stage', '50%'], ['Docs  60', 'chart-value chart-value-stage', '50%'],
    ['Left', 'chart-value chart-value-stage chart-value-last', '100%'], ['Left  110', 'chart-value chart-value-stage chart-value-last', '100%'],
  ])
  assert.equal(written[0].until, written[1].need, 'one takes the place of the other at one width')
  assert.ok(chartLayout({ ...visits, values: false }).values.every(value => !/\d/.test(value.text)))
  assert.deepEqual(chartLayout({ ...visits, highlight: 'Docs' }).points.filter(point => point.child !== undefined).map(point => point.marks[0].classes.includes('chart-series-dim')), [false, true, true, false, false, true, true])

  // A band over a step has a lane there, clear of the stage it passes; one that leads back is left to the table.
  const skipping = chartLayout({ type: 'sankey', series: [flow('A', ['B', 20], ['C', 20]), flow('B', ['C', 15], ['A', 5], ['B', 1])] })
  assert.deepEqual(skipping.points.map(point => point.text), ['A: 40', 'A to B: 20 (50%)', 'A to C: 20 (50%)', 'B: 20', 'B to C: 15 (75%)', 'C: 35'])
  const over = skipping.points[2]
  const b = skipping.rules[1]
  assert.equal(over.marks[0].d!.match(/C/g)!.length, 4, 'two steps along one edge and two back along the other')
  assert.ok(over.y > parseFloat(b.y2) / 100 || over.y < parseFloat(b.y1) / 100)
  assert.deepEqual(chartRows({ type: 'sankey', series: [flow('A', ['B', 20]), flow('B', ['A', 5])] }).rows.map(row => row.map(cell => cell.text)), [['A', 'B', '20', '100%'], ['B', 'A', '5', '25%']])
  // The order of the later steps is the one that crosses least: given the wrong way round, the ends change places.
  const ordered = chartLayout({ type: 'sankey', series: [flow('A', ['Y', 10]), flow('B', ['X', 10]), { name: 'X' }, { name: 'Y' }] })
  assert.ok(stage(ordered, 'Y').y < stage(ordered, 'X').y)
  // What a hidden stage held is not drawn, and a stage that says it holds more than its bands is as tall as it says.
  assert.deepEqual(chartLayout({ ...visits, hidden: ['Pricing'] }).points.map(point => point.index), [0, 1, 5, 6, 7, 11, 12])
  assert.equal(chartLayout({ type: 'sankey', series: [{ ...flow('A', ['B', 20]), value: 50 }] }).points[0].text, 'A: 50')
})

test('chartLayout: a sunburst\'s children share their part\'s sweep', () => {
  const layout = chartLayout({ type: 'sunburst', series: [{ name: 'Mobile', children: [{ name: 'iOS', value: 30 }, { name: 'Android', value: 20 }] }, { name: 'Desktop', value: 50 }] })
  assert.deepEqual(layout.points.map(point => point.text), ['Mobile: 50 (50%)', 'Mobile, iOS: 30 (30%)', 'Mobile, Android: 20 (20%)', 'Desktop: 50 (50%)'])
  assert.deepEqual(layout.points.map(point => [point.marks[0].category, point.marks[0].tone]), [['blue', undefined], ['blue', 78], ['blue', 34], ['orange', undefined]])
  assert.deepEqual(layout.center, { value: '' })
  assert.deepEqual(layout.legend.map(key => [key.name, key.value]), [['Mobile', '50%'], ['Desktop', '50%']])
  const marked = chartLayout({ type: 'sunburst', series: [{ name: 'Mobile', children: [{ name: 'iOS', value: 30 }, { name: 'Android', value: 20 }] }, { name: 'Desktop', value: 50 }], current: 2 })
  assert.deepEqual(marked.points.map(point => [point.index, point.current]), [[0, false], [1, false], [2, true], [3, false]], 'current marks a slice, a part or a child')
})

test('chartLayout: a bullet holds each row\'s value against its target, over bands of what it reads as', () => {
  const rows = [
    { name: 'North', value: 270, target: 250, bands: [150, 225, 300] },
    { name: 'South', value: 180, target: 260, bands: [150, 225, 300] },
    { name: 'West', target: 200, bands: [150, 225, 300] },
  ]
  const layout = chartLayout({ type: 'bullet', label: 'Revenue against plan', grades: ['Poor', 'Fair', 'Good'], values: true, series: rows })
  assert.deepEqual(layout.points.map(point => point.text), ['North: Value 270 (Good), Target 250', 'South: Value 180 (Fair), Target 260', 'West: Value No data, Target 200'], 'a row says its value, the band it stands in and its target')
  const north = layout.points[0].marks
  assert.deepEqual(north.map(mark => [mark.classes, mark.tone ?? null]), [['chart-zone', 30], ['chart-zone', 20], ['chart-zone', 10], ['chart-bar chart-bar-across', null], ['chart-target', null]], 'bands from the darkest, then the bar and the rule over them')
  assert.deepEqual(north.map(mark => mark.name ?? null), [null, null, null, 'Value', 'Target'], 'the readout reads the bar and the rule, not the bands')
  assert.deepEqual([north[0].x, north[0].width, north[1].x, north[1].width, north[3].width], ['0%', '50%', '50%', '25%', '90%'], 'all on one scale from zero')
  assert.equal(north[4].x1, north[4].x2, 'the target is a rule across the bar')
  assert.ok(parseFloat(String(north[4].y2)) - parseFloat(String(north[4].y1)) > parseFloat(String(north[3].height)), 'longer than the bar is thick, so it stands out of it')
  assert.deepEqual(layout.points[2].marks.find(mark => mark.name === 'Value')?.width, '0%', 'a row with no reading keeps its row in the readout and draws no bar')
  assert.deepEqual(layout.values.map(value => [value.text, value.classes, value.x]), [['270', 'chart-value chart-value-across', '100%'], ['180', 'chart-value chart-value-across', '100%']], 'values are written after the plot')
  assert.equal(layout.tail, 3)
  assert.deepEqual(layout.ticks.filter(tick => tick.classes.includes('chart-tick-y')).map(tick => tick.text), ['North', 'South', 'West'], 'the names stand beside the plot')
  assert.deepEqual(layout.legend, [], 'a row is named beside it, and needs no legend')
  // Stood up, the bars rise from the foot; a quiet row is a benchmark in the muted ink.
  const up = chartLayout({ type: 'bullet', horizontal: false, series: [{ name: 'North', value: 270, target: 250, bands: [300] }, { name: 'Plan', value: 240, quiet: true }] })
  assert.deepEqual(up.points[0].marks.map(mark => mark.classes), ['chart-zone', 'chart-bar', 'chart-target'])
  assert.deepEqual(up.points[1].marks.map(mark => mark.classes), ['chart-bar chart-series-quiet'])
  assert.deepEqual(up.ticks.filter(tick => tick.classes.includes('chart-tick-x')).map(tick => tick.text), ['North', 'Plan'])
  assert.deepEqual(table({ type: 'bullet', grades: ['Poor', 'Fair', 'Good'], format: value => `$${value}k`, series: rows }), { caption: '', columns: ['Name', 'Value#', 'Target#', 'Grade'], rows: [
    [['North', 'North'], [270, '$270k'], [250, '$250k'], ['Good', 'Good']],
    [['South', 'South'], [180, '$180k'], [260, '$260k'], ['Fair', 'Fair']],
    [['West', 'West'], [null, ''], [200, '$200k'], [null, '']],
  ] })
  assert.deepEqual(table({ type: 'bullet', series: rows.slice(0, 1) }).columns, ['Name', 'Value#', 'Target#'], 'with no grades there is no column of them')
})

test('chartLayout: a Pareto chart sorts its causes and climbs through their running share, on one scale', () => {
  const layout = chartLayout({ type: 'pareto', label: 'Tickets by cause', labels: ['Auth', 'Timeouts', 'Billing', 'DNS', 'Other'], series: [{ name: 'Tickets', values: [30, 84, 12, 40, 6] }], references: [{ value: 80, label: '80%' }] })
  assert.deepEqual(layout.points.map(point => point.text), [
    'Timeouts: 84 (48.8%), Cumulative 48.8%, below 80%',
    'DNS: 40 (23.3%), Cumulative 72.1%, below 80%',
    'Auth: 30 (17.4%), Cumulative 89.5%, above 80%',
    'Billing: 12 (7%), Cumulative 96.5%, above 80%',
    'Other: 6 (3.5%), Cumulative 100%, above 80%',
  ], 'the largest first, each with its count, its share and the running share, read against a line at a share')
  assert.deepEqual(layout.points.map(point => point.index), [1, 3, 0, 2, 4], 'a point is counted as its label is given')
  assert.deepEqual(layout.ticks.filter(tick => tick.classes.includes('chart-tick-y')).map(tick => tick.text), ['0%', '25%', '50%', '75%', '100%'], 'one scale, of the share of the whole')
  assert.deepEqual(layout.ticks.filter(tick => tick.classes.includes('chart-tick-x')).map(tick => tick.text), ['Timeouts', 'DNS', 'Auth', 'Billing', 'Other'])
  assert.equal(layout.paths[0].d, 'M10 51.16L30 27.91L50 10.47L70 3.49L90 0', 'the line climbs through the bars\' middles to the whole')
  assert.deepEqual(layout.points[0].marks.map(mark => [mark.kind, mark.name, mark.value]), [['bar', 'Tickets', '84 (48.8%)'], ['dot', 'Cumulative', '48.8%']])
  assert.equal(layout.points[0].marks[0].height, '48.837%', 'a bar is as tall as its share')
  assert.deepEqual(layout.rules.map(rule => rule.y1), ['20%'])
  assert.deepEqual(table({ type: 'pareto', labels: ['Auth', 'Timeouts', 'DNS'], series: [{ name: 'Tickets', values: [30, 60, null] }] }), { caption: '', columns: ['Label', 'Tickets#', 'Share#', 'Cumulative#'], rows: [
    [['Timeouts', 'Timeouts'], [60, '60'], [0.6667, '66.7%'], [0.6667, '66.7%']],
    [['Auth', 'Auth'], [30, '30'], [0.3333, '33.3%'], [1, '100%']],
    [['DNS', 'DNS'], [null, ''], [null, ''], [null, '']],
  ] }, 'a cause with no count is left out of the order and follows it')
})

test('chartLayout: a waterfall writes subtotals on the baseline, turns its inks for costs and runs across', () => {
  const config = { type: 'waterfall', labels: ['Revenue', 'Cost of sales', 'Gross profit', 'Operating', 'Tax'], total: 'Net', subtotals: [2], values: true, series: [{ name: 'Profit', values: [420, -180, 999, -90, -40] }] } as const
  const layout = chartLayout(config)
  assert.deepEqual(layout.points.map(point => point.text), ['Revenue: 420', 'Cost of sales: -180 (240)', 'Gross profit: 240', 'Operating: -90 (150)', 'Tax: -40 (110)', 'Net: 110'], 'a subtotal is the count there, whatever its value')
  const gross = layout.points[2].marks[0]
  assert.deepEqual([gross.classes, gross.y, gross.height], ['chart-bar', '52%', '48%'], 'it stands on the baseline')
  assert.deepEqual(layout.values.map(value => value.text), ['420', '-180', '240', '-90', '-40', '110'])
  assert.deepEqual(table(config).rows.map(row => row.map(cell => cell[1])), [['Revenue', '420', '420'], ['Cost of sales', '-180', '240'], ['Gross profit', '', '240'], ['Operating', '-90', '150'], ['Tax', '-40', '110'], ['Net', '', '110']])
  const costs = chartLayout({ type: 'waterfall', labels: ['Open', 'Rent', 'Savings'], good: 'down', series: [{ name: 'Spend', values: [100, 20, -10] }] })
  assert.deepEqual(costs.points.map(point => point.marks[0].classes), ['chart-bar', 'chart-bar chart-bar-rise chart-bar-reversed', 'chart-bar chart-bar-down chart-bar-fall chart-bar-reversed'], 'where up is not good, the inks turn')
  const across = chartLayout({ ...config, horizontal: true })
  assert.deepEqual(across.points.map(point => point.marks[0].classes), ['chart-bar chart-bar-across', 'chart-bar chart-bar-across chart-bar-down chart-bar-fall', 'chart-bar chart-bar-across', 'chart-bar chart-bar-across chart-bar-down chart-bar-fall', 'chart-bar chart-bar-across chart-bar-down chart-bar-fall', 'chart-bar chart-bar-across'])
  assert.match(across.paths[0].d, /^M84 13\.5V19\.83M48 30\.17V36\.5/, 'the hairlines run down from each bar\'s end to the next row')
  assert.deepEqual(across.ticks.filter(tick => tick.classes.includes('chart-tick-y')).map(tick => tick.text), config.labels.concat('Net'))
  assert.deepEqual([across.values[0].classes, across.tail], ['chart-value chart-value-across', 4], 'its values after the bars, as wide as the widest')
})

test('chartLayout: a funnel writes a share of the first stage, of the one before or none, and can be drawn to a scale it is given', () => {
  const stages = [{ name: 'Visits', value: 12000 }, { name: 'Sign-ups', value: 3000 }, { name: 'Paid', value: 600 }]
  assert.deepEqual(chartLayout({ type: 'funnel', series: stages }).points.map(point => point.text), ['Visits: 12,000 (100%)', 'Sign-ups: 3,000 (25%)', 'Paid: 600 (5%)'])
  assert.deepEqual(chartLayout({ type: 'funnel', share: 'previous', series: stages }).points.map(point => point.text), ['Visits: 12,000', 'Sign-ups: 3,000 (25%)', 'Paid: 600 (20%)'], 'each step\'s conversion')
  assert.deepEqual(chartLayout({ type: 'funnel', share: false, series: stages }).values.map(value => value.text), ['12,000', '3,000', '600'])
  assert.equal(chartLayout({ type: 'funnel', max: 24000, series: stages }).points[0].marks[0].d.slice(0, 11), 'M25 0.7H75L', 'a wider max draws the flow to its scale')
  assert.equal(chartLayout({ type: 'funnel', max: 100, series: stages }).points[0].marks[0].d.slice(0, 10), 'M0 0.7H100', 'and a narrower one is not read')
  assert.deepEqual(table({ type: 'funnel', share: 'previous', series: stages }), { caption: '', columns: ['Name', 'Value#', 'Conversion#'], rows: [[['Visits', 'Visits'], [12000, '12,000'], [null, '']], [['Sign-ups', 'Sign-ups'], [3000, '3,000'], [0.25, '25%']], [['Paid', 'Paid'], [600, '600'], [0.2, '20%']]] })
  assert.deepEqual(table({ type: 'funnel', share: false, series: stages }).columns, ['Name', 'Value#'])
})

test('chartLayout: with change a dumbbell and a slope write the change from the first value to the last', () => {
  const pay = { type: 'dumbbell', labels: ['Build', 'Deploy'], change: true, series: [{ name: '2024', values: [40, 12] }, { name: '2025', values: [52, 9] }] } as const
  const layout = chartLayout(pay)
  assert.deepEqual(layout.points.map(point => point.text), ['Build: 2024 40, 2025 52, Change +12', 'Deploy: 2024 12, 2025 9, Change -3'])
  assert.deepEqual(layout.points[0].marks.map(mark => [mark.classes, mark.name ?? null]), [['chart-stem', null], ['chart-dot', '2024'], ['chart-dot chart-dot-hollow', '2025'], ['chart-whisker', 'Change']], 'the readout says it last, from a mark of no length')
  assert.deepEqual(layout.values.map(value => [value.text, value.classes, value.y]), [['+12', 'chart-value', '13.333%'], ['-3', 'chart-value', '80%']], 'over the higher end')
  const across = chartLayout({ ...pay, horizontal: true })
  assert.deepEqual(across.values.map(value => [value.text, value.classes, value.x]), [['+12', 'chart-value chart-value-across', '86.667%'], ['-3', 'chart-value chart-value-across', '20%']], 'beyond the end further along')
  assert.equal(across.tail, 4)
  assert.deepEqual(table(pay).rows.map(row => row.map(cell => cell[1])), [['Build', '40', '52', '+12'], ['Deploy', '12', '9', '-3']])
  assert.equal(chartLayout({ ...pay, change: false }).values.length, 0)
  const share = chartLayout({ type: 'slope', labels: ['2020', '2024'], change: true, words: { change: 'Δ' }, series: [{ name: 'Virginia', values: [82, 55] }, { name: 'Oregon', values: [60, 70] }] })
  assert.deepEqual(share.values.filter(value => value.classes.includes('across')).map(value => value.text), ['70 (+10)  Oregon', '55 (-27)  Virginia'])
  assert.deepEqual(share.points.map(point => point.text), ['Virginia: 2020 82, 2024 55, Δ -27', 'Oregon: 2020 60, 2024 70, Δ +10'])
  // A change between two shares is points, which a function writes where format would write a share.
  const points = chartLayout({ type: 'slope', labels: ['2019', '2024'], format: value => `${value}%`, change: change => `${change} pts`, series: [{ name: 'Firefox', values: [9, 3] }, { name: 'Chrome', values: [58, 65] }] })
  assert.deepEqual(points.values.filter(value => value.classes.includes('across')).map(value => value.text), ['65% (+7 pts)  Chrome', '3% (-6 pts)  Firefox'], 'from the top end down')
  assert.deepEqual(chartLayout({ ...pay, change: change => `${change} min` }).values.map(value => value.text), ['+12 min', '-3 min'])
})

test('chartLayout: highlight steps the other series back, keeping their colors, places and order', () => {
  const layout = chartLayout({ type: 'line', labels: ['Nov', 'Dec'], dots: true, highlight: 'Osaka', series: [...regions, { name: 'Previous period', quiet: true, values: [3, 4] }] })
  assert.deepEqual(layout.paths.map(path => [path.classes, path.category ?? null]), [['chart-line chart-series-quiet', null], ['chart-line chart-series-dim', 'blue'], ['chart-line', 'orange']], 'a quiet series is left as it is')
  assert.deepEqual(layout.legend.map(key => key.mark), ['chart-key-mark chart-key-line chart-series-dim', 'chart-key-mark chart-key-line', 'chart-key-mark chart-key-line chart-series-quiet'])
  assert.deepEqual(layout.points[0].marks.map(mark => mark.classes), ['chart-dot chart-series-dim', 'chart-dot', 'chart-dot chart-dot-quiet chart-series-quiet'])
  assert.equal(layout.points[0].text, 'Nov: Tokyo 42, Osaka 30, Previous period 3', 'the readout keeps the order of the data')
  assert.deepEqual(chartLayout({ type: 'bar', labels: ['Nov'], highlight: ['Tokyo', 'Osaka'], series: regions }).points[0].marks.map(mark => mark.classes), ['chart-bar', 'chart-bar'], 'every series highlighted is no change')
  assert.deepEqual(chartLayout({ type: 'bar', labels: ['Nov'], highlight: 'Kyoto', series: regions }).points[0].marks.map(mark => mark.classes), ['chart-bar', 'chart-bar'], 'nor is a name no series shown has')
  assert.deepEqual(chartLayout({ type: 'bar', labels: ['Nov'], highlight: 'Osaka', hidden: ['Osaka'], series: regions }).points[0].marks.map(mark => mark.classes), ['chart-bar'], 'nor a series the legend hides')
  assert.deepEqual(chartLayout({ type: 'donut', highlight: 'Video', series: [{ name: 'Photos', value: 4 }, { name: 'Video', value: 2 }] }).points.map(point => point.marks[0].classes), ['chart-slice chart-series-dim', 'chart-slice'])
})

test('chartLayout: a series writes its values its own way, in the readout, on the plot and in the table', () => {
  const config = { type: 'bar', labels: ['Mon', 'Tue'], values: true, format: (value: number) => `${value} ms`, series: [{ name: 'Latency', values: [120, 80] }, { name: 'Errors', values: [0.02, 0.015], format: (value: number) => `${value * 100}%` }] } as const
  const layout = chartLayout(config)
  assert.equal(layout.points[0].text, 'Mon: Latency 120 ms, Errors 2%')
  assert.deepEqual(layout.values.map(value => value.text), ['120 ms', '2%', '80 ms', '1.5%'])
  assert.deepEqual(table(config).rows[0], [['Mon', 'Mon'], [120, '120 ms'], [0.02, '2%']])
  assert.equal(chartCsv(config), 'Label,Latency,Errors\r\nMon,120,0.02\r\nTue,80,0.015\r\n', 'a file keeps the numbers as the data has them')
  assert.deepEqual(chartLayout({ type: 'donut', series: [{ name: 'Used', value: 4, format: value => `${value} GB` }, { name: 'Free', value: 2 }] }).points.map(point => point.text), ['Used: 4 GB (66.7%)', 'Free: 2 (33.3%)'])
  assert.deepEqual(table({ type: 'heatmap', labels: ['09'], series: [{ name: 'Mon', values: [0.5], format: value => `${value * 100}%` }] }).rows, [[['Mon', 'Mon'], [0.5, '50%']]])
})

test('chartLayout: with unit a waffle\'s cell is that many of what is counted', () => {
  const layout = chartLayout({ type: 'waffle', unit: 20, series: [{ name: 'Production', value: 1240 }, { name: 'Preview', value: 300 }] })
  assert.deepEqual(layout.points.map(point => point.marks.length), [62, 15], 'a cell to each 20, rounded as the shares are')
  assert.deepEqual(layout.points[0].marks[0], { kind: 'bar', classes: 'chart-unit', category: 'blue', name: 'Production', value: '1,240 (80.5%)', x: '0%', y: '88.889%', width: '11.111%', height: '11.111%' }, 'in rows as near a square as they make, from the foot')
  assert.deepEqual(layout.legend.map(key => key.value), ['1,240', '300'], 'the legend says each value')
  assert.deepEqual(table({ type: 'waffle', unit: 20, series: [{ name: 'Production', value: 1240 }] }).columns, ['Name', 'Value#', 'Share#'])
  // With max the grid has room for that many, so two waffles given one max have cells of one size.
  const room = chartLayout({ type: 'waffle', unit: 20, max: 3000, series: [{ name: 'Production', value: 1240 }, { name: 'Preview', value: 300 }] })
  assert.deepEqual(room.points.map(point => point.marks.length), [62, 15], 'the cells are still the whole\'s')
  assert.deepEqual([room.points[0].marks[0].width, room.points[0].marks[0].y], ['7.692%', '92.308%'], 'in a grid of 13 to a row, from the foot')
  assert.equal(chartLayout({ type: 'waffle', unit: 20, max: 100, series: [{ name: 'Production', value: 1240 }] }).points[0].marks[0].width, '12.5%', 'a max under the whole leaves the grid the whole\'s')
  assert.equal(chartLayout({ type: 'waffle', max: 3000, series: [{ name: 'Production', value: 1240 }] }).points[0].marks[0].width, '10%', 'without unit, max is not read')
})

test('chartLayout: nothing to draw is still a layout, in every form', () => {
  const types = ['line', 'area', 'bar', 'scatter', 'pie', 'donut', 'rings', 'radar', 'waterfall', 'range', 'dumbbell', 'slope', 'bump', 'marimekko', 'histogram', 'box', 'heatmap', 'funnel', 'waffle', 'treemap', 'sunburst', 'bullet', 'pareto', 'pyramid', 'diverging', 'strip', 'sankey'] as const
  assert.deepEqual([...chartForms()].sort(), [...types].sort(), 'chart.js has every form')
  for (const type of types) {
    for (const config of [{ type }, { type, labels: ['a'], series: [{ name: 'A' }] }, { type, series: [{ name: 'A', values: [], value: 0, points: [], ranges: [], children: [] }] }]) {
      const layout = chartLayout(config)
      assert.doesNotMatch(JSON.stringify(layout), /NaN|Infinity|undefined%/, type)
      assert.equal(typeof chartMarkup(layout), 'string', type)
    }
  }
  assert.throws(() => chartLayout({ type: 'nothing' as never }), /No form draws a "nothing" chart/, 'a type no form draws says which module to take')
})

test('chartLayout: a chart with nothing to draw keeps its room and says so in words, in every form', () => {
  const types = [...chartForms()]
  const nothing = [
    { series: [] },
    { labels: week },
    { labels: week, series: [{ name: 'Tokyo' }, { name: 'Osaka', values: [] }] },
    { labels: week, series: [{ name: 'Tokyo', values: week.map(() => null), low: [], high: [], points: [], ranges: [], children: [] }] },
  ]
  for (const type of types) {
    for (const config of nothing) {
      const layout = chartLayout({ type, label: 'Requests', ...config })
      assert.equal(layout.empty, 'No data', `${type} says so`)
      assert.deepEqual([layout.points, layout.values, layout.center, layout.scale], [[], [], null, null], `${type} draws no mark`)
      assert.ok(layout.ticks.every(tick => !/^[\d.,%-]+$/.test(tick.text)), `${type} writes no figure of a scale of nothing`)
      assert.equal(layout.grid.length + layout.paths.length, type === 'pyramid' ? 2 : 1, `${type} keeps one line to stand on, and a pyramid one to each half`)
      const markup = chartMarkup(layout)
      assert.match(markup, /<svg class="chart-plot[^"]*" role="img" aria-label="Requests">/, `${type}: a list of nothing is no list`)
      assert.match(markup, /<p class="chart-empty">No data<\/p><div class="chart-tip"/)
      assert.doesNotMatch(markup, /role="list"|chart-point/)
    }
  }
  // A plot with a foot keeps its baseline and the names along it: the period is known, its values are not.
  for (const type of ['bar', 'line'] as const) {
    const layout = chartLayout({ type, labels: week, series: [], empty: 'No requests in this period' })
    assert.equal(layout.empty, 'No requests in this period')
    assert.deepEqual(layout.grid, [{ x1: '0', y1: '100%', x2: '100%', y2: '100%', base: true }])
    assert.deepEqual(layout.ticks.map(tick => tick.text), week)
    assert.deepEqual([layout.foot, layout.gutter, layout.tail], [true, 0, 0], 'no room is kept for figures that are not written')
  }
  assert.ok(chartLayout({ type: 'bar', labels: week, series: [] }).ticks.every(tick => !tick.classes.includes('chart-tick-start')), 'bars to come keep their bands')
  // A pie, a donut and rings keep their rim.
  for (const type of ['pie', 'donut', 'rings', 'sunburst'] as const) {
    const layout = chartLayout({ type, series: [] })
    assert.deepEqual(layout.paths, [{ kind: 'web', classes: 'chart-web', d: 'M0 -50A50 50 0 1 1 0 50A50 50 0 1 1 0 -50' }], type)
    assert.deepEqual(layout.grid, [], type)
  }
  // A heatmap keeps the names of its rows and columns.
  const heat = chartLayout({ type: 'heatmap', labels: ['09', '12'], series: [{ name: 'Mon', values: [] }, { name: 'Tue', values: [null, null] }] })
  assert.deepEqual(heat.ticks.map(tick => tick.text), ['09', '12', 'Mon', 'Tue'])
  assert.equal(heat.gutter, 3, 'and the room its rows\' names take')
  assert.equal(heat.scale, null, 'a scale of nothing is not written')
  // A pyramid keeps its steps between its halves and a diverging chart its statements, so both are as wide as they will be.
  const steps = { labels: ['65+', '18–64'], series: [{ name: 'Women', values: [] }, { name: 'Men', values: [] }] }
  assert.deepEqual([chartLayout({ type: 'pyramid', ...steps }).ticks.map(tick => tick.text), chartLayout({ type: 'pyramid', ...steps }).middle], [['65+', '18–64'], chartLayout({ type: 'pyramid', ...steps, series: [{ name: 'Women', values: [3, 4] }, { name: 'Men', values: [4, 3] }] }).middle])
  assert.ok(chartLayout({ type: 'diverging', labels: ['Meetings are a good use of my time'], series: steps.series }).ticks.some(tick => tick.text === 'Meetings are a good use of my time'))
  // The legend stays: the series are known. Hidden from it, they are not missing, and the plot says nothing.
  const named = chartLayout({ type: 'line', labels: week, series: [{ name: 'Tokyo', values: [] }, { name: 'Osaka', values: [] }] })
  assert.deepEqual(named.legend.map(key => key.name), ['Tokyo', 'Osaka'])
  const hidden = chartLayout({ type: 'line', labels: week, series: regions, hidden: ['Tokyo', 'Osaka'] })
  assert.deepEqual([hidden.points.length, hidden.empty, hidden.legend.length], [0, '', 2], 'every series unchecked is not an empty chart')
  assert.equal(chartLayout({ type: 'bar', series: [], empty: '' }).empty, '', 'an empty string writes nothing')
  assert.doesNotMatch(chartMarkup({ type: 'bar', series: [], empty: '' }), /chart-empty/)
  assert.match(chartMarkup({ type: 'bar', series: [], empty: 'None & <b>' }), /<p class="chart-empty">None &amp; &lt;b&gt;<\/p>/)
  // A value of nothing is a value: a chart of zeros is drawn.
  assert.equal(chartLayout({ type: 'bar', labels: week, series: [{ name: 'Tokyo', values: week.map(() => 0) }] }).empty, '')
  assert.equal(chartLayout({ type: 'rings', series: [{ name: 'Move', value: 0 }] }).empty, '')
})

test('chartMarkup: every chart satisfies the contract, and words are escaped', () => {
  const index = createIndex(contracts())
  const preset = utilities('library')
  try {
    const known = (name: string) => index.classes.has(name) || preset.has(name)
    const charts = [
      { type: 'line', label: 'Latency', labels: week, series: regions },
      { type: 'area', stacked: true, label: 'Sessions', labels: week, series: regions },
      { type: 'bar', stacked: true, values: true, label: 'Tickets', labels: week, series: regions, toggle: false },
      { type: 'bar', horizontal: true, values: true, label: 'Pages', labels: week, series: [regions[0]], current: 2 },
      { type: 'donut', label: 'Storage', series: [{ name: 'Photos', value: 4 }, { name: 'Video', value: 2 }], center: { value: '6 GB', label: 'Used' } },
      { type: 'rings', label: 'Goals', series: [{ name: 'Move', value: 72 }] },
      { type: 'radar', label: 'Scores', labels: ['a', 'b', 'c'], series: regions },
      { type: 'scatter', label: 'Size against time', series: [{ name: 'API', points: [{ x: 1, y: 2 }] }, { name: 'Pages', points: [{ x: 2, y: 1 }] }] },
      { type: 'scatter', label: 'Markets', series: [{ name: 'Markets', points: [{ x: 1, y: 2, size: 3 }] }] },
      { type: 'line', label: 'Forecast', labels: week, series: [{ ...regions[0], low: regions[0].values.map(value => value - 5), high: regions[0].values.map(value => value + 5) }] },
      { type: 'area', stacked: 'stream', label: 'Listening', labels: week, series: regions },
      { type: 'bar', mark: 'lollipop', label: 'Response', labels: week, series: [regions[0]] },
      { type: 'bar', label: 'Revenue', labels: week, series: [regions[0]], partial: 6 },
      { type: 'area', label: 'Sign-ups', labels: week, series: regions, partial: 6 },
      { type: 'waterfall', label: 'Cash', total: 'End', values: true, labels: week, series: [{ name: 'Cash', values: [40, 10, -20, 5, -8, 12, 3] }] },
      { type: 'range', label: 'Temperature', labels: ['a', 'b'], series: [{ name: 'Tokyo', ranges: [[1, 4], [2, 6]] }] },
      { type: 'dumbbell', label: 'Pay', labels: week, series: regions },
      { type: 'slope', label: 'Share', labels: ['2019', '2024'], series: regions },
      { type: 'bump', label: 'Rank', labels: week, series: regions },
      { type: 'marimekko', label: 'Revenue', labels: week, series: regions },
      { type: 'histogram', label: 'Response time', series: [regions[0]] },
      { type: 'box', label: 'Latency', series: regions },
      { type: 'heatmap', label: 'Activity', labels: week, series: regions },
      { type: 'funnel', label: 'Sign-up', series: [{ name: 'Visits', value: 9 }, { name: 'Paid', value: 2 }] },
      { type: 'waffle', label: 'Browsers', series: [{ name: 'Chrome', value: 6 }, { name: 'Safari', value: 4 }] },
      { type: 'treemap', label: 'Bundle', series: [{ name: 'react-dom', value: 6, category: 'blue' }, { name: 'editor', value: 4 }] },
      { type: 'sunburst', label: 'Devices', series: [{ name: 'Mobile', children: [{ name: 'iOS', value: 3 }, { name: 'Android', value: 2 }] }, { name: 'Desktop', value: 5 }] },
      { type: 'sankey', label: 'Visits', highlight: 'Docs', series: [{ name: 'Search', children: [{ name: 'Docs', value: 6 }, { name: 'Pricing', value: 4 }] }, { name: 'Docs', category: 'blue', children: [{ name: 'Left', value: 5 }] }] },
      { type: 'bullet', label: 'Revenue', values: true, grades: ['Poor', 'Fair', 'Good'], series: [{ name: 'North', value: 270, target: 250, bands: [150, 225, 300] }, { name: 'South', target: 200, bands: [150, 225, 300], quiet: true }] },
      { type: 'bullet', label: 'Revenue', horizontal: false, series: [{ name: 'North', value: -20, target: 250, bands: [150, 300] }] },
      { type: 'pyramid', label: 'Residents', values: true, change: true, labels: ['65+', '18–64', '0–17'], series: [{ name: 'Women', values: [30, 80, 20] }, { name: 'Men', values: [20, 80, 25] }] },
      { type: 'diverging', label: 'Answers', values: true, labels: ['I know what is expected of me', 'Meetings'], series: [{ name: 'Disagree', values: [5, 40] }, { name: 'Neutral', values: [15, 20] }, { name: 'Agree', values: [80, 40] }] },
      { type: 'diverging', label: 'Answers', neutral: 'apart', labels: ['Search', 'Billing'], series: [{ name: 'Unhappy', values: [5, 40] }, { name: 'No opinion', values: [15, 20] }, { name: 'Happy', values: [80, 40] }] },
      { type: 'strip', label: 'Latency', values: true, series: regions, references: [{ value: 50, label: 'Limit' }] },
      { type: 'strip', label: 'Latency', horizontal: false, series: [{ name: 'Payments', children: [{ name: 'Checkout', value: 9 }, { name: 'Refunds', value: 9 }] }] },
      { type: 'pareto', label: 'Tickets', labels: ['Auth', 'DNS'], series: [{ name: 'Tickets', values: [3, 9] }], references: [{ value: 80, label: '80%' }] },
      { type: 'waterfall', label: 'Costs', labels: ['Open', 'Rent', 'Subtotal', 'Ads'], subtotals: [2], good: 'down', horizontal: true, values: true, series: [{ name: 'Spend', values: [40, 10, null, -5] }] },
      { type: 'dumbbell', label: 'Pay', labels: week, change: true, horizontal: true, series: regions },
      { type: 'slope', label: 'Share', labels: ['2019', '2024'], change: true, highlight: 'Tokyo', series: regions },
      { type: 'line', label: 'Requests', labels: week, highlight: 'Osaka', series: regions },
      { type: 'waffle', label: 'Deploys', unit: 2, series: [{ name: 'Production', value: 31 }, { name: 'Preview', value: 9 }] },
    ] as const
    for (const config of charts) assert.deepEqual(check(`<figure class="chart">${chartMarkup(config)}</figure>`, index, { knows: known, strict: true }), [], config.type)
  } finally { preset.dispose() }

  const markup = chartMarkup({ type: 'bar', label: 'A "quoted" <label>', labels: ['<b>'], series: [{ name: 'x & y', values: [1] }, { name: '<i>', values: [2] }] })
  assert.doesNotMatch(markup, /<b>|<i>|"quoted"/)
  assert.match(markup, /aria-label="A &quot;quoted&quot; &lt;label&gt;"/)
  assert.match(markup, /data-name="x &amp; y"/)
})

test('chartLayout: names too long to stand side by side in a phone\'s plot thin out, and short ones stay', () => {
  // A phone's card leaves the plot about 20em of the names' own size.
  const months = ['January', 'Sales', 'Refunds', 'Payroll', 'Grants', 'Rent']
  assert.deepEqual(written(chartLayout({ type: 'waterfall', total: 'June', labels: months, series: [{ name: 'Cash', values: [420, 310, -64, -280, 90, -110] }] }), 20), ['January', 'Refunds', 'Grants', 'June'], 'seven names of seven letters would meet under a phone\'s plot')
  assert.deepEqual(written(chartLayout({ type: 'bar', labels: week, series: [regions[0]] }), 20), week, 'seven days of three letters all stand')
  assert.deepEqual(written(chartLayout({ type: 'bar', labels: ['Control', 'A', 'B', 'C'], series: [{ name: 'Score', values: [52, 61, 58, 70] }] }), 20), ['Control', 'A', 'B', 'C'])
})

test('chartLayout: a histogram\'s scale counts whole readings', () => {
  const few = chartLayout({ type: 'histogram', series: [{ name: 'Readings', values: [3, 7, 12, 14, 18, 22, 26] }] })
  assert.deepEqual(few.ticks.filter(tick => tick.classes.includes('chart-tick-y')).map(tick => tick.text), ['0', '1', '2'], 'no tick at half a reading')
  const more = chartLayout({ type: 'histogram', bins: 2, series: [{ name: 'Readings', values: [1, 2, 3, 4, 5, 6, 11] }] })
  assert.ok(more.ticks.filter(tick => tick.classes.includes('chart-tick-y')).every(tick => Number.isInteger(Number(tick.text))), 'every tick is a whole count')
})

test('chartLayout: a pyramid stands two groups back to back on one scale, the larger one\'s surplus apart', () => {
  const ages = { type: 'pyramid' as const, labels: ['65+', '18–64', '0–17'], series: [{ name: 'Women', values: [30, 80, 20] }, { name: 'Men', values: [20, 80, 25] }] }
  const layout = chartLayout(ages)
  assert.deepEqual(layout.points.map(point => point.text), ['65+: Women 30, Men 20', '18–64: Women 80, Men 80', '0–17: Women 20, Men 25'], 'a row says both its sides')
  assert.deepEqual(layout.ticks.filter(tick => tick.classes.includes('chart-tick-between')).map(tick => [tick.text, tick.x]), [['65+', '50%'], ['18–64', '50%'], ['0–17', '50%']], 'the names stand in the middle')
  assert.equal(layout.middle, 5, 'in a room as wide as the longest')
  const figuresOf = (side: string) => layout.ticks.filter(tick => tick.classes.includes(`chart-tick-${side}`)).map(tick => [tick.text, tick.x])
  assert.deepEqual(figuresOf('before').at(-1), ['0', '50%'], 'both scales begin at zero in the middle')
  assert.deepEqual(figuresOf('after')[0], ['0', '50%'])
  assert.deepEqual(figuresOf('before').map(([text]) => text).reverse(), figuresOf('after').map(([text]) => text), 'and are one scale, mirrored')
  // A side ends where its value does, whichever parts it is drawn in.
  const ends = (config: Parameters<typeof chartLayout>[0]) => chartLayout(config).points.map(point => [Math.min(...point.marks.filter(mark => mark.kind === 'bar').map(mark => pct(mark.x))), Math.max(...point.marks.filter(mark => mark.kind === 'bar').map(mark => pct(mark.x) + pct(mark.width)))].map(end => Math.round(end * 10) / 10))
  assert.deepEqual(ends(ages), [[31.3, 62.5], [0, 100], [37.5, 65.6]])
  const parts = layout.points.map(point => point.marks.map(mark => [mark.classes.replace(/chart-bar-?/g, '').trim().replace(/\s+/g, ' '), mark.name]))
  assert.deepEqual(parts, [[['across down surplus', undefined], ['across down shared', 'Women'], ['across', 'Men']], [['across down', 'Women'], ['across', 'Men']], [['across down', 'Women'], ['across surplus', undefined], ['across shared', 'Men']]], 'what one side has more is a part of its own, a second shade')
  assert.ok(layout.points.every(point => point.marks.every(mark => mark.tone === undefined)), 'and both sides are in their whole color')
  assert.equal(chartLayout({ ...ages, series: [{ name: 'Women', values: [1000, 0, 5] }, { name: 'Men', values: [1002, 4, 0] }] }).points.map(point => point.marks.length).join(), '2,2,2', 'a difference under a pixel is not drawn, and a side with nothing beside it is one bar')
  // The difference is said, unsigned, and is a column of the table.
  const compared = { ...ages, change: true, words: { change: 'Gap' } }
  assert.equal(chartLayout(compared).points[2].text, '0–17: Women 20, Men 25, Gap 5')
  assert.equal(chartLayout({ ...ages, change: (gap: number) => `${gap} pts` }).points[0].marks.at(-1)?.value, '10 pts')
  assert.deepEqual(table(compared), { caption: '', columns: ['Label', 'Women#', 'Men#', 'Gap#'], rows: [[['65+', '65+'], [30, '30'], [20, '20'], [10, '10']], [['18–64', '18–64'], [80, '80'], [80, '80'], [0, '0']], [['0–17', '0–17'], [20, '20'], [25, '25'], [5, '5']]] })
  // Hidden from the legend, a side leaves the other where it stands, in one shade.
  const alone = chartLayout({ ...ages, hidden: ['Women'] })
  assert.ok(alone.points.every(point => point.marks.every(mark => mark.kind === 'bar' && pct(mark.x) === 50 && !/surplus|shared/.test(mark.classes))))
  // A third series is neither drawn nor named, in the legend, the points or the table.
  const third = { ...ages, series: [...ages.series, { name: 'Not stated', values: [1, 2, 3] }] }
  assert.deepEqual([chartLayout(third).legend.map(key => key.name), table(third).columns], [['Women', 'Men'], ['Label', 'Women#', 'Men#']])
  assert.deepEqual(chartLayout(third).points.map(point => point.text), layout.points.map(point => point.text))
  assert.ok(chartLayout({ ...ages, series: [{ ...ages.series[0], quiet: true }, ages.series[1]] }).points[0].marks.some(mark => /chart-series-quiet/.test(mark.classes)), 'a quiet side is muted')
  // A name too long for the middle is cut after a word, and said whole.
  const wordy = chartLayout({ ...ages, labels: ['Less than one year of service', '1 to 5', 'Over 5'] })
  assert.deepEqual([wordy.ticks.find(tick => tick.classes.includes('chart-tick-between'))!.text, wordy.points[0].label], ['Less than one…', 'Less than one year of service'])
  assert.ok(wordy.middle <= 15)
  // Values stand at the outer ends, with as much room on either side so the names stay in the middle.
  const valued = chartLayout({ ...ages, values: true, series: [{ name: 'Women', values: [30, 80, 20] }, { name: 'Men', values: [20, 1080, 25] }] })
  assert.equal(valued.gutter, valued.tail)
  assert.equal(valued.gutter, 5)
  assert.deepEqual(valued.values.map(value => [value.text, value.classes.split(' ').at(-1)]).slice(2, 4), [['80', 'chart-value-before'], ['1,080', 'chart-value-across']])
  // With no figures under it either, the bars stand on their two baselines and the longest takes its whole half.
  const bare = chartLayout({ ...ages, values: true, axis: false })
  assert.deepEqual([bare.grid.map(line => line.base), bare.ticks.filter(tick => /^\d/.test(tick.text) && !tick.classes.includes('between'))], [[true, true], []])
  assert.equal(pct(bare.points[1].marks.find(mark => mark.kind === 'bar')!.x), 0)
  assert.ok(chartLayout({ ...ages, axis: false }).grid.length > 2, 'without the values the hairlines stay')
  assert.deepEqual(ends({ ...ages, max: 160 })[1], [25, 75], 'max sets the end of both sides')
  assert.deepEqual(chartLayout({ ...ages, current: 1 }).points.map(point => point.current), [false, true, false])
  const written = chartLayout({ ...ages, ticks: 1, format: (value: number) => `${value} people`, tickFormat: (value: number) => `${value}k` })
  assert.equal(written.points[0].text, '65+: Women 30 people, Men 20 people')
  assert.ok(written.ticks.filter(tick => !tick.classes.includes('between')).every(tick => /^\d+k$/.test(tick.text)))
  assert.ok(written.grid.length < layout.grid.length, 'ticks asks for fewer steps to a side')
  const missing = chartLayout({ ...ages, change: true, series: [{ name: 'Women', values: [30, null, 0] }, { name: 'Men', values: [20, 80, 0] }] })
  assert.deepEqual(missing.points.map(point => point.text), ['65+: Women 30, Men 20, Difference 10', '18–64: Men 80', '0–17: Women 0, Men 0, Difference 0'])
})

test('chartLayout: a diverging chart lays each row\'s shares either side of its neutral middle', () => {
  const answers = { type: 'diverging' as const, labels: ['Search', 'Billing'], series: [{ name: 'Disagree', values: [10, 90] }, { name: 'Neutral', values: [20, 60] }, { name: 'Agree', values: [70, 50] }] }
  const layout = chartLayout({ ...answers, values: true })
  assert.deepEqual(layout.points.map(point => point.text), ['Search: Disagree 10 (10%), Neutral 20 (20%), Agree 70 (70%)', 'Billing: Disagree 90 (45%), Neutral 60 (30%), Agree 50 (25%)'], 'every row says its count and its share, one that happens to hold a hundred answers too')
  // The neutral part is halved by zero in every row, and the parts of a row meet and make one whole.
  const zero = pct(layout.grid.find(line => line.base)!.x1)
  for (const point of layout.points) {
    const [under, neutral, over] = point.marks.map(mark => (mark.kind === 'bar' ? [pct(mark.x), pct(mark.x) + pct(mark.width)] : []))
    assert.ok(Math.abs((neutral[0] + neutral[1]) / 2 - zero) < 0.01, 'zero is the middle of the neutral part')
    assert.ok(Math.abs(under[1] - neutral[0]) < 0.01 && Math.abs(neutral[1] - over[0]) < 0.01)
  }
  const lengths = layout.points.map(point => point.marks.reduce((sum, mark) => sum + (mark.kind === 'bar' ? pct(mark.width) : 0), 0))
  assert.ok(Math.abs(lengths[0] - lengths[1]) < 0.01, 'every row is as long, whatever its count')
  assert.ok(layout.ticks.filter(tick => tick.classes.includes('chart-tick-x')).every(tick => /^\d+%$/.test(tick.text)), 'the scale counts shares outward, with no sign')
  assert.deepEqual(layout.values.map(value => value.text), ['10%', '20%', '70%', '45%', '30%', '25%'])
  assert.ok(layout.values.every(value => value.need! > 0), 'a share is written where its part has the room')
  // Two hues, stronger away from the middle, the same in the legend.
  // A share is written in the color read on its part, which it finds by the part's category.
  const written = chartLayout({ ...answers, values: true, labels: ['Search'], series: answers.series.map(({ name }) => ({ name, values: [20] })) })
  assert.deepEqual(written.values.map(value => value.classes), written.points[0].marks.map(mark => `chart-value chart-value-cell${mark.category ? ` chart-value-hue category-${mark.category}` : ''}`))
  assert.deepEqual(written.points[0].marks.map(mark => mark.category), ['orange', undefined, 'blue'])
  const five = chartLayout({ type: 'diverging', labels: ['a'], series: ['a', 'b', 'c', 'd', 'e'].map(name => ({ name, values: [20] })) })
  assert.deepEqual(five.legend.map(key => [key.category, key.tone]), [['orange', 100], ['orange', 50], [undefined, 30], ['blue', 50], ['blue', 100]])
  assert.deepEqual(five.points[0].marks.map(mark => [mark.category, mark.tone]), five.legend.map(key => [key.category, key.tone]))
  assert.deepEqual(chartLayout({ type: 'diverging', labels: ['a'], series: [{ name: 'a', values: [2], category: 'red' }, { name: 'b', values: [2] }, { name: 'c', values: [2] }, { name: 'd', values: [2], category: 'green' }] }).legend.map(key => [key.category, key.tone]), [['red', 100], ['red', 50], ['green', 50], ['green', 100]], 'an end names its side\'s color, and an even count has no neutral')
  // No step falls where neither ink is read on it in the dark scheme, from 55 to 73.
  for (const count of [3, 4, 5, 6, 7, 8, 9]) {
    const tones = chartLayout({ type: 'diverging', labels: ['a'], series: Array.from({ length: count }, (_, index) => ({ name: `${index}`, values: [1] })) }).legend.map(key => key.tone!)
    assert.ok(tones.every(tone => tone < 55 || tone > 73), `${count} answers: ${tones}`)
    assert.deepEqual(tones, [...tones].reverse(), 'both sides take the same steps')
    assert.deepEqual(tones.slice(0, Math.floor(count / 2)), tones.slice(0, Math.floor(count / 2)).sort((a, b) => b - a), 'each stronger toward its end')
  }
  // Set apart, the neutral answers begin on a line of their own and both sides begin at zero.
  const apart = chartLayout({ ...answers, neutral: 'apart' })
  const axis = apart.grid.filter(line => line.base).map(line => pct(line.x1))
  assert.equal(axis.length, 2)
  for (const point of apart.points) {
    const [under, over, neutral] = point.marks.map(mark => (mark.kind === 'bar' ? [pct(mark.x), pct(mark.x) + pct(mark.width)] : []))
    assert.ok(Math.abs(under[1] - axis[0]) < 0.01 && Math.abs(over[0] - axis[0]) < 0.01 && Math.abs(neutral[0] - axis[1]) < 0.01 && neutral[1] <= 100.01)
  }
  // It is named over its column, and is the last to be named wherever the answers are: the parts keep the legend's order.
  assert.deepEqual([apart.legend.map(key => key.name), apart.points[0].marks.map(mark => mark.name)], [['Disagree', 'Agree', 'Neutral'], ['Disagree', 'Agree', 'Neutral']])
  assert.equal(apart.points[0].text, 'Search: Disagree 10 (10%), Agree 70 (70%), Neutral 20 (20%)')
  assert.deepEqual(apart.values.map(value => [value.text, value.classes.includes('chart-note-over')]), [['Neutral', true]])
  assert.ok(chartLayout({ ...answers, neutral: 'apart', values: true }).values.filter(value => value.classes === 'chart-value chart-value-across').length === 2, 'and its shares stand after its bars')
  assert.deepEqual(chartLayout({ ...answers, neutral: 'apart', hidden: ['Neutral'] }).values, [], 'hidden, it leaves no name behind')
  // The two ends of a row are turned, wherever they fall, and one that stands on zero is not turned there.
  const corners = chartLayout({ type: 'diverging', labels: ['a', 'b', 'c', 'd'], series: [{ name: 'No', values: [1, 0, 0, 0] }, { name: 'Maybe', values: [1, 1, 1, 0] }, { name: 'Yes', values: [1, 1, 0, 1] }] })
  assert.deepEqual(corners.points.map(point => point.marks.map(mark => mark.classes.replace(/chart-bar(?:-across|-part)?(?= |$)/g, '').replace(/chart-bar-/g, '').trim().replace(/ +/g, ' '))), [['down', 'inner', ''], ['down', ''], ['floating'], ['']])
  // An answer hidden from the legend changes no share of the others.
  assert.equal(chartLayout({ ...answers, hidden: ['Neutral'] }).points[1].text, 'Billing: Disagree 90 (45%), Agree 50 (25%)')
  // What the rows hold is decided once: percentages where every row adds up to a hundred, or misses it by the rounding
  // of its answers, and one hits it; and counts otherwise, 99, 100 or 101 of them too.
  const said = (rows: number[][]) => chartLayout({ type: 'diverging', labels: rows.map((_, at) => `Q${at}`), series: ['No', 'Maybe', 'Yes'].map((name, at) => ({ name, values: rows.map(row => row[at]) })) }).points.map(point => point.text)
  assert.deepEqual(said([[33, 33, 33], [50, 20, 30], [34, 33, 34]]), ['Q0: No 33%, Maybe 33%, Yes 33%', 'Q1: No 50%, Maybe 20%, Yes 30%', 'Q2: No 34%, Maybe 33%, Yes 34%'], 'as they were given')
  assert.deepEqual(said([[31, 22, 259], [20, 29, 52], [20, 30, 50]]), ['Q0: No 31 (9.9%), Maybe 22 (7.1%), Yes 259 (83%)', 'Q1: No 20 (19.8%), Maybe 29 (28.7%), Yes 52 (51.5%)', 'Q2: No 20 (20%), Maybe 30 (30%), Yes 50 (50%)'])
  for (const total of [98, 99, 101, 102]) assert.match(said([[20, 30, total - 50]])[0], /No 20 \(/, `a single row of ${total} is counted`)
  assert.match(said([[20, 30, 50], [20, 30, 52]])[0], /No 20 \(20%\)/, 'a row two off is not rounding of three answers')
  const whole = chartLayout({ type: 'diverging', labels: ['Q0', 'Q1'], series: [{ name: 'No', values: [33, 50] }, { name: 'Yes', values: [66, 50] }] }).points.map(point => point.marks.reduce((sum, mark) => sum + (mark.kind === 'bar' ? pct(mark.width) : 0), 0))
  assert.ok(Math.abs(whole[0] - whole[1]) < 0.01, 'and a row of 99 is drawn as long as one of 100')
  // A function given for the scale is told how far from zero a step is, the same on both sides.
  const steps = chartLayout({ ...answers, tickFormat: (value: number) => `${value} of 100` }).ticks.filter(tick => / of 100$/.test(tick.text)).map(tick => tick.text)
  assert.ok(steps.length > 2 && steps.every(text => !/[-−]/.test(text)), steps.join())
  assert.deepEqual(chartLayout({ ...answers, min: -100, max: 100, ticks: 2 }).ticks.filter(tick => tick.classes.includes('chart-tick-x')).map(tick => tick.text), ['100%', '0%', '100%'])
  assert.deepEqual(chartLayout({ ...answers, current: 0 }).points.map(point => point.current), [true, false])
  assert.equal(chartLayout({ ...answers, format: (value: number) => `${value} people` }).points[1].text, 'Billing: Disagree 90 people (45%), Neutral 60 people (30%), Agree 50 people (25%)')
  assert.deepEqual(chartLayout({ ...answers, axis: false }).ticks.map(tick => tick.text), ['Search', 'Billing'], 'without its figures the scale keeps its hairlines')
  assert.equal(chartLayout({ ...answers, axis: false }).grid.length, layout.grid.length)
  // A statement stands over its row, one form of it at any width; a short name stands beside.
  assert.equal(layout.ticks.filter(tick => tick.classes.includes('chart-tick-y')).length, 2)
  const statement = 'I would recommend this company as a place to work'
  const long = chartLayout({ ...answers, labels: [statement, 'Meetings'] })
  assert.equal(long.gutter, 0)
  const forms = long.ticks.filter(tick => tick.classes.includes('chart-tick-over'))
  for (const plot of [8, 16, 20, 26, 34, 60]) for (const place of new Set(forms.map(tick => tick.y))) {
    assert.equal(forms.filter(tick => tick.y === place && tick.need! <= plot && (tick.until === undefined || plot < tick.until)).length, 1, `one form of a statement in a plot ${plot}em wide`)
  }
  assert.ok(forms.some(tick => tick.text === statement && tick.until === undefined), 'and the whole of it from some width on')
  // No answer at all draws no bar, and does not stop the rows that have some.
  assert.deepEqual(chartLayout({ ...answers, series: [{ name: 'No', values: [0, 2] }, { name: 'Yes', values: [0, 2] }] }).points.map(point => point.marks.length), [0, 2])
})

test('chartLayout: a strip plot marks every reading, names those that have names, and rules the median', () => {
  const layout = chartLayout({ type: 'strip', label: 'Build time', values: true, series: [{ name: 'Linux', values: [60, 64, 64, null, 80] }, { name: 'macOS', values: [70, 90] }] })
  assert.deepEqual(layout.points.map(point => point.text), ['Linux: 60', 'Linux: 64, Count 2', 'Linux: 80', 'macOS: 70', 'macOS: 90'], 'readings of one value share a point')
  assert.deepEqual(layout.points.map(point => point.index), [0, 1, 4, 5, 6], 'an index is a reading\'s place in the data')
  assert.deepEqual(chartLayout({ type: 'strip', hidden: ['Linux'], series: [{ name: 'Linux', values: [60, 64, 64, null, 80] }, { name: 'macOS', values: [70, 90] }] }).points.map(point => point.index), [5, 6], 'and does not move when another series is hidden')
  assert.equal(layout.label, 'Build time; Linux Median 64; macOS Median 80', 'the medians are said by the plot')
  assert.deepEqual(layout.rules.map(rule => rule.classes), ['chart-median chart-median-rule', 'chart-median chart-median-rule'])
  assert.deepEqual(layout.values.map(value => value.text), ['64', '80'])
  assert.deepEqual(layout.points[1].marks.map(mark => [mark.name, mark.value]), [['Reading', '64'], ['Count', '2'], ['Median', '64']])
  // Each reading takes the pointer to halfway to the next, and never beyond the plot.
  const hits = layout.points.slice(0, 3).map(point => { const hit = point.hit as { x: string, width: string }; return [pct(hit.x), pct(hit.x) + pct(hit.width)] })
  hits.forEach(([from, to], index) => assert.ok(from >= 0 && to <= 100 && from < to && (!index || from >= hits[index - 1][1] - 0.01)))
  // Named readings, a limit, and the table of both.
  const teams = { type: 'strip' as const, references: [{ value: 300, label: 'Limit' }], series: [{ name: 'Payments', children: [{ name: 'Checkout', value: 412 }, { name: 'Refunds', value: 120 }, { name: 'Payouts', value: 120 }] }] }
  assert.deepEqual(chartLayout(teams).points.map(point => point.text), ['Payments: Refunds 120, Payouts 120, below Limit', 'Payments: Checkout 412, above Limit'])
  assert.deepEqual(table(teams), { caption: '', columns: ['Series', 'Name', 'Value#'], rows: [[['Payments', 'Payments'], ['Checkout', 'Checkout'], [412, '412']], [['Payments', 'Payments'], ['Refunds', 'Refunds'], [120, '120']], [['Payments', 'Payments'], ['Payouts', 'Payouts'], [120, '120']]] })
  assert.deepEqual(table({ type: 'strip', series: [{ name: 'Linux', values: [3, null, 4] }] }).rows, [[['Linux', 'Linux'], [3, '3']], [['Linux', 'Linux'], [4, '4']]])
  // Stood up, the scale is beside the plot and the names under it.
  const up = chartLayout({ type: 'strip', horizontal: false, series: [{ name: 'Linux', values: [60, 80] }] })
  assert.equal(up.points[0].x, 0.5)
  assert.ok(up.ticks.some(tick => tick.classes.includes('chart-tick-y') && tick.text === '60'))
  const written = chartLayout({ type: 'strip', horizontal: false, values: true, series: [{ name: 'Linux', values: [60, 80] }] })
  assert.deepEqual([up.values, up.tail, up.free, written.tail], [[], 0, 0, 2], 'and the last median\'s figure may take room after the plot')
  assert.deepEqual(written.values.map(value => [value.classes, value.need]), [['chart-value chart-value-across chart-value-median', undefined]])
  // A tick is whole where it stands alone and lighter the more others stand by it, so a lone one is never the faintest.
  const tones = (values: number[], category?: 'blue') => chartLayout({ type: 'strip', series: [{ name: 'a', values, category }] }).points.map(point => point.marks[0].tone!)
  const crowded = tones([...Array.from({ length: 40 }, (_, index) => 100 + index / 4), 180])
  assert.equal(crowded.at(-1), 88)
  assert.ok(crowded.slice(0, -1).every(tone => tone >= 36 && tone < 88) && crowded[20] < crowded[0], `the middle of a crowd is the lightest: ${crowded}`)
  assert.deepEqual(tones([10, 50, 90], 'blue'), [100, 100, 100], 'in a category a lone tick is the whole color')
  assert.ok(tones([10, 10, 50])[0] > tones([10, 50])[0], 'a tick two readings share is darker than one')
  // A group with no reading keeps its row and says so there and in the plot's name; the scale and the others stand.
  const empty = chartLayout({ type: 'strip', label: 'Build time', words: { missing: 'Keine' }, series: [{ name: 'Linux', values: [60, 80] }, { name: 'BSD', values: [] }] })
  assert.deepEqual([empty.points.length, empty.label], [2, 'Build time; Linux Median 70; BSD Keine'])
  assert.deepEqual(empty.values.map(value => [value.text, value.classes, value.y]), [['Keine', 'chart-value chart-value-across chart-value-missing', '75%']])
  assert.deepEqual(empty.ticks.filter(tick => tick.classes.includes('chart-tick-y')).map(tick => tick.text), ['Linux', 'BSD'])
  // The median is a rule over the ticks, and its figure in every row or in none.
  assert.ok(layout.values.every(value => value.classes.includes('chart-value-median') && value.tall === undefined))
  // What stands free between a rule and the next row is one share of the plot, the same stood up, and the body's to say.
  const rule = layout.rules[0]
  assert.ok(Math.abs(layout.free - (0.5 - (pct(rule.y2) - pct(rule.y1)) / 100)) < 0.001 && layout.free === chartLayout({ type: 'strip', horizontal: false, values: true, series: [{ name: 'Linux', values: [60, 80] }, { name: 'macOS', values: [70, 90] }] }).free)
  assert.match(chartMarkup(layout), new RegExp(`class="chart-body" style="[^"]*; --chart-free: ${layout.free}"`))
  const bare = chartLayout({ type: 'strip', series: [{ name: 'Linux', values: [60, 80] }] })
  assert.deepEqual([bare.values, bare.free], [[], 0])
  assert.doesNotMatch(chartMarkup(bare), /--chart-free/)
  // A reference's label and line are drawn clear of the medians, and any index of a shared tick is current.
  assert.deepEqual(chartLayout({ type: 'strip', current: 2, series: [{ name: 'Linux', values: [60, 64, 64, 80] }] }).points.map(point => point.current), [false, true, false])
  const worded = chartLayout({ type: 'strip', format: (value: number) => `${value} s`, words: { reading: 'Lauf', count: 'Anzahl', median: 'Mittel' }, series: [{ name: 'Linux', values: [60, 64, 64] }] })
  assert.deepEqual(worded.points[1].marks.map(mark => [mark.name, mark.value]), [['Lauf', '64 s'], ['Anzahl', '2'], ['Mittel', '64 s']])
  assert.deepEqual([worded.points[1].text, worded.label], ['Linux: 64 s, Anzahl 2', 'Linux Mittel 64 s'])
  const limited = chartLayout({ type: 'strip', values: true, references: [{ value: 71, label: 'Limit 71 s' }], series: [{ name: 'Linux', values: [60, 70, 80] }, { name: 'macOS', values: [61, 72, 83] }] })
  assert.deepEqual(limited.rules.map(rule => /median/.test(rule.classes)), [true, true, false])
  assert.deepEqual(limited.values.filter(value => value.classes.includes('median')).map(value => value.classes.split(' ').at(-1)), ['chart-value-end', 'chart-value-start'], 'a figure ends or begins at its rule where the line would run through it')
  assert.ok(limited.values.some(value => /chart-note-over/.test(value.classes)), 'and the label stands over the plot')
  // The label takes the side of its line where the first row's median is not under it, and one that is longer than the
  // plot after its line says how far the plot's end is. With no figure written, or one on the other side, it ends there.
  const label = (median: number, options: Partial<ChartConfig> = {}) => {
    const note = chartLayout({ type: 'strip', values: true, min: 0, max: 500, references: [{ value: 300, label: 'Limit 300 ms' }], series: [median, 98, 80].map((value, index) => ({ name: ['Payments', 'Search', 'Accounts'][index], values: [value - 30, value, value + 30] })), ...options }).values.find(value => value.text === 'Limit 300 ms')!
    return [note.classes, note.x, note.rule, note.until]
  }
  assert.deepEqual(label(219), ['chart-note chart-note-start chart-note-over', '60%', 0.4, undefined])
  assert.deepEqual(label(219, { values: false }), ['chart-note chart-note-over', '60%', undefined, undefined])
  assert.deepEqual(label(360), ['chart-note chart-note-over', '60%', undefined, undefined])
  // Near the plot's end it stands over the figure in a narrow plot whichever side it takes, and is a line higher there.
  const [classes, , room, until] = label(260, { max: 340 })
  assert.deepEqual([classes, room], ['chart-note chart-note-start chart-note-over chart-note-high', 0.1176])
  assert.ok(Number(until) > 16 && Number(until) < 40, `until ${until}`)
  assert.deepEqual(chartLayout({ type: 'strip', min: 0, max: 100, ticks: 2, tickFormat: value => `${value} s`, series: [{ name: 'Linux', values: [60, 80] }] }).ticks.filter(tick => / s$/.test(tick.text)).map(tick => tick.text), ['0 s', '50 s', '100 s'])
})

test('chartLayout: a marimekko\'s name wider than its column is held inside the plot, and that of the narrowest column gives way first', () => {
  const layout = chartLayout({ type: 'marimekko', labels: ['Americas', 'Europe', 'Other'], series: [{ name: 'Hardware', values: [400, 200, 10] }, { name: 'Software', values: [300, 300, 10] }] })
  assert.deepEqual(under(layout).map(tick => [tick.text, tick.x, tick.at![0]]), [['Americas', '28%', 0.28], ['Europe', '77.2%', 0.772], ['Other', '99.2%', 0.992]], 'each carries the middle of its column, which the stylesheet holds inside the plot')
  assert.deepEqual(first(layout), ['Other'], 'the name of the narrowest column is the first to give way')
  assert.deepEqual(written(layout, 12), ['Americas', 'Europe'])
  assert.deepEqual(written(layout, 6), ['Americas'], 'and that of the widest is the last')
})

test('chartLayout: a waterfall\'s missing step draws nothing and a step of nothing is not a status', () => {
  const layout = chartLayout({ type: 'waterfall', total: 'Close', values: true, labels: ['Open', 'A', 'B', 'C'], series: [{ name: 'Cash', values: [100, 40, null, 0] }] })
  assert.deepEqual(layout.points.map(point => point.text), ['Open: 100', 'A: +40 (140)', 'B', 'C: 0 (140)', 'Close: 140'], 'a missing step says only its name')
  assert.equal(layout.points[2].marks.length, 0)
  assert.equal(layout.points[3].marks[0].classes, 'chart-bar', 'a step of nothing is ink, not the success ink')
  assert.deepEqual(layout.values.map(value => value.text), ['100', '+40', '0', '140'])
  assert.equal(layout.paths[0].d.match(/M/g)?.length, 3, 'the hairline runs across the missing step')
})

test('chartLayout: a series a missing value ends early is still named', () => {
  const bump = chartLayout({ type: 'bump', labels: ['2022', '2023', '2024'], series: [{ name: 'Atlas', values: [1, 2, 3] }, { name: 'Beacon', values: [3, 2, null] }] })
  assert.deepEqual(bump.values.map(value => [value.text, value.x]), [['Atlas', '100%'], ['Beacon', '50%']])
  const slope = chartLayout({ type: 'slope', labels: ['2019', '2022', '2024'], series: [{ name: 'Chrome', values: [50, 55, 60] }, { name: 'Edge', values: [10, 12, null] }] })
  assert.deepEqual(slope.values.filter(value => value.classes.includes('chart-value-across')).map(value => [value.text, value.x]), [['12  Edge', '50%'], ['60  Chrome', '100%']])
})

test('chartLayout: a radar\'s missing value parts its outline instead of standing at the middle', () => {
  const whole = chartLayout({ type: 'radar', max: 100, labels: ['A', 'B', 'C', 'D', 'E'], series: [{ name: 'One', values: [80, 70, 50, 60, 90] }] })
  assert.match(whole.paths[1].d, /Z$/)
  const parted = chartLayout({ type: 'radar', max: 100, labels: ['A', 'B', 'C', 'D', 'E'], series: [{ name: 'One', values: [80, 70, null, 60, 90] }] })
  const d = parted.paths[1].d
  assert.doesNotMatch(d, /Z/, 'the outline is not closed across the gap')
  assert.equal(d.match(/M/g)?.length, 1, 'one run, from the spoke after the gap round to the one before it')
  assert.equal(d.split('L').length, 4, 'four of the five spokes')
  assert.doesNotMatch(d, /(^|[ML])0 0(L|$)/, 'no vertex stands at the middle')
  assert.equal(parted.points[2].marks.length, 0)
})

function setup(options: Parameters<typeof chart>[1] = { type: 'line', label: 'Latency', labels: week, series: regions }) {
  const page = dom('<figure class="chart"></figure>')
  const root = page.one<HTMLElement>('.chart')
  const handle = chart(root, options)
  return { ...page, root, handle }
}

test('chart: given series, it writes the plot, the readout and the legend into the root', () => {
  const { root, one, all, errors } = setup()
  assert.equal(one('.chart-plot').getAttribute('role'), 'list')
  assert.equal(one('.chart-plot').getAttribute('aria-label'), 'Latency')
  assert.equal(all('.chart-point').length, 7)
  assert.equal(all('.chart-line').length, 2)
  assert.equal(one('.chart-tip').hidden, true)
  assert.equal(all('.chart-key-input').length, 2)
  assert.equal(root.querySelector('.chart-body')!.getAttribute('style'), '--chart-gutter: 3; --chart-tail: 5;', 'with room for the names at the lines\' ends')
  assert.deepEqual(all('.chart-point').map((point: Element) => point.getAttribute('tabindex')), ['0', '-1', '-1', '-1', '-1', '-1', '-1'], 'one point is a stop in the tab order')
  assert.deepEqual(errors, [])
})

test('chart: a point under the pointer shows its readout, filled from its marks, and leaving hides it', () => {
  const { one, all, pointer, errors } = setup()
  const points = all('.chart-point')
  pointer(points[3].querySelector('.chart-hit'), 'pointerover')
  const tip = one<HTMLElement>('.chart-tip')
  assert.equal(tip.hidden, false)
  assert.equal(one('.chart-tip-title').textContent, 'Thu')
  assert.deepEqual(all('.chart-tip-row').map((row: Element) => [row.className, row.querySelector('.chart-tip-name')!.textContent, row.querySelector('.chart-tip-value')!.textContent]), [
    ['chart-tip-row category-blue', 'Tokyo', '71'],
    ['chart-tip-row category-orange', 'Osaka', '49'],
  ])
  assert.equal(tip.style.getPropertyValue('--chart-x'), '0.5', 'the readout stands where the point says')
  assert.equal(tip.style.getPropertyValue('--chart-y'), '0.29')
  pointer(points[4].querySelector('.chart-hit'), 'pointerover')
  assert.equal(one('.chart-tip-title').textContent, 'Fri')
  pointer(points[4].querySelector('.chart-hit'), 'pointerout')
  assert.equal(tip.hidden, true)
  assert.deepEqual(errors, [])
})

test('chart: the arrow keys, Home and End move between points, and Escape hides the readout', () => {
  const { one, all, key, document, errors } = setup()
  const points = all<HTMLElement>('.chart-point')
  points[0].focus()
  assert.equal(one<HTMLElement>('.chart-tip').hidden, false, 'a point with the focus shows its readout')
  assert.equal(key(points[0], 'ArrowRight'), true)
  assert.equal(document.activeElement, points[1])
  assert.equal(one('.chart-tip-title').textContent, 'Tue')
  assert.deepEqual([points[0].getAttribute('tabindex'), points[1].getAttribute('tabindex')], ['-1', '0'], 'the stop moves with the focus')
  key(points[1], 'ArrowDown')
  assert.equal(document.activeElement, points[2])
  key(points[2], 'ArrowLeft')
  key(points[1], 'ArrowUp')
  assert.equal(document.activeElement, points[0])
  assert.equal(key(points[0], 'ArrowLeft'), true, 'the key is handled at the end, and the focus stays')
  assert.equal(document.activeElement, points[0])
  key(points[0], 'End')
  assert.equal(document.activeElement, points[6])
  key(points[6], 'ArrowRight')
  assert.equal(document.activeElement, points[6])
  key(points[6], 'Home')
  assert.equal(document.activeElement, points[0])
  assert.equal(key(points[0], 'Escape'), true)
  assert.equal(one<HTMLElement>('.chart-tip').hidden, true)
  assert.equal(document.activeElement, points[0], 'Escape keeps the focus')
  assert.equal(key(points[0], 'a'), false, 'another key is left alone')
  assert.deepEqual(errors, [])
})

test('chart: Escape closes the readout under the pointer, wherever the focus is, until the pointer goes to another point', () => {
  const { one, all, pointer, window, errors } = setup()
  const points = all<SVGElement>('.chart-point')
  const { matches } = window.Element.prototype as any
  let under: Element | null = null
  for (const point of points) point.matches = (selector: string) => selector === ':hover' ? under === point : matches.call(point, selector)
  const over = (index: number) => {
    under = points[index]!
    pointer(points[index]!.querySelector('.chart-hit')!, 'pointerover')
  }
  const escape = () => {
    const event = new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
    window.document.body.dispatchEvent(event)
    return event.defaultPrevented
  }
  const hidden = () => one<HTMLElement>('.chart-tip').hidden
  assert.equal(escape(), false, 'with no readout the key is left to the page')
  over(3)
  assert.equal(escape(), true)
  assert.equal(hidden(), true)
  over(3)
  assert.equal(hidden(), true, 'a pointer that moves on the same point does not bring it back')
  assert.equal(escape(), false, 'a second press is the page’s again')
  over(4)
  assert.equal(hidden(), false, 'the next point has its own')
  over(3)
  assert.equal(hidden(), false, 'and the first is read again on a new visit')
  assert.deepEqual(errors, [])
})

test('chart: in a heatmap the up and down keys go to the cell above or below', () => {
  const { all, key, document, errors } = setup({ type: 'heatmap', label: 'Commits', labels: ['09', '12', '15'], series: [{ name: 'Mon', values: [1, 2, 3] }, { name: 'Tue', values: [4, null, 6] }, { name: 'Wed', values: [7, 8, 9] }] })
  const points = all<HTMLElement>('.chart-point')
  assert.equal(points.length, 9)
  points[1].focus()
  key(points[1], 'ArrowDown')
  assert.equal(points.indexOf(document.activeElement as HTMLElement), 4, 'a cell with no reading is a cell in the column: the keys stop on it')
  assert.equal(points[4].getAttribute('aria-label'), 'Tue, 12: No data')
  key(points[4], 'ArrowDown')
  assert.equal(points[7].getAttribute('aria-label'), 'Wed, 12: 8')
  assert.equal(document.activeElement, points[7])
  key(points[7], 'ArrowUp')
  key(points[4], 'ArrowUp')
  assert.equal(document.activeElement, points[1])
  assert.equal(key(points[1], 'ArrowUp'), true, 'the key is handled at the top, and the focus stays')
  assert.equal(document.activeElement, points[1])
  key(points[1], 'ArrowRight')
  assert.equal(document.activeElement, points[2], 'across, the arrows still go cell by cell')
  assert.deepEqual(errors, [])
})

test('chart: in a strip plot two of the arrow keys go along a row and two to the row beside', () => {
  const series = [{ name: 'Linux', values: [60, 64, 64, 100] }, { name: 'BSD', values: [] }, { name: 'macOS', values: [70, 66, 98] }]
  const across = setup({ type: 'strip', label: 'Builds', series })
  const said = (page: typeof across) => page.document.activeElement!.getAttribute('aria-label')
  const press = (page: typeof across, name: string) => { assert.equal(page.key(page.document.activeElement as HTMLElement, name), true); return said(page) }
  across.all<HTMLElement>('.chart-point')[0].focus()
  assert.equal(press(across, 'ArrowRight'), 'Linux: 64, Count 2')
  assert.equal(press(across, 'ArrowDown'), 'macOS: 66', 'the reading nearest in value, in the next row that has any')
  assert.equal(press(across, 'ArrowDown'), 'macOS: 66', 'and at the last row the focus stays')
  assert.equal(press(across, 'ArrowRight'), 'macOS: 70')
  assert.equal(press(across, 'End'), 'macOS: 98')
  assert.equal(press(across, 'ArrowUp'), 'Linux: 100')
  assert.equal(press(across, 'ArrowRight'), 'macOS: 66', 'past the end of a row comes the next')
  assert.deepEqual(across.errors, [])
  const up = setup({ type: 'strip', label: 'Builds', horizontal: false, series })
  up.all<HTMLElement>('.chart-point')[0].focus()
  assert.equal(press(up, 'ArrowUp'), 'Linux: 64, Count 2', 'stood up, Up is a higher reading')
  assert.equal(press(up, 'ArrowRight'), 'macOS: 66', 'and Right the group beside')
  assert.equal(press(up, 'ArrowLeft'), 'Linux: 64, Count 2')
  assert.equal(press(up, 'ArrowDown'), 'Linux: 60')
  assert.equal(press(up, 'ArrowDown'), 'Linux: 60', 'under the first group\'s lowest there is none')
  assert.deepEqual(up.errors, [])
})

test('chart: a tick that several readings share answers to the index of each', () => {
  const { root, all, handle, errors } = setup({ type: 'strip', label: 'Builds', select: true, selected: 2, series: [{ name: 'Linux', values: [60, 64, 64, 80] }] })
  const chosen = () => all('.chart-point').map(point => point.getAttribute('aria-selected')).join()
  assert.equal(chosen(), 'false,true,false', 'chosen to begin with')
  handle.selected = 1
  assert.equal(chosen(), 'false,true,false')
  handle.selected = 3
  assert.equal(chosen(), 'false,false,true')
  handle.point = 2
  assert.equal(root.querySelector('.chart-tip-title')!.textContent, 'Linux')
  assert.equal(root.querySelector('.chart-point[tabindex="0"]')!.getAttribute('aria-label'), 'Linux: 64, Count 2')
  assert.deepEqual(errors, [])
})

test('chart: the readout\'s keys take the tones of what they name, and a pyramid says the room of its names', () => {
  const page = setup({ type: 'diverging', label: 'Answers', labels: ['Search'], series: ['a', 'b', 'c', 'd', 'e'].map(name => ({ name, values: [20] })) })
  page.pointer(page.one('.chart-hit'), 'pointerover')
  const rows = page.all<HTMLElement>('.chart-tip-row')
  assert.deepEqual(rows.map(row => row.style.getPropertyValue('--chart-tone')), ['100%', '50%', '30%', '50%', '100%'])
  assert.ok(rows.every(row => row.querySelector('.chart-tip-key.chart-tip-key-part')), 'drawn as parts, with an edge')
  const pyramid = { type: 'pyramid' as const, label: 'Residents', labels: ['65+', '18–64'], series: [{ name: 'Women', values: [30, 80] }, { name: 'Men', values: [20, 80] }] }
  const sides = setup(pyramid)
  assert.equal(sides.one<HTMLElement>('.chart-body').style.getPropertyValue('--chart-middle'), String(chartLayout(pyramid).middle))
  sides.pointer(sides.one('.chart-hit'), 'pointerover')
  assert.equal(sides.all('.chart-tip-key-part').length, 0)
  assert.equal(setup().one<HTMLElement>('.chart-body').style.getPropertyValue('--chart-middle'), '', 'which no other form has')
  const strip = { type: 'strip' as const, label: 'Builds', values: true, series: [{ name: 'Linux', values: [60, 80] }] }
  assert.equal(setup(strip).one<HTMLElement>('.chart-body').style.getPropertyValue('--chart-free'), String(chartLayout(strip).free))
  assert.equal(setup({ ...strip, values: false }).one<HTMLElement>('.chart-body').style.getPropertyValue('--chart-free'), '', 'nor what stands free by a median but a strip plot that writes them')
  assert.deepEqual([...page.errors, ...sides.errors], [])
})

test('chart: a legend\'s checkbox hides its series and the chart is written again; the value is the hidden names', () => {
  const { root, all, handle, errors } = setup()
  const heard: string[] = []
  root.addEventListener('change', () => heard.push(handle.value.join()))
  const boxes = all<HTMLInputElement>('.chart-key-input')
  assert.deepEqual(handle.value, [])
  boxes[0].checked = false
  boxes[0].dispatchEvent(new Event('change', { bubbles: true }))
  assert.deepEqual(handle.value, ['Tokyo'])
  assert.deepEqual(heard, ['Tokyo'], 'the checkbox\'s own change says it')
  assert.equal(all('.chart-line').length, 1)
  assert.equal(all('.chart-line')[0].getAttribute('class'), 'chart-line category-orange', 'the series that stays keeps its color')
  assert.equal(all('.chart-key-input')[0], boxes[0], 'the legend is kept, so the checkbox keeps the focus')
  assert.equal(all('.chart-point')[0].getAttribute('aria-label'), 'Mon: 30')

  handle.value = ['Osaka']
  assert.deepEqual(all<HTMLInputElement>('.chart-key-input').map(box => box.checked), [true, false], 'a value set from outside checks the boxes')
  assert.equal(all('.chart-line')[0].getAttribute('class'), 'chart-line category-blue')
  assert.deepEqual(heard, ['Tokyo'], 'and says nothing')
  assert.deepEqual(errors, [])
})

test('chart: with select, a press, Enter or Space chooses a point and says so, and again lets it go', () => {
  const { root, one, all, key, click, document, handle, errors } = setup({ type: 'bar', label: 'Deployments', labels: week, series: [regions[0]], select: true })
  const heard: unknown[] = []
  root.addEventListener('chartselect', (event) => heard.push((event as CustomEvent).detail))
  const points = all<HTMLElement>('.chart-point')
  assert.equal(one('.chart-plot').getAttribute('role'), 'listbox', 'the plot is a listbox')
  assert.deepEqual(points.map(point => [point.getAttribute('role'), point.getAttribute('aria-selected')]), week.map(() => ['option', 'false']))
  assert.equal(handle.selected, null)

  click(points[2].querySelector('.chart-hit'))
  assert.equal(points[2].getAttribute('aria-selected'), 'true')
  assert.deepEqual(heard, [{ index: 2, label: 'Wed', name: 'Wed', series: null, child: null, values: [{ name: 'Tokyo', value: '36' }] }])
  assert.equal(handle.selected, 2)
  assert.equal(points[2].getAttribute('tabindex'), '0', 'the keys come back to the chosen point')
  assert.notEqual(document.activeElement, points[2], 'a press does not take the focus')

  points[2].focus()
  assert.equal(key(points[2], 'Enter'), true)
  assert.equal(points[2].getAttribute('aria-selected'), 'false', 'the chosen point again lets it go')
  assert.deepEqual(heard.at(-1), { index: null, label: null, name: null, series: null, child: null, values: [] })
  assert.equal(handle.selected, null)

  key(points[2], 'ArrowRight')
  assert.equal(key(points[3], ' '), true, 'Space chooses too, and the page does not scroll')
  assert.deepEqual(all('.chart-point').map(point => point.getAttribute('aria-selected')), ['false', 'false', 'false', 'true', 'false', 'false', 'false'])

  handle.selected = 5
  assert.equal(points[5].getAttribute('aria-selected'), 'true')
  assert.equal(points[3].getAttribute('aria-selected'), 'false')
  assert.equal(heard.length, 3, 'a point chosen from outside says nothing')
  assert.equal(points[3].getAttribute('tabindex'), '0', 'and leaves the keys on the point they are on')
  assert.deepEqual(errors, [])
})

test('chart: chartselect says which part was chosen in every form, and a chosen slice stays chosen when the legend hides another', () => {
  const parts = [{ name: 'Chrome', value: 58 }, { name: 'Safari', value: 24 }, { name: 'Firefox', value: 9 }]
  const heard: any[] = []
  const pick = (options: Parameters<typeof chart>[1], at: number) => {
    const page = setup({ ...options, select: true })
    page.root.addEventListener('chartselect', (event) => heard.push((event as CustomEvent).detail))
    page.click(page.all('.chart-point')[at].firstElementChild)
    return page
  }
  for (const type of ['pie', 'donut', 'waffle', 'funnel', 'treemap', 'rings'] as const) {
    pick({ type, series: parts, hidden: ['Chrome'] }, 0)
    const detail = heard.at(-1)
    assert.deepEqual([detail.index, detail.label, detail.name, detail.series, detail.child, detail.values.length, detail.values[0].name], [1, '', 'Safari', 1, null, 1, 'Safari'], type)
  }
  pick({ type: 'sunburst', series: [{ name: 'Mobile', children: [{ name: 'iOS', value: 30 }, { name: 'Android', value: 20 }] }, { name: 'Desktop', value: 50 }] }, 2)
  assert.deepEqual(heard.at(-1), { index: 2, label: '', name: 'Android', series: 0, child: 1, values: [{ name: 'Android', value: '20' }] })
  pick({ type: 'scatter', series: [{ name: 'API', points: [{ x: 1, y: 2, label: 'GET /users' }, { x: 2, y: 3 }] }] }, 1)
  assert.deepEqual([heard.at(-1).name, heard.at(-1).series, heard.at(-1).index], ['API', 0, 1], 'a dot with no label is called by its series')
  pick({ type: 'heatmap', labels: ['09', '12'], series: [{ name: 'Mon', values: [0, 10] }, { name: 'Tue', values: [5, 7] }] }, 3)
  assert.deepEqual(heard.at(-1), { index: 3, label: '12', name: '12', series: 1, child: null, values: [{ name: 'Tue', value: '7' }] })
  const teams = [{ name: 'Payments', children: [{ name: 'Checkout', value: 412 }, { name: 'Refunds', value: 286 }] }, { name: 'Search', children: [{ name: 'Results', value: 164 }, { name: 'Export', value: 348 }, { name: 'Suggest', value: 38 }] }]
  pick({ type: 'strip', series: teams }, 4)
  assert.deepEqual(heard.at(-1), { index: 3, label: 'Search', name: 'Search', series: 1, child: 1, values: [{ name: 'Export', value: '348' }, { name: 'Median', value: '164' }] }, 'a strip plot\'s reading by its series and its place among its readings')
  pick({ type: 'pyramid', change: true, labels: ['65+', '18–64'], series: [{ name: 'Women', values: [30, 80] }, { name: 'Men', values: [20, 80] }] }, 0)
  assert.deepEqual(heard.at(-1), { index: 0, label: '65+', name: '65+', series: null, child: null, values: [{ name: 'Women', value: '30' }, { name: 'Men', value: '20' }, { name: 'Difference', value: '10' }] })
  pick({ type: 'diverging', neutral: 'apart', labels: ['Search'], series: [{ name: 'No', values: [1] }, { name: 'Unsure', values: [1] }, { name: 'Yes', values: [2] }] }, 0)
  assert.deepEqual(heard.at(-1).values.map((value: { name: string }) => value.name), ['No', 'Yes', 'Unsure'])
  pick({ type: 'slope', labels: ['2019', '2024'], series: [{ name: 'Chrome', values: [50, 60] }, { name: 'Edge', values: [10, 11] }] }, 1)
  assert.deepEqual([heard.at(-1).name, heard.at(-1).series, heard.at(-1).values], ['Edge', 1, [{ name: '2019', value: '10' }, { name: '2024', value: '11' }]])

  const { all, handle, errors } = pick({ type: 'donut', series: parts }, 1)
  assert.equal(handle.selected, 1)
  const box = all<HTMLInputElement>('.chart-key-input')[0]
  box.checked = false
  box.dispatchEvent(new Event('change', { bubbles: true }))
  assert.deepEqual(all('.chart-point').map(point => [point.getAttribute('aria-label')!.split(':')[0], point.getAttribute('aria-selected')]), [['Safari', 'true'], ['Firefox', 'false']], 'the slice chosen is still the one marked')
  assert.deepEqual(errors, [])
})

test('chart: without select a press chooses nothing and the chart stays a list', () => {
  const { root, one, all, key, click, handle, errors } = setup({ type: 'bar', labels: week, series: [regions[0]] })
  const heard: unknown[] = []
  root.addEventListener('chartselect', (event) => heard.push((event as CustomEvent).detail))
  const points = all<HTMLElement>('.chart-point')
  click(points[1].querySelector('.chart-hit'))
  points[1].focus()
  assert.equal(key(points[1], 'Enter'), false, 'Enter is left alone')
  handle.selected = 1
  assert.equal(handle.selected, null)
  assert.equal(one('.chart-plot').getAttribute('role'), 'list')
  assert.equal(points[1].hasAttribute('aria-selected'), false)
  assert.deepEqual(heard, [])
  assert.deepEqual(errors, [])
})

test('chart: a chosen point stays chosen when the chart is written again, and detach makes it a list again', () => {
  const { root, one, all, handle, errors } = setup({ type: 'bar', label: 'Latency', labels: week, series: regions, select: true, selected: 4 })
  assert.equal(all('.chart-point')[4].getAttribute('aria-selected'), 'true', 'a point chosen to begin with')
  assert.equal(all('.chart-point')[4].getAttribute('tabindex'), '0', 'is where the keys enter')
  const box = all<HTMLInputElement>('.chart-key-input')[0]
  box.checked = false
  box.dispatchEvent(new Event('change', { bubbles: true }))
  assert.deepEqual(all('.chart-point').map(point => point.getAttribute('aria-selected')), ['false', 'false', 'false', 'false', 'true', 'false', 'false'], 'written again, it is still chosen')

  const again = chart(root)
  assert.equal(again.selected, 4, 'found again, it keeps the point chosen')
  again()
  assert.equal(one('.chart-plot').getAttribute('role'), 'list')
  assert.deepEqual(all('.chart-point').map(point => [point.getAttribute('role'), point.hasAttribute('aria-selected')]), week.map(() => ['listitem', false]))
  assert.equal(handle.selected, 4)
  assert.deepEqual(errors, [])
})

test('chart: with draw it writes nothing and hands over the hidden names', () => {
  const page = dom(`<figure class="chart">${chartMarkup({ type: 'line', labels: week, series: regions })}</figure>`)
  const root = page.one<HTMLElement>('.chart')
  const before = page.one('.chart-plot').innerHTML
  const drawn: string[][] = []
  const handle = chart(root, { draw: hidden => drawn.push(hidden) })
  assert.deepEqual(drawn, [], 'nothing is asked for while nothing changed')
  const box = page.all<HTMLInputElement>('.chart-key-input')[1]
  box.checked = false
  box.dispatchEvent(new Event('change', { bubbles: true }))
  assert.deepEqual(drawn, [['Osaka']])
  assert.equal(page.one('.chart-plot').innerHTML.replace(/ tabindex="-?\d"/g, ''), before, 'the plot is the renderer\'s to write')
  handle.value = []
  assert.deepEqual(drawn, [['Osaka'], []])
  assert.equal(box.checked, true)
  assert.deepEqual(page.errors, [])
})

test('chart: when a renderer writes the points again, one is still a stop and an open readout says what its point says now', async () => {
  const config = { type: 'pie' as const, label: 'Browsers', series: [{ name: 'Chrome', value: 58 }, { name: 'Safari', value: 24 }, { name: 'Firefox', value: 9 }] }
  const page = dom(`<figure class="chart">${chartMarkup(config)}</figure>`)
  const root = page.one<HTMLElement>('.chart')
  const settle = () => new Promise(resolve => setTimeout(resolve, 0))
  chart(root, { draw: (hidden) => { page.one('.chart-body').outerHTML = chartMarkup({ ...config, hidden }).replace(/<div class="chart-legend"[\s\S]*$/, '') } })
  const last = page.all<HTMLElement>('.chart-point')[2]
  page.key(page.all('.chart-point')[0], 'End')
  assert.equal(last.getAttribute('tabindex'), '0')
  const box = page.all<HTMLInputElement>('.chart-key-input')[2]
  box.checked = false
  box.dispatchEvent(new Event('change', { bubbles: true }))
  await settle()
  assert.deepEqual(page.all('.chart-point').map((point: Element) => point.getAttribute('tabindex')), ['0', '-1'], 'the stop went with its point, and the first takes it')

  page.pointer(page.all('.chart-point')[0], 'pointerover')
  assert.equal(page.one('.chart-tip-value').textContent, '58')
  page.all('.chart-point')[0].querySelector('.chart-slice')!.setAttribute('data-value', '61')
  await settle()
  assert.equal(page.one('.chart-tip-value').textContent, '61', 'the readout follows what the renderer wrote')
  assert.deepEqual(page.errors, [])
})

test('chart: a chart the page wrote is worked as it is, and detach removes the listeners', () => {
  const page = dom(`<figure class="chart">${chartMarkup({ type: 'donut', series: [{ name: 'Photos', value: 4, category: 'violet' }, { name: 'Video', value: 2 }], toggle: false })}</figure>`)
  const root = page.one<HTMLElement>('.chart')
  const detach = chart(root)
  const slice = page.one('.chart-slice')
  page.pointer(slice, 'pointerover')
  assert.equal(page.one<HTMLElement>('.chart-tip').hidden, false)
  assert.equal(page.all('.chart-tip-title').length, 0, 'a slice has no name over its row')
  assert.equal(page.one('.chart-tip-row').className, 'chart-tip-row category-violet')
  assert.equal(page.one('.chart-tip-value').textContent, '4')
  detach()
  assert.equal(page.one<HTMLElement>('.chart-tip').hidden, true)
  page.pointer(slice, 'pointerover')
  assert.equal(page.one<HTMLElement>('.chart-tip').hidden, true)
  assert.deepEqual(page.errors, [])
})

test('chart: attaching again replaces the first, and new series are written with a new legend', () => {
  const { root, all, errors } = setup()
  chart(root, { type: 'bar', labels: ['a', 'b'], series: [{ name: 'North', values: [1, 2] }, { name: 'South', values: [2, 1] }, { name: 'West', values: [3, 3] }] })
  assert.equal(all('.chart-point').length, 2)
  assert.deepEqual(all<HTMLInputElement>('.chart-key-input').map(box => box.value), ['North', 'South', 'West'])
  assert.equal(all('.chart-legend').length, 1)
  chart(root)
  const box = all<HTMLInputElement>('.chart-key-input')[2]
  box.checked = false
  box.dispatchEvent(new Event('change', { bubbles: true }))
  assert.equal(all('.chart-bar').length, 4, 'found again with no series, as attach() finds it, it keeps the ones it has')
  chart(root, { type: 'bar', labels: ['a'], series: [{ name: 'North', values: [1] }] })
  assert.equal(all('.chart-legend').length, 0, 'one series needs no legend')
  assert.deepEqual(errors, [])
})

test('chart: a point is written only when its place in the tab order changes, and detach gives the page its tabindex back', async () => {
  const page = dom(`<figure class="chart">${chartMarkup({ type: 'bar', labels: ['a', 'b', 'c'], series: [{ name: 'Sales', values: [1, 2, 3] }] })}</figure>`)
  const root = page.one<HTMLElement>('.chart')
  const points = page.all<HTMLElement>('.chart-point')
  points[1].setAttribute('tabindex', '0')
  const detach = chart(root)
  assert.deepEqual(points.map(point => point.getAttribute('tabindex')), ['-1', '0', '-1'], 'the stop the page gave stays')
  const writes: string[] = []
  new MutationObserver(records => records.forEach(record => writes.push(record.attributeName!))).observe(root, { attributes: true, subtree: true, attributeFilter: ['tabindex'] })
  points[0].setAttribute('data-label', 'A')
  await new Promise(resolve => setTimeout(resolve, 0))
  assert.deepEqual(writes, [], 'a renderer\'s change that moves no stop writes no tabindex')
  detach()
  assert.deepEqual(points.map(point => point.getAttribute('tabindex')), [null, '0', null], 'each point is as the page wrote it')
  assert.deepEqual(page.errors, [])
})

test('chart: with nothing to draw it writes a picture that says so, and the numbers that arrive replace it', () => {
  const page = dom('<figure class="chart" aria-busy="true" aria-label="Requests, loading"></figure>')
  const root = page.one<HTMLElement>('.chart')
  const handle = chart(root, { type: 'bar', label: 'Requests', labels: week, series: [], empty: 'No requests in this period', select: true })
  assert.equal(page.one('.chart-plot').getAttribute('role'), 'img', 'no list of nothing, and no listbox with nothing to choose')
  assert.equal(page.one('.chart-plot').getAttribute('aria-label'), 'Requests')
  assert.equal(page.one('.chart-empty').textContent, 'No requests in this period')
  assert.equal(page.one('.chart-empty').getAttribute('aria-hidden'), null, 'the words are read')
  assert.deepEqual([page.all('.chart-point').length, page.all('.chart-legend').length, page.all('.chart-tick').length], [0, 0, 7])
  assert.equal(root.getAttribute('aria-busy'), 'true', 'busy is the page\'s to say and to take back')
  for (const key of ['ArrowRight', 'Home', 'Enter', 'Escape']) root.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }))
  assert.equal(handle.selected, null)

  chart(root, { type: 'bar', label: 'Requests', labels: week, series: regions, select: true })
  assert.equal(page.one('.chart-plot').getAttribute('role'), 'listbox')
  assert.deepEqual([page.all('.chart-point').length, page.all('.chart-empty').length, page.all('.chart-key-input').length], [7, 0, 2])

  // Every series unchecked is not an empty chart: the legend says why nothing is drawn, and gives it back.
  for (const box of page.all<HTMLInputElement>('.chart-key-input')) {
    box.checked = false
    box.dispatchEvent(new Event('change', { bubbles: true }))
  }
  assert.deepEqual([page.all('.chart-point').length, page.all('.chart-empty').length, page.all('.chart-key-input').length], [0, 0, 2])
  assert.equal(page.one('.chart-plot').getAttribute('role'), 'img')
  const box = page.all<HTMLInputElement>('.chart-key-input')[0]
  box.checked = true
  box.dispatchEvent(new Event('change', { bubbles: true }))
  assert.equal(page.all('.chart-point').length, 7)
  assert.equal(page.one('.chart-plot').getAttribute('role'), 'listbox')

  for (const type of ['line', 'donut', 'heatmap'] as const) {
    chart(root, { type, label: 'Requests', labels: week, series: [] })
    assert.equal(page.one('.chart-plot').getAttribute('role'), 'img', type)
    assert.equal(page.one('.chart-empty').textContent, 'No data', type)
    assert.equal(page.all('.chart-legend').length, 0, type)
  }
  assert.deepEqual(page.errors, [])
})

test('chart: a heatmap\'s scale is written where a legend stands, and again when its ends change', () => {
  const rows = [{ name: 'Mon', values: [0, 10] }, { name: 'Tue', values: [5, null] }]
  const { root, one, all, errors } = setup({ type: 'heatmap', label: 'Commits', labels: ['09', '12'], series: rows })
  assert.equal(one('.chart-legend').getAttribute('role'), 'img')
  assert.equal(one('.chart-legend').getAttribute('aria-label'), 'Scale: 0–10')
  assert.equal(one('.chart-legend').textContent, '010')
  assert.deepEqual(all<HTMLElement>('.chart-scale-step').map(step => step.style.getPropertyValue('--chart-tone')), ['8%', '31%', '54%', '77%', '100%'])
  assert.equal(root.lastElementChild, one('.chart-legend'), 'under the plot')
  chart(root, { type: 'heatmap', label: 'Commits', labels: ['09', '12'], series: rows, max: 40, format: value => `${value} ms` })
  assert.equal(all('.chart-legend').length, 1)
  assert.equal(one('.chart-legend').getAttribute('aria-label'), 'Scale: 0 ms–40 ms')
  chart(root, { type: 'heatmap', label: 'Commits', labels: ['09', '12'], series: rows, legend: false })
  assert.equal(all('.chart-legend').length, 0)
  // A chart of another form takes the scale's place with its own legend, and a heatmap gives it back.
  chart(root, { type: 'line', labels: week, series: regions })
  assert.equal(all('.chart-key-input').length, 2)
  chart(root, { type: 'heatmap', label: 'Commits', labels: ['09', '12'], series: rows })
  assert.deepEqual([all('.chart-key-input').length, all('.chart-scale').length, all('.chart-legend').length], [0, 1, 1])
  assert.deepEqual(errors, [])
})

/** A table as its headings, a `#` after a column of figures, and its rows as each cell's value and words. */
const table = (config: Parameters<typeof chartRows>[0]) => {
  const { caption, columns, rows } = chartRows(config)
  return { caption, columns: columns.map(column => column.name + (column.numeric ? '#' : '')), rows: rows.map(row => row.map(cell => [cell.value, cell.text])) }
}

test('chartRows: lines and bars give a row to a label and a column to a series, in the chart\'s own words', () => {
  const requests = table({ type: 'line', label: 'Requests per day', labels: ['Mon', 'Tue'], format: value => `${value}k`, series: [{ name: 'Tokyo', values: [42, 58], low: [40, 50], high: [45, 61] }, { name: 'Osaka', values: [31.5, null] }], hidden: ['Osaka'], references: [{ value: 50, label: 'Target' }] })
  assert.equal(requests.caption, 'Requests per day', 'the caption is the chart\'s label')
  assert.deepEqual(requests.columns, ['Label', 'Tokyo#', 'Tokyo low#', 'Tokyo high#', 'Osaka#'], 'a series the legend hides is still a column, and a reference is no row')
  assert.deepEqual(requests.rows, [
    [['Mon', 'Mon'], [42, '42k'], [40, '40k'], [45, '45k'], [31.5, '31.5k']],
    [['Tue', 'Tue'], [58, '58k'], [50, '50k'], [61, '61k'], [null, '']],
  ], 'a cell holds the number as the data has it and the words as format writes it; no value is an empty cell')
  for (const type of ['bar', 'area', 'radar', 'slope', 'bump', 'marimekko', 'dumbbell'] as const) {
    assert.deepEqual(table({ type, labels: ['2025', '2026'], series: [{ name: 'Tokyo', values: [3, 5] }, { name: 'Osaka', values: [4, 2] }] }), { caption: '', columns: ['Label', 'Tokyo#', 'Osaka#'], rows: [[['2025', '2025'], [3, '3'], [4, '4']], [['2026', '2026'], [5, '5'], [2, '2']]] }, type)
  }
  // Times are ISO 8601 in the data and the chart's own names in words.
  const timed = table({ type: 'line', times: ['2026-03-01T00:00:00Z', '2026-03-02T00:00:00Z'], timeZone: 'UTC', series: [{ name: 'Builds', values: [4, 9] }] })
  assert.deepEqual(timed.columns, ['Time', 'Builds#'])
  assert.deepEqual(timed.rows.map(row => row[0]), [['2026-03-01T00:00:00.000Z', 'Mar 1'], ['2026-03-02T00:00:00.000Z', 'Mar 2']])
  // A period still running says so where the chart does: in the label where every series is still running, in the series' own cell otherwise.
  const every = table({ type: 'bar', labels: ['Nov', 'Dec'], partial: 1, series: [{ name: 'Revenue', values: [40, 24] }] })
  assert.deepEqual(every.rows[1], [['Dec', 'Dec (so far)'], [24, '24']])
  const one = table({ type: 'bar', labels: ['Nov', 'Dec'], partial: 1, series: [{ name: 'This year', values: [40, 24] }, { name: 'Last year', values: [38, 44], partial: false }] })
  assert.deepEqual(one.rows[1], [['Dec', 'Dec'], [24, '24 (so far)'], [44, '44']])
  assert.deepEqual(table({ type: 'bar', series: [] }), { caption: '', columns: ['Label'], rows: [] }, 'no series, no rows')
  assert.deepEqual(table({ type: 'bar', labels: ['Mon'], words: { label: 'Day' }, series: [{ name: 'Builds', values: [4] }] }).columns, ['Day', 'Builds#'], 'a heading is a word the page can give')
  assert.throws(() => chartRows({ type: 'gauge' as never }), /No form draws a "gauge" chart/)
})

test('chartRows: each form gives the rows that suit it', () => {
  const browsers = [{ name: 'Chrome', value: 62 }, { name: 'Safari', value: 38 }, { name: 'Other', value: 0 }]
  // Parts of a whole: a row to a part, with its share of the whole.
  for (const type of ['pie', 'donut', 'waffle', 'treemap'] as const) {
    assert.deepEqual(table({ type, series: browsers }), { caption: '', columns: ['Name', 'Value#', 'Share#'], rows: [[['Chrome', 'Chrome'], [62, '62'], [0.62, '62%']], [['Safari', 'Safari'], [38, '38'], [0.38, '38%']], [['Other', 'Other'], [0, '0'], [0, '0%']]] }, type)
  }
  // A funnel's share is of the first stage.
  assert.deepEqual(table({ type: 'funnel', series: [{ name: 'Visited', value: 1000 }, { name: 'Signed up', value: 240 }] }).rows, [[['Visited', 'Visited'], [1000, '1,000'], [1, '100%']], [['Signed up', 'Signed up'], [240, '240'], [0.24, '24%']]])
  // Rings: each against its own goal.
  assert.deepEqual(table({ type: 'rings', series: [{ name: 'Move', value: 420, max: 500 }] }), { caption: '', columns: ['Name', 'Value#', 'Max#'], rows: [[['Move', 'Move'], [420, '420'], [500, '500']]] })
  // A hierarchy: a row to a leaf, named by its path.
  assert.deepEqual(table({ type: 'sunburst', series: [{ name: 'Compute', children: [{ name: 'Functions', value: 30 }, { name: 'Edge', value: 18 }] }, { name: 'Storage', value: 12 }] }).rows, [
    [['Compute / Functions', 'Compute / Functions'], [30, '30'], [0.5, '50%']],
    [['Compute / Edge', 'Compute / Edge'], [18, '18'], [0.3, '30%']],
    [['Storage', 'Storage'], [12, '12'], [0.2, '20%']],
  ])
  // A flow: a row to a band, with its share of the stage it leaves; a stage that only says what it holds is a row too.
  assert.deepEqual(table({ type: 'sankey', series: [{ name: 'Search', children: [{ name: 'Docs', value: 60 }, { name: 'Pricing', value: 20 }] }, { name: 'Direct', value: 5 }] }), { caption: '', columns: ['From', 'To', 'Value#', 'Share#'], rows: [
    [['Search', 'Search'], ['Docs', 'Docs'], [60, '60'], [0.75, '75%']],
    [['Search', 'Search'], ['Pricing', 'Pricing'], [20, '20'], [0.25, '25%']],
    [['Direct', 'Direct'], [null, ''], [5, '5'], [null, '']],
  ] })
  // A heatmap's rows are its rows; a reading nobody took is an empty cell, never a zero.
  assert.deepEqual(table({ type: 'heatmap', labels: ['09', '12'], series: [{ name: 'Mon', values: [0, 10] }, { name: 'Tue', values: [null, 5] }] }), { caption: '', columns: ['Series', '09#', '12#'], rows: [[['Mon', 'Mon'], [0, '0'], [10, '10']], [['Tue', 'Tue'], [null, ''], [5, '5']]] })
  // A box plot: the five figures the box draws, named as words names them, and the count of readings beyond the whiskers.
  assert.deepEqual(table({ type: 'box', words: { median: 'P50' }, series: [{ name: 'Tokyo', values: [1, 2, 3, 4, 5, 6, 7, 8, 40] }, { name: 'Osaka', values: [] }] }), {
    caption: '',
    columns: ['Name', 'Min#', 'Q1#', 'P50#', 'Q3#', 'Max#', 'Outliers#'],
    rows: [[['Tokyo', 'Tokyo'], [1, '1'], [3, '3'], [5, '5'], [7, '7'], [8, '8'], [1, '1']], [['Osaka', 'Osaka'], [null, ''], [null, ''], [null, ''], [null, ''], [null, ''], [null, '']]],
  })
  // A histogram: the bins the chart draws, with the edges it draws them between.
  const spread = { type: 'histogram' as const, bins: 4, series: [{ name: 'Builds', values: [1, 1, 1, 3, 3, 3, 5, 5, 5, 7, 7, 8] }] }
  assert.deepEqual(table(spread), { caption: '', columns: ['From#', 'To#', 'Count#'], rows: [[[0, '0'], [2, '2'], [3, '3']], [[2, '2'], [4, '4'], [3, '3']], [[4, '4'], [6, '6'], [3, '3']], [[6, '6'], [8, '8'], [3, '3']]] })
  assert.deepEqual(table(spread).rows.map(row => row[2][0]), chartLayout(spread).points.map(point => Number(point.marks[0].value)), 'the counts are the bars\' own')
  assert.deepEqual(table({ type: 'histogram', series: [{ name: 'Builds', values: [] }] }).rows, [])
  // A waterfall: each step's change and the running total it leaves; the closing bar is the total alone.
  assert.deepEqual(table({ type: 'waterfall', labels: ['Start', 'New', 'Churn'], total: 'End', series: [{ name: 'MRR', values: [100, 30, -12] }] }), {
    caption: '',
    columns: ['Label', 'Change#', 'Running total#'],
    rows: [[['Start', 'Start'], [100, '100'], [100, '100']], [['New', 'New'], [30, '30'], [130, '130']], [['Churn', 'Churn'], [-12, '-12'], [118, '118']], [['End', 'End'], [null, ''], [118, '118']]],
  })
  // A range: where each span begins and ends, the lower first; several series say whose.
  assert.deepEqual(table({ type: 'range', labels: ['Mon', 'Tue'], series: [{ name: 'Temperature', ranges: [[9, 3], null] }] }), { caption: '', columns: ['Label', 'From#', 'To#'], rows: [[['Mon', 'Mon'], [3, '3'], [9, '9']], [['Tue', 'Tue'], [null, ''], [null, '']]] })
  assert.deepEqual(table({ type: 'range', labels: ['Mon'], series: [{ name: 'Tokyo', ranges: [[3, 9]] }, { name: 'Osaka', ranges: [[1, 2]] }] }).columns, ['Label', 'Tokyo from#', 'Tokyo to#', 'Osaka from#', 'Osaka to#'])
  // A scatter: a row to a dot, with its name and its size where any dot has one.
  assert.deepEqual(table({ type: 'scatter', series: [{ name: 'API', points: [{ x: 1, y: 2 }] }, { name: 'Pages', points: [{ x: 3, y: 4 }] }] }), { caption: '', columns: ['Series', 'X#', 'Y#'], rows: [[['API', 'API'], [1, '1'], [2, '2']], [['Pages', 'Pages'], [3, '3'], [4, '4']]] })
  const timed = table({ type: 'scatter', xScale: 'time', timeZone: 'UTC', series: [{ name: 'API', points: [{ x: '2026-03-01T00:00:00Z', y: 2, size: 3, label: 'v2.1' }] }] })
  assert.deepEqual(timed.columns, ['Series', 'Name', 'X', 'Y#', 'Size#'])
  assert.deepEqual(timed.rows[0].map(cell => cell[0]), ['API', 'v2.1', '2026-03-01T00:00:00.000Z', 2, 3])
  // Every form the library has gives a table, and each row is as long as the headings.
  for (const type of ['line', 'area', 'bar', 'scatter', 'pie', 'donut', 'rings', 'radar', 'waterfall', 'range', 'dumbbell', 'slope', 'bump', 'marimekko', 'histogram', 'box', 'heatmap', 'funnel', 'waffle', 'treemap', 'sunburst', 'bullet', 'pareto', 'pyramid', 'diverging', 'strip', 'sankey'] as const) {
    const all = chartRows({ type, labels: ['a', 'b'], series: [{ name: 'One', value: 3, values: [1, 2], ranges: [[1, 2], [2, 3]], points: [{ x: 1, y: 2 }] }, { name: 'Two', value: 5, values: [2, 1], ranges: [[1, 2], [2, 3]], points: [{ x: 2, y: 1 }] }] })
    assert.ok(all.rows.length > 0, type)
    assert.ok(all.rows.every(row => row.length === all.columns.length), type)
  }
})

test('chartCsv: the same rows as comma-separated values a program reads', () => {
  const csv = chartCsv({ type: 'donut', format: value => `${value} GB`, series: [{ name: 'Chrome, "beta"', value: 62.5 }, { name: '=SUM(A1)', value: 37.5 }, { name: 'Two\nlines', value: 0 }] })
  // The number as the data has it, never as format writes it; a comma, a quote or a line break is quoted; a name
  // that begins as a formula does is kept from being one; lines end as RFC 4180 ends them.
  assert.equal(csv, 'Name,Value,Share\r\n"Chrome, ""beta""",62.5,0.625\r\n\'=SUM(A1),37.5,0.375\r\n"Two\nlines",0,0\r\n')
  assert.equal(chartCsv({ type: 'line', times: ['2026-03-01T00:00:00Z'], series: [{ name: 'Builds', values: [null] }, { name: 'Tests', values: [-4] }] }), 'Time,Builds,Tests\r\n2026-03-01T00:00:00.000Z,,-4\r\n', 'a time is ISO 8601, no value is an empty field, and a number under zero is a number')
  assert.equal(chartCsv({ type: 'bar', labels: ['-5 °C', '@home'], series: [{ name: '+1', values: [1, 2] }] }), 'Label,\'+1\r\n\'-5 °C,1\r\n\'@home,2\r\n')
  assert.equal(chartCsv({ type: 'bar', series: [] }), 'Label\r\n')
})

test('chartLayout: a series keeps a partial point of its own, or none', () => {
  const pair = { type: 'line' as const, labels: ['Oct', 'Nov', 'Dec'], curve: 'linear' as const }
  const compared = chartLayout({ ...pair, partial: 2, series: [{ name: 'This year', values: [40, 44, 24] }, { name: 'Last year', values: [38, 41, 47], partial: false }] })
  assert.deepEqual(compared.paths.map(path => [path.classes, path.category]), [['chart-line', 'blue'], ['chart-line chart-line-partial', 'blue'], ['chart-line', 'orange']], 'the series that opts out is whole')
  assert.deepEqual(compared.points.map(point => point.text), ['Oct: This year 40, Last year 38', 'Nov: This year 44, Last year 41', 'Dec: This year (so far) 24, Last year 47'], 'where one series alone is still running, its own name says so')
  assert.equal(compared.points[2].marks[0].name, 'This year (so far)', 'and so does its row of the readout')
  // The chart-level option alone reads as it always did: the point's name says it.
  assert.equal(chartLayout({ ...pair, partial: 2, series: [{ name: 'This year', values: [40, 44, 24] }, { name: 'Plan', values: [38, 41, 47] }] }).points[2].text, 'Dec (so far): This year 24, Plan 47')
  // A series' own point, with no chart-level one.
  const own = chartLayout({ ...pair, series: [{ name: 'This year', values: [40, 44, 24], partial: 2 }, { name: 'Last year', values: [38, 41, 47] }] })
  assert.deepEqual(own.paths.map(path => path.classes), ['chart-line', 'chart-line chart-line-partial', 'chart-line'])
  assert.equal(own.points[2].text, 'Dec: This year (so far) 24, Last year 47')
  // Two series may run to different points.
  const apart = chartLayout({ ...pair, series: [{ name: 'Web', values: [1, 2, 3], partial: 2 }, { name: 'App', values: [1, 2, 3], partial: 1 }] })
  assert.deepEqual(apart.points.map(point => point.text), ['Oct: Web 1, App 1', 'Nov: Web 2, App (so far) 2', 'Dec: Web (so far) 3, App 3'])
  // Bars: the hatch is the series' own.
  const bars = chartLayout({ type: 'bar', labels: ['Nov', 'Dec'], partial: 1, series: [{ name: 'This year', values: [40, 24] }, { name: 'Last year', values: [38, 44], partial: false }] })
  assert.deepEqual(bars.points[1].marks.map(mark => mark.classes), ['chart-bar chart-bar-partial', 'chart-bar'])
  assert.equal(chartLayout({ type: 'bar', labels: ['Nov', 'Dec'], series: [{ name: 'This year', values: [40, 24], partial: 1 }] }).points[1].text, 'Dec (so far): 24', 'one series that is all the chart has: the point says it')
})

test('chartLayout: a quiet series is context: a muted ink, behind the others and after them', () => {
  const layout = chartLayout({ type: 'line', labels: ['Nov', 'Dec'], series: [{ name: 'Previous period', quiet: true, category: 'teal', values: [38, 44] }, { name: 'Tokyo', values: [40, 24] }, { name: 'Osaka', values: [41, 42] }] })
  assert.deepEqual(layout.paths.map(path => [path.classes, path.category]), [['chart-line chart-series-quiet', undefined], ['chart-line', 'blue'], ['chart-line', 'orange']], 'drawn first, so the others cross over it, with no category and no slot of the palette')
  assert.deepEqual(layout.legend.map(key => [key.name, key.mark, key.category ?? null]), [['Tokyo', 'chart-key-mark chart-key-line', 'blue'], ['Osaka', 'chart-key-mark chart-key-line', 'orange'], ['Previous period', 'chart-key-mark chart-key-line chart-series-quiet', null]], 'its name is always in the legend, last')
  assert.equal(layout.points[0].text, 'Nov: Tokyo 40, Osaka 41, Previous period 38', 'and it is read last')
  assert.deepEqual(layout.points[0].marks.map(mark => [mark.name, mark.classes]), [['Tokyo', 'chart-dot chart-dot-quiet'], ['Osaka', 'chart-dot chart-dot-quiet'], ['Previous period', 'chart-dot chart-dot-quiet chart-series-quiet']])
  // One series beside a quiet one is still the chart's ink, and still has a legend.
  const one = chartLayout({ type: 'line', labels: ['Nov', 'Dec'], dots: true, series: [{ name: 'This period', values: [40, 24] }, { name: 'Previous period', quiet: true, values: [38, 44] }] })
  assert.deepEqual(one.paths.map(path => [path.classes, path.category]), [['chart-line chart-series-quiet', undefined], ['chart-line', undefined]])
  assert.deepEqual(one.legend.map(key => key.name), ['This period', 'Previous period'])
  assert.deepEqual(one.points[0].marks.map(mark => mark.classes), ['chart-dot', 'chart-dot chart-dot-quiet chart-series-quiet'], 'its dots show only under the pointer, whatever dots says')
  // Bars keep their places in the order of the data, so a period before stands before; the words still end with it.
  const bars = chartLayout({ type: 'bar', labels: ['Nov', 'Dec'], series: [{ name: 'Previous period', quiet: true, values: [38, 44] }, { name: 'This period', values: [40, 24] }] })
  const marks = bars.points[0].marks
  assert.deepEqual(marks.map(mark => [mark.name, mark.classes]), [['This period', 'chart-bar'], ['Previous period', 'chart-bar chart-series-quiet']])
  assert.ok(parseFloat(String(marks[1].x)) < parseFloat(String(marks[0].x)), 'the quiet bar stands first, as the data has it')
  assert.equal(bars.points[0].text, 'Nov: This period 40, Previous period 38')
})

test('chart: the first stop is a point of a series that is not quiet, and the readout\'s row of a quiet one is marked', () => {
  const { all, one, pointer, errors } = setup({ type: 'line', label: 'Requests', labels: ['Mon', 'Tue', 'Wed'], series: [{ name: 'Previous week', quiet: true, values: [38, 51, 49] }, { name: 'This week', values: [null, 58, 61] }] })
  const points = all<HTMLElement>('.chart-point')
  assert.deepEqual(points.map(point => point.getAttribute('tabindex')), ['-1', '0', '-1'], 'Monday holds only the quiet series: the keys begin at Tuesday')
  pointer(points[1].querySelector('.chart-hit'), 'pointerover')
  assert.deepEqual(all('.chart-tip-row').map((row: Element) => [row.className, row.querySelector('.chart-tip-name')!.textContent]), [['chart-tip-row', 'This week'], ['chart-tip-row chart-series-quiet', 'Previous week']])
  assert.equal(one('.chart-key-mark.chart-series-quiet').closest('.chart-key')!.textContent!.trim(), 'Previous week')
  assert.deepEqual(errors, [])
})

test('chart: chartpoint says the point the readout is open for, and point reads and sets it', () => {
  const { root, all, one, pointer, key, handle, document, errors } = setup()
  const heard: (readonly [number | null, string | null])[] = []
  root.addEventListener('chartpoint', event => heard.push([(event as CustomEvent).detail.index, (event as CustomEvent).detail.label]))
  const points = all<HTMLElement>('.chart-point')
  const tip = one<HTMLElement>('.chart-tip')
  assert.equal(handle.point, null)
  pointer(points[3].querySelector('.chart-hit'), 'pointerover')
  assert.equal(handle.point, 3)
  pointer(points[3].querySelector('.chart-hit'), 'pointerover')
  pointer(points[4].querySelector('.chart-hit'), 'pointerover')
  pointer(points[4].querySelector('.chart-hit'), 'pointerout')
  assert.deepEqual(heard, [[3, 'Thu'], [4, 'Fri'], [null, null]], 'once for each point, and once when the readout closes')
  assert.equal(handle.point, null)
  // The keys say it too.
  points[0].focus()
  key(points[0], 'ArrowRight')
  key(points[1], 'Escape')
  assert.deepEqual(heard.slice(3), [[0, 'Mon'], [1, 'Tue'], [null, null]])
  // Set from the page, the readout opens there without the focus, the point is the chart's stop, and nothing is said.
  const before = heard.length
  handle.point = 5
  assert.equal(tip.hidden, false)
  assert.equal(one('.chart-tip-title').textContent, 'Sat')
  assert.equal(points[5].getAttribute('tabindex'), '0')
  assert.equal(points.filter(point => point.getAttribute('tabindex') === '0').length, 1)
  assert.equal(document.activeElement, points[1], 'the focus stays where it was')
  assert.equal(handle.point, 5)
  handle.point = 99
  assert.equal(handle.point, 1, 'a point the chart does not have: the readout goes back to the focused point')
  handle.point = null
  assert.equal(handle.point, 1)
  assert.equal(heard.length, before, 'setting it says nothing, so two charts that follow each other never echo')
  points[1].blur()
  assert.equal(tip.hidden, true)
  assert.deepEqual(heard.slice(before), [[null, null]], 'the focus leaving closes the readout, and that is said')
  handle.point = 2
  handle.point = null
  assert.equal(tip.hidden, true, 'with the focus elsewhere, no point closes it')
  assert.equal(heard.length, before + 1)
  assert.deepEqual(errors, [])
})

test('chartSync: charts move their readouts together, and stop when asked', () => {
  const page = dom('<div><figure class="chart" id="a"></figure><figure class="chart" id="b"></figure><figure class="chart" id="c"></figure></div>')
  const roots = page.all<HTMLElement>('.chart')
  const handles = roots.map((root, index) => chart(root, { type: 'bar', label: `Region ${index}`, labels: week, series: [{ name: 'Requests', values: [1, 2, 3, 4, 5, 6, 7].map(value => value * (index + 1)) }] }))
  const stop = chartSync(roots)
  const hit = (root: HTMLElement, index: number) => root.querySelectorAll('.chart-point')[index].querySelector('.chart-hit')
  page.pointer(hit(roots[0], 2), 'pointerover')
  assert.deepEqual(handles.map(handle => handle.point), [2, 2, 2])
  assert.deepEqual(roots.map(root => root.querySelector('.chart-tip-value')!.textContent), ['3', '6', '9'], 'each says its own value of the same day')
  assert.deepEqual(roots.map(root => root.querySelector('.chart-point[tabindex="0"]')!.getAttribute('aria-label')), ['Wed: 3', 'Wed: 6', 'Wed: 9'], 'and each chart\'s stop in the tab order is that day')
  page.pointer(hit(roots[1], 5), 'pointerover')
  assert.deepEqual(handles.map(handle => handle.point), [5, 5, 5], 'whichever chart the reader is in leads')
  page.pointer(hit(roots[1], 5), 'pointerout')
  assert.deepEqual(handles.map(handle => handle.point), [null, null, null], 'and they close together')
  // With the keys the focus stays in the one chart.
  const first = roots[0].querySelectorAll<HTMLElement>('.chart-point')
  first[5].focus()
  page.key(first[5], 'ArrowRight')
  assert.deepEqual(handles.map(handle => handle.point), [6, 6, 6])
  assert.ok(roots[0].contains(page.document.activeElement))
  // A chart drawn again is still followed: it is found when the readout moves.
  handles[2] = chart(roots[2], { type: 'bar', label: 'Region 2', labels: week, series: [{ name: 'Requests', values: [9, 9, 9, 9, 9, 9, 9] }] })
  page.key(roots[0].querySelectorAll<HTMLElement>('.chart-point')[6], 'ArrowLeft')
  assert.deepEqual(handles.map(handle => handle.point), [5, 5, 5])
  stop()
  assert.deepEqual(handles.map(handle => handle.point), [5, null, null], 'stopped, the others close; the chart the reader is in keeps its own')
  page.key(roots[0].querySelectorAll<HTMLElement>('.chart-point')[5], 'ArrowLeft')
  assert.deepEqual(handles.map(handle => handle.point), [4, null, null])
  assert.deepEqual(page.errors, [])
})

const figures = (layout: Layout, axis = 'y') => layout.ticks.filter(tick => tick.classes.includes(`chart-tick-${axis}`)).map(tick => tick.text)
const pct = (value: string | undefined) => parseFloat(value ?? '0')

test('chartLayout: small values are written as what they are, on the scale, at the point and in the rows', () => {
  const small = { labels: ['a', 'b', 'c'], series: [{ name: 'Error rate', values: [0.000001, 0.000003, 0.0000025] }] }
  const line = chartLayout({ type: 'line', ...small })
  assert.equal(new Set(figures(line)).size, figures(line).length, 'no two figures of the scale read the same')
  assert.equal(line.points[1].marks[0].value, '0.000003')
  assert.deepEqual(table({ type: 'line', ...small }).rows[1][1], [0.000003, '0.000003'])
  assert.equal(chartLayout({ type: 'line', labels: ['a', 'b'], series: [{ name: 'Loss', values: [0.004, 1.234] }] }).points[0].marks[0].value, '0.004')
  assert.equal(chartLayout({ type: 'line', labels: ['a', 'b'], series: [{ name: 'Loss', values: [0.004, 1.234] }] }).points[1].marks[0].value, '1.23', 'two decimals stay the most of a value over a hundredth')
  assert.equal(chartLayout({ type: 'line', labels: ['a', 'b'], series: [{ name: 'Net', values: [-0, 1] }] }).points[0].marks[0].value, '0', 'nothing has no sign')
  assert.deepEqual(figures(chartLayout({ type: 'line', min: 100000, max: 100040, labels: ['a', 'b'], series: [{ name: 'Seats', values: [100010, 100030] }] })), ['100,000', '100,010', '100,020', '100,030', '100,040'], 'a scale whose compact figures would all read 100K is written in full')
  const log = figures(chartLayout({ type: 'line', scale: 'log', labels: ['a', 'b'], series: [{ name: 'p', values: [1e-9, 1e-6] }] }))
  assert.ok(!log.includes('0'), `a power of ten is never written as nothing: ${log}`)
  // Counted from a fixed sliver, this scale had thousands of ticks, and one a thousandth of it never ended.
  assert.ok(figures(chartLayout({ type: 'line', labels: ['a', 'b'], series: [{ name: 'p', values: [1e-13, 3e-13] }] })).length < 12)
})

test('chartLayout: sums and changes are written in decimals, with no trace of a binary fraction', () => {
  const waterfall = { type: 'waterfall' as const, labels: ['Start', 'Up', 'Down', 'Down again'], series: [{ name: 'Cash', values: [0.1, 0.2, -0.3, 0] }] }
  assert.ok(!chartCsv(waterfall).includes('0000000'), chartCsv(waterfall))
  const dumbbell = { type: 'dumbbell' as const, change: true, labels: ['a'], series: [{ name: 'Then', values: [0.1] }, { name: 'Now', values: [0.3] }] }
  assert.match(chartCsv(dumbbell), /0\.2(\r|\n|$)/)
  assert.deepEqual(table({ type: 'range', labels: ['a', 'b'], series: [{ name: 'Heat', values: [[null, 5], [2, 5]] as never }] }).rows[0].slice(1), [[null, ''], [null, '']], 'a span with one end is none, as on the plot')
  const sun = { type: 'sunburst' as const, series: [{ name: 'Mobile', value: 100, children: [{ name: 'iOS', value: 30 }, { name: 'Android', value: 20 }] }, { name: 'Desktop', value: 100 }] }
  assert.match(chartLayout(sun).points[1].text, /15%/)
  assert.deepEqual(table(sun).rows[0][2][1], '15%', 'the table gives a child the share its slice says')
  let total = 0
  chartLayout({ type: 'donut', series: [{ name: 'a', value: 0.1 }, { name: 'b', value: 0.2 }], center: { value: (sum: number) => String(total = sum), label: 'Sum' } })
  assert.equal(total, 0.3)
})

test('chartLayout: a mark too short to see leaves a tick, and it stands inside the plot', () => {
  const within = (config: Parameters<typeof chartLayout>[0]) => {
    for (const point of chartLayout(config).points) for (const mark of point.marks) {
      if (mark.kind !== 'bar') continue
      assert.ok(pct(mark.height) > 0 && pct(mark.width) > 0, `${config.type}: ${JSON.stringify(mark)} has no size`)
      assert.ok(pct(mark.y) >= 0 && pct(mark.y) + pct(mark.height) <= 100.001, `${config.type}: ${JSON.stringify(mark)} leaves the plot`)
      assert.ok(pct(mark.x) >= 0 && pct(mark.x) + pct(mark.width) <= 100.001, `${config.type}: ${JSON.stringify(mark)} leaves the plot`)
    }
  }
  for (const values of [[0, 0, 0], [1, 100000, 0], [-1, -100000, 0]]) for (const horizontal of [false, true]) {
    within({ type: 'bar', horizontal, labels: ['a', 'b', 'c'], series: [{ name: 'v', values }] })
    within({ type: 'waterfall', horizontal, labels: ['a', 'b', 'c'], series: [{ name: 'v', values }] })
    within({ type: 'range', horizontal, labels: ['a', 'b', 'c'], series: [{ name: 'v', values: values.map(value => [value, value]) as never }] })
  }
  within({ type: 'pareto', labels: ['a', 'b', 'c'], series: [{ name: 'v', values: [0, 1, 100000] }] })
  within({ type: 'marimekko', labels: Array.from({ length: 120 }, (_, index) => `m${index}`), series: [{ name: 'v', values: Array.from({ length: 120 }, () => 1) }] })
})

test('chartLayout: a form keeps its shape at its limits: many rings, no hour, no readings but zeros, less than one cell', () => {
  const rings = chartMarkup({ type: 'rings', label: 'r', series: Array.from({ length: 24 }, (_, index) => ({ name: `s${index}`, value: 1, max: 2 })) })
  assert.ok(!/(?: r|stroke-width|--chart-[a-z]+)[=:]\s*"?-\d/.test(rings), 'no ring has a radius under nothing')
  assert.doesNotThrow(() => chartLayout({ type: 'scatter', xScale: 'time', series: [{ name: 'a', points: [[1.7e18, 2], [1.8e18, 3]] }] } as never), 'nanoseconds are not a moment')
  assert.deepEqual(figures(chartLayout({ type: 'histogram', series: [{ name: 'Wait', values: [0, 0, 0] }] }), 'x').slice(0, 2), ['0', '0.2'], 'zeros have a bin with two ends')
  assert.equal(chartLayout({ type: 'radar', axis: false, labels: ['a', 'b', 'c'], series: [{ name: 'v', values: [1, 2, 3] }] }).ticks.some(tick => /^\d+$/.test(tick.text)), false, 'with no axis a radar has no figures')
  const waffle = chartLayout({ type: 'waffle', unit: 100, series: [{ name: 'Few', value: 20 }] })
  assert.equal(waffle.empty, '', 'a value under half a cell is not no data')
  const share = chartLayout({ type: 'waffle', series: [{ name: 'All', value: 9999 }, { name: 'One', value: 1 }] })
  assert.equal(share.points[1].marks[0]?.name, 'One', 'a share of no cell still says what it is')
})

test('chart: written again with new values, the focus and the readout stay at the point, and chartpoint is said when it is gone', () => {
  const { root, all, handle, errors } = setup({ type: 'bar', labels: week, series: regions, label: 'Requests' })
  const said: (number | null)[] = []
  root.addEventListener('chartpoint', event => said.push((event as CustomEvent).detail.index))
  ;(all('.chart-point')[2] as HTMLElement).focus()
  assert.deepEqual(said, [2])
  handle.value = ['Tokyo']
  assert.ok(root.ownerDocument.activeElement === all('.chart-point')[2], 'the focus is on the point that took its place')
  assert.equal((root.querySelector('.chart-tip') as HTMLElement).hidden, false)
  assert.match(root.querySelector('.chart-tip')!.textContent!, /Osaka28$/)
  chart(root, { type: 'bar', labels: week, label: 'Requests', series: [{ name: 'Tokyo', values: [1, 2, 3, 4, 5, 6, 7] }] })
  assert.ok(root.ownerDocument.activeElement === all('.chart-point')[2], 'and through new series')
  assert.match(root.querySelector('.chart-tip')!.textContent!, /Tokyo3$/)
  assert.deepEqual(said, [2], 'the reader did not move')
  chart(root, { type: 'bar', labels: ['Mon'], label: 'Requests', series: [{ name: 'Tokyo', values: [1] }] })
  assert.equal((root.querySelector('.chart-tip') as HTMLElement).hidden, true)
  assert.deepEqual(said, [2, null], 'charts kept on the same point are told it closed')
  assert.deepEqual(errors, [])
})

test('chart: found again it keeps what the reader hid, and detach after gives the page its attributes back', () => {
  const { root, all } = setup({ type: 'bar', labels: week, series: regions, label: 'Requests', select: true })
  ;(all('.chart-key-input')[0] as HTMLInputElement).click()
  const again = chart(root)
  assert.deepEqual(again.value, ['Tokyo'])
  assert.match(all('.chart-point')[0].getAttribute('aria-label') ?? all('.chart-point')[0].textContent ?? '', /^(?!.*Tokyo)/)
  again()
  const { root: page, all: every } = setup({ type: 'bar', labels: week, series: regions, label: 'Requests' })
  const role = page.querySelector('.chart-plot')!.getAttribute('role')
  chart(page)()
  const draw = () => {}
  chart(page, { draw, select: true })
  chart(page, { draw })
  assert.equal(page.querySelector('.chart-plot')!.getAttribute('role'), role, 'a chart with nothing to choose is a list again')
  chart(page, { draw, select: true })
  chart(page, { draw, select: true })()
  assert.equal(page.querySelector('.chart-plot')!.getAttribute('role'), role)
  assert.equal(every('.chart-point')[0].hasAttribute('aria-selected'), false)
})

test('chart: a point with nothing to say opens no empty box', () => {
  const { root, all } = setup({ type: 'line', label: 'Latency', series: [{ name: 'p50', values: [1, null, 3] }] })
  ;(all('.chart-point')[1] as HTMLElement)?.focus()
  const tip = root.querySelector('.chart-tip') as HTMLElement
  assert.equal(tip.hidden || tip.childElementCount > 0, true)
})

test('chart: a form that is reset shows the series its legend shows', async () => {
  const { root, all } = setup({ type: 'bar', labels: week, series: regions, label: 'Requests' })
  const form = root.ownerDocument.createElement('form')
  root.replaceWith(form)
  form.append(root)
  const handle = chart(root, { type: 'bar', labels: week, series: regions, label: 'Requests' })
  ;(all('.chart-key-input')[0] as HTMLInputElement).click()
  assert.deepEqual(handle.value, ['Tokyo'])
  form.reset()
  await new Promise(done => setTimeout(done, 5))
  for (const box of all('.chart-key-input') as HTMLInputElement[]) assert.equal(box.checked, true)
  assert.equal(root.querySelectorAll('.chart-point')[0].querySelectorAll('.chart-bar').length, 2, 'both series are drawn')
})

test('chartLayout: a compact figure of a scale is the tick it stands at, not one rounded beside it', () => {
  const y = (config: Parameters<typeof chartLayout>[0]) => chartLayout(config).ticks.filter(tick => tick.classes.includes('chart-tick-y')).map(tick => tick.text)
  assert.deepEqual(y({ type: 'line', labels: ['a', 'b'], series: [{ name: 'Requests', values: [0, 1.2e6] }] }), ['0', '250K', '500K', '750K', '1M', '1.25M'])
  assert.deepEqual(y({ type: 'line', labels: ['a', 'b'], series: [{ name: 'Requests', values: [0, 12000] }] }), ['0', '2.5K', '5K', '7.5K', '10K', '12.5K'], 'and has no more decimals than the ticks need')
})

test('chartLayout: a sum, a quartile and the ends around a midpoint are written in decimals', () => {
  const columns = chartLayout({ type: 'marimekko', labels: ['Q1'], format: String, series: [{ name: 'a', values: [0.1] }, { name: 'b', values: [0.2] }] })
  assert.equal(columns.points[0].label, 'Q1: 0.3 (100%)')
  const around = chartLayout({ type: 'heatmap', labels: ['a', 'b'], midpoint: 0.1, format: String, series: [{ name: 'x', values: [0.3, 0.2] }] })
  assert.deepEqual([around.scale?.low, around.scale?.high], ['-0.1', '0.3'])
  assert.equal(chartRows({ type: 'box', format: String, series: [{ name: 'x', values: [1.1, 1.3] }] }).rows[0][3].text, '1.2')
  const arabic = chartLayout({ type: 'heatmap', labels: ['a', 'b'], locale: 'ar', series: [{ name: 'x', values: [-5, 3] }] })
  assert.match(arabic.scale!.label, / – /, 'the dash between the ends is not read as a sign, also after a mark of direction')
})

test('chart: a kept legend writes the shares of what is shown and keeps the focus on its checkbox', () => {
  const slices = [{ name: 'Direct', value: 1 }, { name: 'Search', value: 1 }, { name: 'Social', value: 2 }]
  const { root, all, errors } = setup({ type: 'donut', series: slices, label: 'Visits' })
  const shares = () => all('.chart-key').map((key: Element) => key.querySelector('.chart-key-value')?.textContent ?? null)
  assert.deepEqual(shares(), ['25%', '25%', '50%'])
  const box = all('.chart-key-input')[2] as HTMLInputElement
  box.focus()
  box.click()
  assert.deepEqual(shares(), ['50%', '50%', null])
  assert.equal(all('.chart-key-input')[2], box)
  assert.equal(root.ownerDocument.activeElement, box)
  chart(root, { type: 'donut', series: slices.map(slice => ({ ...slice, category: 'teal' as const })), label: 'Visits' })
  assert.equal(all('.chart-key').every((key: Element) => key.classList.contains('category-teal')), true, 'and the colors its series take now')
  assert.deepEqual(errors, [])
})

test('chart: with select a key that is held chooses once', () => {
  const { root, all, key } = setup({ type: 'bar', labels: week, series: [regions[0]], label: 'Requests', select: true })
  const said: (number | null)[] = []
  root.addEventListener('chartselect', (event: any) => said.push(event.detail.index))
  const point = all('.chart-point')[2]
  point.focus()
  key(point, 'Enter')
  assert.equal(key(point, 'Enter', { repeat: true }), true, 'the page does not scroll or submit for the repeats')
  key(point, ' ', { repeat: true })
  assert.deepEqual(said, [2])
})

test('chart: in a shadow root the focused point keeps its readout and its place', () => {
  const { document, pointer, errors } = dom('<div id="host"></div>')
  const shadow = document.querySelector('#host')!.attachShadow({ mode: 'open' })
  shadow.innerHTML = '<div class="chart"></div>'
  const root = shadow.querySelector('.chart') as any
  chart(root, { type: 'bar', labels: week, series: [regions[0]], label: 'Requests' })
  const points = [...root.querySelectorAll('.chart-point')]
  points[1].focus()
  assert.equal(root.querySelector('.chart-tip').hidden, false)
  pointer(root, 'pointerleave')
  assert.equal(root.querySelector('.chart-tip').hidden, false, 'the pointer leaves and the focus stays')
  chart(root, { type: 'bar', labels: week, series: [regions[1]], label: 'Requests' })
  assert.equal(shadow.activeElement, root.querySelectorAll('.chart-point')[1])
  assert.deepEqual(errors, [])
})

test('chartSync: a chart taken away with its readout open closes the ones it opened', () => {
  const { document, pointer } = dom('<div class="chart"></div><div class="chart"></div>')
  const [one, two] = [...document.querySelectorAll('.chart')] as any[]
  const detach = chart(one, { type: 'bar', labels: week, series: [regions[0]], label: 'Tokyo' })
  const other = chart(two, { type: 'bar', labels: week, series: [regions[1]], label: 'Osaka' })
  const stop = chartSync([one, two])
  pointer(one.querySelectorAll('.chart-hit')[3], 'pointerover')
  assert.equal(other.point, 3)
  detach()
  assert.equal(other.point, null)
  stop()
})

test('chart: what it writes needs no style attribute, which a strict Content Security Policy drops', () => {
  const page = dom('<div class="chart"></div>')
  const parsed: string[] = []
  const { prototype } = (globalThis as any).window.Element
  const { set, get } = Object.getOwnPropertyDescriptor(prototype, 'innerHTML')!
  Object.defineProperty(prototype, 'innerHTML', {
    configurable: true,
    get,
    set(markup) { parsed.push(String(markup)); set!.call(this, markup) }
  })
  const named = 'a" style="color: red'
  chart(page.one('.chart'), { type: 'heatmap', labels: ['09', '10'], series: [{ name: named, values: [3, 5] }] })
  assert.ok(parsed.length && parsed.every(markup => !markup.includes(' style="')))
  const point = page.one<SVGElement>('.chart-point')
  assert.match(point.getAttribute('style')!, /^--chart-x: [\d.]+; --chart-y: [\d.]+; --chart-reach: [\d.]+; --chart-index: 0;?$/)
  assert.equal(page.all('[data-style]').length, 0)
  assert.ok(point.getAttribute('aria-label')!.includes(named), 'a name that looks like an attribute stays words')
})
