import assert from 'node:assert/strict'
import { type Browser } from 'playwright'
import { chartMarkup, type ChartConfig } from '../../behaviors/chart.js'

/**
 * What only a browser can say of a chart: that the names under a plot never stand over one another and never
 * leave it, at any width and in whatever face the page is set; that a chart on its way holds the room the chart
 * that arrives takes; that a heatmap's scale is drawn in its cells' own tones; and that a reference's line runs
 * the whole plot with its label inside it, clear of the bars.
 *
 * The charts are written as markup by `chartMarkup()` and no script runs in the page, so what is checked is the
 * stylesheet's own work: nothing here is measured by the library.
 */

const week = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const hours = Array.from({ length: 24 }, (_, index) => `${String(index).padStart(2, '0')}:00`)
const days = Array.from({ length: 31 }, (_, index) => `Dec ${index + 1}`)
const departments = ['Research and development', 'Sales and marketing', 'Customer success', 'General and administrative', 'Infrastructure', 'People operations']
const values = (labels: string[]) => labels.map((_, index) => 20 + ((index * 37) % 60))

/** Each chart, with how many names a wide plot writes: a dozen at most. */
const axes: { name: string, config: ChartConfig, kept: number, long?: boolean }[] = [
  ...[week, months, hours, days].flatMap(labels => (['line', 'bar'] as const).map(type => ({
    name: `${labels.length} names under a ${type} chart`,
    config: { type, label: 'Requests', labels, series: [{ name: 'Requests', values: values(labels) }] },
    kept: Math.ceil(labels.length / Math.ceil(labels.length / 12)),
  }))),
  { name: '31 names counted from a day still running', config: { type: 'bar', label: 'Orders', labels: days, partial: 30, series: [{ name: 'Orders', values: values(days) }] }, kept: 11 },
  { name: 'six long names', config: { type: 'bar', label: 'Spend', labels: departments, series: [{ name: 'Spend', values: values(departments) }] }, kept: 6, long: true },
  { name: 'a marimekko with a narrow last column', config: { type: 'marimekko', label: 'Revenue', labels: ['Americas', 'Europe', 'Other'], series: [{ name: 'Hardware', values: [400, 200, 10] }, { name: 'Software', values: [300, 300, 10] }] }, kept: 3 },
  { name: 'causes sorted under a Pareto chart', config: { type: 'pareto', label: 'Tickets', labels: ['Cache', 'DNS', 'Other', 'Quotas', 'Timeouts', 'Tokens', 'Webhooks'], series: [{ name: 'Tickets', values: [96, 204, 31, 61, 312, 158, 38] }] }, kept: 7 },
  { name: 'measures standing up in a bullet chart', config: { type: 'bullet', horizontal: false, label: 'Plan', series: ['North America', 'Europe', 'Asia Pacific', 'Latin America'].map((name, index) => ({ name, value: 300 - index * 60, target: 280 - index * 40, bands: [150, 250, 400] })) }, kept: 4 },
]

/**
 * Charts with a reference: a target over bars, a limit and a moment on a line, a budget where the bars run across.
 * Then the same with every bar's value written, where a line and a label have figures to keep clear of: values
 * just short of the budget, values just under the target with two bars marked, a row marked, and moments along a
 * year of names.
 */
const references: ChartConfig[] = [
  { type: 'bar', label: 'Deployments', labels: week, series: [{ name: 'Deployments', values: [42, 58, 36, 71, 64, 22, 18] }], references: [{ value: 50, label: 'Target 50' }] },
  { type: 'line', label: 'Latency', labels: week, series: [{ name: 'Tokyo', values: [182, 195, 240, 310, 262, 201, 188] }], references: [{ value: 300, label: 'Limit 300 ms', tone: 'danger' }, { at: 'Tue', label: 'Deploy' }] },
  { type: 'bar', horizontal: true, label: 'Spend', labels: ['Platform', 'Data', 'Web', 'Mobile'], series: [{ name: 'Spend', values: [6900, 4300, 1400, 900] }], references: [{ value: 5000, label: 'Budget' }] },
  { type: 'bar', horizontal: true, values: true, label: 'Spend', labels: ['Design', 'Build', 'Run', 'Ads'], series: [{ name: 'Spend', values: [4300, 5200, 900, 4800] }], references: [{ value: 5000, label: 'Budget 5,000' }] },
  { type: 'bar', values: true, label: 'Deployments', labels: week, series: [{ name: 'Deployments', values: [42, 58, 36, 71, 64, 22, 49] }], references: [{ value: 50, label: 'Target 50' }, { at: 'Thu', label: 'Release' }, { at: 'Sat', label: 'Freeze' }] },
  { type: 'bar', horizontal: true, values: true, label: 'Spend', labels: ['Platform', 'Data', 'Web', 'Mobile'], series: [{ name: 'Spend', values: [6900, 4300, 1400, 900] }], references: [{ at: 'Web', label: 'Frozen' }, { from: 1000, to: 2000, label: 'Seed' }] },
  { type: 'line', label: 'Availability', labels: months, min: 99.5, max: 100, series: [{ name: 'Availability', values: [99.96, 99.98, 99.93, 99.97, 99.99, 99.95, 99.72, 99.91, 99.97, 99.98, 99.96, 99.99] }], references: [{ value: 99.9, label: 'SLO 99.9%' }, { at: 'Jul', label: 'Region outage' }, { at: 'Jan', label: 'New pager' }, { at: 'Dec', label: 'Freeze' }] },
  { type: 'bar', values: true, label: 'Deployments', labels: week, series: [{ name: 'Deployments', values: [42, 58, 36, 47, 52, 49, 78] }], references: [{ value: 50, label: 'Target 50' }, { at: 'Sat', label: 'Freeze' }] },
  { type: 'bar', mark: 'lollipop', values: true, label: 'Deployments', labels: week, series: [{ name: 'Deployments', values: [42, 58, 36, 47, 52, 49, 78] }], references: [{ value: 50, label: 'Target 50' }, { value: 30, label: 'Floor 30' }] },
  { type: 'pareto', label: 'Failures', labels: ['Tests', 'Build', 'Config', 'Timeout', 'Network', 'Disk'], series: [{ name: 'Failures', values: [148, 96, 41, 22, 14, 9] }], references: [{ value: 80, label: '80%' }] },
]
/** Columns with their values over them: a dozen that stand too close for them in a narrow plot, and a few that never do. */
const columns: ChartConfig[] = [
  { type: 'bar', label: 'Requests', labels: months, values: true, series: [{ name: 'Requests', values: [1204, 1498, 1306, 1409, 1622, 1301, 1799, 1204, 1498, 1306, 1409, 1622] }] },
  { type: 'bar', label: 'Orders', labels: week.slice(0, 4), values: true, series: [{ name: 'Orders', values: [42, 44, 43, 41] }] },
]
const figure = (config: ChartConfig, attributes = '') => `<div class="card"><div class="card-body"><figure class="chart" ${attributes}>${chartMarkup(config)}</figure></div></div>`

export async function verifyChartGeometry(browser: Browser, css: string, { scheme = 'light', direction = 'ltr', forcedColors = false }: { scheme?: 'light' | 'dark', direction?: 'ltr' | 'rtl', forcedColors?: boolean } = {}) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, colorScheme: scheme, reducedMotion: 'reduce', forcedColors: forcedColors ? 'active' : 'none' })
  try {
    const requests = { type: 'line', label: 'Requests', labels: week, series: [{ name: 'Requests', values: values(week) }] } as const
    const heat = { type: 'heatmap', label: 'Commits', labels: ['09', '12', '15'], series: [{ name: 'Mon', values: [0, 12, 24] }, { name: 'Tue', values: [6, 18, null] }] } as const
    await page.setContent(`<html dir="${direction}" style="color-scheme:${scheme}"><body><main style="display:grid;gap:16px;padding:24px">
      ${axes.map((axis, index) => figure(axis.config, `data-axis="${index}"`)).join('')}
      <div class="card"><div class="card-body"><figure class="chart" data-busy="bare" aria-busy="true" aria-label="Requests, loading"></figure></div></div>
      ${figure({ ...requests, series: [{ name: 'Requests', values: [] }] }, 'data-busy="written" aria-busy="true"')}
      ${figure({ ...requests, series: [{ name: 'Requests', values: [] }] }, 'data-busy="empty"')}
      ${figure(requests, 'data-busy="drawn"')}
      ${figure({ type: 'donut', label: 'Storage', series: [] }, 'data-busy="round" aria-busy="true"')}
      ${figure(heat, 'data-heat')}
      ${columns.map(config => figure(config, 'data-columns')).join('')}
      <div style="width:130px">${chartMarkup({ type: 'donut', label: 'Trials', series: [{ name: 'Extended by the sales team', value: 40 }, { name: 'Lapsed', value: 60 }] }).replace(/^/, '<figure class="chart chart-split" data-keys style="font-size:200%;--font-size-caption:1.5rem">')}</figure></div>
      ${references.map((config, index) => figure(config, `data-reference="${index}"`)).join('')}
    </main></body></html>`)
    await page.addStyleTag({ content: css })
    await page.evaluate(() => document.fonts.ready)

    for (const width of [320, 360, 375, 560, 708, 768, 1280]) {
      await page.setViewportSize({ width, height: 900 })
      const read = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('[data-axis]')].map((chart) => {
        // No named function in here: the bundler's helper for a function's name does not exist in the page.
        const read = {
        // Where letters stand is the run of their characters. Each engine's box around SVG text is its own: on Linux
        // Chromium's takes in the ink of a glyph that reaches past its origin, the hook of a J, and Firefox's adds a
        // pixel on every side, so a name that begins at the plot's edge would read as a pixel past it.
        glyphs(element: Element) {
          const text = element as SVGTextElement, count = text.getNumberOfChars(), matrix = text.getScreenCTM()
          if (!count || !matrix) { const { left, right, top, bottom } = element.getBoundingClientRect(); return { left, right, top, bottom } }
          const first = text.getExtentOfChar(0), last = text.getExtentOfChar(count - 1)
          const corners = [first, last].flatMap(cell => [new DOMPoint(cell.x, cell.y), new DOMPoint(cell.x + cell.width, cell.y + cell.height)].map(point => point.matrixTransform(matrix)))
          return { left: Math.min(...corners.map(point => point.x)), right: Math.max(...corners.map(point => point.x)), top: Math.min(...corners.map(point => point.y)), bottom: Math.max(...corners.map(point => point.y)) }
        },
        }
        const plot = chart.querySelector('.chart-plot')!.getBoundingClientRect()
        // A name that gave way is clipped away whole, from its end: one that is shown is clipped by nothing.
        const names = [...chart.querySelectorAll('.chart-tick-x')].map(tick => ({ text: tick.textContent ?? '', place: tick.getAttribute('x'), box: read.glyphs(tick), clip: parseFloat(getComputedStyle(tick).clipPath.split(' ')[1] ?? '0') })).filter(name => name.clip <= 0)
        return { plot: { left: plot.left, right: plot.right }, names: names.map(name => ({ text: name.text, place: name.place, left: name.box.left, right: name.box.right })).sort((a, b) => a.left - b.left) }
      }))
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width, `no chart widens a page ${width}px wide`)
      for (const [index, { plot, names }] of read.entries()) {
        const axis = axes[index]
        const where = `${axis.name}, ${width}px ${direction}`
        assert.ok(names.length >= 1 && names.length <= axis.kept, `${where}: ${names.length} names are written`)
        if (width === 1280) assert.equal(names.length, axis.kept, `${where}: a wide plot writes every name it keeps`)
        if (width === 1280 && axis.long) assert.deepEqual(names.map(name => name.text), departments, `${where}: and writes them whole`)
        assert.ok(names[0].left >= plot.left - 0.5, `${where}: "${names[0].text}" begins ${plot.left - names[0].left}px before the plot`)
        assert.ok(names.at(-1)!.right <= plot.right + 0.5, `${where}: "${names.at(-1)!.text}" ends ${names.at(-1)!.right - plot.right}px past the plot`)
        for (const [at, name] of names.entries()) {
          if (at) assert.ok(name.left - names[at - 1].right >= 2, `${where}: "${names[at - 1].text}" and "${name.text}" stand ${name.left - names[at - 1].right}px apart`)
        }
        // One form of a name at a time: a cut one never stands beside the whole one.
        assert.equal(new Set(names.map(name => name.place)).size, names.length, `${where}: ${names.map(name => name.text).join(', ')}`)
      }
      // Hours are all as wide as each other, so along a line the gaps between them are even to the pixel.
      const hourly = read[axes.findIndex(axis => axis.config.type === 'line' && axis.config.labels === hours)].names
      const gaps = hourly.slice(1).map((name, at) => name.left - hourly[at].right)
      if (gaps.length > 1) assert.ok(Math.max(...gaps) - Math.min(...gaps) < 1.5, `hours stand evenly apart at ${width}px: ${gaps.map(gap => gap.toFixed(1)).join(', ')}`)

      // Values over columns are all written or all left out, and those that are written never touch.
      const over = await page.evaluate(() => [...document.querySelectorAll('[data-columns]')].map(chart => [...chart.querySelectorAll('.chart-value')].map(value => ({ shown: parseFloat(getComputedStyle(value).clipPath.split(' ')[1] ?? '0') <= 0, left: value.getBoundingClientRect().left, right: value.getBoundingClientRect().right, top: value.getBoundingClientRect().top, bottom: value.getBoundingClientRect().bottom }))))
      for (const [index, each] of over.entries()) {
        assert.equal(new Set(each.map(value => value.shown)).size, 1, `chart ${index} at ${width}px writes some of its values and not the others`)
        if (index || width === 1280) assert.ok(each[0].shown, `chart ${index} at ${width}px writes its values`)
        if (each[0].shown) each.forEach((value, at) => { for (const other of each.slice(at + 1)) assert.ok(value.right <= other.left || value.left >= other.right || value.bottom <= other.top + 3 || value.top >= other.bottom - 3, `chart ${index} at ${width}px writes one value over another`) })
      }

      // A chart on its way holds the room of the chart that arrives.
      const rooms = await page.evaluate(() => Object.fromEntries([...document.querySelectorAll<HTMLElement>('[data-busy]')].map(chart => [chart.dataset.busy, chart.getBoundingClientRect().height])))
      assert.equal(rooms.bare, rooms.drawn, `a figure marked busy is as tall as its chart at ${width}px`)
      assert.equal(rooms.written, rooms.drawn, `a chart written with no values is as tall as the one with them at ${width}px`)
      assert.equal(rooms.empty, rooms.drawn, `and so is the one that says it has nothing to draw`)

      // A reference's line stays in the plot, and runs the whole of it where no value is written in its way. Its
      // label stands inside the plot, or over it in the room the body keeps, and shares its place with no value,
      // no name or figure of a scale, no other label, and no bar: where the plot has no clear place for it at this
      // width, its key is written over the plot instead, after a sample of the line. Each reference has one of the
      // two, never both and never neither. No line runs through a value.
      const marked = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('[data-reference]')].map((chart) => {
        // No named function in here: the bundler's helper for a function's name does not exist in the page.
        const read = {
          box(element: Element) { const { left, right, top, bottom } = element.getBoundingClientRect(); return { left, right, top, bottom } },
        // Where letters stand is the run of their characters. Each engine's box around SVG text is its own: on Linux
        // Chromium's takes in the ink of a glyph that reaches past its origin, the hook of a J, and Firefox's adds a
        // pixel on every side, so a name that begins at the plot's edge would read as a pixel past it.
        glyphs(element: Element) {
          const text = element as SVGTextElement, count = text.getNumberOfChars(), matrix = text.getScreenCTM()
          if (!count || !matrix) { const { left, right, top, bottom } = element.getBoundingClientRect(); return { left, right, top, bottom } }
          const first = text.getExtentOfChar(0), last = text.getExtentOfChar(count - 1)
          const corners = [first, last].flatMap(cell => [new DOMPoint(cell.x, cell.y), new DOMPoint(cell.x + cell.width, cell.y + cell.height)].map(point => point.matrixTransform(matrix)))
          return { left: Math.min(...corners.map(point => point.x)), right: Math.max(...corners.map(point => point.x)), top: Math.min(...corners.map(point => point.y)), bottom: Math.max(...corners.map(point => point.y)) }
        },
          // A name that gave way is clipped away whole, or not displayed.
          shown(tick: Element) { const style = getComputedStyle(tick); return style.display !== 'none' && style.visibility !== 'hidden' && parseFloat(style.clipPath.split(' ')[1] ?? '0') <= 0 },
        }
        return {
          figure: read.box(chart),
          plot: read.box(chart.querySelector('.chart-plot')!),
          // A part of a line in the plot's own box is cut by it, and one drawn with no width is not there. The box
          // is as large as the plot; what the page reports for it is the reach of what it holds, so the plot is read.
          rules: [...chart.querySelectorAll('.chart-rule:not(.chart-rule-key)')].filter(rule => parseFloat(getComputedStyle(rule).strokeWidth) > 0).map((rule) => {
            const box = read.box(rule), frame = rule.closest('.chart-rule-frame')
            if (!frame) return box
            const edge = read.box(chart.querySelector('.chart-plot')!)
            return { left: Math.max(box.left, edge.left), right: Math.min(box.right, edge.right), top: Math.max(box.top, edge.top), bottom: Math.min(box.bottom, edge.bottom) }
          }).filter(box => box.right >= box.left && box.bottom >= box.top),
          samples: [...chart.querySelectorAll('.chart-rule-key')].filter(rule => parseFloat(getComputedStyle(rule).strokeWidth) > 0).map(read.box),
          labels: [...chart.querySelectorAll('.chart-note')].map(note => note.textContent),
          notes: [...chart.querySelectorAll('.chart-note')].filter(read.shown).map(note => ({ text: note.textContent, over: note.classList.contains('chart-note-over'), key: note.classList.contains('chart-note-key'), need: parseFloat(getComputedStyle(note).getPropertyValue('--chart-need')) || 0, until: parseFloat(getComputedStyle(note).getPropertyValue('--chart-until')) || 0, ...read.glyphs(note) })),
          em: parseFloat(getComputedStyle(chart.querySelector('.chart-body')!).fontSize),
          bars: [...chart.querySelectorAll('.chart-bar, .chart-stem, .chart-dot:not(.chart-dot-quiet)')].map(read.box),
          values: [...chart.querySelectorAll('.chart-value')].map(value => ({ text: value.textContent, ...read.glyphs(value) })),
          ticks: [...chart.querySelectorAll('.chart-tick')].filter(read.shown).map(tick => ({ text: tick.textContent, ...read.glyphs(tick) })),
        }
      }))
      type Box = { left: number, right: number, top: number, bottom: number }
      const apart = (a: Box, b: Box) => a.right <= b.left + 0.5 || a.left >= b.right - 0.5 || a.bottom <= b.top + 0.5 || a.top >= b.bottom - 0.5
      for (const [index, { figure, plot, rules, samples, labels, notes, em, bars, values, ticks }] of marked.entries()) {
        const where = `reference ${index}, ${width}px ${direction}`
        const lines = references[index].references!.filter(reference => reference.from === undefined)
        if (values.length) assert.ok(rules.length >= lines.length, where)
        else assert.equal(rules.length, lines.length, where)
        for (const rule of rules) {
          const level = rule.right - rule.left > rule.bottom - rule.top
          assert.ok(rule.left >= plot.left - 1 && rule.right <= plot.right + 1 && rule.top >= plot.top - 1 && rule.bottom <= plot.bottom + 1, `${where}: a line stays in the plot`)
          if (!values.length) assert.ok(level ? Math.abs(rule.left - plot.left) < 1 && Math.abs(rule.right - plot.right) < 1 : Math.abs(rule.top - plot.top) < 1 && Math.abs(rule.bottom - plot.bottom) < 1, `${where}: a line runs from edge to edge of the plot`)
          // A line down the plot through a value's width, or across it through a value's height.
          for (const value of values) assert.ok(level ? rule.top <= value.top + 2 || rule.top >= value.bottom - 2 || rule.right <= value.left || rule.left >= value.right : rule.left <= value.left + 1 || rule.left >= value.right - 1 || rule.bottom <= value.top || rule.top >= value.bottom, `${where}: a line runs through "${value.text}"`)
        }
        for (const note of notes) {
          assert.ok(note.left >= plot.left - 0.5 && note.right <= plot.right + 0.5 && note.bottom <= plot.bottom + 0.5, `${where}: "${note.text}" stands within the plot's sides`)
          // Over the plot it stands in the room the body keeps for it: above the plot's edge and inside the figure.
          if (note.over || note.key) assert.ok(note.bottom <= plot.top + 0.5 && note.top >= figure.top - 0.5, `${where}: "${note.text}" stands over the plot, ${plot.top - note.bottom}px clear, ${note.top - figure.top}px inside the figure`)
          else assert.ok(note.top >= plot.top - 0.5, `${where}: "${note.text}" stands inside the plot`)
          // On no bar and across the edge of none: its box meets no bar's.
          assert.ok(bars.every(bar => apart(note, bar)), `${where}: "${note.text}" stands on a bar, a stem or a dot, or across its edge`)
          // A key ends at the plot's end, after a sample of its line.
          if (note.key) assert.ok(samples.some(sample => sample.right <= note.left + 0.5 && sample.right >= note.left - 12 && sample.top >= note.top && sample.bottom <= note.bottom), `${where}: the key "${note.text}" follows a sample of its line`)
          for (const value of values) assert.ok(apart(note, value), `${where}: "${note.text}" stands on the value "${value.text}"`)
          for (const tick of ticks) assert.ok(apart(note, tick), `${where}: "${note.text}" stands on "${tick.text}" of a scale`)
        }
        for (const [at, note] of notes.entries()) assert.ok(notes.slice(0, at).every(other => apart(other, note)), `${where}: "${note.text}" stands on no other label`)
        // A key in the first line over the plot stands at the top end of a line down it only where the line's label
        // is a line higher for a value or another label in its way, and two lines hold no other place: the label
        // comes down at the very width from which the keys rise, so the two change places there. Anywhere else the
        // line would be read up through the key, between its sample and its words, to a label the key put higher.
        const first = (note: Box) => plot.top - note.bottom < 8
        const tops = rules.filter(rule => rule.bottom - rule.top > rule.right - rule.left && Math.abs(rule.top - plot.top) < 1)
        for (const key of notes.filter(note => note.key && first(note))) {
          const start = Math.min(key.left, ...samples.filter(sample => sample.right <= key.left + 0.5 && sample.right >= key.left - 12 && sample.top >= key.top && sample.bottom <= key.bottom).map(sample => sample.left))
          for (const line of tops) {
            const own = notes.find(note => note.over && (Math.abs(note.left - line.left) < 8 || Math.abs(note.right - line.left) < 8))
            if (!own || line.left <= start - 3 || line.left >= key.right + 3) continue
            assert.ok(!first(own) && own.until > 0 && own.until === key.need && (plot.right - plot.left) / em < key.need, `${where}: the line of "${own.text}" runs up into the key "${key.text}"`)
          }
        }
        for (const label of new Set(labels)) assert.equal(notes.filter(note => note.text === label).length, 1, `${where}: "${label}" is written once, in the plot or as its key`)
        assert.equal(samples.length, notes.filter(note => note.key).length, `${where}: a sample for each key that is written`)
        // A line down the plot is labelled over it, whichever way the bars run.
        if (index === 3) assert.deepEqual(notes.map(note => note.over), [true], `${where}: the budget's label stands over the first row`)
      }
    }

    // A legend in a room narrower than its names and figures keeps both inside it.
    const keys = await page.evaluate(() => { const legend = document.querySelector('[data-keys] .chart-legend')!; const room = legend.parentElement!.getBoundingClientRect(); return [...legend.querySelectorAll('.chart-key, .chart-key-value')].map(key => Math.max(key.getBoundingClientRect().right - room.right, room.left - key.getBoundingClientRect().left)) })
    assert.ok(keys.length > 2 && keys.every(past => past <= 0.5), `the legend's entries leave it by ${keys.join(', ')}px`)

    const dashed = await page.evaluate(() => {
      const rule = getComputedStyle(document.querySelector('[data-reference] .chart-rule')!), grid = getComputedStyle(document.querySelector('[data-reference] .chart-grid:not(.chart-grid-base)')!), note = getComputedStyle(document.querySelector('[data-reference] .chart-note')!), base = getComputedStyle(document.querySelector('[data-reference] .chart-grid-base')!)
      return { dash: rule.strokeDasharray, stroke: rule.stroke, grid: grid.stroke, base: base.stroke, plain: grid.strokeDasharray, order: note.paintOrder, halo: note.stroke }
    })
    assert.notEqual(dashed.dash, 'none', 'a reference is dashed')
    assert.equal(dashed.plain, 'none', 'which a hairline of the scale is not')
    assert.notEqual(dashed.stroke, dashed.grid, `and darker than one, in ${forcedColors ? 'forced colors' : scheme}`)
    assert.notEqual(dashed.base, dashed.grid, `the baseline is a step firmer than a hairline, in ${forcedColors ? 'forced colors' : scheme}`)
    assert.ok(dashed.order.startsWith('stroke') && dashed.halo !== 'none', 'its label has a halo under its letters')

    const busy = await page.evaluate(() => {
      // No named function in here: the bundler's helper for a function's name does not exist in the page.
      const read = { style(selector: string, pseudo?: string) { return getComputedStyle(document.querySelector(selector)!, pseudo) } }
      const plot = read.style('[data-busy="written"] .chart-plot')
      return {
        bare: read.style('[data-busy="bare"]', '::before').backgroundColor,
        written: plot.backgroundColor,
        animation: plot.animationName,
        outline: plot.outlineStyle,
        round: parseFloat(read.style('[data-busy="round"] .chart-plot').borderTopLeftRadius),
        side: document.querySelector('[data-busy="round"] .chart-plot')!.getBoundingClientRect().width,
        ground: read.style('[data-busy="written"] .chart-grid').visibility,
        words: read.style('[data-busy="written"] .chart-empty').visibility,
        names: read.style('[data-busy="written"] .chart-tick-x').visibility,
        said: read.style('[data-busy="empty"] .chart-empty').visibility,
        still: read.style('[data-busy="empty"] .chart-plot').backgroundColor,
      }
    })
    assert.equal(busy.written === 'rgba(0, 0, 0, 0)', forcedColors, 'the plot on its way is a block of the skeleton\'s tone, and an outline where a tone is not drawn')
    if (!forcedColors) assert.equal(busy.bare, busy.written, 'whether or not a chart is written in it')
    assert.equal(busy.animation, 'none', 'at rest with reduced motion')
    assert.equal(busy.outline, forcedColors ? 'solid' : 'none', 'outlined where the tone is not drawn')
    assert.ok(busy.round >= busy.side / 2, 'a donut on its way is a disc')
    assert.deepEqual([busy.ground, busy.words, busy.names], ['hidden', 'hidden', 'visible'], 'the baseline and the words wait for the answer; the names are known')
    assert.deepEqual([busy.said, busy.still], ['visible', 'rgba(0, 0, 0, 0)'], 'a chart that has loaded with nothing says so on a bare plot')

    // The scale's steps are its cells' tones: the first is the lowest cell's and the last the highest's.
    const scale = await page.evaluate(() => {
      const chart = document.querySelector('[data-heat]')!
      const cells = [...chart.querySelectorAll('.chart-cell')].map(cell => getComputedStyle(cell).fill)
      const steps = [...chart.querySelectorAll('.chart-scale-step')].map(step => getComputedStyle(step).backgroundColor)
      const legend = chart.querySelector('.chart-legend')!.getBoundingClientRect(), body = chart.querySelector('.chart-body')!.getBoundingClientRect()
      const ramp = [...chart.querySelectorAll('.chart-scale-step')].map(step => step.getBoundingClientRect().left)
      return { cells, steps, under: legend.top >= body.bottom, ramp, role: chart.querySelector('.chart-legend')!.getAttribute('role'), name: chart.querySelector('.chart-legend')!.getAttribute('aria-label') }
    })
    assert.equal(scale.steps.length, 5)
    assert.equal(new Set(scale.steps).size, 5, `five tones, in ${forcedColors ? 'forced colors' : scheme}: ${scale.steps.join(' ')}`)
    assert.equal(scale.steps[0], scale.cells[0], 'the lightest step is the lowest cell')
    assert.equal(scale.steps[4], scale.cells[2], 'the darkest step is the highest cell')
    assert.ok(scale.under, 'the scale stands where a legend stands')
    // The scale reads the way the page does: from the low end at the start.
    assert.deepEqual(scale.ramp, [...scale.ramp].sort((a, b) => (direction === 'rtl' ? b - a : a - b)))
    assert.deepEqual([scale.role, scale.name], ['img', 'Scale: 0–24'])
  } finally { await page.close() }
}
