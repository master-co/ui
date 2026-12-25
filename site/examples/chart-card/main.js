import { chart, chartCsv, chartRows } from '@master/ui/behaviors/chart.js'
import { periods, regions, sum } from './data.js'

const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 })
const percent = new Intl.NumberFormat('en-US', { style: 'percent', minimumFractionDigits: 1, maximumFractionDigits: 1 })
const names = new Intl.ListFormat('en', { type: 'conjunction' })

/**
 * One chart as a panel. A period changes the title, the range, the figure and the chart together; a region hidden
 * from the legend leaves the figure and the table too, and the title with it when the title speaks of that region.
 * The menu saves the chart's data as a file, or lays it over the drawing as a table: both read the options the
 * chart was drawn from. Returns the function that stops it.
 */
export function mount(root) {
  const part = (name) => root.querySelector(`[data-chart-card="${name}"]`)
  const figure = part('chart')
  const controller = new AbortController()
  const { signal } = controller
  let period = periods[root.querySelector('input[name="chart-card-period"]:checked')?.value] ?? periods.week
  let drawn
  let config
  let told

  const isShown = ({ name }) => !drawn?.value.includes(name)
  /** Whether the regions the period's title speaks of are all on the plot. */
  const isTold = () => period.needs.every((name) => isShown({ name }))
  /** The chart's options without the regions the reader has hidden, for the table and the file. */
  const visible = () => ({ ...config, series: config.series.filter(isShown) })

  function total() {
    const shown = regions.filter(isShown).map(({ name }) => name)
    const now = sum(shown.map((name) => sum(period.values[name])))
    const change = now / sum(shown.map((name) => period.before[name])) - 1
    const way = change < 0 ? 'down' : 'up'
    const all = shown.length === regions.length
    for (const name of ['swap', 'csv']) part(name).disabled = !shown.length
    // The arrow and its word are drawn in the markup, one for each way; the change shows the one it needs.
    for (const mark of root.querySelectorAll('[data-way]')) mark.hidden = !shown.length || mark.dataset.way !== way
    if (!shown.length) {
      part('label').textContent = 'No region shown'
      part('value').textContent = '–'
      part('against').textContent = 'Choose one under the chart'
      return 'No region is shown.'
    }
    part('label').textContent = all ? 'The three busiest' : names.format(shown)
    part('value').textContent = compact.format(now)
    part(way).textContent = percent.format(Math.abs(change))
    part('against').textContent = `against ${period.against}`
    return `Requests, ${all ? 'the three busiest regions' : names.format(shown)}: ${part('value').textContent}, ${way} ${part(way).textContent} against ${period.against}.`
  }

  function table() {
    const { caption, columns, rows } = chartRows(visible())
    part('caption').textContent = caption
    const copy = (name, text) => {
      const cell = part(name).content.firstElementChild.cloneNode(true)
      cell.textContent = text
      return cell
    }
    const row = (cells) => {
      const line = part('row').content.firstElementChild.cloneNode(false)
      line.append(...cells)
      return line
    }
    part('head').replaceChildren(row(columns.map((column, index) => copy(index ? 'figure-heading' : 'heading', column.name))))
    part('rows').replaceChildren(...rows.map((cells) => row(cells.map((cell, index) => (index ? copy('figure', cell.value === null ? '' : cell.value.toLocaleString('en-US')) : copy('name', cell.text))))))
  }

  function draw() {
    const hidden = drawn?.value ?? []
    told = isTold()
    drawn?.()
    part('title').textContent = told ? period.title : 'Requests by region'
    part('range').textContent = told ? `Requests by region, ${period.range}` : period.range
    config = {
      type: 'line',
      label: `Requests by region, ${period.range}`,
      labels: period.labels,
      partial: period.partial,
      min: period.min,
      references: told ? period.marks : [],
      hidden,
      format: (value) => compact.format(value),
      words: { label: period.step },
      series: regions.map((region) => ({ ...region, values: period.values[region.name] })),
    }
    // The words of a mark take a line over the plot. Without them the plot has it, so the legend under it stays put.
    figure.style.setProperty('--chart-height', told ? '15rem' : '16rem')
    drawn = chart(figure, config)
    return total()
  }

  root.addEventListener('change', (event) => {
    if (event.target.name === 'chart-card-period') {
      period = periods[event.target.value]
      const said = draw()
      table()
      part('status').textContent = `${part('title').textContent}. ${said}`
    } else if (figure.contains(event.target)) {
      // The chart has taken the region off by itself. It is drawn again only when the title and its mark come or go.
      part('status').textContent = told === isTold() ? total() : draw()
    }
  }, { signal })

  part('csv').addEventListener('click', () => {
    const file = URL.createObjectURL(new Blob([chartCsv(visible())], { type: 'text/csv' }))
    Object.assign(root.ownerDocument.createElement('a'), { href: file, download: `requests-by-region-${period.file}.csv` }).click()
    setTimeout(() => URL.revokeObjectURL(file))
    part('status').textContent = 'The CSV file is being saved.'
  }, { signal })

  part('swap').addEventListener('click', () => {
    const asTable = part('table').hidden
    if (asTable) table()
    // The chart keeps its place and is only not seen, so the table over it has its height at every width.
    figure.style.visibility = asTable ? 'hidden' : ''
    part('table').hidden = !asTable
    part('swap-label').textContent = asTable ? 'Show the chart' : 'Show as a table'
    part('status').textContent = asTable ? 'The table stands in place of the chart.' : 'The chart is back.'
  }, { signal })

  draw()
  return () => {
    controller.abort()
    drawn?.()
  }
}
