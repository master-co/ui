import { chart } from '@master/ui/behaviors/chart.js'
import { periods } from './data.js'

const sum = (values) => values.reduce((total, value) => total + value, 0)
const count = (value) => value.toLocaleString('en-US')
const sign = (value) => (value > 0 ? '+' : value < 0 ? '−' : '')
/** A change in percent, and one between two shares, in points: "+6.3%", "+0.1 pts". */
const percent = (now, then) => {
  const value = Math.round((now / then - 1) * 1000) / 10
  return `${sign(value)}${Math.abs(value).toFixed(1)}%`
}
const points = (now, then) => {
  const value = Math.round((now - then) * 10) / 10
  return value ? `${sign(value)}${Math.abs(value)} ${Math.abs(value) === 1 ? 'pt' : 'pts'}` : 'The same'
}

/**
 * A report that answers one question for a period. Choosing another period writes the whole page again, the
 * answer, the figure, the chart, the tables and their headings, from that period's numbers, so no part of it can
 * speak of another. Returns the function that stops it.
 */
export function mount(root) {
  const controller = new AbortController()
  const { signal } = controller
  const view = root.ownerDocument.defaultView
  const out = (name, value) => { root.querySelector(`[data-out="${name}"]`).textContent = value }
  const status = root.querySelector('[data-status]')
  let stop

  /** Write the figures of a table into the cells it has, row by row, after the name each row begins with. */
  function fill(name, rows) {
    for (const [index, row] of [...root.querySelector(`[data-rows="${name}"]`).rows].entries()) {
      const cells = [...row.querySelectorAll('.table-numeric')]
      for (const [at, value] of rows[index].entries()) cells[at].textContent = value
    }
  }

  function draw(period) {
    const total = sum(period.now)
    const earlier = sum(period.then)
    const way = total < earlier ? 'down' : 'up'
    out('span', period.span)
    out('answer', period.answer)
    out('total', count(total))
    out('then', count(earlier))
    out('than', period.than)
    out('sources-title', period.sourcesTitle)
    out('rates-title', period.ratesTitle)
    const change = root.querySelector('[data-out="change"]')
    const mark = root.querySelector('template').content.querySelector(`[data-way="${way}"]`).cloneNode(true)
    change.className = `stat-delta stat-delta-${way}`
    change.replaceChildren(...mark.childNodes, percent(total, earlier).replace(/^[+−]/, ''))

    const figure = root.querySelector('[data-chart]')
    stop?.()
    stop = chart(figure, {
      type: 'line',
      label: `Sign-ups, ${period.span}, with the period before`,
      labels: period.labels,
      min: 0,
      series: [
        { name: period.name, values: period.now },
        { name: period.before, values: period.then, quiet: true },
      ],
    })
    figure.removeAttribute('aria-busy')

    const { now, then } = period.sources
    for (const [index, meter] of root.querySelectorAll('[data-rows="sources"] .meter').entries()) meter.value = now[index] / total
    fill('sources', now.map((value, index) => [count(value), `${Math.round((value / total) * 100)}%`, percent(value, then[index])]))
    const rate = [total / period.visitors[0], earlier / period.visitors[1]].map((value) => Math.round(value * 1000) / 10)
    fill('rates', [
      [...period.visitors.map(count), percent(...period.visitors)],
      [...rate.map((value) => `${value.toFixed(1)}%`), points(...rate)],
      [...period.deployed.map((value) => `${value}%`), points(...period.deployed)],
    ])
  }

  const chosen = () => periods[root.querySelector('[name="analytics-period"]:checked').value]
  root.addEventListener('change', (event) => {
    if (event.target.name !== 'analytics-period') return
    const period = chosen()
    draw(period)
    status.textContent = `${period.name}: ${count(sum(period.now))} sign-ups, against ${count(sum(period.then))} ${period.than}.`
  }, { signal })
  root.querySelector('[data-print]').addEventListener('click', () => view.print(), { signal })
  draw(chosen())

  return () => {
    controller.abort()
    stop()
  }
}
