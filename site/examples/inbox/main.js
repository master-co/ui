import { toast } from '@master/ui/behaviors/toast.js'

/** What an empty folder says: a title, and how it fills. */
const nothing = {
  open: ['The inbox is empty', 'Every conversation is answered. A new one arrives here.'],
  yours: ['Nothing is waiting on you', 'A conversation assigned to you stands here until it is solved.'],
  none: ['Everything has an owner', 'A new conversation stands here until someone takes it.'],
  snoozed: ['Nothing is snoozed', 'A snoozed conversation comes back to the inbox by itself.'],
  solved: ['Nothing is solved yet', 'A solved conversation opens again when the customer answers.'],
}

/** The class that gives up a pane where there is room for one: it is on the list or on the reader, never on both. */
const away = 'hidden@container(--max-3xl)'

/**
 * An inbox: folders, the conversations of the folder that is open, and the one being read with its reply. The
 * conversations are in the markup; this module says which are listed, which one is shown and what happened to it,
 * and moves one class between the two panes where only one fits. Sending, assigning and snoozing belong to the
 * application: here they change the page alone. Returns the function that releases all of it.
 */
export function mount(root) {
  const controller = new AbortController()
  const { signal } = controller
  const document = root.ownerDocument
  const one = (selector, within = root) => within.querySelector(selector)
  const all = (selector, within = root) => [...within.querySelectorAll(selector)]
  /** A line of a conversation, or a toast, from the templates at the end of the markup. */
  const part = (name) => {
    for (const template of all('template')) {
      const found = template.content.querySelector(`[data-part="${name}"]`)
      if (found) return found.cloneNode(true)
    }
  }

  const title = one('[data-folder-title]')
  const list = one('[data-list]')
  const empty = one('[data-empty]')
  const search = one('[data-search]')
  const panes = { list: one('[data-pane="list"]'), reader: one('[data-pane="reader"]') }
  const back = one('[data-back]')
  const form = one('[data-composer]')
  const field = one('.composer-field')
  const status = one('[data-status]')
  const toasts = one('[data-toasts]')
  const drawer = one('#inbox-nav')
  const rows = all('[data-talk]')
  const detach = toast(toasts)
  const timers = new Set()

  let folder = 'open'
  /** The conversation being read, by its number, or none. */
  let open = rows.find((row) => one('[aria-current]', row))?.dataset.talk

  // The demo's morning goes on a minute at a time from 09:20, so the times read in order whatever the reader's are.
  let minutes = 9 * 60 + 20
  const now = () => {
    minutes += 1
    return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
  }
  const stamp = (time, at) => {
    time.dateTime = `2026-12-25T${at}`
    time.textContent = at
  }
  const later = (run, wait) => {
    const timer = setTimeout(() => { timers.delete(timer); run() }, wait)
    timers.add(timer)
  }

  const row = (id) => rows.find((each) => each.dataset.talk === id)
  const link = (id) => one('.list-row', row(id))
  const article = (id) => one(`[data-article="${id}"]`)
  const name = (id) => one('.list-title', row(id)).textContent
  const person = (id) => one('.list-description', row(id)).textContent.split(' · ')[0]
  /** Whether one pane has the whole room: the way back is displayed only then, while its pane is. */
  const narrow = () => panes.list.parentElement.clientWidth < 48 * parseFloat(document.defaultView.getComputedStyle(document.documentElement).fontSize)

  /** Whether a conversation belongs to a folder. A topic holds what is open about it. */
  const holds = (which, { state, assignee, topic }) => which === 'snoozed' || which === 'solved'
    ? state === which
    : state === 'open' && (which === 'open' || which === topic || (which === 'yours' ? assignee === 'you' : assignee === which))

  /** Shows the rows of the folder that match, and counts every folder. */
  function render() {
    const words = search.value.trim().toLowerCase()
    const fresh = one('[name="inbox-show"]:checked').value === 'new'
    for (const each of rows) {
      each.hidden = !holds(folder, each.dataset)
        || (fresh && !('unread' in each.dataset) && each.dataset.talk !== open)
        || !(each.textContent + article(each.dataset.talk).textContent).toLowerCase().includes(words)
      one('[data-new]', each).hidden = !('unread' in each.dataset)
      one('.list-title', each).classList.toggle('font-regular', !('unread' in each.dataset))
      const current = each.dataset.talk === open
      if (current) one('.list-row', each).setAttribute('aria-current', 'true')
      else one('.list-row', each).removeAttribute('aria-current')
    }
    const listed = rows.some((each) => !each.hidden)
    list.hidden = !listed
    empty.hidden = listed
    if (!listed) {
      const [head, more] = words ? ['No conversation matches', `Nothing here mentions “${search.value.trim()}”.`]
        : fresh ? ['Nothing new', 'You have opened every conversation here.']
          : nothing[folder] ?? ['Nothing open on this topic', 'A new conversation about it arrives here.']
      one('[data-empty-title]').textContent = head
      one('[data-empty-words]').textContent = more
    }
    for (const count of all('[data-count]')) {
      const total = rows.filter((each) => holds(count.dataset.count, each.dataset)).length
      count.textContent = total && count.dataset.count !== 'solved' ? String(total) : ''
    }
  }

  /** Says how many conversations are listed: after a folder, a search or a filter changed them. */
  function tell() {
    const total = rows.filter((each) => !each.hidden).length
    status.textContent = total ? `${total} ${total === 1 ? 'conversation' : 'conversations'}` : one('[data-empty-title]').textContent
  }

  /** Which pane has the room where only one fits. */
  function show(pane) {
    panes.list.classList.toggle(away, pane === 'reader')
    panes.reader.classList.toggle(away, pane === 'list')
  }

  /** The composer writes to whoever is being read, or to the team. */
  function address() {
    const noting = one('[name="inbox-kind"]:checked').value === 'note'
    const who = open ? person(open) : ''
    field.placeholder = noting ? 'Write a note only the team sees' : `Reply to ${who.split(' ')[0]}`
    field.setAttribute('aria-label', noting ? 'Internal note' : `Reply to ${who}`)
    one('[data-send]').textContent = noting ? 'Add note' : 'Send'
    one('[data-send-solve]').hidden = noting
  }

  /** Opens a conversation beside the list, or in its place where one pane fits, and goes to its newest message. */
  function read(id, { focus = false } = {}) {
    open = id
    for (const each of all('[data-article]')) each.hidden = each.dataset.article !== id
    form.hidden = !id
    if (id) {
      delete row(id).dataset.unread
      show('reader')
      const messages = one('[data-messages]', article(id))
      messages.scrollTop = messages.scrollHeight
      address()
      // Its heading is read when focus goes there; opened beside the list, it is said.
      status.textContent = focus ? '' : `${name(id)}, ${person(id)}`
      if (focus) one('h2', article(id)).focus({ preventScroll: true })
    }
    else show('list')
    render()
  }

  /** Goes back to the list, on the row it was left from. */
  function leave() {
    show('list')
    const from = open && !row(open).hidden ? link(open) : title
    from.focus()
  }

  function go(which, words) {
    folder = which
    title.textContent = words
    one('[data-back-words]').textContent = words
    search.value = ''
    for (const each of all('[data-folder]')) {
      if (each.dataset.folder === which) each.setAttribute('aria-current', 'page')
      else each.removeAttribute('aria-current')
    }
    if (drawer.open) drawer.close()
    render()
    const listed = rows.filter((each) => !each.hidden)
    // Beside a list there is always something to read: what was open, if the folder holds it, or its first.
    if (narrow()) show('list')
    else if (!listed.some((each) => each.dataset.talk === open)) read(listed[0]?.dataset.talk)
    title.focus({ preventScroll: true })
    tell()
  }

  /** What happened, as a line in the conversation. */
  function record(id, words) {
    const line = part('event')
    one('[data-words]', line).textContent = words
    stamp(one('[data-time]', line), now())
    one('.thread', article(id)).append(line)
    return line
  }

  let count = 0
  function announce(words, more, undo) {
    const item = part('toast')
    const head = one('.toast-title', item)
    head.id = `inbox-toast-${count += 1}`
    item.setAttribute('aria-labelledby', head.id)
    head.textContent = words
    one('.toast-description', item).textContent = more
    const act = one('.toast-action button', item)
    act.textContent = 'Undo'
    act.addEventListener('click', undo, { signal })
    toasts.append(item)
  }

  /**
   * Moves a conversation out of the folder being read, or back into the inbox, and opens the next one, so the
   * reader goes on. Undo puts it back as it was, and opens it.
   */
  function move(id, state, words, message) {
    const before = row(id).dataset.state
    const listed = rows.filter((each) => !each.hidden)
    const at = listed.indexOf(row(id))
    const line = record(id, words)
    const solve = one('[data-solve]', article(id))
    row(id).dataset.state = state
    solve.textContent = state === 'solved' ? 'Reopen' : 'Solve'
    render()
    if (row(id).hidden) {
      const next = listed[at + 1] ?? listed[at - 1]
      if (narrow() || !next) { open = undefined; read(undefined); (next ? link(next.dataset.talk) : title).focus() }
      else read(next.dataset.talk, { focus: true })
    }
    announce(message, name(id), () => {
      line.remove()
      row(id).dataset.state = before
      solve.textContent = before === 'solved' ? 'Reopen' : 'Solve'
      read(id, { focus: true })
    })
  }

  root.addEventListener('click', (event) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    const to = event.target.closest('[data-folder]')
    const chosen = event.target.closest('[data-talk] .list-row')
    if (to) {
      event.preventDefault()
      go(to.dataset.folder, [...to.childNodes].find((node) => node.nodeType === 3 && node.data.trim()).data.trim())
    }
    else if (chosen) {
      event.preventDefault()
      read(chosen.closest('[data-talk]').dataset.talk, { focus: narrow() })
    }
    else if (event.target.closest('[data-back]')) leave()
    else if (event.target.closest('[data-solve]')) {
      const solved = row(open).dataset.state === 'solved'
      move(open, solved ? 'open' : 'solved', solved ? 'opened the conversation again' : 'marked the conversation as solved', solved ? 'Back in the inbox' : 'Solved')
    }
    else if (event.target.closest('[data-snooze]')) {
      event.target.closest('.menu').hidePopover()
      move(open, 'snoozed', 'snoozed the conversation until Monday 28 December', 'Snoozed until Monday')
    }
    else if (event.target.closest('[data-unread-again]')) {
      event.target.closest('.menu').hidePopover()
      row(open).dataset.unread = ''
      render()
      if (narrow()) leave()
      status.textContent = 'Marked as unread'
    }
  }, { signal })

  root.addEventListener('change', (event) => {
    if (event.target.name === 'inbox-show') { render(); tell() }
    if (event.target.name === 'inbox-kind') address()
    if (event.target.matches('[data-assign]')) {
      const { value, selectedOptions } = event.target
      row(open).dataset.assignee = value === 'you' || value === 'none' ? value : 'other'
      record(open, value === 'none' ? 'took the assignment off' : `assigned the conversation to ${value === 'you' ? 'yourself' : selectedOptions[0].textContent}`)
      render()
      status.textContent = value === 'none' ? 'Nobody is assigned' : `Assigned to ${value === 'you' ? 'you' : selectedOptions[0].textContent}`
    }
  }, { signal })
  search.addEventListener('input', () => { render(); tell() }, { signal })

  // Enter makes a line in a letter; with Control or Command it sends.
  field.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) { event.preventDefault(); form.requestSubmit(one('[data-send]')) }
  }, { signal })

  form.addEventListener('submit', (event) => {
    event.preventDefault()
    const words = field.value.trim()
    if (!words) return field.focus()
    const noting = one('[name="inbox-kind"]:checked').value === 'note'
    const item = part(noting ? 'note' : 'reply')
    const id = open
    const at = now()
    // What is written is text: it is set as text, never as markup.
    one('[data-words]', item).textContent = words
    if (noting) stamp(one('[data-time]', item), at)
    else {
      const meta = one('[data-meta]', item)
      meta.textContent = `to ${person(id)} · Sending`
      // An application waits for its server here.
      later(() => {
        item.removeAttribute('aria-busy')
        meta.textContent = `to ${person(id)} · ${at}`
        status.textContent = `Sent to ${person(id)}`
      }, 700)
    }
    one('.thread', article(id)).append(item)
    const messages = one('[data-messages]', article(id))
    messages.scrollTop = messages.scrollHeight
    field.value = ''
    if (event.submitter?.value === 'solve') move(id, 'solved', 'marked the conversation as solved', 'Sent and solved')
    else field.focus()
  }, { signal })

  // Escape leaves the conversation where it stands in the list's place, unless something open takes the key first.
  panes.reader.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && narrow() && !field.value && !one('.menu:popover-open', panes.reader)) leave()
  }, { signal })

  render()
  if (open) {
    const messages = one('[data-messages]', article(open))
    messages.scrollTop = messages.scrollHeight
  }
  // Where one pane fits, the inbox opens on its list.
  show('list')

  return () => {
    controller.abort()
    detach()
    for (const timer of timers) clearTimeout(timer)
    if (drawer.open) drawer.close()
  }
}
