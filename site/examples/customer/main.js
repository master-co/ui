import { toast } from '@master/ui/behaviors/toast.js'

/**
 * A customer's record: open work, the facts, and what happened, newest first, with a field to write down what
 * the team should know. A note stands at the top of the history as soon as it is saved, a finished task leaves a
 * line there, and the filter hides what is not asked for with the headings that are left without entries. Saving
 * belongs to the application. Returns the function that releases all of it.
 */
export function mount(root) {
  const controller = new AbortController()
  const { signal } = controller
  const one = (selector, from = root) => from.querySelector(selector)
  const all = (selector, from = root) => [...from.querySelectorAll(selector)]
  const part = (selector) => all('template').map((template) => one(selector, template.content)).find(Boolean).cloneNode(true)

  const history = one('[data-history]')
  const tasks = one('[data-tasks]')
  const adding = one('[data-task]')
  const form = one('[data-note]')
  const save = one('[data-save]')
  const status = one('[data-status]')
  const toasts = one('[data-toasts]')
  const detach = toast(toasts)
  /** The line a finished task left in the history, to take it back when the task is opened again. */
  const lines = new WeakMap()

  // The demo's morning goes on a minute at a time from 09:20, so the entries read in order whatever the reader's time is.
  let minutes = 9 * 60 + 20

  /** Hide the entries of the other kinds, and a heading with no entry left under it. */
  function filter() {
    const kind = one('[name="customer-kind"]:checked').value
    for (const item of all('.timeline-item', history)) {
      const own = item.dataset.kind === 'plan' ? 'paid' : item.dataset.kind
      item.hidden = Boolean(kind) && own !== kind
    }
    for (const group of all('[data-group]', history)) group.hidden = !one('.timeline-item:not([hidden])', group)
  }

  /** Write an entry at the top of the history. If the filter would hide it, the filter lets go. */
  function add(kind, icon, title, words = '') {
    minutes += 1
    const at = `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
    const item = part('[data-part="event"]')
    item.removeAttribute('data-part')
    item.dataset.kind = kind
    one('.timeline-marker', item).append(...part(`[data-icon="${icon}"]`).childNodes)
    one('.timeline-title', item).textContent = title
    if (words) one('.timeline-description', item).textContent = words
    else one('.timeline-description', item).remove()
    Object.assign(one('time', item), { dateTime: `2026-12-25T${at}`, textContent: `Today, ${at}` })
    one('.timeline', history).prepend(item)
    const shown = one('[name="customer-kind"]:checked')
    if (shown.value && shown.value !== kind) one('[name="customer-kind"][value=""]').checked = true
    filter()
    return item
  }

  /** How many tasks are left, beside Tasks in the sidebar and in the drawer. */
  function left() {
    const open = all('.checkbox:not(:checked)', tasks).length
    for (const count of all('[data-left]')) count.textContent = open ? String(open) : ''
  }

  /** Say what was done, with the way to take it back, for as long as a toast stays. */
  let told = 0
  function tell(title, description, undo) {
    const item = part('[data-part="toast"]')
    const head = one('.toast-title', item)
    head.id = `customer-toast-${told += 1}`
    item.setAttribute('aria-labelledby', head.id)
    head.textContent = title
    one('.toast-description', item).textContent = description
    const act = one('.toast-action .btn', item)
    act.textContent = 'Undo'
    act.addEventListener('click', undo, { signal })
    toasts.append(item)
  }

  root.addEventListener('change', ({ target }) => {
    if (target.name === 'customer-kind') {
      filter()
      const count = all('.timeline-item:not([hidden])', history).length
      status.textContent = `${count} ${count === 1 ? 'entry' : 'entries'} shown.`
    }
    else if (target.matches('.checkbox')) {
      const name = one('.checklist-title', target.closest('.checklist-item')).textContent
      if (target.checked) lines.set(target, add('note', 'check', `You finished “${name}”`))
      else { lines.get(target)?.remove(); filter() }
      left()
      status.textContent = target.checked ? `Finished: ${name}.` : `Open again: ${name}.`
    }
    else if (target.matches('[data-owner]')) status.textContent = `${target.value} looks after Northwind Trading now.`
  }, { signal })

  adding.addEventListener('submit', (event) => {
    event.preventDefault()
    const field = adding.elements.task
    const name = field.value.trim()
    if (!name) return
    const item = part('[data-part="task"]')
    item.removeAttribute('data-part')
    one('.checklist-title', item).textContent = name
    tasks.append(item)
    // Reset, and not only emptied: the field was sent, so an empty one would be drawn as wrong.
    adding.reset()
    left()
    status.textContent = `Added the task: ${name}.`
  }, { signal })

  const field = form.elements.note
  const ready = () => { save.disabled = !field.value.trim() }
  field.addEventListener('input', ready, { signal })
  field.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) { event.preventDefault(); form.requestSubmit(save) }
  }, { signal })
  form.addEventListener('submit', (event) => {
    event.preventDefault()
    const words = field.value.trim()
    if (!words) return
    const kind = form.elements.kind.value
    const call = kind === 'phone'
    const item = add('note', kind, call ? 'You wrote down a call' : 'You left a note', words)
    field.value = ''
    form.elements.kind.selectedIndex = 0
    ready()
    field.focus()
    tell(call ? 'Call saved' : 'Note saved', 'The team sees it in the history.', () => {
      item.remove()
      filter()
      field.value = words
      form.elements.kind.value = kind
      ready()
      field.focus()
    })
  }, { signal })

  ready()
  return () => {
    controller.abort()
    detach()
  }
}
