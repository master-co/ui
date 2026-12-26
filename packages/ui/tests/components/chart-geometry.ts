import assert from 'node:assert/strict'
import { type Browser } from 'playwright'
import { chartMarkup, type ChartConfig } from '../../behaviors/chart.js'

/**
 * What only a browser can say of a chart: that the names under a plot never stand over one another and never
 * leave it, at any width and in whatever face the page is set; that a chart on its way holds the room the chart
 * that arrives takes; that a heatmap's scale is drawn in its cells' own tones; that a reference's line runs
 * the whole plot with its label inside it, clear of the bars; that a focus ring and a readout stand clear of the
 * figures of their row; and that the parts of a row and the entries of a legend that stands by them run the same
 * way in every language.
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
 * year of names. Last, labels that two lines over the plot do not hold: a label and a key over the values of tall
 * bars, one longer than either side of its line, and four lines side by side.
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
  { type: 'bar', values: true, label: 'Deployments', labels: week, series: [{ name: 'Deployments', values: [82, 21, 58, 48, 99, 79, 94] }], references: [{ at: 'Sun', label: 'Release' }, { value: 34, label: 'Average' }] },
  { type: 'bar', mark: 'lollipop', values: true, label: 'Deployments', labels: week, series: [{ name: 'Deployments', values: [82, 21, 58, 48, 99, 79, 94] }], references: [{ at: 'Sun', label: 'Release' }, { value: 34, label: 'Average' }] },
  { type: 'bar', horizontal: true, values: true, label: 'Spend', labels: week, series: [{ name: 'Spend', values: [40, 34, 7, 80, 85, 26, 50] }], references: [{ from: 71, to: 86, label: 'Service level objective' }] },
  { type: 'bar', horizontal: true, label: 'Spend', labels: week, series: [{ name: 'Spend', values: [8, 76, 54, 100, 81, 43, 50] }], references: [{ value: 37, label: 'Last year' }, { value: 34, label: 'Plan' }, { value: 19, label: 'Limit 300 ms' }, { value: 31, label: 'Budget' }] },
]
/** Two groups back to back: many short names between them, a few long ones with every value written, and both at their longest. */
const pyramids: ChartConfig[] = [
  { type: 'pyramid', label: 'Residents', labels: ['85+', '80–84', '75–79', '70–74', '65–69', '60–64', '55–59', '50–54'], series: [{ name: 'Women', values: [980, 860, 1180, 1420, 1390, 1480, 1640, 1820] }, { name: 'Men', values: [430, 540, 910, 1230, 1290, 1450, 1650, 1860] }] },
  { type: 'pyramid', label: 'Levels', values: true, labels: ['Principal', 'Staff', 'Senior', 'Mid-level engineer', 'Junior'], format: value => `${value}%`, series: [{ name: 'Women', values: [3, 8, 24, 35, 30] }, { name: 'Men', values: [6, 12, 31, 30, 21] }] },
  { type: 'pyramid', label: 'Service', values: true, labels: ['Less than a year', 'From 1 to 5 years', 'Over 5 years'], series: [{ name: 'Women', values: [981200, 412000, 640100] }, { name: 'Men', values: [731000, 520400, 981200] }] },
]
/** How many answers a question has: as many as a scale of agreement commonly does. */
const answers = [2, 3, 4, 5, 6, 7]
/** Readings of a few groups whose medians stand by a limit, across and stood up, and more rows than there is room for a figure over each. */
const strips: ChartConfig[] = [
  ...[true, false].map((horizontal): ChartConfig => ({ type: 'strip', horizontal, label: 'Response time', values: true, format: value => `${value} ms`, references: [{ value: 300, label: 'Limit 300 ms', tone: 'danger' }], series: [301, 296, 289].map((median, index) => ({ name: ['Payments', 'Search', 'Accounts'][index], values: [median - 160, median - 70, median - 20, median, median + 15, median + 60, median + 140] })) })),
  { type: 'strip', label: 'Build time', values: true, series: Array.from({ length: 12 }, (_, row) => ({ name: `Runner ${row + 1}`, values: [40, 52, 61, 64, 70, 88].map(value => value + row) })) },
  { type: 'strip', label: 'Build time', values: true, series: [{ name: 'Linux', values: [61, 78, 130, 156] }, { name: 'BSD', values: [] }, { name: 'Windows', values: [121, 154, 238] }] },
  { type: 'strip', label: 'Response time', values: true, format: value => `${value} ms`, tickFormat: String, references: [{ value: 300, label: 'Limit 300 ms', tone: 'danger' }], series: [{ name: 'Payments', values: [122, 176, 198, 240, 286, 412] }, { name: 'Search', values: [38, 51, 92, 104, 164, 348] }, { name: 'Accounts', values: [58, 71, 77, 83, 96, 134] }] },
  { type: 'strip', horizontal: false, label: 'Build time', values: true, series: [{ name: 'Linux', values: [61, 78, 130, 156] }, { name: 'macOS', values: [98, 125, 171] }, { name: 'Windows', values: [121, 154, 238] }] },
  { type: 'strip', label: 'Response time', values: true, format: value => `${value} ms`, tickFormat: String, references: [{ value: 300, label: 'Service level objective 300 ms', tone: 'danger' }], series: [{ name: 'Payments', values: [122, 176, 198, 240, 286, 412] }, { name: 'Search', values: [38, 51, 92, 104, 164, 348] }, { name: 'Accounts', values: [58, 71, 77, 83, 96, 134] }] },
]
/** A diverging chart whose neutral answers stand apart, with a share written after each. */
const aside: ChartConfig = { type: 'diverging', neutral: 'apart', label: 'Satisfaction', values: true, ticks: 4, labels: ['Search', 'Billing', 'Exports', 'Mobile app'], series: [{ name: 'Unhappy', values: [46, 24, 58, 51] }, { name: 'No opinion', values: [34, 85, 64, 45] }, { name: 'Happy', values: [232, 171, 118, 114] }] }
/** Statements over the rows of a diverging chart, with every share that fits its part written on it. */
const statements: ChartConfig = { type: 'diverging', label: 'Answers', values: true, labels: ['I know what is expected of me at work', 'I would recommend this company to a friend as a good place to work', 'Meetings are useful'], series: [{ name: 'Strongly disagree', values: [2, 4, 18] }, { name: 'Disagree', values: [5, 7, 29] }, { name: 'Neutral', values: [9, 15, 24] }, { name: 'Agree', values: [46, 40, 22] }, { name: 'Strongly agree', values: [38, 34, 7] }] }
/** Columns with their values over them: a dozen that stand too close for them in a narrow plot, and a few that never do. */
const columns: ChartConfig[] = [
  { type: 'bar', label: 'Requests', labels: months, values: true, series: [{ name: 'Requests', values: [1204, 1498, 1306, 1409, 1622, 1301, 1799, 1204, 1498, 1306, 1409, 1622] }] },
  { type: 'bar', label: 'Orders', labels: week.slice(0, 4), values: true, series: [{ name: 'Orders', values: [42, 44, 43, 41] }] },
]
/** Flows from stage to stage: three steps of short names, four with values in dollars, long names, and a band over a step. */
const flow = (name: string, ...to: [string, number][]) => ({ name, children: to.map(([name, value]) => ({ name, value })) })
const sankeys: ChartConfig[] = [
  { type: 'sankey', label: 'Visits', series: [flow('Search', ['Docs', 1100], ['Pricing', 700]), flow('Direct', ['Docs', 300], ['Pricing', 900]), flow('Social', ['Docs', 750], ['Pricing', 250]), flow('Docs', ['Signed up', 520], ['Left', 1630]), flow('Pricing', ['Signed up', 740], ['Left', 1110])] },
  { type: 'sankey', label: 'Revenue', format: value => `$${value}K`, series: [flow('Plans', ['Revenue', 720]), flow('Usage', ['Revenue', 280]), flow('Revenue', ['Gross profit', 740], ['Hosting', 170], ['Support', 90]), flow('Gross profit', ['Profit', 210], ['Research', 300], ['Sales', 230])] },
  { type: 'sankey', label: 'Trials', series: [flow('Organic search results', ['Documentation home', 300], ['Pricing and plans', 90]), flow('Referral programme partners', ['Documentation home', 40], ['Pricing and plans', 120]), flow('Documentation home', ['Started a free trial', 140], ['Closed the window', 200]), flow('Pricing and plans', ['Started a free trial', 150], ['Closed the window', 60])] },
  { type: 'sankey', label: 'Builds', series: [flow('Queued', ['Built', 40], ['Cached', 30], ['Failed', 4]), flow('Built', ['Cached', 25], ['Shipped', 15]), flow('Cached', ['Shipped', 55])] },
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
      ${pyramids.map((config, index) => figure(config, `data-pyramid="${index}"`)).join('')}
      ${figure(pyramids[1], 'data-sides').replace('class="chart"', 'class="chart chart-split"')}
      ${figure(statements, 'data-statements style="--chart-height:12rem"')}
      ${answers.map(count => figure({ type: 'diverging', label: 'Answers', values: true, labels: ['Search', 'Billing'], series: Array.from({ length: count }, (_, index) => ({ name: `Answer ${index + 1}`, values: [10 + index, 20 - index] })) }, 'data-answers')).join('')}
      ${figure(aside, 'data-aside style="--chart-height:12rem"')}
      ${strips.map((config, index) => figure(config, `data-strip="${index}" style="--chart-height:12rem"`)).join('')}
      ${sankeys.map((config, index) => figure(config, `data-sankey="${index}" style="--chart-height:18rem"`)).join('')}
      ${references.map((config, index) => figure(config, `data-reference="${index}"`)).join('')}
    </main></body></html>`)
    await page.addStyleTag({ content: css })
    await page.evaluate(() => document.fonts.ready)
    // Firefox's box around a shape or a word takes in its stroke, the one nobody sees on a hit area and the halo of a
    // name too. The boxes read here are the ones the other engines give: a shape's own, and the run of a word's letters.
    await page.evaluate(() => {
      for (const kind of [SVGGeometryElement, SVGTextContentElement]) kind.prototype.getBoundingClientRect = function (this: SVGGraphicsElement) {
        const matrix = this.getScreenCTM(), count = this instanceof SVGTextContentElement ? this.getNumberOfChars() : 0
        const cells = count ? [0, count - 1].map(at => (this as SVGTextContentElement).getExtentOfChar(at)) : [this.getBBox()]
        const corners = matrix ? cells.flatMap(({ x, y, width, height }) => [[x, y], [x + width, y], [x, y + height], [x + width, y + height]]).map(([left, top]) => new DOMPoint(left, top).matrixTransform(matrix)) : [new DOMPoint()]
        const left = Math.min(...corners.map(point => point.x)), top = Math.min(...corners.map(point => point.y))
        return new DOMRect(left, top, Math.max(...corners.map(point => point.x)) - left, Math.max(...corners.map(point => point.y)) - top)
      }
    })

    // At 408px the medians of a strip plot that stands up have just begun to be written.
    for (const width of [320, 360, 375, 408, 560, 708, 768, 1280]) {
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

      // The halves of a pyramid stand as far apart as its names need, as far from either side of the chart, and what
      // is written at the outer ends of the bars stays inside it.
      const halves = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('[data-pyramid]')].map((chart) => {
        const boxes = Object.fromEntries((['.chart-grid-before', '.chart-grid-after', '.chart-tick-between', '.chart-value-before', '.chart-value-across', '.chart-bar-down', '.chart-bar:not(.chart-bar-down)', '.chart-tick-before', '.chart-tick-after', '.chart-hit']).map(selector => [selector, [...chart.querySelectorAll(selector)].filter(element => !element.matches('.chart-value') || parseFloat(getComputedStyle(element).clipPath.split(' ')[1] ?? '0') <= 0).map((element) => { const { left, right, top, bottom } = element.getBoundingClientRect(); return { left, right, top, bottom } })]))
        const { left, right } = chart.getBoundingClientRect()
        return { boxes, left, right, rows: chart.querySelectorAll('.chart-point').length }
      }))
      for (const [index, { boxes, left, right, rows }] of halves.entries()) {
        const where = `pyramid ${index}, ${width}px ${direction}`
        const inner = Math.max(...boxes['.chart-grid-before'].map(line => line.right)), outer = Math.min(...boxes['.chart-grid-after'].map(line => line.left))
        for (const name of boxes['.chart-tick-between']) assert.ok(name.left >= inner + 4 && name.right <= outer - 4, `${where}: a name stands clear between the halves`)
        assert.ok(boxes['.chart-bar-down'].every(bar => bar.right <= inner + 1) && boxes['.chart-bar:not(.chart-bar-down)'].every(bar => bar.left >= outer - 1), `${where}: each side's bars begin at its own zero`)
        assert.ok(Math.abs((inner + outer) / 2 - (left + right) / 2) < 1, `${where}: the names stand in the middle of the chart`)
        for (const written of [...boxes['.chart-value-before'], ...boxes['.chart-value-across'], ...boxes['.chart-hit']]) assert.ok(written.left >= left - 1 && written.right <= right + 1, `${where}: nothing leaves the chart`)
        const longest = Math.max(...boxes['.chart-bar-down'].map(bar => inner - bar.left))
        assert.ok(longest >= 44, `${where}: a bar has room to be read, ${longest}px for the longest`)
        const figures = [boxes['.chart-value-before'].length, boxes['.chart-value-across'].length]
        assert.ok(figures.every(count => (index === 1 ? width < 375 : index === 2 ? width < 700 : true) || count === rows) && [0, rows].includes(figures[0]) && figures[0] === figures[1], `${where}: the figures of every row are written or of none, ${figures}`)
        if (figures[0]) for (const hit of boxes['.chart-hit']) assert.ok([...boxes['.chart-value-before'], ...boxes['.chart-value-across']].every(value => value.left >= hit.left - 1 && value.right <= hit.right + 1), `${where}: a row's band, where its focus ring is drawn, holds its figures`)
        for (const [at, value] of boxes['.chart-value-across'].entries()) assert.ok(value.left >= Math.max(...boxes['.chart-bar:not(.chart-bar-down)'].filter(bar => bar.top < value.bottom && bar.bottom > value.top).map(bar => bar.right)), `${where}: value ${at} stands after its bar`)
      }

      // The names over a flow's stages meet no other name and no stage's bar, one form of each at a time, and stay
      // inside the chart. Their values are written with all of them or with none, and a wide plot writes them all.
      const stages = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('[data-sankey]')].map((chart) => {
        const read = { box(element: Element) { const { left, right, top, bottom } = element.getBoundingClientRect(); return { left, right, top, bottom, text: element.textContent ?? '', place: `${element.getAttribute('x')} ${element.getAttribute('y')}` } } }
        const { left, right } = chart.getBoundingClientRect()
        return { left, right, names: [...chart.querySelectorAll('.chart-value-stage')].filter(name => parseFloat(getComputedStyle(name).clipPath.split(' ')[1] ?? '0') <= 0).map(read.box), bars: [...chart.querySelectorAll('.chart-node')].map(read.box) }
      }))
      for (const [index, { left, right, names, bars }] of stages.entries()) {
        const where = `flow ${index}, ${width}px ${direction}`
        assert.equal(new Set(names.map(name => name.place)).size, names.length, `${where}: ${names.map(name => name.text).join(', ')}`)
        if (width >= 560 || !index && width >= 360) assert.equal(names.length, bars.length, `${where}: every stage is named`)
        const valued = names.filter(name => /\d/.test(name.text)).length
        assert.ok([0, bars.length].includes(valued), `${where}: ${valued} of ${bars.length} values are written`)
        if (width === 1280) assert.equal(valued, bars.length, `${where}: a wide plot writes every value`)
        for (const [at, name] of names.entries()) {
          assert.ok(name.left >= left - 0.5 && name.right <= right + 0.5, `${where}: "${name.text}" stays inside the chart`)
          for (const other of names.slice(at + 1)) assert.ok(name.right + 2 <= other.left || name.left >= other.right + 2 || name.bottom <= other.top + 3 || name.top >= other.bottom - 3, `${where}: "${name.text}" and "${other.text}" meet`)
          for (const bar of bars) assert.ok(name.right <= bar.left - 1 || name.left >= bar.right + 1 || name.bottom <= bar.top + 1 || name.top >= bar.bottom - 1, `${where}: "${name.text}" stands on a bar`)
        }
      }

      // Both sides of a pyramid and every answer of a row stand in one order on the plot and in the legend, whichever
      // way the page reads.
      const order = await page.evaluate(() => [...document.querySelectorAll('[data-pyramid], [data-sides], [data-statements]')].map((chart) => {
        const keys = [...chart.querySelectorAll('.chart-key')].map(key => ({ name: key.textContent!.trim(), left: key.getBoundingClientRect().left, top: key.getBoundingClientRect().top }))
        return { stacked: keys.length > 1 && keys[0].top !== keys[1].top, split: chart.matches('.chart-split'), keys: keys.sort((a, b) => a.top - b.top || a.left - b.left).map(key => key.name) }
      }))
      for (const { stacked, split, keys } of order) {
        if (keys.length === 2) assert.deepEqual(keys, ['Women', 'Men'], `the legend names the sides as they stand at ${width}px ${direction}`)
        else assert.deepEqual(keys, statements.series!.map(series => series.name), `the legend runs as the answers do at ${width}px ${direction}`)
        if (keys.length === 2 && !split) assert.equal(stacked, false, `each side is named under its own at ${width}px ${direction}`)
      }

      // The ring around a row runs through no word: it holds the shares after a neutral part that stands apart, as the
      // band a row is pointed at in does.
      const rings = await page.evaluate(() => [...document.querySelectorAll<SVGElement>('[data-aside] .chart-point')].map((point) => {
        const read = { box(element: Element) { const { left, right, top, bottom } = element.getBoundingClientRect(); return { left, right, top, bottom, text: element.textContent } } }
        const hit = point.querySelector('.chart-hit')!, band = read.box(hit)
        point.setAttribute('tabindex', '0')
        point.focus({ preventScroll: true })
        const ring = read.box(hit), focused = point.matches(':focus-visible')
        point.blur()
        point.removeAttribute('tabindex')
        const own = [...point.closest('.chart-plot')!.querySelectorAll('.chart-value-across, .chart-tick-y')].map(read.box).filter(word => word.top > band.top && word.bottom < band.bottom)
        return { band, ring, focused, share: own.filter(word => word.text!.endsWith('%')), name: own.filter(word => !word.text!.endsWith('%')) }
      }))
      for (const [index, { band, ring, focused, share, name }] of rings.entries()) {
        const where = `row ${index} of a chart with its neutral answers apart, ${width}px ${direction}`
        assert.deepEqual([focused, share.length, name.length], [true, 1, 1], where)
        assert.ok(share[0].right <= band.right + 2 && share[0].right <= ring.right - 2, `${where}: its ring holds "${share[0].text}", ${(ring.right - share[0].right).toFixed(1)}px`)
        assert.ok(name[0].right <= ring.left - 2, `${where}: and begins after "${name[0].text}", ${(ring.left - name[0].right).toFixed(1)}px`)
      }

      // A median's figure stands inside the chart, on no other figure, on no line of a reference and off its label;
      // the figures of every group are written or of none, and a group with no reading says so in its row. A label
      // stands over no figure, or with a clear gap over it, so the two are not read as one caption.
      const strips = await page.evaluate(() => [...document.querySelectorAll('[data-strip]')].map((chart) => {
        const read = { shown(text: Element) { return parseFloat(getComputedStyle(text).clipPath.split(' ')[1] ?? '0') <= 0 }, box(element: Element) { const { left, right, top, bottom } = element.getBoundingClientRect(); return { left, right, top, bottom, text: element.textContent } } }
        const all = [...chart.querySelectorAll('.chart-value-median')]
        return { chart: read.box(chart), medians: chart.querySelectorAll('.chart-median-rule').length, figures: all.filter(read.shown).map(read.box), labels: [...chart.querySelectorAll('.chart-note')].filter(read.shown).map(read.box), lines: [...chart.querySelectorAll('.chart-rule:not(.chart-rule-key)')].map(read.box), missing: [...chart.querySelectorAll('.chart-value-missing')].filter(read.shown).map(read.box), names: [...chart.querySelectorAll('.chart-tick-y')].map(read.box), plot: read.box(chart.querySelector('.chart-plot')!), under: [...chart.querySelectorAll('.chart-tick-x')].filter(read.shown).map(tick => tick.textContent), rowed: !chart.querySelector('.chart-reading:not(.chart-reading-across)') }
      }))
      for (const [index, { chart, medians, figures, labels, lines, missing, names, plot, under, rowed }] of strips.entries()) {
        const where = `strip ${index}, ${width}px ${direction}`
        assert.ok(figures.length === 0 || figures.length === medians, `${where}: the median of every group is written or of none, ${figures.length} of ${medians}`)
        assert.equal(figures.length > 0, index === 0 || index === 3 || index === 4 || index === 6 || (index === 1 && width > 600) || (index === 5 && width > 400), `${where}: and they are where there is room`)
        // Stood up, the plot runs to the chart's end while no figure is written, but for the few pixels in which the room
        // of the last one opens, just before it is; and it never takes a group's name for it.
        if (!rowed && width <= 360) assert.ok(Math.abs(chart.right - plot.right) < 1, `${where}: the plot ends ${chart.right - plot.right}px before the chart for no figure`)
        if (index === 5) assert.deepEqual(under, ['Linux', 'macOS', 'Windows'], `${where}: every group is named`)
        for (const [at, one] of figures.entries()) {
          assert.ok(one.left >= chart.left - 1 && one.right <= chart.right + 1, `${where}: "${one.text}" stays inside the chart`)
          // The room over and under the letters of a line may overlap: Firefox's line is a pixel taller at each end.
          for (const other of [...figures.slice(at + 1), ...labels]) assert.ok(one.right <= other.left + 1 || one.left >= other.right - 1 || one.bottom <= other.top + 4 || one.top >= other.bottom - 4, `${where}: "${one.text}" and "${other.text}" stand apart`)
          // In a plot under 14em wide, less than a phone's card gives, the label's first letters may stand over the end of
          // the figure, and less than half of it: how many turns on the face, a fifth in the Mac's and a third in the
          // widest. In Firefox a word's box is 4px wider than its letters, and the label moves back from the plot's end by it.
          const near = plot.right - plot.left < 14 * 11.5 ? (one.right - one.left) / 2 : 1
          if (rowed) for (const label of labels) assert.ok(one.right <= label.left + near || one.left >= label.right - near || one.top - label.bottom >= 5, `${where}: "${label.text}" reads as one with "${one.text}" under it, ${(one.top - label.bottom).toFixed(1)}px apart`)
          if (rowed) for (const line of lines) assert.ok(one.right <= line.left + 1 || one.left >= line.right - 1, `${where}: no line runs through "${one.text}"`)
        }
        if (index === 3) {
          assert.deepEqual(missing.map(each => each.text), ['No data'])
          const name = names.find(each => each.text === 'BSD')!
          assert.ok(Math.abs((name.top + name.bottom) / 2 - (missing[0].top + missing[0].bottom) / 2) < 2 && missing[0].left > name.right, `${where}: it says so in its own row`)
        }
      }

      // The readout of a reading stands clear of its group's median, wherever along the group the reading is, and in the
      // chart. It is placed by what a point hands on to it, which the behavior does and this does in its place.
      const readouts = await page.evaluate(() => [...document.querySelectorAll('[data-strip]')].flatMap((chart) => {
        const tip = chart.querySelector<HTMLElement>('.chart-tip')!, points = [...chart.querySelectorAll<SVGElement>('.chart-point')]
        const own = [...new Set(points.map(point => point.dataset.series))]
        tip.hidden = false
        tip.innerHTML = '<p class="chart-tip-title">Payments</p><p class="chart-tip-row"><span class="chart-tip-key"></span><span class="chart-tip-name">Reading</span><span class="chart-tip-value">286 ms</span></p><p class="chart-tip-row"><span class="chart-tip-key"></span><span class="chart-tip-name">Median</span><span class="chart-tip-value">219 ms</span></p>'
        const met = points.flatMap((point) => {
          for (const name of ['--chart-x', '--chart-y', '--chart-reach']) tip.style.setProperty(name, point.style.getPropertyValue(name))
          const figure = chart.querySelectorAll('.chart-value-median')[own.indexOf(point.dataset.series)], box = tip.getBoundingClientRect(), word = figure.getBoundingClientRect(), room = chart.closest('.card')!.getBoundingClientRect()
          if (box.left < room.left || box.right > room.right) return [`the readout of "${point.getAttribute('aria-label')}" leaves the card`]
          // Its letters: the box of a line of words is taller than they are.
          if (parseFloat(getComputedStyle(figure).clipPath.split(' ')[1] ?? '0') > 0 || box.right <= word.left || box.left >= word.right || box.bottom <= word.top + 2 || box.top >= word.bottom - 2) return []
          return [`strip ${(chart as HTMLElement).dataset.strip}: the readout of "${point.getAttribute('aria-label')}" stands on "${figure.textContent}"`]
        })
        tip.hidden = true
        tip.replaceChildren()
        return met
      }))
      assert.deepEqual(readouts, [], `at ${width}px ${direction}`)

      // One form of each statement is written over its row, inside the plot and off the bars, and a share only where
      // its part holds it.
      const said = await page.evaluate(() => {
        const chart = document.querySelector('[data-statements]')!, plot = chart.querySelector('.chart-plot')!.getBoundingClientRect()
        const read = { shown(text: Element) { return parseFloat(getComputedStyle(text).clipPath.split(' ')[1] ?? '0') <= 0 }, box(element: Element) { const { left, right, top, bottom } = element.getBoundingClientRect(); return { left, right, top, bottom, text: element.textContent } } }
        return { plot: { left: plot.left, right: plot.right, top: plot.top }, names: [...chart.querySelectorAll('.chart-tick-over')].filter(read.shown).map(read.box), bars: [...chart.querySelectorAll('.chart-bar')].map(read.box), values: [...chart.querySelectorAll('.chart-value')].filter(read.shown).map(read.box) }
      })
      assert.equal(said.names.length, 3, `each statement is written once at ${width}px: ${said.names.map(name => name.text).join(', ')}`)
      for (const name of said.names) {
        assert.ok(name.left >= said.plot.left - 1 && name.right <= said.plot.right + 1 && name.top >= said.plot.top - 1, `"${name.text}" stands inside the plot at ${width}px`)
        assert.ok(said.bars.every(bar => bar.top >= name.bottom - 3 || bar.bottom <= name.top + 1), `"${name.text}" stands on no bar at ${width}px`)
      }
      if (width === 1280) assert.deepEqual(said.names.map(name => name.text), statements.labels, 'a wide plot writes them whole')
      for (const value of said.values) assert.ok(said.bars.some(bar => bar.left <= value.left && bar.right >= value.right && bar.top <= value.top + 2 && bar.bottom >= value.bottom - 2), `"${value.text}" stands on its part at ${width}px`)

      // The parts of a row are parted by the same gap, whichever they are, and each row's by the same as the next's.
      const parts = await page.evaluate(() => [...document.querySelectorAll('[data-statements] .chart-point')].map(point => [...point.querySelectorAll('.chart-bar')].map((bar) => {
        const box = bar.getBoundingClientRect(), clip = getComputedStyle(bar).clipPath.split('round')[0].match(/-?[\d.]+px/g)?.map(parseFloat) ?? [0]
        const [, right, , left] = [clip[0], clip[1] ?? clip[0], clip[2] ?? clip[0], clip[3] ?? clip[1] ?? clip[0]]
        return { left: box.left + left, right: box.right - right }
      })))
      const seams = parts.flatMap(row => row.slice(1).map((part, at) => part.left - row[at].right))
      assert.ok(seams.every(seam => Math.abs(seam - seams[0]) < 0.1 && seam > 1 && seam < 3), `the parts of a row stand evenly apart at ${width}px: ${seams.map(seam => seam.toFixed(2)).join(', ')}`)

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

    // A share is read on its part at 4.5:1 whatever its step, at rest and while another row is being read, and both
    // sides of a pyramid stand out from the card at 3:1.
    if (!forcedColors) {
      const contrast = () => page.evaluate(() => {
        const context = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!
        const read = {
          light(color: string) {
            context.fillStyle = color
            context.fillRect(0, 0, 1, 1)
            const [red, green, blue] = [...context.getImageData(0, 0, 1, 1).data].map(value => value / 255).map(value => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4))
            return 0.2126 * red + 0.7152 * green + 0.0722 * blue
          },
          ratio(one: string, other: string) { const [a, b] = [read.light(one), read.light(other)].sort((a, b) => b - a); return (a + 0.05) / (b + 0.05) },
        }
        const surface = document.createElement('i')
        surface.style.background = 'var(--chart-surface)'
        document.querySelector('[data-pyramid] .chart-body')!.append(surface)
        const ground = getComputedStyle(surface).backgroundColor
        surface.remove()
        return {
          shares: [...document.querySelectorAll('[data-answers]')].flatMap((chart) => { const bars = [...chart.querySelectorAll('.chart-bar')]; return [...chart.querySelectorAll('.chart-value')].map((value, at) => read.ratio(getComputedStyle(value).fill, getComputedStyle(bars[at]).fill)) }),
          sides: [...document.querySelectorAll('[data-pyramid] .chart-bar')].map(bar => read.ratio(getComputedStyle(bar).fill, ground)),
        }
      })
      const rest = await contrast()
      assert.equal(rest.shares.length, 2 * answers.reduce((sum, count) => sum + count, 0))
      assert.ok(Math.min(...rest.shares) >= 4.5, `shares are read in ${scheme}: ${Math.min(...rest.shares).toFixed(2)}`)
      assert.ok(Math.min(...rest.sides) >= 3, `both sides of a pyramid are seen in ${scheme}: ${Math.min(...rest.sides).toFixed(2)}`)
      for (const [index] of answers.entries()) {
        const row = page.locator('[data-answers]').nth(index).locator('.chart-hit').first()
        await row.hover({ position: { x: 4, y: 4 } })
        assert.ok(Math.min(...(await contrast()).shares) >= 4.5, `and while another row is read: ${Math.min(...(await contrast()).shares).toFixed(2)} of ${answers[index]} answers in ${scheme}`)
      }
      await page.mouse.move(0, 0)
    }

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
