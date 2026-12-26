import { addressForm, COUNTRIES, writeAddress } from './form.js'

/** The countries the shop delivers to. The others can have a bill. */
const DELIVERS = ['TW']

/**
 * The addresses of a shopper, and the two questions that are asked of them: where parcels go, and where bills go.
 *
 * Each question has an answer that needs no address, so any address can be removed, the default too. A removed one
 * keeps its place and its button, which becomes Undo; the question it answered falls back to asking, and never to
 * another address that nobody chose. An order that is on its way has the address it left with (`data-parcel`), and
 * every change says so.
 *
 * `choose` receives `parcels` or `bills` and the id of an address or `ask`, `save` an address, `remove` and `restore`
 * an id. Each rejects when the server kept things as they were. Returns the function that stops the example and puts
 * everything back as it arrived.
 */
export function mount(root, {
  choose = async (role, id) => { void role, id },
  save = async (address) => { void address },
  remove = async (id) => { void id },
  restore = async (id) => { void id }
} = {}) {
  const controller = new AbortController()
  const { signal } = controller
  const arrived = root.innerHTML
  const find = (name) => root.querySelector(`[data-book-${name}]`)
  const list = find('list')
  const status = find('status')
  const dialog = find('dialog')
  const add = find('add')
  const form = dialog.querySelector('[data-address-form]')
  const fields = addressForm(form)
  const selects = { parcels: root.querySelector('[data-choose="parcels"]'), bills: root.querySelector('[data-choose="bills"]') }

  const cards = () => [...list.querySelectorAll('[data-address]')]
  const facts = (card) => JSON.parse(card.dataset.address)
  const cardOf = (id) => cards().find((card) => facts(card).id === id)
  const roles = { parcels: selects.parcels.value, bills: selects.bills.value }
  const removed = new Map()
  /** The address in the dialog, or null for a new one. */
  let editing = null
  let count = 0

  const coming = () => list.querySelector('[data-parcel]')
  /** What is said of a parcel under way whenever the place for parcels changes. */
  const still = () => (coming() && roles.parcels !== facts(coming()).id ? ` The one that arrives tomorrow still goes to ${facts(coming()).label}.` : '')
  const goes = {
    parcels: () => (roles.parcels === 'ask' ? `The checkout asks where each parcel goes.${still()}` : `Parcels go to ${facts(cardOf(roles.parcels)).label} from now on.${still()}`),
    bills: () => (roles.bills === 'ask' ? 'Each bill goes to the same place as its parcel.' : `Bills go to ${facts(cardOf(roles.bills)).label} from now on.`)
  }

  function drawCard(card) {
    const address = facts(card)
    const out = (name) => card.querySelector(`[data-out="${name}"]`)
    const gone = removed.has(address.id)
    const delivers = DELIVERS.includes(address.country)
    card.classList.toggle('sheet-flat', gone)
    out('title').textContent = gone ? `${address.label} is removed` : address.label
    out('address').classList.toggle('fg-text-muted', gone)
    writeAddress(out('address'), address)
    out('note').textContent = 'parcel' in card.dataset
      ? gone ? 'Tomorrow’s parcel still comes here.' : 'Parcel due tomorrow.'
      : gone ? 'Past orders keep it.' : delivers ? '' : 'For bills only.'
    out('word').textContent = gone ? 'Undo' : 'Remove'
    // Remove is quiet; what brings an address back is raised.
    const button = card.querySelector('[data-do="remove"]')
    button.classList.toggle('btn-quiet', !gone)
    button.classList.toggle('btn-hang-end', !gone)
    out('word').nextElementSibling.textContent = gone ? ` removing ${address.label}` : ` ${address.label}`
    card.querySelector('[data-do="edit"]').hidden = gone
    card.querySelector('[data-do="edit"] .sr-only').textContent = ` ${address.label}`
    for (const badge of card.querySelectorAll('[data-role]')) badge.hidden = roles[badge.dataset.role] !== address.id
  }

  function draw() {
    for (const card of cards()) drawCard(card)
    for (const [role, select] of Object.entries(selects)) {
      const open = cards().map(facts).filter(({ id, country }) => !removed.has(id) && (role === 'bills' || DELIVERS.includes(country)))
      const ask = select.querySelector('[value="ask"]')
      select.replaceChildren(...open.map(({ id, label }) => {
        const option = ask.cloneNode()
        return Object.assign(option, { value: id, textContent: label })
      }), ask)
      select.value = roles[role]
    }
  }

  /** Show it, keep it, and take it back when it was not kept. Answers whether it was. */
  async function attempt(call, back) {
    draw()
    try {
      await call()
      return true
    } catch {
      if (signal.aborted) return false
      back()
      draw()
      status.textContent = 'Not saved, so nothing has changed. Try again in a moment.'
      return false
    }
  }

  function pick(role, id) {
    const before = roles[role]
    roles[role] = id
    const kept = attempt(() => choose(role, id), () => { roles[role] = before })
    status.textContent = goes[role]()
    return kept
  }

  for (const [role, select] of Object.entries(selects)) select.addEventListener('change', () => pick(role, select.value), { signal })

  function takeOut(card) {
    const { id, label } = facts(card)
    const had = Object.keys(roles).filter((role) => roles[role] === id)
    removed.set(id, had)
    for (const role of had) roles[role] = 'ask'
    attempt(() => remove(id), () => bring(id))
    status.textContent = [`${label} is removed.`, ...had.map((role) => (role === 'parcels' ? 'The checkout asks where each parcel goes.' : goes[role]()))].join(' ')
  }

  /** Put an address back, with the questions it answered, unless they have had another answer since. */
  function bring(id) {
    for (const role of removed.get(id)) if (roles[role] === 'ask') roles[role] = id
    removed.delete(id)
  }

  function putBack(card) {
    const { id, label } = facts(card)
    const before = { ...roles }
    const had = removed.get(id)
    bring(id)
    attempt(() => restore(id), () => {
      Object.assign(roles, before)
      removed.set(id, had)
    })
    status.textContent = `${label} is back${had.some((role) => roles[role] === id) ? ', and used as before' : ''}.`
  }

  function open(card) {
    editing = card
    const address = card && facts(card)
    fields.fill(address ?? undefined)
    form.elements.label.value = address?.label ?? ''
    find('heading').textContent = address ? `Edit ${address.label}` : 'New address'
    find('about').textContent = card && 'parcel' in card.dataset
      ? 'The parcel that arrives tomorrow keeps the address it left with.'
      : 'Write it as it stands on a letter. The label shows how it will look.'
    first()
    dialog.showModal()
  }

  /** The offer to send parcels here is made for a new address in a country the shop delivers to. */
  function first() {
    find('first').hidden = Boolean(editing) || !DELIVERS.includes(form.elements.country.value)
  }
  form.elements.country.addEventListener('change', first, { signal })

  list.addEventListener('click', ({ target }) => {
    const button = target.closest('[data-do]')
    const card = target.closest('[data-address]')
    if (!button) return
    // Safari does not focus a button that is clicked, and the dialog gives the focus back to what had it.
    button.focus()
    if (button.dataset.do === 'add') open(null)
    else if (button.dataset.do === 'edit') open(card)
    else if (removed.has(facts(card).id)) putBack(card)
    else takeOut(card)
  }, { signal })

  form.addEventListener('submit', async (event) => {
    event.preventDefault()
    const button = find('save')
    if (button.getAttribute('aria-busy') === 'true') return
    const written = fields.read()
    const label = form.elements.label.value.trim() || written.company || written.city
    const address = { id: editing ? facts(editing).id : `new-${count += 1}`, label, ...written }
    button.setAttribute('aria-busy', 'true')
    try { await save(address) } catch {
      if (!signal.aborted) find('about').textContent = 'Not saved. Everything you wrote is still here; try again in a moment.'
      return
    } finally { button.removeAttribute('aria-busy') }
    if (signal.aborted) return
    let card = editing
    if (!card) {
      card = cards()[0].cloneNode(true)
      delete card.dataset.parcel
      add.before(card)
    }
    card.dataset.address = JSON.stringify(address)
    // An address that has moved abroad can no longer have parcels.
    if (roles.parcels === address.id && !DELIVERS.includes(address.country)) roles.parcels = 'ask'
    const chosen = !editing && !find('first').hidden && form.elements.first.checked
    draw()
    dialog.close()
    if (editing) status.textContent = `${label} is saved.${'parcel' in card.dataset ? ' The parcel that arrives tomorrow keeps the address it left with.' : ''}`
    else {
      card.focus()
      card.scrollIntoView({ block: 'nearest' })
      if (chosen) pick('parcels', address.id)
      else status.textContent = `${label} is added${DELIVERS.includes(address.country) ? '' : `, for bills only: Cairn does not deliver in ${inside(address.country)}`}.`
    }
  }, { signal })

  /** A country's name inside a sentence. */
  const inside = (code) => (/^United/.test(COUNTRIES[code].name) ? `the ${COUNTRIES[code].name}` : COUNTRIES[code].name)

  draw()

  return () => {
    controller.abort()
    fields.stop()
    dialog.close()
    root.innerHTML = arrived
  }
}
