/**
 * Permissions: a matrix of roles, one of them a workspace's own, whose column is a form.
 *
 * Nothing is written until it is saved, since a permission is felt by other people at once. What the footer says is
 * worked out from the boxes that differ from what was saved: who gains what, and who loses what.
 *
 * In a narrow room two columns stay: the role that is edited and one to compare it with, which the select chooses.
 *
 * `role` is what those who have it are called and `people` how many they are. `save` receives the permissions that are
 * on, by name, and rejects when they were not kept. Returns the function that stops the example.
 */
export function mount(root, { role: name = 'Release managers', people = 2, save = async (rights) => { void rights } } = {}) {
  const controller = new AbortController()
  const { signal } = controller
  const find = (name) => root.querySelector(`[data-permissions-${name}]`)
  const form = root.querySelector('form')
  const role = find('role')
  const status = find('status')
  const boxes = [...form.querySelectorAll('.checkbox')]
  const list = new Intl.ListFormat('en-GB', { type: 'conjunction' })
  const either = new Intl.ListFormat('en-GB', { type: 'disjunction' })
  const narrow = 'hidden@container(--max-2xl)'
  const rest = status.textContent

  const changed = () => boxes.filter((box) => box.checked !== box.defaultChecked)

  /** "Release managers will be able to add a domain, and will no longer promote to production." */
  function draw(words) {
    const all = changed()
    const gained = all.filter((box) => box.checked).map((box) => box.value)
    const lost = all.filter((box) => !box.checked).map((box) => box.value)
    const parts = [gained.length && `will be able to ${list.format(gained)}`, lost.length && `will no longer ${either.format(lost)}`].filter(Boolean)
    find('actions').hidden = !all.length
    status.textContent = words ?? (all.length ? `${name} ${parts.join(', and ')}.` : rest)
  }

  /** Promoting starts from a preview, so the one turns the other on, and off. */
  form.addEventListener('change', (event) => {
    if (event.target === role) {
      for (const cell of form.querySelectorAll('[data-role]')) cell.classList.toggle(narrow, cell.dataset.role !== role.value)
      return
    }
    const box = event.target
    if (box.checked && box.dataset.needs) form.elements[box.dataset.needs].checked = true
    if (!box.checked) for (const other of boxes) if (other.dataset.needs === box.name) other.checked = false
    draw()
  }, { signal })

  form.addEventListener('reset', (event) => {
    event.preventDefault()
    for (const box of boxes) box.checked = box.defaultChecked
    draw()
    boxes[0].focus()
  }, { signal })

  form.addEventListener('submit', async (event) => {
    event.preventDefault()
    const button = form.querySelector('[type=submit]')
    if (button.getAttribute('aria-busy') === 'true') return
    const spinner = Object.assign(document.createElement('span'), { className: 'spinner spinner-inline', ariaHidden: 'true' })
    button.setAttribute('aria-busy', 'true')
    button.prepend(spinner)
    try {
      await save(boxes.filter((box) => box.checked).map((box) => box.name))
      if (signal.aborted) return
      const kept = changed()
      for (const box of boxes) box.defaultChecked = box.checked
      draw('Saved. It counts from the next thing they do.')
      kept[0]?.focus()
    } catch {
      if (!signal.aborted) status.textContent = 'Not saved, so nothing changed for anybody. Try again.'
    } finally {
      button.removeAttribute('aria-busy')
      spinner.remove()
    }
  }, { signal })

  find('count').textContent = people === 1 ? '1 person' : `${people} people`

  return () => controller.abort()
}
