import { calendar } from '@master/ui/behaviors/calendar.js'
import { editable } from '@master/ui/behaviors/editable.js'
import { menu } from '@master/ui/behaviors/menu.js'

/**
 * One issue whose properties change where they are read. Each property is a button that opens a menu of native
 * radios or checkboxes; choosing writes the choice, with its icon or portrait, back into the button and says it
 * in one status line. Returns the function that stops it.
 */
export function mount(root) {
  const controller = new AbortController()
  const { signal } = controller
  const find = (selector) => root.querySelector(selector)
  const status = find('[data-status]')
  const value = (name) => find(`[data-value="${name}"]`)
  const termOf = (name) => find(`#issue-${name}-term`).textContent

  /** Here the application saves the change. It is written at once, and put back if the server refuses it. */
  const say = (text) => { status.textContent = text }

  /** The faces and words of a menu's row, without its input. */
  const face = (row) => [...row.childNodes].filter((node) => !(node instanceof HTMLInputElement)).map((node) => node.cloneNode(true))

  for (const each of root.querySelectorAll('[data-menu]')) {
    const name = each.dataset.menu
    each.addEventListener('change', ({ target }) => {
      const row = target.closest('.menu-item')
      if (target.type === 'checkbox') {
        const chosen = [...each.querySelectorAll('input:checked')].map((input) => face(input.closest('.menu-item'))).flat()
        const none = document.createElement('span')
        none.className = 'fg-text-muted'
        none.textContent = 'Add a label'
        find('[data-labels]').replaceChildren(...(chosen.length ? chosen : [none]))
        // The menu stays open: labels are often chosen two at a time.
        return say(`${row.textContent.trim()} ${target.checked ? 'added' : 'removed'}.`)
      }
      value(name).replaceChildren(...face(row))
      say(`${termOf(name)} is now ${row.textContent.trim()}.`)
    }, { signal })
    // Arrow keys move through the rows without choosing, so a click or Enter on a row, even the chosen one, ends it.
    each.addEventListener('click', ({ target }) => {
      if (target instanceof HTMLInputElement && target.type === 'radio') queueMicrotask(() => each.hidePopover())
    }, { signal })
  }

  const due = find('#issue-due')
  const words = value('due')
  const icon = words.querySelector('svg')
  const write = (day) => {
    const date = day && new Date(`${day}T12:00`)
    const text = date ? new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }).format(date).replace(',', '') : 'No date'
    words.replaceChildren(icon, text)
    say(date ? `Due is now ${text}.` : 'Due date removed.')
    due.hidePopover()
  }
  const days = calendar(find('[data-calendar]'), { value: '2027-01-08', min: '2026-12-25', weekStart: 1, locale: 'en-GB' })
  find('[data-calendar]').addEventListener('change', ({ detail }) => write(detail.value), { signal })
  find('[data-no-date]').addEventListener('click', () => {
    days.value = ''
    write('')
  }, { signal })

  const name = find('.editable')
  name.addEventListener('change', ({ target }) => {
    find('.editable-preview').setAttribute('aria-label', `${target.value}, edit the title`)
    say('Title saved.')
  }, { signal })

  find('[data-tasks]').addEventListener('change', () => {
    const boxes = [...find('[data-tasks]').querySelectorAll('input')]
    const done = boxes.filter((box) => box.checked).length
    find('[data-count]').textContent = `${done} of ${boxes.length}`
    find('[data-progress]').setAttribute('aria-valuenow', done)
    find('[data-progress]').style.setProperty('--progress-ring-value', done)
    say(done === boxes.length ? 'Every sub-task is done.' : `${done} of ${boxes.length} sub-tasks are done.`)
  }, { signal })

  const detach = [editable(name), days, ...[...root.querySelectorAll('[data-menu]')].map((each) => menu(each))]
  return () => {
    controller.abort()
    for (const stop of detach) stop()
  }
}
