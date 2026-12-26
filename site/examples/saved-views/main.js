import { sortable } from '@master/ui/behaviors/sortable.js'
import { CUSTOMERS, PEOPLE, STATES } from './customers.js'
import { changed, describe, rows } from './views.js'

const ME = 'yiching'
const TODAY = '2026-12-25'
/** Colleagues go by their first name; the list, which customers' names are in too, gives the whole one. */
const first = (who) => PEOPLE[who].split(' ')[0]
const portrait = (who) => `/demo/people/${PEOPLE[who].toLowerCase().replace('-', '').replace(' ', '-')}.webp`
const day = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })

/** The views as the server keeps them. `by` made it, and one that nobody made comes with the product and cannot be saved over. */
const VIEWS = [
  { id: 'all', name: 'All customers', by: '', sees: 'all', says: { status: '', owner: '', plan: '', sort: 'name', without: [] } },
  { id: 'risk', name: 'At risk', by: 'pohan', sees: 'all', says: { status: 'problem', owner: '', plan: '', sort: 'seats', without: [] } },
  { id: 'enterprise', name: 'Enterprise', by: 'misaki', sees: 'all', says: { status: '', owner: '', plan: 'Enterprise', sort: 'silence', without: ['plan'] } },
  { id: 'mine', name: 'Mine', by: ME, sees: 'me', says: { status: '', owner: ME, plan: '', sort: 'silence', without: ['owner'] } },
]
/** What this person has changed and not saved, by view. It is kept for them, so it is still there tomorrow. */
const CHANGES = { risk: { status: 'problem', owner: ME, plan: '', sort: 'silence', without: [] } }

/**
 * Saved views over a list. A change to a filter, the order or the columns stays with the person who made it, on the
 * tab where they made it, until they save it or put it back. Saving, sharing, renaming and deleting happen at once,
 * and each can be undone from the place where it was done.
 *
 * `keep` is called after each step with all there is to remember: the views in this person's order, what they have
 * changed, and the view that opens first. Returns the function that stops the example and puts the markup back.
 */
export function mount(root, { views = VIEWS, changes = CHANGES, current = 'risk', opens = 'mine', team = 5, keep = () => {} } = {}) {
  const arrived = root.innerHTML
  const controller = new AbortController()
  const { signal } = controller
  const $ = (selector) => root.querySelector(selector)
  const part = (name) => $('[data-parts]').content.querySelector(`[data-part="${name}"]`).cloneNode(true)
  const form = $('[data-form]')
  const panel = $('#saved-views-form')
  const all = $('#saved-views-all')
  const [putBack, keepIt, asNew] = ['[data-put-back]', '[data-keep]', '[data-new]'].map($)
  const row = $('[data-rows] tr').cloneNode(true)
  const headings = [...$('thead tr').cells]

  let state = structuredClone({ views, changes, current, opens })
  /** The step that can be undone: its words, the state before it, and the button it began with, which is there again after Undo. */
  let done
  let making = false

  const view = () => state.views.find(({ id }) => id === state.current)
  const says = ({ id, says: saved }) => state.changes[id] ?? saved
  const edited = (one) => changed(one.says, says(one))
  const own = ({ by, sees }) => by === ME && sees === 'me'

  /** Whose view it is and who sees it as it stands: the question behind every button beside it. */
  function whose(one) {
    const maker = one.by === ME ? 'Your view' : one.by ? `${first(one.by)}’s view` : 'Comes with Atlas'
    if (edited(one)) return `${maker}, changed ${own(one) ? 'and not saved' : 'for you only'}`
    if (own(one)) return `${maker}, for you only`
    return `${maker}, ${one.by ? 'shared with' : 'the same for'} all ${team}`
  }

  /** What the view shows, as one line. Words that a change took out are struck, and the ones it brought are marked. */
  function what(one) {
    const line = ['Customers']
    const mark = (name, words) => {
      const element = part(name).firstElementChild
      element.append(words)
      return element
    }
    describe(one.says, says(one)).forEach(({ was, is }, index) => {
      line.push(index || /^(by|most|longest)/.test(was || is) ? ', ' : ' ')
      if (was === is) return line.push(is)
      line.push(...[was && mark('del', was), was && is && ' ', is && mark('ins', is)].filter(Boolean))
    })
    return line
  }

  /** The tabs are written again only when there are other views or another order, so one that has the focus keeps it. */
  function tabs() {
    const nav = $('[data-tabs]')
    const here = [...nav.children]
    if (here.map((tab) => tab.dataset.view).join() !== state.views.map(({ id }) => id).join()) {
      nav.replaceChildren(...state.views.map(({ id }) => here.find((tab) => tab.dataset.view === id) ?? Object.assign(part('tab'), { href: `#${id}` })))
    }
    state.views.forEach((one, index) => {
      const tab = nav.children[index]
      tab.dataset.view = one.id
      if (one.id === state.current) tab.setAttribute('aria-current', 'page')
      else tab.removeAttribute('aria-current')
      tab.replaceChildren(...own(one) ? part('lock').childNodes : [], one.name, ...edited(one) ? part('changed').childNodes : [])
    })
    const now = nav.querySelector('[aria-current]')
    const [box, room] = [now.getBoundingClientRect(), nav.getBoundingClientRect()]
    if (box.right > room.right) nav.scrollLeft += box.right - room.right + 24
    else if (box.left < room.left) nav.scrollLeft -= room.left - box.left + 24
  }

  function list() {
    const { without } = says(view())
    const shown = (cell) => !cell.dataset.column || !without.includes(cell.dataset.column)
    const found = rows(CUSTOMERS, says(view()))
    $('thead tr').replaceChildren(...headings.filter(shown))
    $('[data-rows]').replaceChildren(...found.map((customer) => {
      const line = row.cloneNode(true)
      const cell = (name) => line.querySelector(`[data-cell="${name}"]`)
      const [words, tone] = STATES[customer.status]
      cell('name').textContent = customer.name
      cell('status').textContent = words
      cell('status').className = `badge badge-dot ${tone}`
      cell('owner').textContent = PEOPLE[customer.owner]
      cell('face').src = portrait(customer.owner)
      cell('plan').textContent = customer.plan
      cell('seats').textContent = customer.seats
      cell('last').textContent = customer.last === TODAY ? 'Today' : day.format(new Date(customer.last))
      cell('last').dateTime = customer.last
      for (const each of [...line.cells]) if (!shown(each)) each.remove()
      return line
    }))
    $('[data-count]').textContent = found.length === CUSTOMERS.length ? `${found.length} customers` : `${found.length} of ${CUSTOMERS.length} customers`
  }

  function draw() {
    const one = view()
    const now = says(one)
    const mine = own(one)
    tabs()
    $('[data-face]').replaceChildren(part(one.by ? 'person' : 'atlas').firstElementChild)
    if (one.by) $('[data-face] img').src = portrait(one.by)
    $('[data-whose]').textContent = whose(one)
    $('[data-what]').replaceChildren(...what(one))
    $('[data-settings]').setAttribute('aria-label', `Settings of ${one.name}`)

    // The button in ink is always the one that changes nothing for anybody else.
    $('[data-ways]').hidden = !edited(one)
    keepIt.hidden = !one.by
    keepIt.textContent = mine ? 'Save' : `Save for all ${team}`
    keepIt.classList.toggle('btn-primary', mine)
    asNew.textContent = mine ? 'Save as new view' : 'Save as my view'
    asNew.classList.toggle('btn-primary', !mine)
    if (mine !== (asNew.nextElementSibling === keepIt)) (mine ? asNew : putBack).after(keepIt)
    $('[data-done]').hidden = !done
    $('[data-done-words]').textContent = done?.words ?? ''

    for (const select of root.querySelectorAll('[data-says] select')) select.value = now[select.name]
    for (const box of root.querySelectorAll('[data-columns] input')) box.checked = !now.without.includes(box.value)
    list()
    keep(state)
  }

  const say = (...words) => { $('[data-status]').textContent = words.join(' ') }

  /** A step that others may notice, or that takes something away: done at once, with the way back under the focus. */
  function act(pressed, words, step, aloud = words) {
    const before = structuredClone(state)
    step()
    done = { words, before, pressed }
    draw()
    say(`${aloud}.`, whose(view()))
    $('[data-undo]').focus()
  }

  function change(key, value) {
    const now = { ...says(view()), [key]: value }
    done = undefined
    if (changed(view().says, now)) state.changes[state.current] = now
    else delete state.changes[state.current]
    draw()
    say(`${whose(view())}.`, $('[data-count]').textContent)
  }

  function open(id) {
    state.current = id
    done = undefined
    draw()
    $('[data-pane]').scrollTop = 0
    say(`${view().name}.`, `${whose(view())}.`, $('[data-count]').textContent)
  }

  $('[data-tabs]').addEventListener('click', (event) => {
    const tab = event.target.closest('[data-view]')
    if (!tab || event.metaKey || event.ctrlKey) return
    event.preventDefault()
    open(tab.dataset.view)
  }, { signal })

  $('[data-says]').addEventListener('change', ({ target }) => {
    if (target.matches('select')) return change(target.name, target.value)
    change('without', [...root.querySelectorAll('[data-columns] input:not(:checked)')].map(({ value }) => value))
  }, { signal })

  putBack.addEventListener('click', () => act(putBack, 'Back as it was', () => { delete state.changes[state.current] }), { signal })

  keepIt.addEventListener('click', () => {
    const one = view()
    act(keepIt, own(one) ? 'Saved' : `Saved for all ${team}`, () => {
      one.says = says(one)
      delete state.changes[one.id]
    })
  }, { signal })

  $('[data-undo]').addEventListener('click', () => {
    const { before, pressed } = done
    state = before
    done = undefined
    draw()
    say('Undone.', `${view().name}.`, whose(view()))
    ;pressed.focus()
  }, { signal })

  // One form, for a new view and for the settings of one there is.

  const field = form.elements.name
  function wrong(words) {
    if (words) field.setAttribute('aria-invalid', 'true')
    else field.removeAttribute('aria-invalid')
    $('[data-name-error]').textContent = words
  }

  /** What the form is about to do, before it does it: to whose tabs, and under whose eyes. */
  function hint() {
    const one = view()
    $('[data-form-save]').textContent = making ? 'Save view' : one.sees === 'all' && field.value.trim() !== one.name ? `Save for all ${team}` : 'Save'
    const shared = form.elements.sees.value === 'all'
    const others = team - 1
    $('[data-sees-hint]').textContent = !making && one.by !== ME
      ? one.by ? `${first(one.by)} made it and decides who sees it.` : 'It comes with Atlas, and everybody has it.'
      : shared ? (!making && one.sees === 'all' ? `All ${team} have it among their tabs.` : `It comes last in the tabs of the other ${others}.`)
        : !making && one.sees === 'all' ? `It leaves the tabs of the other ${others}.` : 'Nobody else gets this tab.'
  }

  function fill(isNew) {
    const one = view()
    const names = state.views.map(({ name }) => name)
    making = isNew
    let name = one.name
    for (let count = 1; isNew && names.includes(name); count++) name = `${one.name}, mine${count > 1 ? ` ${count}` : ''}`
    $('[data-form-title]').textContent = isNew ? 'Save as my view' : 'View settings'
    field.value = name
    field.readOnly = !isNew && !one.by
    form.elements.sees.value = isNew ? 'me' : one.sees
    $('[data-sees]').disabled = !isNew && one.by !== ME
    form.elements.first.checked = !isNew && state.opens === one.id
    $('[data-delete]').hidden = isNew || one.by !== ME
    wrong('')
    hint()
  }

  asNew.addEventListener('click', () => fill(true), { signal })
  $('[data-settings]').addEventListener('click', () => fill(false), { signal })
  panel.addEventListener('toggle', (event) => {
    if (event.newState !== 'open' || field.readOnly) return
    field.focus()
    field.select()
  }, { signal })
  form.addEventListener('change', hint, { signal })
  field.addEventListener('input', () => {
    wrong('')
    hint()
  }, { signal })

  form.addEventListener('submit', (event) => {
    event.preventDefault()
    const one = view()
    const name = field.value.trim()
    const taken = state.views.some((other) => other.name.toLowerCase() === name.toLowerCase() && (making || other !== one))
    if (!name || taken) {
      wrong(name ? 'You already have a view with this name.' : 'Give the view a name.')
      return field.focus()
    }
    const sees = form.elements.sees.value
    const atFirst = form.elements.first.checked
    panel.hidePopover()
    const remember = () => {
      if (atFirst) state.opens = state.current
      else if (state.opens === state.current) state.opens = state.views[0].id
    }
    if (making) {
      return act(asNew, 'Saved', () => {
        const id = `view-${Date.now().toString(36)}`
        state.views.splice(state.views.indexOf(one) + 1, 0, { id, name, by: ME, sees, says: says(one) })
        delete state.changes[one.id]
        state.current = id
        remember()
      }, `Saved as ${name}, and ${one.name} is as it was`)
    }
    if (name === one.name && sees === one.sees && atFirst === (state.opens === one.id)) return
    const words = sees !== one.sees ? (sees === 'all' ? `Shared with all ${team}` : 'Only you see it now') : name !== one.name ? 'Renamed' : atFirst ? 'Opens first now' : 'No longer opens first'
    act($('[data-settings]'), words, () => {
      Object.assign(one, { name, sees })
      remember()
    })
  }, { signal })

  $('[data-delete]').addEventListener('click', () => {
    const one = view()
    panel.hidePopover()
    act($('[data-settings]'), `${one.name} is deleted`, () => {
      const at = state.views.indexOf(one)
      state.views.splice(at, 1)
      delete state.changes[one.id]
      state.current = state.views[Math.max(0, at - 1)].id
      if (state.opens === one.id) state.opens = state.views[0].id
    })
  }, { signal })

  // All views: whose each one is, in an order that is this person's own.

  const order = $('[data-order]')
  const sorting = sortable(order)
  function drawOrder() {
    order.replaceChildren(...state.views.map((one) => {
      const item = part('order')
      item.dataset.value = one.id
      item.querySelector('.sortable-handle').setAttribute('aria-label', `Move ${one.name}`)
      const link = item.querySelector('[data-order-open]')
      link.textContent = one.name
      if (one.id === state.current) link.setAttribute('aria-current', 'true')
      item.querySelector('.list-description').textContent = whose(one)
      item.querySelector('[data-order-first]').hidden = one.id !== state.opens
      return item
    }))
  }
  all.addEventListener('beforetoggle', (event) => { if (event.newState === 'open') drawOrder() }, { signal })
  order.addEventListener('change', () => {
    state.views = sorting.value.map((id) => state.views.find((one) => one.id === id))
    tabs()
    keep(state)
  }, { signal })
  order.addEventListener('click', (event) => {
    const link = event.target.closest('[data-order-open]')
    if (!link) return
    all.hidePopover()
    open(link.closest('[data-value]').dataset.value)
  }, { signal })

  draw()
  return () => {
    controller.abort()
    sorting()
    root.innerHTML = arrived
  }
}
