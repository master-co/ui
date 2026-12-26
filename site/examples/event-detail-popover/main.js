/**
 * An event of a series, in the popover of its place in the calendar.
 *
 * An answer is for the one day that is open. When it differs from the rest of the series, the line under it says so
 * and a button gives the same answer to all of them, so nobody has to choose between "this one" and "all" before
 * they can say no.
 *
 * `send` receives `{ answer, all }` and rejects when it did not arrive. The example opens by itself, to be seen; in
 * a product the popover waits for its event: call it with `open: false`. Returns the function that stops the example.
 */
export function mount(root, { open = true, send = async () => {} } = {}) {
  const controller = new AbortController()
  const { signal } = controller
  const arrived = root.innerHTML
  const find = (name) => root.querySelector(`[data-weekly-${name}]`)
  const others = { yes: 2, maybe: 0, no: 1 }
  /** What was said to the series, and to this one day. */
  let series = 'yes', one = 'yes'

  function draw(said) {
    const count = { ...others, [one]: others[one] + 1 }
    find('count').textContent = Object.entries(count).filter(([, count]) => count).map(([answer, count]) => `${count} ${answer}`).join(', ')
    for (const radio of find('answer').querySelectorAll('input')) radio.checked = radio.value === one
    find('said').textContent = said ?? (one === series ? `${words[one]} to every Friday.` : `${words[one]} to 1 January. The other Fridays stay at ${series}.`)
    find('all').hidden = one === series
    find('all').textContent = `${words[one]} to every Friday`
  }

  async function answer(next, all) {
    const before = [series, one]
    one = next
    if (all) series = next
    draw()
    const sent = await send({ answer: next, all }).then(() => true, () => false)
    if (sent || signal.aborted) return
    ;[series, one] = before
    draw('Not sent. Check your connection and try again.')
  }

  find('answer').addEventListener('change', ({ target }) => answer(target.value, false), { signal })
  find('all').addEventListener('click', () => {
    answer(one, true)
    find('answer').querySelector(':checked').focus()
  }, { signal })
  root.addEventListener('click', (event) => { if (event.target.closest('a')) event.preventDefault() }, { signal })

  const panel = root.querySelector('#weekly'), event = root.querySelector('#weekly-event')
  // The place in the calendar is marked for as long as its event is open.
  panel.addEventListener('beforetoggle', ({ newState }) => {
    if (newState === 'open') event.setAttribute('aria-current', 'true')
    else event.removeAttribute('aria-current')
  }, { signal })
  // The browser gives the focus back to what had it. Opened by the script, nothing had, so it goes to the event.
  panel.addEventListener('toggle', ({ newState }) => {
    const { activeElement } = document
    if (newState === 'closed' && (activeElement === document.body || panel.contains(activeElement))) event.focus()
  }, { signal })
  if (open) panel.showPopover({ source: event })

  return () => {
    controller.abort()
    root.innerHTML = arrived
  }
}

const words = { yes: 'Yes', maybe: 'Maybe', no: 'No' }
