import { toast } from '@master/ui/behaviors/toast.js'
import { TASKS } from './tasks.js'

/** How long a checked task stays in its row before it moves, so the reader sees what was checked. */
const BEAT = 500

/**
 * A person's tasks by when they are due. The list is data: a task is checked, added or brought back in `tasks`,
 * its row moves to the group it now belongs to, and the counts and the sentence over the groups are written from
 * the data. A checked task moves to Done today, with an Undo in a toast, and unchecking it there does the same.
 * Returns the function that stops it.
 */
export function mount(root) {
  const controller = new AbortController()
  const { signal } = controller
  const find = (selector) => root.querySelector(selector)
  const copy = (name, part) => find(`template[data-${name}]`).content.querySelector(part).cloneNode(true)
  const region = find('.toast-region')
  const status = find('[data-status]')
  const tasks = TASKS.map((task) => ({ ...task }))
  /** The tasks that are checked and wait out the beat, each with its timer. */
  const waits = new Map()
  const detach = toast(region)

  const home = (task) => (task.done ? 'done' : task.group)
  const groupOf = (name) => find(`[data-group="${name}"]`)
  const rowOf = (task) => find(`[data-id="${task.id}"]`)

  function rowFor(task) {
    const row = copy('task', 'li')
    row.dataset.id = task.id
    const box = row.querySelector('input')
    box.checked = Boolean(task.done)
    box.setAttribute('aria-label', task.done ? `“${task.title}” is done` : `Mark “${task.title}” as done`)
    row.querySelector('[data-title]').textContent = task.title
    // On a phone the columns become one line under the title.
    const rest = [task.high && 'High', task.project].filter(Boolean).join(' · ')
    row.querySelector('[data-line-rest]').textContent = task.due && rest ? ` · ${rest}` : rest
    if (!task.due && !rest) row.querySelector('[data-line]').remove()
    if (!task.high) row.querySelector('[data-high]').replaceChildren()
    row.querySelector('[data-project]').textContent = task.project ?? ''
    for (const due of row.querySelectorAll('time')) {
      if (task.date) due.dateTime = task.date
      due.textContent = task.due ?? ''
    }
    return row
  }

  /** Put a task's row where the task belongs, in the order of the data. The other rows are left alone, with their focus and what is checked in them. */
  function place(task) {
    rowOf(task)?.remove()
    const after = tasks.slice(tasks.indexOf(task) + 1).find((each) => home(each) === home(task))
    groupOf(home(task)).querySelector('.list').insertBefore(rowFor(task), after ? rowOf(after) : null)
  }

  function count() {
    for (const group of root.querySelectorAll('[data-group]')) {
      const own = tasks.filter((task) => home(task) === group.dataset.group)
      group.querySelector('[data-count]').textContent = own.length || 'Nothing'
      // Overdue and Done are there only while they hold something: an empty one is good news or none.
      if (['overdue', 'done'].includes(group.dataset.group)) group.hidden = !own.length
    }
    const open = tasks.filter((task) => !task.done)
    const late = open.filter((task) => task.group === 'overdue').length
    const today = open.filter((task) => task.group === 'today').length
    const words = [late && `${late} overdue`, today ? `${today} for today` : 'nothing more for today', `${open.length} in all`].filter(Boolean).join(', ')
    find('[data-summary]').textContent = open.length ? `${words[0].toUpperCase()}${words.slice(1)}.` : 'Nothing is left to do.'
  }

  /** Move a task and keep the reader's place: focus that was in its row goes to the task that takes its place, or to the heading. */
  function move(task, done) {
    const row = rowOf(task)
    const group = row.closest('[data-group]')
    const at = [...group.querySelectorAll('[data-id]')].indexOf(row)
    const focused = row.contains(document.activeElement)
    task.done = done
    place(task)
    count()
    if (!focused) return
    const boxes = [...group.querySelectorAll('[data-id] input')]
    const next = boxes[at] ?? boxes.at(-1) ?? (group.hidden ? find('[data-group]:not([hidden]) summary') : group.querySelector('summary'))
    next.focus()
  }

  function undoable(task) {
    region.replaceChildren()
    const note = copy('toast', 'dialog')
    note.querySelector('[data-toast-title]').textContent = `“${task.title}” is done`
    note.setAttribute('aria-label', 'Task done')
    note.querySelector('[data-undo]').addEventListener('click', () => {
      // It may have been brought back from Done today already.
      if (task.done) move(task, false)
      groupOf(task.group).open = true
      rowOf(task).querySelector('input').focus()
      status.textContent = `“${task.title}” is back.`
    }, { signal })
    region.append(note)
    note.setAttribute('open', '')
  }

  root.addEventListener('change', ({ target }) => {
    const task = tasks.find((each) => String(each.id) === target.closest('[data-id]')?.dataset.id)
    if (!task) return
    if (target.checked) {
      status.textContent = `“${task.title}” is done.`
      waits.set(task, setTimeout(() => {
        waits.delete(task)
        move(task, true)
        undoable(task)
      }, BEAT))
    } else if (task.done) {
      move(task, false)
      status.textContent = `“${task.title}” is back in ${groupOf(task.group).querySelector('.list').getAttribute('aria-label')}.`
    } else {
      // Unchecked within the beat, it never left.
      clearTimeout(waits.get(task))
      waits.delete(task)
      status.textContent = `“${task.title}” is not done.`
    }
  }, { signal })

  /** Swap a group's Add button and its field. */
  function adding(group, on) {
    group.querySelector('[data-adder]').hidden = on
    const form = group.querySelector('[data-form]')
    form.hidden = !on
    form.reset()
    ;(on ? form.elements.title : group.querySelector('[data-add]')).focus()
  }

  root.addEventListener('click', ({ target }) => {
    const button = target.closest('[data-add], [data-cancel]')
    if (button) adding(button.closest('[data-group]'), button.matches('[data-add]'))
  }, { signal })

  root.addEventListener('keydown', (event) => {
    const form = event.target.closest?.('[data-form]')
    if (form && event.key === 'Escape') adding(form.closest('[data-group]'), false)
  }, { signal })

  root.addEventListener('submit', (event) => {
    const form = event.target.closest('[data-form]')
    if (!form) return
    event.preventDefault()
    const title = form.elements.title.value.trim()
    if (!title) return form.elements.title.focus()
    const task = { id: tasks.length + 1, group: form.closest('[data-group]').dataset.group, title }
    tasks.push(task)
    place(task)
    count()
    // The field stays open: a list is usually written several lines at a time.
    form.reset()
    status.textContent = `“${title}” is added.`
  }, { signal })

  for (const task of tasks) place(task)
  count()
  return () => {
    controller.abort()
    for (const wait of waits.values()) clearTimeout(wait)
    detach()
    region.replaceChildren()
  }
}
