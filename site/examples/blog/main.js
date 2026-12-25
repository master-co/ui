/**
 * A blog's index with every post it lists in the markup. The topics and the pages are links to addresses of
 * their own, and a server answers them; this module answers them in place instead, and writes the address and a
 * step in the history as following the link would. The first page has the lead and the newest posts. An older
 * page and a topic have no lead: a topic lists everything written on it, the lead's post included, since a
 * reader who has chosen one wants the whole of it. The form is answered in place too, and nothing leaves the
 * page: sending the email is the application's.
 * Returns the function that stops it and puts the markup back.
 */
export function mount(root) {
  const controller = new AbortController()
  const { signal } = controller
  const view = root.ownerDocument.defaultView
  const find = name => root.querySelector(`[data-blog-${name}]`)
  const lead = find('lead')
  const heading = find('heading')
  const pages = find('pages')
  const status = find('status')
  const rows = [...find('list').children]
  const filters = [...root.querySelectorAll('[data-blog-filter]')]
  const numbers = [...pages.querySelectorAll('[data-blog-to]')]
  const steps = [...pages.querySelectorAll('[data-blog-step]')]

  const current = (links, chosen) => {
    for (const link of links) {
      if (link === chosen) link.setAttribute('aria-current', 'page')
      else link.removeAttribute('aria-current')
    }
  }

  /** The address of a list. The first page is the blog's own, so it has one address and not two. */
  const address = ({ topic, page }) => topic ? `?topic=${topic.toLowerCase()}` : page > 1 ? `?page=${page}` : '?'
  /** The list an address asks for: the newest posts when it asks for nothing here. */
  const read = (query) => {
    const asked = new URLSearchParams(query)
    const topic = filters.find(link => link.dataset.blogFilter && link.dataset.blogFilter.toLowerCase() === asked.get('topic'))
    const page = numbers.find(link => link.dataset.blogTo === asked.get('page'))
    return { topic: topic?.dataset.blogFilter ?? '', page: topic ? 1 : Number(page?.dataset.blogTo ?? 1) }
  }

  let at = { topic: '', page: 1 }

  /** Shows a list, and says which one and how long it is. */
  const show = (list) => {
    at = list
    const { topic, page } = list
    lead.hidden = Boolean(topic) || page > 1
    for (const row of rows) row.hidden = topic ? row.dataset.blogTopic !== topic : row.dataset.blogPage !== String(page)
    pages.hidden = Boolean(topic)
    heading.textContent = topic || (page > 1 ? 'Older posts' : 'Earlier')
    current(filters, filters.find(link => link.dataset.blogFilter === topic))
    current(numbers, numbers.find(link => link.dataset.blogTo === String(page)))
    for (const step of steps) {
      const to = page + Number(step.dataset.blogStep)
      const there = numbers.some(link => link.dataset.blogTo === String(to))
      // A link with nowhere to go loses its address and says so; it keeps its place in the row.
      if (there) {
        step.href = address({ topic: '', page: to })
        step.removeAttribute('role')
        step.removeAttribute('aria-disabled')
      } else {
        step.removeAttribute('href')
        step.setAttribute('role', 'link')
        step.setAttribute('aria-disabled', 'true')
      }
    }
    const count = rows.filter(row => !row.hidden).length
    return topic ? `${count} posts on ${topic.toLowerCase()}.` : page > 1 ? `Page ${page} of ${numbers.length}, ${count} posts.` : 'All posts, newest first.'
  }

  // A page in a frame with no address of its own, as a preview is, keeps the step alone.
  const real = /^https?:$/.test(view.location.protocol)
  /** Writes the list on show into the history: as a step with its address, or into the step the page is on, whose address stays. */
  const remember = (step) => {
    try {
      if (step) view.history.pushState({ blog: at }, '', ...(real ? [address(at)] : []))
      else view.history.replaceState({ blog: at }, '')
    } catch { /* A document that may not write its history still shows the list. */ }
  }

  const go = (list) => {
    if (list.topic === at.topic && list.page === at.page) return
    status.textContent = show(list)
    remember(true)
  }

  // A link opened in a new tab or window is the browser's, not this module's.
  const ours = event => !(event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)

  for (const link of filters) {
    link.addEventListener('click', (event) => {
      if (!ours(event)) return
      event.preventDefault()
      go({ topic: link.dataset.blogFilter, page: 1 })
    }, { signal })
  }

  for (const link of [...numbers, ...steps]) {
    link.addEventListener('click', (event) => {
      if (!ours(event) || link.getAttribute('aria-disabled') === 'true') return
      event.preventDefault()
      go({ topic: '', page: Number(link.dataset.blogTo ?? at.page + Number(link.dataset.blogStep)) })
      // The list is replaced above the link, so the reader is taken to where it starts.
      heading.focus({ preventScroll: true })
      heading.scrollIntoView({ block: 'start' })
    }, { signal })
  }

  // Back and Forward: the list of that step. A step this module did not write is read from its address.
  view.addEventListener('popstate', (event) => {
    const list = event.state?.blog ?? (real ? read(view.location.search) : at)
    if (list.topic !== at.topic || list.page !== at.page) status.textContent = show(list)
  }, { signal })

  if (real) show(read(view.location.search))
  // The step the page starts on holds its list too, or Back to it would find nothing where there is no address to read.
  remember(false)

  const form = find('form')
  const email = form.elements.email
  const done = find('done')

  /** Shows the field's error in place of its hint, and reads it with the field, or takes it away. */
  const mark = (invalid) => {
    if (invalid) email.setAttribute('aria-invalid', 'true')
    else email.removeAttribute('aria-invalid')
    email.setAttribute('aria-describedby', invalid ? email.dataset.error : email.dataset.hint)
  }
  // An error first comes when the field is left, not while it is being typed in, and goes as soon as it is put right.
  email.addEventListener('change', () => mark(!email.validity.valid), { signal })
  email.addEventListener('input', () => {
    if (email.validity.valid || email.matches(':user-invalid')) mark(!email.validity.valid)
  }, { signal })

  const subscribed = (yes) => {
    form.hidden = yes
    done.hidden = !yes
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault()
    mark(!email.validity.valid)
    if (!email.validity.valid) return email.focus()
    subscribed(true)
    // Written after the line is shown, as text and never as markup, so the status announces it.
    find('address').textContent = email.value.trim()
    find('change').focus()
  }, { signal })

  find('change').addEventListener('click', () => {
    subscribed(false)
    email.focus()
    email.select()
  }, { signal })

  // The browser's own message would lie over the error under the field, so with this module the form does without it.
  form.noValidate = true

  return () => {
    controller.abort()
    form.noValidate = false
    mark(false)
    subscribed(false)
    show({ topic: '', page: 1 })
    status.textContent = ''
  }
}
