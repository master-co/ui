/** What each workspace holds. In a product this is the page that opens when the workspace does. */
const spaces = {
  atlas: { name: 'Atlas Labs', about: '12 projects. You are its owner.', projects: [['Storefront', 'Live for 12 minutes'], ['Docs', 'Live since yesterday'], ['Status page', 'Live since 19 December']] },
  personal: { name: 'Personal', about: '1 project. Only you see it.', projects: [['Tram times', 'Live since 2 November']] },
  studio: { name: 'Borealis Studio', about: '4 projects. You are a member.', projects: [['Portfolio', 'Live since Tuesday'], ['Client previews', 'Live since 8 December']] },
  harbor: { name: 'Harbor Supply', about: '31 projects. You are a viewer.', projects: [['Orders', 'Live since this morning'], ['Tracking', 'Live since Monday'], ['Returns', 'Live since 27 November']] },
  trading: { name: 'Northwind Trading', about: '9 projects. You are a member.', projects: [['Tea shop', 'Live since yesterday'], ['Wholesale', 'Live since 11 December']] }
}

/**
 * Workspace switcher: a popover with a field over a listbox, an invitation under it, and a form in place of both.
 *
 * The focus stays in the field while the arrow keys move through the options, so a person types three letters and
 * presses Enter. An option is chosen by a click, and Enter is one. The last option makes a workspace, and takes along
 * what was typed when nothing has that name.
 *
 * The example opens by itself, to be seen, and leaves the focus where it is. In a product the panel waits for its
 * button: call it with `open: false`.
 *
 * Returns the function that stops the example.
 */
export function mount(root, { open = true } = {}) {
  const controller = new AbortController()
  const { signal } = controller
  const find = (name) => root.querySelector(`[data-switcher-${name}]`)
  const panel = root.querySelector('#switcher')
  const button = root.querySelector('#switcher-button')
  const field = find('find')
  const listbox = find('options')
  const form = find('new')
  const status = find('status')
  const create = root.querySelector('#switcher-create')
  let current = 'atlas'

  // On a touch screen the focus would bring up the keys over the list, so there it goes to the panel and not the field.
  const land = () => (matchMedia('(pointer: coarse)').matches ? panel : field).focus()
  const options = () => [...listbox.querySelectorAll('[role=option]')]
  const shown = () => options().filter((option) => !option.hidden)

  function activate(option) {
    for (const other of options()) other.removeAttribute('aria-selected')
    option.setAttribute('aria-selected', 'true')
    option.scrollIntoView({ block: 'nearest' })
    field.setAttribute('aria-activedescendant', option.id)
  }

  /** Hides what does not match, by any word's beginning, and offers to make what was typed. */
  function filter() {
    const query = field.value.trim().toLowerCase()
    for (const option of options()) {
      if (option === create) continue
      const name = option.querySelector('.truncate').textContent.toLowerCase()
      option.hidden = !(name.startsWith(query) || name.includes(` ${query}`))
    }
    const matches = shown().filter((option) => option !== create)
    find('make').textContent = query && !matches.length ? `New workspace “${field.value.trim()}”` : 'New workspace'
    activate((!query && options().find((option) => option.dataset.value === current)) || matches[0] || create)
  }

  function view(making) {
    find('list').hidden = making
    form.hidden = !making
  }

  /** The page changes with the workspace: the name on the button, the title, what is in it. */
  function choose(id) {
    current = id
    const { name, about, projects } = spaces[id]
    for (const option of options()) if (option !== create) option.setAttribute('aria-checked', option.dataset.value === id)
    button.setAttribute('aria-label', `Workspace: ${name}`)
    find('mark').textContent = id === 'personal' ? 'Y' : name[0].toUpperCase()
    find('name').textContent = name
    find('title').textContent = name
    status.textContent = about
    find('work').hidden = !projects.length
    find('projects').replaceChildren(...projects.map(([title, line]) => {
      const row = Object.assign(document.createElement('li'), { className: 'list-row' })
      const body = Object.assign(document.createElement('div'), { className: 'list-body' })
      body.append(Object.assign(document.createElement('p'), { className: 'list-title', textContent: title }), Object.assign(document.createElement('p'), { className: 'list-description', textContent: line }))
      row.append(body)
      return row
    }))
    panel.hidePopover()
    button.focus()
  }

  /** A workspace the person did not have a moment ago takes its place at the end of the list. */
  function add(id, about) {
    const option = listbox.querySelector('[role=option]').cloneNode(true)
    option.id = `switcher-${id}`
    option.dataset.value = id
    option.setAttribute('aria-checked', 'false')
    option.removeAttribute('aria-selected')
    option.querySelector('.avatar').textContent = spaces[id].name[0].toUpperCase()
    option.querySelector('.truncate').textContent = spaces[id].name
    option.querySelector('.listbox-description').textContent = about
    listbox.querySelector('.listbox-empty').before(option)
    return option
  }

  panel.addEventListener('beforetoggle', (event) => {
    if (event.newState !== 'open') return
    view(false)
    // An invitation that was answered is gone the next time.
    if (find('question').hidden) find('invitation').hidden = true
    field.value = ''
    filter()
  }, { signal })
  panel.addEventListener('toggle', (event) => { if (event.newState === 'open' && panel.dataset.quiet === undefined) land() }, { signal })

  field.addEventListener('input', filter, { signal })
  field.addEventListener('keydown', (event) => {
    const list = shown()
    const at = list.findIndex((option) => option.getAttribute('aria-selected') === 'true')
    if (event.key === 'ArrowDown') activate(list[(at + 1) % list.length])
    else if (event.key === 'ArrowUp') activate(list[(at - 1 + list.length) % list.length])
    else if (event.key === 'Enter') list[at]?.click()
    else return
    event.preventDefault()
  }, { signal })

  listbox.addEventListener('click', (event) => {
    const option = event.target.closest('[role=option]')
    if (!option) return
    if (option !== create) return choose(option.dataset.value)
    form.elements.workspace.value = shown().length === 1 ? field.value.trim() : ''
    view(true)
    form.elements.workspace.focus()
  }, { signal })

  find('back').addEventListener('click', () => { view(false); filter(); land() }, { signal })
  form.addEventListener('submit', (event) => {
    event.preventDefault()
    const name = form.elements.workspace.value.trim()
    form.elements.workspace.value = name
    form.elements.workspace.toggleAttribute('aria-invalid', !name)
    if (!name) {
      form.elements.workspace.setAttribute('aria-invalid', 'true')
      return form.elements.workspace.focus()
    }
    const id = `made-${options().length}`
    spaces[id] = { name, about: 'No projects yet. You are its owner.', projects: [] }
    add(id, 'Hobby, only you')
    choose(id)
  }, { signal })
  form.addEventListener('input', () => form.elements.workspace.removeAttribute('aria-invalid'), { signal })

  /** The answer takes the place of the question, in the panel: the page behind it is still another workspace's. */
  function answer(words) {
    find('question').hidden = true
    find('answer').textContent = words
    land()
  }

  find('join').addEventListener('click', () => {
    const option = add('trading', 'Enterprise, 212 people')
    field.value = ''
    filter()
    activate(option)
    answer('You joined Northwind Trading. It is in the list, ready to open.')
  }, { signal })
  find('decline').addEventListener('click', () => answer('Declined, and Haruto is told. The link in the email still works.'), { signal })

  if (open) {
    panel.dataset.quiet = ''
    panel.showPopover({ source: button })
    requestAnimationFrame(() => requestAnimationFrame(() => { delete panel.dataset.quiet }))
  }

  return () => {
    controller.abort()
    panel.hidePopover()
  }
}
