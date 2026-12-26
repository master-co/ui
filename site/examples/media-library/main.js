const wait = (time = 500) => new Promise((resolve) => { setTimeout(resolve, time) })

/** A page that shows an item: its name, where on it, and what stands there once the item is gone. */
const library = [
  { id: 'window', facts: 'WebP, 2000 × 1500, 27 KB', words: '', pages: [] },
  { id: 'folds', facts: 'WebP, 2000 × 1500, 76 KB', words: '', pages: [] },
  { id: 'carafe', facts: 'WebP, 2000 × 1500, 66 KB', words: 'A speckled white stoneware carafe and two cups against a dark wall', pages: [['Home', 'First picture', 'No first picture'], ['Tableware', 'Product card', 'Card without a picture'], ['Stoneware carafe set', 'Picture 1 of 3', 'Starts with picture 2']] },
  { id: 'rings', facts: 'WebP, 2000 × 1500, 115 KB', words: 'Unglazed ceramic rings and a sprig of dried flowers on a linen cloth', pages: [['Tableware', 'Product card', 'Card without a picture'], ['Ceramic napkin rings', 'Only picture', 'No picture']] },
  { id: 'bowl', facts: 'WebP, 2000 × 1500, 123 KB', words: 'A speckled bowl and an oak bowl, each on a stack of white plates', pages: [['Tableware', 'Product card', 'Card without a picture'], ['Oak serving bowl', 'Picture 1 of 2', 'Starts with picture 2']] },
  { id: 'table', facts: 'WebP, 2000 × 1500, 97 KB', words: 'A round oak table in a kitchen, laid with a bowl and a black plate', pages: [['Furniture', 'Product card', 'Card without a picture'], ['Round oak dining table', 'Picture 1 of 4', 'Starts with picture 2']] },
  { id: 'armchair', facts: 'WebP, 2000 × 1500, 70 KB', words: 'A bentwood armchair with a leaf-print cushion, beside a curtained window', pages: [['Furniture', 'Product card', 'Card without a picture'], ['Bentwood armchair', 'Picture 1 of 2', 'Starts with picture 2']] },
  { id: 'lamp', facts: 'WebP, 2000 × 1500, 62 KB', words: 'A pleated table lamp on a wooden desk, against a pale pink wall', pages: [['Lighting', 'Product card', 'Card without a picture'], ['Pleated table lamp', 'Only picture', 'No picture']] },
  { id: 'throw', facts: 'WebP, 2000 × 1500, 54 KB', words: 'Ivory linen lying in soft, wide folds', pages: [['Linen', 'Product card', 'Card without a picture'], ['Washed linen throw', 'Picture 1 of 2', 'Starts with picture 2']] },
  { id: 'limewash', facts: 'WebP, 2000 × 1500, 149 KB', words: 'Bars of sunlight across a limewashed wall', pages: [['Limewash paint', 'Picture 1 of 2', 'Starts with picture 2']] },
  { id: 'care', facts: 'PDF, 2 pages, 96 KB', pages: [['Washed linen throw', 'Link under Care', 'No link'], ['Washed linen duvet cover', 'Link under Care', 'No link']] },
  { id: 'prices', facts: 'PDF, 4 pages, 212 KB', pages: [] }
]

const pageCount = (count) => `${count} ${count === 1 ? 'page' : 'pages'}`
const all = new Intl.ListFormat('en-GB', { type: 'conjunction' })

/** What a chosen file says about itself. A picture is opened to be measured, and it never leaves the browser. */
async function read(file) {
  const size = new Intl.NumberFormat('en', { style: 'unit', unit: file.size < 1e6 ? 'kilobyte' : 'megabyte', maximumFractionDigits: file.size < 1e6 ? 0 : 1 }).format(file.size < 1e6 ? Math.max(1, file.size / 1e3) : file.size / 1e6).replace('kB', 'KB')
  const kind = { 'image/webp': 'WebP', 'image/svg+xml': 'SVG' }[file.type] ?? (file.type.split('/')[1] ?? 'file').toUpperCase()
  if (!file.type.startsWith('image/')) return { facts: `${kind}, ${size}` }
  const src = URL.createObjectURL(file)
  const picture = Object.assign(new Image(), { src })
  try { await picture.decode() } catch { URL.revokeObjectURL(src); return null }
  return { src, facts: `${kind}, ${picture.naturalWidth} × ${picture.naturalHeight}, ${size}` }
}

/**
 * A media library: the pictures and files of a site, and one of them open beside the rest.
 *
 * A picture needs words or the mark that it is decoration, and the list, the count and the line under the title all
 * follow from that one rule. What is typed stays with its item, so opening another loses nothing. A new file for a
 * picture waits for Save with its words, because the old words were about the old picture. Deleting something that
 * no page uses is done at once; otherwise the pages say what each of them loses first. Both can be undone.
 *
 * `save`, `remove` and `restore` receive the item and reject when the server kept things as they were.
 * Returns the function that stops the example and puts the library back as it arrived.
 */
export function mount(root, { items: given = library, until = '24 January', save = wait, remove = wait, restore = wait } = {}) {
  const controller = new AbortController()
  const { signal } = controller
  const find = (name) => root.querySelector(`[data-media-${name}]`)
  const part = (name) => root.querySelector(`[data-item-${name}]`)
  const arrived = root.innerHTML
  const list = find('cards'), pane = find('pane'), search = find('find'), form = part('form')
  const { words, decoration } = form.elements
  const note = root.querySelector('[data-use-note]')
  const pattern = list.firstElementChild.cloneNode(true)
  const made = []
  const cards = new Map([...list.children].map((card) => [card.dataset.mediaId, card]))
  let items = given.map((item) => ({ decoration: false, ...item, name: cards.get(item.id).querySelector('.card-link').firstChild.textContent, src: cards.get(item.id).querySelector('img')?.getAttribute('src') }))
  let open = items[0]
  let asking = false
  let gone = null

  const needs = (item) => Boolean(item.src) && !item.words && !item.decoration
  const groups = { all: () => true, needs, picture: (item) => Boolean(item.src), document: (item) => !item.src, unused: (item) => !item.pages.length }
  const narrow = () => find('back').offsetParent !== null

  /** The cards, the counts and the line under the title: everything that follows from the items. */
  function drawList() {
    const group = groups[search.elements.show.value]
    const text = search.elements.find.value.trim().toLowerCase()
    let shown = 0
    for (const item of items) {
      const card = cards.get(item.id)
      const fits = group(item) && (!text || [item.name, item.words, ...item.pages.map(([page]) => page)].join('\n').toLowerCase().includes(text))
      const state = item.draft ? 'Not saved' : needs(item) ? 'Needs words' : ''
      const link = card.querySelector('.card-link')
      card.hidden = !fits
      shown += fits
      if (item === open && pane.offsetParent) link.setAttribute('aria-current', 'true')
      else link.removeAttribute('aria-current')
      card.querySelector('[data-card-badge]').textContent = state
      card.querySelector('[data-card-badge]').hidden = !state
      card.querySelector('[data-card-state]').textContent = state && `, ${state.toLowerCase()}`
      card.querySelector('[data-card-use]').textContent = item.pages.length ? pageCount(item.pages.length) : 'Not used'
    }
    for (const count of search.querySelectorAll('[data-count]')) count.textContent = items.filter(groups[count.dataset.count]).length
    const left = items.filter(needs).length
    find('needs').textContent = left ? `${left} ${left === 1 ? 'picture needs' : 'pictures need'} words before ${left === 1 ? 'it' : 'they'} can go on a page.` : 'Every picture has its words.'
    find('none').hidden = shown > 0
    find('none-title').textContent = text ? `Nothing matches “${search.elements.find.value.trim()}”` : 'Nothing here'
    return shown
  }

  /** The pages that show the open item, or what each of them would have in its place. */
  function drawUse() {
    const { pages, src, next, before } = open
    const count = pages.length
    root.querySelector('[data-use-title]').textContent = !count ? src ? 'Not on any page yet' : 'Not on any page' : asking ? `${pageCount(count)} would lose it` : next ? `${pageCount(count)} will show it` : `Used on ${pageCount(count)}`
    const rows = root.querySelector('[data-use-list]')
    rows.hidden = !count
    rows.replaceChildren(...pages.map(([page, place, without]) => {
      const row = find('use').content.querySelector('.list-row').cloneNode(true)
      row.querySelector('a').textContent = page
      row.querySelector('.list-end').textContent = asking ? without : place
      row.querySelector('.list-end').classList.toggle('fg-text-strong', asking)
      return row
    }))
    note.hidden = count > 0
    note.textContent = !src ? 'Nothing links to it, so nothing changes when it goes.' : needs(open) ? 'Once it has words, or is marked as decoration, it can be put on one.' : 'It is ready to be put on one.'
    part('replace').hidden = Boolean(before) && !next && !asking
    part('replace').querySelector('input').accept = src ? 'image/*' : 'application/pdf'
    part('keep').hidden = !asking && !next && !before
    part('keep').textContent = asking ? 'Keep it' : next ? 'Keep the old one' : 'Put the old one back'
    part('delete').hidden = Boolean(next)
    part('delete').textContent = asking ? `Delete from ${pageCount(count)}` : 'Delete'
    part('delete').classList.toggle('btn-danger', asking)
  }

  function drawForm() {
    const { words: written, decoration: decorates, draft, next, pages } = open
    const told = draft ?? { words: written, decoration: decorates }
    part('words').hidden = !open.src
    words.value = told.words
    decoration.checked = told.decoration
    words.disabled = told.decoration
    words.removeAttribute('aria-invalid')
    part('hint').textContent = next && written ? 'Written for the old picture. Do these words still fit?' : 'What it shows, for somebody who cannot see it.'
    part('save').textContent = pages.length ? `Save to ${pageCount(pages.length)}` : 'Save'
    part('save').disabled = !draft && !needs(open)
    delete part('save').dataset.next
  }

  /** What became of a save stands where the hint was, and is read once. */
  function say(message) {
    part('hint').textContent = message
    find('status').textContent = message
  }

  /** What did not work stands where the reader is looking, and is read once. */
  function tell(place, message) {
    place.hidden = false
    place.textContent = message
    find('status').textContent = message
  }

  function drawItem() {
    const { name, src, facts } = open.next ? { ...open, ...open.next } : open
    find('item').hidden = false
    find('gone').hidden = true
    find('item').querySelector('.card-title').textContent = name
    part('facts').textContent = facts
    part('picture').hidden = !src
    part('document').hidden = Boolean(src)
    if (src) part('picture').src = src
    drawForm()
    drawUse()
  }

  /** In a narrow room the list and the open item take turns; beside each other, neither leaves. */
  function turn(toItem) {
    find('list').classList.toggle('hidden@container(--max-4xl)', toItem)
    pane.classList.toggle('hidden@container(--max-4xl)', !toItem)
    drawList()
  }

  function choose(item) {
    open = item
    asking = false
    gone = null
    drawItem()
    turn(true)
    if (narrow()) find('item').querySelector('.card-title').focus()
  }

  /** The button waits and keeps the focus. Answers whether the work was done. */
  async function during(button, work) {
    if (button.getAttribute('aria-busy') === 'true') return null
    const spinner = Object.assign(document.createElement('span'), { className: 'spinner spinner-inline', ariaHidden: 'true' })
    button.setAttribute('aria-busy', 'true')
    button.prepend(spinner)
    try { await work(); return true } catch { return false } finally {
      spinner.remove()
      button.removeAttribute('aria-busy')
    }
  }

  function keepDraft() {
    const changed = words.value !== open.words || decoration.checked !== open.decoration || Boolean(open.next)
    open.draft = changed ? { words: words.value, decoration: decoration.checked } : undefined
    drawForm()
    drawList()
  }

  async function submit() {
    const item = open
    const button = part('save')
    if (button.dataset.next) return choose(items.find(({ id }) => id === button.dataset.next)), words.focus()
    const told = { words: words.value.trim().replace(/\s+/g, ' '), decoration: decoration.checked }
    if (!told.words && !told.decoration) {
      words.setAttribute('aria-invalid', 'true')
      return words.focus()
    }
    const done = await during(button, () => save(item, { ...told, ...item.next }))
    if (signal.aborted || done === null) return
    if (!done) { if (item === open) say('Not saved. Check your connection and try again.'); return }
    const swapped = Boolean(item.next), first = needs(item)
    if (swapped) {
      item.before = { src: item.src, facts: item.facts, words: item.words, decoration: item.decoration }
      Object.assign(item, item.next)
      cards.get(item.id).querySelector('img').src = item.src
    }
    Object.assign(item, told, { draft: undefined, next: undefined })
    drawList()
    if (item !== open) return
    drawForm()
    drawUse()
    // The next picture without words is one press away, under the same finger.
    const next = items.find(needs)
    if (next) { button.dataset.next = next.id; button.textContent = `Next: ${next.name}` }
    button.disabled = !next && document.activeElement !== button
    say(swapped && item.pages.length ? `Saved. ${pageCount(item.pages.length)} ${item.pages.length === 1 ? 'shows' : 'show'} the new picture.`
      : item.pages.length ? `Saved to ${pageCount(item.pages.length)}.`
        : first && !next ? 'Saved. Every picture has its words.' : 'Saved. It can go on a page now.')
  }

  async function drop() {
    const item = open
    if (item.pages.length && !asking) {
      asking = true
      drawUse()
      return root.querySelector('[data-use-title]').focus()
    }
    const done = await during(part('delete'), () => remove(item))
    if (signal.aborted || done === null) return
    if (!done) return tell(note, 'Not deleted. Check your connection and try again.')
    gone = { item, at: items.indexOf(item) }
    items = items.filter((other) => other !== item)
    cards.get(item.id).remove()
    open = null
    drawList()
    const pages = item.pages.map(([page]) => page)
    find('item').hidden = true
    find('gone').hidden = false
    root.querySelector('[data-gone-title]').textContent = `${item.name} is deleted`
    root.querySelector('[data-gone-note]').textContent = `${pages.length ? `${all.format(pages)} no longer ${pages.length === 1 ? 'has' : 'have'} it.` : 'No page used it.'} It stays in the trash until ${until}.`
    root.querySelector('[data-gone-undo]').focus()
    find('status').textContent = `${item.name} is deleted. It can be undone.`
  }

  async function undo() {
    const { item, at } = gone
    const done = await during(root.querySelector('[data-gone-undo]'), () => restore(item))
    if (signal.aborted || done === null) return
    if (!done) return tell(root.querySelector('[data-gone-note]'), 'Still deleted. Check your connection and try again.')
    items.splice(at, 0, item)
    list.insertBefore(cards.get(item.id), list.children[at] ?? null)
    choose(item)
    find('item').querySelector('.card-title').focus()
    find('status').textContent = item.pages.length ? `${item.name} is back on ${pageCount(item.pages.length)}.` : `${item.name} is back.`
  }

  async function replace(file) {
    const item = open
    const next = await read(file)
    if (signal.aborted || item !== open) return
    if (!next || Boolean(next.src) !== Boolean(item.src)) return tell(note, `${file.name} could not be opened. Nothing has changed.`)
    asking = false
    if (!item.src) {
      // A document has no words to wait for.
      const done = await during(part('delete'), () => save(item, next))
      if (signal.aborted || done === null) return
      if (!done) return tell(note, 'Not replaced. Check your connection and try again.')
      item.before = { facts: item.facts }
      Object.assign(item, next)
      if (item !== open) return
      drawItem()
      find('status').textContent = `${item.name} is replaced${item.pages.length ? ` on ${pageCount(item.pages.length)}` : ''}.`
      return part('keep').focus()
    }
    made.push(next.src)
    item.next = next
    keepDraft()
    drawItem()
    words.focus()
  }

  async function upload(files) {
    const fresh = [], refused = []
    for (const file of files) {
      const about = await read(file)
      if (signal.aborted) return
      if (!about) { refused.push(file.name); continue }
      if (about.src) made.push(about.src)
      const item = { id: crypto.randomUUID(), name: file.name, words: '', decoration: false, pages: [], ...about }
      const card = pattern.cloneNode(true)
      card.dataset.mediaId = item.id
      card.querySelector('.card-link').firstChild.textContent = item.name
      if (item.src) card.querySelector('img').src = item.src
      else card.querySelector('img').replaceWith(part('document').firstElementChild.cloneNode(true))
      cards.set(item.id, card)
      fresh.push(item)
    }
    if (!fresh.length) return tell(find('needs'), `${all.format(refused)} could not be opened.`)
    items.unshift(...fresh)
    list.prepend(...fresh.map(({ id }) => cards.get(id)))
    search.reset()
    choose(fresh[0])
    find('status').textContent = `${fresh.length === 1 ? fresh[0].name : `${fresh.length} files`} added.`
    if (refused.length) tell(find('needs'), `${all.format(refused)} could not be opened.`)
    if (fresh[0].src) words.focus()
  }

  list.addEventListener('click', (event) => {
    const card = event.target.closest('.card-link')?.closest('[data-media-id]')
    if (card) choose(items.find(({ id }) => id === card.dataset.mediaId))
  }, { signal })

  search.addEventListener('submit', (event) => event.preventDefault(), { signal })
  search.addEventListener('input', () => {
    const shown = drawList()
    find('status').textContent = `${shown} ${shown === 1 ? 'item' : 'items'}`
  }, { signal })
  find('clear').addEventListener('click', () => {
    search.reset()
    drawList()
    search.elements.find.focus()
  }, { signal })

  find('back').addEventListener('click', () => {
    const at = open && cards.get(open.id)
    turn(false)
    ;(at && !at.hidden ? at.querySelector('.card-link') : search.elements.find).focus()
  }, { signal })

  form.addEventListener('submit', (event) => { event.preventDefault(); submit() }, { signal })
  form.addEventListener('input', keepDraft, { signal })
  // Alternative text has no lines of its own, so Enter sends it.
  words.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || event.isComposing) return
    event.preventDefault()
    form.requestSubmit()
  }, { signal })

  part('delete').addEventListener('click', drop, { signal })
  part('keep').addEventListener('click', () => {
    const was = asking
    if (!was && !open.next) {
      Object.assign(open, open.before)
      if (open.src) cards.get(open.id).querySelector('img').src = open.src
    }
    if (!was) open.draft = open.next = open.before = undefined
    asking = false
    drawList()
    drawItem()
    ;(was ? part('delete') : find('item').querySelector('.card-title')).focus()
  }, { signal })
  root.querySelector('[data-gone-undo]').addEventListener('click', undo, { signal })

  for (const [input, take] of [[find('upload'), upload], [part('replace').querySelector('input'), ([file]) => replace(file)]]) {
    input.addEventListener('change', () => {
      const files = [...input.files]
      input.value = ''
      if (files.length) take(files)
    }, { signal })
  }

  // Only an item that is in sight is the current one, so a room that grows or shrinks draws the mark again.
  let beside = null
  const room = new ResizeObserver(() => {
    if (beside === (beside = Boolean(pane.offsetParent))) return
    drawList()
  })
  room.observe(root)

  return () => {
    controller.abort()
    room.disconnect()
    for (const src of made) URL.revokeObjectURL(src)
    root.innerHTML = arrived
  }
}
