import { entries, question, table } from './entries.js'

/**
 * Audit log: entries to look through, never to change, so nothing here writes to one.
 *
 * The rows and their details are the page's own markup. A filter takes out the rows that are not asked for, a press
 * on a row opens its detail under it, several at once if the reader compares them, and the download holds exactly the
 * entries that are left. Under the list stands the question they answer, in words that can be pasted into a reply.
 *
 * Returns the function that stops it and shows every entry, closed.
 */
export function mount(root) {
  const $ = (selector) => root.querySelector(selector)
  const controller = new AbortController()
  const { signal } = controller
  const filters = $('[data-filters]')
  const body = $('[data-rows]')
  const rows = new Map([...body.children].map((row) => [row.dataset.entry, row]))

  const asked = () => ({ who: filters.elements.who.value, kind: filters.elements.kind.value, fresh: filters.elements.fresh.checked })
  const left = ({ who, kind, fresh }) => entries.filter((entry) => (!who || entry.who === who) && (!kind || entry.kind === kind) && (!fresh || entry.from.fresh))

  function draw() {
    const filter = asked()
    const list = left(filter)
    body.replaceChildren(...list.map(({ id }) => rows.get(id)))
    $('[data-some]').hidden = !list.length
    $('[data-none]').hidden = Boolean(list.length)
    $('[data-question]').textContent = `${question(list.length, filter)}.`
    $('[data-export]').disabled = !list.length
    $('[data-export-words]').textContent = `Download ${list.length} ${list.length === 1 ? 'entry' : 'entries'}`
    // The count on the chip is what pressing it would leave, beside the other two filters.
    $('.chip-count').textContent = left({ ...filter, fresh: true }).length
    $('[data-clear-room]').hidden = !filter.who && !filter.kind && !filter.fresh
  }

  function turn(row, open) {
    row.querySelector('.table-link').setAttribute('aria-expanded', String(open))
    row.querySelector('[data-detail]').hidden = !open
    row.querySelector('[data-turn] svg').style.rotate = open ? 'x 180deg' : ''
  }

  function clear() {
    filters.reset()
    draw()
    filters.elements.who.focus()
  }

  filters.addEventListener('change', draw, { signal })
  filters.addEventListener('submit', (event) => event.preventDefault(), { signal })
  $('[data-clear-room] button').addEventListener('click', clear, { signal })
  $('[data-clear]').addEventListener('click', clear, { signal })

  body.addEventListener('click', (event) => {
    const button = event.target.closest('.table-link')
    if (button) turn(button.closest('[data-entry]'), button.getAttribute('aria-expanded') !== 'true')
  }, { signal })

  $('[data-export]').addEventListener('click', () => {
    // The mark at the start tells a spreadsheet that the file is UTF-8, so a name keeps its letters.
    const address = URL.createObjectURL(new Blob(['\uFEFF', table(left(asked()))], { type: 'text/csv' }))
    Object.assign(document.createElement('a'), { href: address, download: 'atlas-labs-audit-log.csv' }).click()
    setTimeout(() => URL.revokeObjectURL(address), 1000)
  }, { signal })

  draw()
  return () => {
    controller.abort()
    filters.reset()
    rows.forEach((row) => turn(row, false))
    draw()
  }
}
