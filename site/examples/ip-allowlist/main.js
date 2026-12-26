import { brief, cover, inside, onlyInside, read } from './ranges.js'

const MINUTES = 10
const wait = (time = 600) => new Promise((resolve) => { setTimeout(resolve, time) })

/**
 * The networks a workspace opens from, beside everybody who came this week. Each visit is read against the list as it
 * is now, so a range that is typed, removed or brought back says at once whom it lets in and whom it turns away.
 *
 * The reader's own address stands over both. A list without it can be turned on only by saying so, and then for ten
 * minutes: unless the reader comes in from another network by then, the server puts the list back on trial.
 *
 * `address` is the one the server sees the reader at, and `on` whether the list is in force. `save` receives
 * `{ on, networks, back }`: the networks as `{ name, range }`, and in `back` the minutes after which the list goes
 * back on trial, or 0. It rejects when nothing was changed. The networks and the visits are read from the markup.
 * Returns the function that stops the example and puts the page back as it arrived.
 */
export function mount(root, { address = '203.0.113.24', on = false, save = wait } = {}) {
  const arrived = root.innerHTML
  const controller = new AbortController()
  const { signal } = controller
  const find = (name) => root.querySelector(`[data-ip-${name}]`)
  const list = find('list')
  const visits = [...find('visits').children]
  const form = find('form')
  const foot = find('foot')
  const reading = find('reading')
  const status = find('status')
  const first = reading.textContent
  const names = new Intl.ListFormat('en-GB', { type: 'conjunction' })
  const time = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' })
  const me = read(address)
  /** What each network says about its range, for the day it comes back. */
  const about = new WeakMap()
  /** The network that was added to let in one visitor. */
  const lets = new WeakMap()

  const part = (row, name) => row.querySelector(`[data-ip-${name}]`)
  const nameOf = (row) => part(row, 'name').textContent
  const rangeOf = (row) => read(row.dataset.ipRange)
  const whoOf = (visit) => 'you' in visit.dataset ? 'you' : part(visit, 'who').textContent
  const networks = () => [...list.children].filter((row) => !('removed' in row.dataset))
  const covering = (range) => networks().find((row) => inside(range, rangeOf(row)))
  const at = (visit) => read(visit.dataset.ipVisit)
  const snapshot = () => networks().map((row) => `${row.dataset.ipRange} ${nameOf(row)}`).join()

  /** Which network lets an address in, or that nothing but the address itself is on the list. */
  const by = (row) => rangeOf(row).bits === rangeOf(row).size ? 'Let in at this address only' : `Let in by ${nameOf(row)}`

  let saved = snapshot()
  /** The time by which the reader has to come in from elsewhere, once they have shut themselves out. */
  let until = ''

  function word(button, text) {
    button.firstElementChild.textContent = text
  }

  function draw() {
    const mine = covering(me)
    find('mine').textContent = address
    find('state').textContent = mine ? by(mine) : 'Not on the list'
    find('state').classList.toggle('badge-success', Boolean(mine))
    find('state').classList.toggle('badge-danger', !mine)
    find('add-mine').hidden = Boolean(mine)

    let shut = 0
    for (const visit of visits) {
      const row = covering(at(visit))
      if (!row) shut += 1
      const verdict = part(visit, 'verdict')
      verdict.textContent = row ? by(row) : 'Would be turned away'
      verdict.classList.toggle('fg-danger', !row)
      const button = part(visit, 'let')
      // The button stays while what it put on the list is what lets this one in, and takes it back.
      button.hidden = Boolean(row) && row !== lets.get(visit)
      word(button, row ? 'Undo' : 'Let in')
    }

    for (const row of list.children) {
      const gone = 'removed' in row.dataset
      const range = rangeOf(row)
      part(row, 'here').hidden = gone || !inside(me, range)
      part(row, 'name').classList.toggle('fg-text-muted', gone)
      word(part(row, 'take'), gone ? 'Undo' : 'Remove')
      part(row, 'about').replaceChildren(...(gone ? [lost(range)] : [...about.get(row).cloneNode(true).childNodes]))
    }
    drawFoot(Boolean(mine), shut)
  }

  /** What became of the people who came through a range that is no longer on the list. */
  function lost(range) {
    const came = visits.filter((visit) => inside(at(visit), range))
    const out = came.filter((visit) => !covering(at(visit)))
    if (!came.length) return 'Removed. Nobody came from here.'
    if (!out.length) return 'Removed. Another network lets them in.'
    return `Removed. Shuts out ${names.format(out.map(whoOf))}.`
  }

  function drawFoot(stays, shut) {
    const changed = snapshot() !== saved
    const asks = !on || changed
    const others = shut - 1
    find('outcome').textContent = !asks
      ? until ? `It is on. Come in from another network by ${until}, or it goes back on trial.` : 'It is on. Anybody from elsewhere is told whom to ask.'
      : !stays ? `This shuts you out, here at ${address}${others > 0 ? `, and ${others} of the others who came` : ''}.`
        : shut ? `You stay in. ${shut} of the ${visits.length} who came would be turned away.` : 'Everybody who came stays in, and so do you.'
    find('out').hidden = stays || !asks
    if (find('out').hidden) {
      foot.elements.out.checked = false
      foot.elements.out.removeAttribute('aria-invalid')
    }
    word(find('save'), !asks ? 'Back to trial' : on ? 'Save the list' : 'Turn it on')
    find('save').classList.toggle('btn-primary', asks)
    find('badge').textContent = on ? 'On' : 'On trial'
    find('badge').classList.toggle('badge-success', on)
  }

  const tell = (words) => { status.textContent = words }
  /** What the page says after a change to the list: what was done, and what the foot makes of it. */
  const done = (words) => {
    draw()
    tell(`${words} ${find('outcome').textContent}`)
  }

  function describe(row, range) {
    part(row, 'text').textContent = range.text
    part(row, 'brief').textContent = brief(range)
  }

  /** Puts a network on the list, or back on it when the same one has just been removed. */
  function put(range, name) {
    const old = [...list.children].find((row) => 'removed' in row.dataset && row.dataset.ipRange === range.text)
    if (old) {
      delete old.dataset.removed
      return old
    }
    const row = find('row').content.querySelector('li').cloneNode(true)
    row.dataset.ipRange = range.text
    part(row, 'name').textContent = name
    part(row, 'take').lastElementChild.textContent = ` ${name}`
    describe(row, range)
    about.set(row, part(row, 'about').cloneNode(true))
    list.append(row)
    return row
  }

  /** On a phone the list stands over the button that was pressed: the page moves with it, and the finger stays where it was. */
  function still(button, change) {
    const before = button.getBoundingClientRect().top
    change()
    const moved = button.getBoundingClientRect().top - before
    if (moved) scrollBy({ top: moved, behavior: 'instant' })
  }

  /** What is wrong with a range that is typed, or what adding it would do. */
  function weigh(text) {
    const range = read(text)
    if (range.wrong) return range
    if (onlyInside(range)) return { wrong: `This address exists only inside a building. From outside, yours is ${address}.` }
    const by = covering(range)
    if (by) return { wrong: `${nameOf(by)} covers this already.` }
    const lets = visits.filter((visit) => !covering(at(visit)) && inside(at(visit), range)).map(whoOf)
    const takes = networks().filter((row) => inside(rangeOf(row), range)).map(nameOf)
    const words = [
      cover(range),
      lets.length && `Lets in ${names.format(lets)}.`,
      takes.length && `Takes in ${names.format(takes)} as well.`,
      range.meant && `For ${range.meant} alone, leave out the /${range.bits}.`
    ].filter(Boolean)
    return { range, words: words.join(' ') }
  }

  function show(words, wrong = false) {
    reading.textContent = words
    reading.classList.toggle('fg-danger', wrong)
    reading.classList.toggle('fg-text-muted', !wrong)
  }

  form.addEventListener('input', ({ target }) => {
    target.removeAttribute('aria-invalid')
    // Half an address is not a mistake yet: while it is typed, only what can be read is said.
    show(weigh(form.elements.range.value).words ?? first)
  }, { signal })

  form.addEventListener('change', ({ target }) => {
    if (target.name !== 'range' || !target.value.trim()) return
    const { wrong, words } = weigh(target.value)
    if (wrong) target.setAttribute('aria-invalid', 'true')
    show(wrong ?? words, Boolean(wrong))
    tell(wrong ?? words)
  }, { signal })

  form.addEventListener('submit', (event) => {
    event.preventDefault()
    const { range: field, name } = form.elements
    const { range, wrong } = weigh(field.value)
    const label = name.value.trim()
    if (wrong || !label) {
      const at = wrong ? field : name
      at.setAttribute('aria-invalid', 'true')
      at.focus()
      show(wrong ?? 'Give it a name, so that somebody knows next year what it was for.', true)
      return tell(reading.textContent)
    }
    put(range, label)
    form.reset()
    show(first)
    field.focus()
    done(`${label} is on the list.`)
  }, { signal })

  list.addEventListener('click', ({ target }) => {
    const button = target.closest('[data-ip-take]')
    if (!button) return
    const row = button.closest('li')
    if ('removed' in row.dataset) {
      delete row.dataset.removed
      done(`${nameOf(row)} is back on the list.`)
    } else {
      row.dataset.removed = ''
      done(`${nameOf(row)}: removed.`)
    }
  }, { signal })

  find('visits').addEventListener('click', ({ target }) => {
    const button = target.closest('[data-ip-let]')
    if (!button) return
    const visit = button.closest('li')
    const who = part(visit, 'who').textContent
    const own = lets.get(visit)
    still(button, () => {
      if (own && covering(at(visit)) === own) {
        own.remove()
        lets.delete(visit)
        done(`${who} is off the list again.`)
      } else {
        lets.set(visit, put(at(visit), `${who}, ${part(visit, 'from').dataset.ipFrom}`))
        done(`${who} is let in.`)
      }
    })
  }, { signal })

  find('add-mine').addEventListener('click', () => {
    const own = visits.find((visit) => 'you' in visit.dataset)
    put(me, `${part(own, 'who').textContent}, ${part(own, 'from').dataset.ipFrom}`)
    done('Your address is on the list.')
    // The button is gone, so the focus goes to the address it was about.
    find('mine').focus()
  }, { signal })

  foot.elements.out.addEventListener('change', ({ currentTarget }) => currentTarget.removeAttribute('aria-invalid'), { signal })

  foot.addEventListener('submit', async (event) => {
    event.preventDefault()
    const button = find('save')
    if (button.getAttribute('aria-busy') === 'true') return
    const { out } = foot.elements
    const leaves = !find('out').hidden
    if (leaves && !out.checked) {
      out.setAttribute('aria-invalid', 'true')
      return out.focus()
    }
    const next = !on || snapshot() !== saved
    const now = snapshot()
    const spinner = Object.assign(document.createElement('span'), { className: 'spinner spinner-inline', ariaHidden: 'true' })
    button.setAttribute('aria-busy', 'true')
    button.prepend(spinner)
    let failed = false
    try {
      await save({ on: next, networks: networks().map((row) => ({ name: nameOf(row), range: row.dataset.ipRange })), back: leaves ? MINUTES : 0 })
    } catch { failed = true }
    if (signal.aborted) return
    spinner.remove()
    button.removeAttribute('aria-busy')
    if (failed) {
      find('outcome').textContent = 'Nothing has changed. Check your connection and try again.'
      return tell(find('outcome').textContent)
    }
    on = next
    saved = now
    until = leaves ? time.format(Date.now() + MINUTES * 60000) : ''
    if (on) for (const row of [...list.children]) if ('removed' in row.dataset) row.remove()
    draw()
    tell(on ? find('outcome').textContent : 'The list is on trial again. Nobody is turned away.')
  }, { signal })

  for (const row of list.children) about.set(row, part(row, 'about').cloneNode(true))
  draw()

  return () => {
    controller.abort()
    root.innerHTML = arrived
  }
}
