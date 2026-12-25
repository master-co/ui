/**
 * An inbox on the messages in the markup. Archive and snooze take a message out, one at a time or all that are
 * selected; Undo takes the last change back. The arrow keys move through the messages and four letters act on the
 * one with focus, only while focus is in the list. What a server would keep, the archive and the time a message
 * comes back, is the application's. Returns the function that stops everything.
 */
import { menu } from '@master/ui/behaviors/menu.js'

export function mount(root) {
  const controller = new AbortController()
  const { signal } = controller
  const one = (name) => root.querySelector(`[data-${name}]`)
  const list = one('list')
  const title = one('title')
  const all = one('all')
  const undo = one('undo')
  const snooze = root.querySelector('.menu')
  const mails = [...list.querySelectorAll('[data-mail]')]
  /** What Undo takes back: each message of the last change with whether it was unread, and the words that say so. */
  let last = []
  let undone = ''
  /** The messages the snooze menu was opened for. */
  let asked = []

  const shown = () => mails.filter(mail => !mail.hidden)
  const checked = () => shown().filter(mail => mail.querySelector('[data-check]').checked)
  const unread = (mail) => mail.hasAttribute('data-unread')
  const link = (mail) => mail.querySelector('.list-link')
  const subject = (mail) => mail.querySelector('.list-description span').textContent
  const named = (some) => some.length === 1 ? `“${subject(some[0])}”` : `${some.length} messages`
  const filter = () => root.querySelector('[name="mail-list-show"]:checked').value

  function draw() {
    const chosen = checked()
    const rows = shown()
    const left = mails.filter(mail => !mail.dataset.gone && unread(mail)).length
    title.textContent = chosen.length ? `${chosen.length} selected` : 'Inbox'
    one('count').textContent = left ? `${left} unread` : 'All read'
    one('count').hidden = chosen.length > 0
    all.checked = rows.length > 0 && chosen.length === rows.length
    all.indeterminate = chosen.length > 0 && chosen.length < rows.length
    all.disabled = !rows.length
    // On a phone, Select shows the boxes before anything is selected: the bar is there from then on.
    const selecting = chosen.length > 0 || root.hasAttribute('data-selecting')
    one('rest').hidden = selecting
    one('chosen').hidden = !selecting
    for (const button of one('chosen').querySelectorAll('button:not([data-done])')) button.disabled = !chosen.length
    one('read-label').textContent = chosen.length && !chosen.some(unread) ? 'Mark as unread' : 'Mark as read'
    for (const day of list.querySelectorAll('[data-day]')) day.hidden = !day.querySelector('[data-mail]:not([hidden])')
    one('empty').hidden = rows.length > 0
    one('empty-title').textContent = filter() === 'unread' && mails.some(mail => !mail.dataset.gone) ? 'Everything is read' : 'Nothing left to answer'
    // The list is one stop for Tab: the message the arrows are on, or the first.
    const here = rows.find(mail => mail.contains(root.ownerDocument.activeElement)) ?? rows.find(mail => link(mail).tabIndex === 0) ?? rows[0]
    for (const mail of mails) for (const control of mail.querySelectorAll('a, input, button')) control.tabIndex = mail === here ? 0 : -1
  }

  function mark(mail, on) {
    mail.toggleAttribute('data-unread', on)
    mail.querySelector('[data-state]').textContent = on ? 'Unread, ' : ''
  }

  /** Says what happened at the foot. With the messages as they were, the line offers Undo until the next thing happens. */
  function say(words, before = [], after = '') {
    one('status').textContent = words
    last = before
    undone = after
    undo.hidden = !before.length
  }

  const were = (some) => some.map(mail => [mail, unread(mail)])

  function read(some, on) {
    const before = were(some)
    for (const mail of some) mark(mail, on)
    say(`Marked ${named(some)} as ${on ? 'unread' : 'read'}`, before, `Put ${named(some)} back as before`)
    draw()
  }

  /** Takes messages out, and moves focus to the message after them, so the next key acts on it. */
  function leave(some, words) {
    if (!some.length) return
    const rows = shown()
    const held = some.some(mail => mail.contains(root.ownerDocument.activeElement)) || one('chosen').contains(root.ownerDocument.activeElement) || snooze.contains(root.ownerDocument.activeElement)
    const next = rows.slice(rows.indexOf(some.at(-1)) + 1).find(mail => !some.includes(mail)) ?? rows.findLast(mail => !some.includes(mail))
    const before = were(some)
    for (const mail of some) {
      mail.dataset.gone = 'true'
      mail.hidden = true
      mail.scrollLeft = 0
      mail.querySelector('[data-check]').checked = false
    }
    root.removeAttribute('data-selecting')
    one('told').textContent = ''
    say(words, before, `Brought back ${named(some)}`)
    draw()
    if (held) focus(next)
  }

  function focus(mail) {
    if (!mail) return title.focus()
    link(mail).tabIndex = 0
    link(mail).focus()
    draw()
  }

  const archive = (some) => leave(some, `Archived ${named(some)}`)

  /** The messages a press or a key is about: the one it is in, or all that are selected. */
  const about = (element) => {
    const mail = element.closest('[data-mail]')
    return mail && !mail.querySelector('[data-check]').checked ? [mail] : checked()
  }

  /** Opens the snooze menu for them. Its row keeps its buttons while the menu, which stands against one, is open. */
  function ask(element) {
    asked = about(element)
    element.closest('[data-mail]')?.querySelector('[data-row]').setAttribute('data-asking', '')
  }
  snooze.addEventListener('toggle', (event) => {
    if (event.newState === 'closed') for (const row of list.querySelectorAll('[data-asking]')) row.removeAttribute('data-asking')
  }, { signal })

  root.addEventListener('click', (event) => {
    const button = event.target.closest('button, a')
    if (!button) return
    if (button.matches('[data-archive]')) archive(about(button))
    else if (button.matches('[data-snooze]')) ask(button)
    else if (button.matches('.menu-item')) {
      const some = asked
      snooze.hidePopover()
      leave(some, `Snoozed until ${button.value}: ${named(some)}`)
    }
    else if (button.matches('[data-read]')) {
      const some = checked()
      read(some, !some.some(unread))
    }
    else if (button.matches('[data-select]')) {
      root.setAttribute('data-selecting', '')
      draw()
      all.focus()
    }
    else if (button.matches('[data-done]')) {
      root.removeAttribute('data-selecting')
      for (const mail of checked()) mail.querySelector('[data-check]').checked = false
      one('told').textContent = ''
      draw()
      focus(shown()[0])
    }
    else if (button === undo) {
      for (const [mail, was] of last) {
        delete mail.dataset.gone
        mark(mail, was)
        mail.hidden = filter() === 'unread' && !was
      }
      const [[back]] = last
      say(undone)
      draw()
      focus(back.hidden ? undefined : back)
    }
    // Opening a message reads it. It stays where it is until the list is shown again.
    else if (button.matches('.list-link')) {
      mark(button.closest('[data-mail]'), false)
      draw()
    }
  }, { signal })

  root.addEventListener('change', (event) => {
    if (event.target === all) for (const mail of shown()) mail.querySelector('[data-check]').checked = all.checked
    if (event.target.matches('[name="mail-list-show"]')) {
      for (const mail of mails) {
        mail.hidden = Boolean(mail.dataset.gone) || (filter() === 'unread' && !unread(mail))
        if (mail.hidden) mail.querySelector('[data-check]').checked = false
      }
      const { length } = shown()
      say(`${length || 'No'} ${filter() === 'unread' ? 'unread ' : ''}${length === 1 ? 'message' : 'messages'}`)
    }
    // The heading shows how many are selected; a press of X, away from the box, is heard only here.
    else one('told').textContent = `${checked().length || 'None'} selected`
    draw()
  }, { signal })

  list.addEventListener('keydown', (event) => {
    const mail = event.target.closest('[data-mail]')
    if (!mail || event.metaKey || event.ctrlKey || event.altKey) return
    const rows = shown()
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key]
    const key = event.key.toLowerCase()
    if (step) focus(rows[rows.indexOf(mail) + step] ?? mail)
    else if (key === 'x') { mail.querySelector('[data-check]').click() }
    else if (key === 'e') archive(about(mail))
    else if (key === 's') {
      ask(mail)
      // The menu opens at the button that opens it, where the row shows one.
      const button = mail.querySelector('.list-end [data-snooze]')
      snooze.showPopover({ source: button.checkVisibility() ? button : link(mail) })
    }
    else if (key === 'u') {
      read([mail], !unread(mail))
    }
    else return
    event.preventDefault()
  }, { signal })
  list.addEventListener('focusin', draw, { signal })

  const detach = menu(snooze)
  draw()
  return () => {
    controller.abort()
    detach()
  }
}
