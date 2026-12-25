import { copy } from '@master/ui/behaviors/copy.js'
import { LAST, answer, arrived, endpoints, failing, health, outcome, sent, spent, when, word } from './data.js'

/**
 * Webhooks: the endpoints a workspace calls, and for the one that is open its latest deliveries.
 *
 * A delivery is a native details row; the ones of an endpoint share a name, so one is open at a time. Sending again
 * is the same request to the same address: the row it belongs to says how it went, the strip and the endpoint's own
 * state follow, and nothing moves under the pointer.
 *
 * Nothing leaves the page: an answer here is a short wait that ends well. An application awaits its server in
 * `send()` and writes what came back, which may be another failure, with the time and the signature of the new try.
 * Those are the server's to write, so the listing here keeps the ones of the try before.
 *
 * Returns the function that stops it and puts the deliveries back as they arrived.
 */
export function mount(root) {
  const $ = (selector) => root.querySelector(selector)
  const controller = new AbortController()
  const { signal } = controller
  const list = $('[data-deliveries]')
  const model = list.firstElementChild.cloneNode(true)
  const spinner = Object.assign(document.createElement('span'), { className: 'spinner spinner-inline', ariaHidden: 'true' })
  const timers = new Set()
  let all = structuredClone(endpoints)
  let open = all[0]
  let detach = []

  const say = (message) => { $('[data-status]').textContent = message }
  const place = (delivery) => list.querySelector(`[data-delivery="${delivery.id}"]`)

  function fill(row, delivery) {
    const badge = row.querySelector('[data-status-code]')
    badge.textContent = word(delivery)
    badge.classList.toggle('badge-danger', !arrived(delivery))
    row.querySelector('[data-event]').textContent = delivery.event
    row.querySelector('[data-when]').textContent = when(delivery)
    row.querySelector('[data-outcome]').textContent = outcome(delivery)
    row.querySelector('[data-sent]').textContent = sent(open, delivery)
    row.querySelector('[data-answer]').textContent = answer(delivery)
    row.querySelector('[data-spent]').textContent = spent(delivery.ms)
    busy(row.querySelector('[data-again]'), delivery.sending)
  }

  /** What the endpoint says of itself: its row's state, the strip and the button for all that failed. */
  function drawHealth() {
    for (const endpoint of all) {
      const failed = failing(endpoint).length > 0
      const state = $(`[data-endpoint="${endpoint.id}"] [data-state]`)
      state.className = failed ? 'badge badge-sm badge-dot badge-danger' : 'text-xs fg-text-muted'
      state.textContent = failed ? 'Failing' : 'Healthy'
    }
    $('[data-health]').textContent = health(open)
    $('[data-ticks]').replaceChildren(...Array.from({ length: LAST }, (_, i) => {
      const failed = open.failed.includes(i)
      return Object.assign(document.createElement('li'), { className: `uptime-day${failed ? ' uptime-down' : ''}`, textContent: failed ? 'failed' : 'arrived' })
    }))
    const { length } = failing(open)
    const every = $('[data-all]')
    $('[data-all-room]').hidden = length < 2 && !open.sending
    $('[data-all-words]').textContent = open.sending ? `Sending ${open.sending}` : `Send ${length} failed again`
    every.querySelector('svg').style.display = open.sending ? 'none' : ''
    busy(every, open.sending)
  }

  function show(id) {
    open = all.find((endpoint) => endpoint.id === id)
    detach.forEach((stop) => stop())
    for (const endpoint of all) {
      if (endpoint === open) $(`[data-endpoint="${endpoint.id}"]`).setAttribute('aria-current', 'true')
      else $(`[data-endpoint="${endpoint.id}"]`).removeAttribute('aria-current')
    }
    $('[data-address]').textContent = open.address
    $('[data-hears]').textContent = open.hears.join(' and ')
    list.replaceChildren(...open.deliveries.map((delivery, i) => {
      const row = model.cloneNode(true)
      row.dataset.delivery = delivery.id
      row.open = i === 0 && !arrived(delivery)
      row.querySelector('[data-sent]').id = `hooks-body-${i}`
      row.querySelector('.copy').setAttribute('commandfor', `hooks-body-${i}`)
      fill(row, delivery)
      return row
    }))
    detach = [...list.querySelectorAll('.copy')].map((button) => copy(button))
    drawHealth()
  }

  /** One request. Where the reader has gone to another endpoint meanwhile, the row is drawn when they come back. */
  function send(endpoint, delivery, delay = 900) {
    delivery.sending = true
    if (endpoint === open) fill(place(delivery), delivery)
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        timers.delete(timer)
        const at = endpoint.deliveries.indexOf(delivery)
        if (!arrived(delivery)) endpoint.failed = endpoint.failed.filter((tick) => tick !== LAST - 1 - at)
        Object.assign(delivery, { status: 200, ms: 96 + at * 8, again: true, sending: false })
        if (endpoint === open) fill(place(delivery), delivery)
        drawHealth()
        resolve()
      }, delay)
      timers.add(timer)
    })
  }

  /** A button that is at work keeps its place and its focus, and a spinner stands before its words. */
  function busy(button, on) {
    if (Boolean(on) === button.hasAttribute('aria-busy')) return
    if (on) {
      button.setAttribute('aria-busy', 'true')
      button.prepend(spinner.cloneNode(true))
    } else {
      button.removeAttribute('aria-busy')
      button.querySelector('.spinner').remove()
    }
  }

  list.addEventListener('click', async (event) => {
    const button = event.target.closest('[data-again]')
    if (!button) return
    const endpoint = open
    const delivery = endpoint.deliveries.find((each) => each.id === button.closest('[data-delivery]').dataset.delivery)
    if (delivery.sending) return
    await send(endpoint, delivery)
    say(`${delivery.event} arrived at ${endpoint.address}.`)
  }, { signal })

  $('[data-all]').addEventListener('click', async (event) => {
    const button = event.currentTarget
    const endpoint = open
    const failed = failing(endpoint).filter((delivery) => !delivery.sending).reverse()
    if (endpoint.sending || !failed.length) return
    endpoint.sending = failed.length
    drawHealth()
    for (const delivery of failed) await send(endpoint, delivery, 700)
    const held = document.activeElement === button
    endpoint.sending = 0
    drawHealth()
    // The button has gone with the last failure: focus goes to the first delivery, which says that it arrived.
    if (held && endpoint === open) list.querySelector('summary').focus()
    say(`${failed.length} ${failed.length === 1 ? 'delivery' : 'deliveries'} arrived at ${endpoint.address}.`)
  }, { signal })

  $('ul').addEventListener('click', (event) => {
    const button = event.target.closest('[data-endpoint]')
    if (button && button.dataset.endpoint !== open.id) show(button.dataset.endpoint)
  }, { signal })

  detach = [...list.querySelectorAll('.copy')].map((button) => copy(button))
  return () => {
    controller.abort()
    timers.forEach(clearTimeout)
    all = structuredClone(endpoints)
    show(all[0].id)
    detach.forEach((stop) => stop())
    say('')
  }
}
