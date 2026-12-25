/**
 * Help in one panel with three views: what is written, one article, and the people. The browser opens and closes
 * the panel, on popovertarget; this module searches the articles, moves between the views and puts the focus where
 * the reader continues. A message stays in the page: sending it, and the answer, are your support tool's. Returns
 * the function that stops it.
 */
import { articles } from './articles.js'

export function mount(root) {
  const controller = new AbortController()
  const { signal } = controller
  const one = (name) => root.querySelector(`[data-${name}]`)
  const panel = root.querySelector('[popover]')
  const opener = one('open')
  const title = root.querySelector('#help-widget-title')
  const search = root.querySelector('input[type="search"]')
  const list = one('articles')
  const foot = one('foot')
  const talk = one('talk')
  const form = one('composer')
  const field = form.querySelector('textarea')
  const template = list.querySelector('li').cloneNode(true)
  /** Where Back goes from the conversation, and which article is open. */
  let view = 'home'
  let before = 'home'
  let open = null

  function show(next, heading) {
    before = view === 'talk' ? 'home' : view
    view = next
    for (const each of root.querySelectorAll('[data-view]')) each.hidden = each.dataset.view !== next
    one('back-slot').hidden = next === 'home'
    foot.hidden = next === 'talk'
    title.textContent = heading
  }

  function find() {
    const query = search.value.trim().toLowerCase()
    const words = query.split(/\s+/).filter(Boolean)
    const found = words.length
      ? articles.filter(({ title, text, steps }) => words.every(word => [title, text, ...steps].join(' ').toLowerCase().includes(word)))
        // An article that says it in its title comes first.
        .sort((a, b) => Number(b.title.toLowerCase().includes(query)) - Number(a.title.toLowerCase().includes(query)))
      : articles.filter(({ on }) => on === 'domains')
    list.replaceChildren(...found.map(({ id, title }) => {
      const row = template.cloneNode(true)
      row.querySelector('button').dataset.article = id
      row.querySelector('.list-title').textContent = title
      return row
    }))
    one('found').textContent = !words.length
      ? 'About Domains'
      : found.length ? `${found.length} ${found.length === 1 ? 'article' : 'articles'}` : `No article mentions “${search.value.trim()}”. Ask the team instead.`
  }

  function read(id) {
    const article = articles.find(each => each.id === id)
    open = id
    const text = document.createElement('p')
    text.className = 'm(0)'
    text.textContent = article.text
    const steps = document.createElement('ol')
    steps.className = 'bullets bullets-numbered mt-md'
    steps.append(...article.steps.map((step) => {
      const item = document.createElement('li')
      item.className = 'bullets-item'
      item.textContent = step
      return item
    }))
    one('text').replaceChildren(text, steps)
    show('article', article.title)
    title.focus()
  }

  function back() {
    if (view === 'talk' && before === 'article') return read(open)
    const from = open
    open = null
    show('home', 'Help')
    // Back on the row that was read, or on the search it was found with.
    const row = from && list.querySelector(`[data-article="${from}"]`)
    if (row) row.focus()
    else talk.focus()
  }

  root.addEventListener('click', (event) => {
    const row = event.target.closest('[data-article]')
    if (row) read(row.dataset.article)
  }, { signal })
  search.addEventListener('input', find, { signal })
  one('back').addEventListener('click', back, { signal })

  talk.addEventListener('click', () => {
    // What was searched for and not found is the start of the question.
    if (view === 'home' && !list.children.length && !field.value) field.value = `${search.value.trim()}: `
    show('talk', 'Ask the team')
    field.focus()
    field.setSelectionRange(field.value.length, field.value.length)
  }, { signal })

  form.addEventListener('submit', (event) => {
    event.preventDefault()
    const words = field.value.trim()
    if (!words) return field.focus()
    const messages = one('messages')
    messages.querySelector('.message-event')?.remove()
    const said = document.createElement('li')
    said.className = 'message message-sent'
    const bubble = document.createElement('div')
    bubble.className = 'message-bubble'
    bubble.textContent = words
    said.append(bubble)
    const next = document.createElement('li')
    next.className = 'message-event'
    next.textContent = 'Sent. The answer comes here and by email, so you can close this.'
    messages.append(said, next)
    messages.parentElement.scrollTop = messages.parentElement.scrollHeight
    field.value = ''
    field.focus()
    talk.textContent = 'Back to your conversation'
  }, { signal })

  field.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || event.shiftKey || event.isComposing || event.keyCode === 229) return
    event.preventDefault()
    form.requestSubmit()
  }, { signal })

  // A manual popover stays open while the page behind it is used. Escape closes it from inside and from its button;
  // elsewhere the key belongs to the page.
  function leave(event) {
    if (event.key !== 'Escape' || event.isComposing || !panel.matches(':popover-open')) return
    if (event.target === search && search.value) return
    panel.hidePopover()
    opener.focus()
  }
  panel.addEventListener('keydown', leave, { signal })
  opener.addEventListener('keydown', leave, { signal })
  // The button opens the panel after its click: the focus moves once it is open. A finger is not given the
  // keyboard before it asks for it.
  let pressed = false
  opener.addEventListener('click', () => { pressed = true }, { signal })
  panel.addEventListener('toggle', (event) => {
    if (pressed && event.newState === 'open' && view === 'home' && matchMedia('(hover: hover)').matches) search.focus()
    pressed = false
  }, { signal })
  panel.querySelector('[popovertargetaction="hide"]').addEventListener('click', () => opener.focus(), { signal })

  // Leave this line out: the example opens by itself to be seen. In a product the panel waits for its button.
  panel.showPopover({ source: opener })
  return () => {
    controller.abort()
    if (panel.matches(':popover-open')) panel.hidePopover()
  }
}
