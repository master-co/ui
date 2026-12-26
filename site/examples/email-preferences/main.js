const day = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })
const date = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' })
const brief = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })
const list = new Intl.ListFormat('en-GB', { type: 'conjunction' })
/** A day is a day and not a moment, so it is read and written in one zone. The number stays with its month. */
const write = (format, iso) => format.format(new Date(`${iso}T00:00Z`)).replace(',', '').replace(/(\d+) /, '$1\u00a0')
const emails = (count) => `${count} ${count === 1 ? 'email' : 'emails'}`

/**
 * Email preferences: the page behind the Unsubscribe link of a letter.
 *
 * Every answer is said as the mail of the next thirty days, drawn a cell to a day, so fewer can be compared with none
 * before it is chosen. The days are the server's: each list has them in `data-days`. Every change is kept at once, and
 * the one button stops all of it; it then stands in the same place as the way back.
 *
 * `save` receives `{ lists, pace }`, the lists that are on and `each`, `monthly` or `pause`, and rejects when it was
 * not kept: everything goes back and the line says so. `digest` is the day of the monthly letter and `until` the day a
 * pause ends. Returns the function that stops the example and puts everything back as it arrived.
 */
export function mount(root, { digest = '2027-01-04', until = '2027-04-01', from = '2026-12-26', to = '2027-01-24', save = async (choice) => { void choice } } = {}) {
  const controller = new AbortController()
  const { signal } = controller
  const find = (name) => root.querySelector(`[data-mail-${name}]`)
  const form = find('form')
  const arrived = root.innerHTML
  const cells = [...find('days').children]
  const rows = [...root.querySelectorAll('[data-mail-list]')]
  const paces = [...form.elements.pace]
  const stop = find('stop')
  const days = cells.map((_, index) => new Date(Date.parse(`${from}T00:00Z`) + index * 86400000).toISOString().slice(0, 10))

  const read = () => ({ lists: rows.filter((row) => row.querySelector('input').checked).map((row) => row.querySelector('input').value), pace: form.elements.pace.value })
  /** What the server has, and what it had when there was still something to stop. */
  let saved = read()
  let before = saved
  let request = 0

  /** The mail a choice leads to, as `{ day, names }` in the order it comes. */
  function mail({ lists, pace }) {
    const on = rows.filter((row) => lists.includes(row.querySelector('input').value))
    if (!on.length || pace === 'pause') return []
    if (pace === 'monthly') return [{ day: digest, names: on.map((row) => row.dataset.name) }]
    const all = on.flatMap((row) => row.dataset.days.split(' ').map((iso) => ({ day: iso, names: [row.dataset.name] })))
    return all.sort((a, b) => a.day.localeCompare(b.day))
  }

  function sentence(choice, [next]) {
    if (!choice.lists.length) return 'Nothing more, from now on.'
    if (choice.pace === 'pause') return `Nothing before ${write(day, until)}. Then it comes again as it did.`
    if (choice.pace === 'monthly') return `All of it in one letter, on the first Monday of the month. The next is on ${write(day, next.day)}.`
    return `The next is ${next.names[0]}, on ${write(day, next.day)}.`
  }

  function draw(choice, words = '') {
    const coming = mail(choice)
    for (const row of rows) row.querySelector('input').checked = choice.lists.includes(row.querySelector('input').value)
    for (const pace of paces) {
      pace.checked = pace.value === choice.pace
      const count = mail({ ...choice, pace: pace.value }).length
      pace.closest('.choice').querySelector('[data-mail-would]').textContent = !choice.lists.length ? '' : count ? emails(count) : 'None'
    }
    for (const [index, cell] of cells.entries()) {
      const names = coming.filter((one) => one.day === days[index]).flatMap((one) => one.names)
      cell.style.setProperty('--value', String(Math.min(names.length, 1)))
      cell.title = cell.textContent = `${write(brief, days[index])}: ${names.length ? list.format(names) : 'nothing'}`
    }
    find('days').setAttribute('aria-label', `${emails(coming.length)} between ${write(date, from)} and ${write(date, to)}`)
    find('count').textContent = coming.length
    find('unit').textContent = coming.length === 1 ? 'email' : 'emails'
    find('pace').disabled = !choice.lists.length
    stop.textContent = choice.lists.length ? 'Stop everything' : 'Undo'
    stop.classList.toggle('btn-primary', choice.lists.length > 0)
    find('says').textContent = `${words}${sentence(choice, coming)}`
  }

  /** Shown at once and kept at once. Of several changes in a row the last one decides. */
  async function keep(choice, words) {
    const mine = ++request
    if (saved.lists.length) before = saved
    draw(choice, words)
    try {
      await save(choice)
      if (!signal.aborted) saved = choice
    } catch {
      if (signal.aborted || mine !== request) return
      draw(saved, 'Not saved, so nothing has changed. Try again in a moment. ')
    }
  }

  form.addEventListener('change', () => keep(read(), 'Saved. '), { signal })
  form.addEventListener('submit', (event) => {
    event.preventDefault()
    if (saved.lists.length) keep({ ...saved, lists: [] }, 'Stopped. ')
    else keep(before, 'Back as it was. ')
  }, { signal })

  return () => {
    controller.abort()
    root.innerHTML = arrived
  }
}
