import { range } from '@master/ui/behaviors/range.js'

/** How many products a page of the shelf adds, and the end of the price scale. */
const PAGE = 12
const MOST = 120
/** The filters that are boxes. Inside one, any of the values will do; a product has to pass all of them. */
const GROUPS = ['stock', 'color', 'material', 'serves']
const ANY = { stock: 'Sold out too', price: 'Any price', color: 'Any color', material: 'Any material', serves: 'Any number of people' }

/**
 * One category of a shop. The products are cards in the markup: the first twelve on the shelf, as a server sends
 * them, and the rest in a template, which stands in for the server's next answer. What a product is, its price,
 * its color, its material, is read from its card. The form is the state, and its query is the address of the
 * shelf: `?stock=in&shown=18`. Every draw reads the form; coming back from a product reads the address.
 *
 * There is one set of filters. It stands beside the shelf where the stylesheet leaves room for a column, and in
 * the drawer where it does not. Returns the function that stops it and puts everything back.
 */
export function mount(root) {
  const controller = new AbortController()
  const { signal } = controller
  const document = root.ownerDocument
  const view = document.defaultView
  const find = (name) => root.querySelector(`[data-catalog-${name}]`)

  const form = root.querySelector('#catalog-form')
  const drawer = root.querySelector('#catalog-filters')
  const heading = root.querySelector('#catalog-count')
  const { min, max, sort } = form.elements
  const [low, high] = form.querySelectorAll('.slider')
  const boxes = GROUPS.flatMap((group) => [...form.querySelectorAll(`[name="${group}"]`)])
  const shelf = find('shelf')
  const rest = find('rest').content
  const on = find('on').firstElementChild
  const clears = [...root.querySelectorAll('[data-catalog-clear]')]
  const next = find('next')

  const items = [...shelf.children, ...rest.children].map((card) => ({
    card,
    name: card.querySelector('.card-link').textContent,
    price: Number(card.dataset.price),
    stock: 'soldOut' in card.dataset ? [] : ['in'],
    color: card.dataset.color.split(' '),
    material: [card.dataset.material],
    serves: [card.dataset.serves],
  }))

  let shown = PAGE
  let found = items
  /** The query from before "Clear all", which "Undo" reads. */
  let before = null
  let timer = 0
  let inCart = 0

  const products = (count) => `${count} ${count === 1 ? 'product' : 'products'}`
  const counted = () => (found.length === items.length && !filters().length ? products(items.length) : `${found.length} of ${products(items.length)}`)

  // The form, as the server reads it.

  const query = () => {
    const asked = new URLSearchParams([...new FormData(form)].filter(([, value]) => value))
    if (shown > PAGE) asked.set('shown', shown)
    return asked.toString()
  }

  /** The limits of the price, whatever else was typed around the digits. A field without any is no limit. */
  const limits = () => [[min, 0], [max, MOST]].map(([field, end]) => (/\d/.test(field.value) ? Math.round(parseFloat(field.value.replace(/[^\d.]/g, ''))) : end))

  /** Whatever was typed becomes a range: inside the scale, the lower one first, and empty where it limits nothing. */
  function tidy() {
    const [from, to] = limits().map((value) => Math.min(value, MOST)).sort((a, b) => a - b)
    min.value = from > 0 ? Math.min(from, MOST - Number(low.step)) : ''
    max.value = to < MOST ? to : ''
  }

  function read(address) {
    const asked = new URLSearchParams(address)
    for (const box of boxes) {
      box.disabled = false
      box.checked = asked.getAll(box.name).includes(box.value)
    }
    min.value = asked.get('min') ?? ''
    max.value = asked.get('max') ?? ''
    tidy()
    sort.value = asked.get('sort') ?? ''
    if (sort.selectedIndex < 0) sort.value = ''
    shown = Math.max(PAGE, Number(asked.get('shown')) || 0)
  }

  /** What is on, in the order of the form: the words of its chip and how to take it off. */
  function filters() {
    const [from, to] = limits()
    const price = from || to < MOST ? [{
      group: 'price',
      words: !from ? `Up to $${to}` : to === MOST ? `From $${from}` : from === to ? `$${from}` : `$${from} to $${to}`,
      off: () => { min.value = max.value = '' },
    }] : []
    const ticked = boxes.filter((box) => box.checked).map((box) => ({ group: box.name, words: box.dataset.chip, off: () => { box.checked = false } }))
    return [...ticked.filter(({ group }) => group === 'stock'), ...price, ...ticked.filter(({ group }) => group !== 'stock')]
  }

  /** The products that pass every filter, or every filter but one: that is what a value of that one is counted among. */
  function passing(except) {
    const [from, to] = limits()
    const chosen = GROUPS.map((group) => [group, boxes.filter((box) => box.name === group && box.checked).map((box) => box.value)])
      .filter(([group, values]) => group !== except && values.length)
    return items.filter((item) => (except === 'price' || (item.price >= from && item.price <= to))
      && chosen.every(([group, values]) => values.some((value) => item[group].includes(value))))
  }

  // The page, from the form.

  /** The prices of what passes the other filters, a bar to every ten dollars, on one scale whatever is chosen. */
  const width = 10
  const bars = (list) => Array.from({ length: MOST / width }, (_, bar) => list.filter(({ price }) => Math.min(Math.floor(price / width), MOST / width - 1) === bar).length)
  const tallest = Math.max(...bars(items))
  const round = (value) => Math.round(value * 100) / 100
  const plot = (counts) => counts.map((count, bar) => (count
    ? `M${round((bar + 0.1) * 100 / counts.length)} 100V${round(100 - count / tallest * 100)}H${round((bar + 0.9) * 100 / counts.length)}V100Z`
    : '')).join('')

  function drawFilters() {
    for (const box of boxes) {
      const count = passing(box.name).filter((item) => item[box.name].includes(box.value)).length
      box.closest('label').querySelector('[data-count]').textContent = count
      // With nothing behind it a value rests, in its place. One that is on, or has the focus, can still be pressed.
      box.disabled = !count && !box.checked && box !== document.activeElement
    }
    const [from, to] = limits()
    for (const path of root.querySelectorAll('[data-catalog-plot]')) path.setAttribute('d', plot(bars(passing('price'))))
    find('within').style.clipPath = from || to < MOST ? `inset(0 ${100 - to / MOST * 100}% 0 ${from / MOST * 100}%)` : ''
    for (const [thumb, value] of [[low, from], [high, to]]) {
      thumb.value = value
      thumb.setAttribute('aria-valuetext', `$${value}`)
    }
  }

  function drawChips(chosen) {
    const chips = chosen.map(({ words, off }) => {
      const chip = find('chip').content.firstElementChild.cloneNode(true)
      chip.querySelector('.chip-label').textContent = words
      const remove = chip.querySelector('button')
      remove.setAttribute('aria-label', `Remove ${words}`)
      remove.addEventListener('click', () => {
        const place = [...on.children].indexOf(chip)
        off()
        change()
        // The next chip takes the focus, or the one before it, or the count when none is left.
        const others = on.querySelectorAll('.chip-remove')
        ;(others[Math.min(place, others.length - 1)] ?? heading).focus({ preventScroll: true })
      }, { signal })
      return chip
    })
    // The button stays in the document, or it would lose the focus.
    while (on.firstElementChild !== clears[0]) on.firstElementChild.remove()
    clears[0].before(...chips)
    find('on').hidden = !chosen.length && before === null
    find('applied').hidden = !chosen.length
    find('applied').firstElementChild.textContent = chosen.length
    find('applied').lastElementChild.textContent = `, ${chosen.length} on`
    for (const clear of clears) {
      clear.textContent = before === null ? 'Clear all' : 'Undo'
      clear.hidden = !chosen.length && before === null
    }
  }

  function drawNone(chosen) {
    find('none').hidden = found.length > 0
    if (found.length) return
    find('why').textContent = `No product fits ${chosen.length === 1 ? 'this filter' : chosen.length === 2 ? 'both filters' : `all ${chosen.length} filters`}`
    const groups = [...new Set(chosen.map(({ group }) => group))]
    const ways = groups.map((group) => ({ words: ANY[group], count: passing(group).length, go: () => { for (const filter of filters()) if (filter.group === group) filter.off() } }))
      .filter(({ count }) => count).sort((a, b) => b.count - a.count)
    find('loosen').textContent = ways.length ? 'Loosen one to bring products back.' : 'Loosening one is not enough here.'
    if (!ways.length) ways.push({ words: 'No filters', count: items.length, go: clear })
    find('ways').replaceChildren(...ways.map(({ words, count, go }) => {
      const way = find('way').content.firstElementChild.cloneNode(true)
      way.firstElementChild.textContent = words
      way.lastElementChild.textContent = products(count)
      way.addEventListener('click', () => {
        go()
        change()
        heading.focus({ preventScroll: true })
      }, { signal })
      return way
    }))
  }

  const show = (card, swatch) => {
    swatch.checked = true
    card.querySelector('.card-image').src = swatch.dataset.picture
  }

  function draw() {
    const chosen = filters()
    found = passing()
    if (sort.value) found = found.toSorted((a, b) => (a.price - b.price) * (sort.value === 'up' ? 1 : -1))

    // A product that comes in the color asked for shows itself in it.
    const colors = boxes.filter((box) => box.name === 'color' && box.checked).map((box) => box.value)
    for (const { card } of found) {
      const swatches = [...card.querySelectorAll('.swatch-input')]
      const wanted = swatches.filter((swatch) => colors.includes(swatch.value))
      if (wanted.length && !wanted.some((swatch) => swatch.checked)) show(card, wanted[0])
    }

    const cards = found.slice(0, shown).map(({ card }) => card)
    if (cards.length !== shelf.children.length || cards.some((card, place) => card !== shelf.children[place])) shelf.replaceChildren(...cards)
    shelf.hidden = !cards.length

    heading.textContent = counted()
    drawFilters()
    drawChips(chosen)
    drawNone(chosen)
    find('done').textContent = found.length ? `Show ${products(found.length)}` : 'See what to loosen'

    const waiting = found.length - cards.length
    find('more').hidden = found.length <= PAGE
    find('seen').textContent = waiting ? `${cards.length} of ${products(found.length)}` : `All ${products(found.length)}`
    next.hidden = !waiting
    next.value = cards.length + Math.min(PAGE, waiting)
    next.textContent = `Show ${Math.min(PAGE, waiting)} more`
  }

  // What a change leaves behind: a sentence, and the address.

  const real = /^https?:$/.test(view.location.protocol)
  /** The step in the history stays the one it was, so Back leaves the shelf and does not walk through the filters. */
  function remember() {
    // A preview is a document without an address of its own, so there is nothing to write to.
    if (!real) return
    const address = new URL(view.location.href)
    address.search = query()
    view.history.replaceState(view.history.state, '', address)
  }

  /** Said once a change has come to rest, so a thumb that is dragged is heard once. The drawer covers the page, so it has a line of its own. */
  function settle(words) {
    const [page, inDrawer] = root.querySelectorAll('[data-catalog-status]')
    page.textContent = inDrawer.textContent = ''
    clearTimeout(timer)
    timer = setTimeout(() => {
      ;(drawer.open ? inDrawer : page).textContent = words
      remember()
    }, 300)
  }

  /** A filter has changed: the shelf starts over, and is read from its start. */
  function change({ words = '', keep = false } = {}) {
    if (!keep) shown = PAGE
    draw()
    settle(`${words}${counted()}.`)
    const body = find('body')
    // The column stands as far from the top there as it does while it is stuck, so nothing moves under the pointer.
    const place = (parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0) + parseFloat(getComputedStyle(body).scrollMarginTop)
    if (body.getBoundingClientRect().top < place) body.scrollIntoView({ behavior: 'instant', block: 'start' })
  }

  function clear() {
    for (const filter of filters()) filter.off()
    before = null
  }

  root.addEventListener('input', ({ target }) => {
    if (target === low || target === high) {
      const field = target === low ? min : max
      field.value = Number(target.value) === (target === low ? 0 : MOST) ? '' : target.value
    } else if (target.form !== form || target === min || target === max) return
    before = null
    change({ keep: target === sort })
  }, { signal })

  root.addEventListener('change', ({ target }) => {
    if (target.dataset.picture) show(target.closest('[data-product]'), target)
    // A number is taken when it has been typed, not at its first digit.
    if (target !== min && target !== max) return
    tidy()
    before = null
    change()
  }, { signal })

  for (const button of clears) {
    button.addEventListener('click', () => {
      if (before !== null) {
        read(before)
        before = null
        return change({ words: 'The filters are back. ', keep: true })
      }
      const held = query()
      clear()
      before = held
      change({ words: 'Filters cleared. ' })
    }, { signal })
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault()
    if (event.submitter !== next) return
    const first = shown
    shown = Number(next.value)
    draw()
    // The button has moved down or gone: the reader goes on at the first product it brought.
    found[first].card.querySelector('.card-link').focus()
    settle(`${shown} of ${products(found.length)}, ${shown - first} more.`)
  }, { signal })

  // One set of filters, in the column or in the drawer. The stylesheet says where: the button that opens the
  // drawer is displayed or it is not.
  function place() {
    if (!find('category').checkVisibility()) return
    const wide = getComputedStyle(find('open')).display === 'none'
    const home = wide ? find('column') : find('drawer')
    if (form.parentElement === home) return
    const held = form.contains(document.activeElement) ? document.activeElement : null
    if (home.moveBefore) home.moveBefore(form, null)
    else home.append(form)
    if (wide && drawer.open) {
      drawer.close()
      ;(held ?? boxes[0]).focus()
    } else held?.focus()
  }
  // In the frame after, since moving the form changes the size that is being observed.
  let frame = 0
  const observer = new ResizeObserver(() => {
    view.cancelAnimationFrame(frame)
    frame = view.requestAnimationFrame(place)
  })
  observer.observe(root.querySelector('#catalog-main'))
  const detach = range(find('range'), { distance: 5 })

  // Away and back. In a shop a product's link goes to its page, and the browser does the rest: the address holds
  // the filters, and the scroll is its own to keep. Here a stand-in takes the place of the shelf, and coming back
  // reads the address and nothing else.
  let left = null

  function leave(item, step) {
    clearTimeout(timer)
    remember()
    left = { item, address: query(), y: view.scrollY }
    if (step) {
      try {
        view.history.pushState({ catalog: item.card.dataset.product }, '')
        left.stepped = true
      } catch { /* A document that may not write its history has the button. */ }
    }
    find('name').textContent = item.name
    find('picture').replaceChildren(item.card.querySelector('.card-image').cloneNode())
    find('price').replaceChildren(item.card.querySelector('.price').cloneNode(true))
    find('address').textContent = `/tableware${left.address && '?'}${left.address}`
    find('category').hidden = true
    find('product').hidden = false
    view.scrollTo({ top: 0, behavior: 'instant' })
    find('name').focus({ preventScroll: true })
  }

  function comeBack() {
    if (!left) return
    const { item, address, y } = left
    left = null
    before = null
    read(address)
    find('category').hidden = false
    find('product').hidden = true
    place()
    draw()
    view.scrollTo({ top: y, behavior: 'instant' })
    item.card.querySelector('.card-link').focus({ preventScroll: true })
    settle(`Back on the shelf. ${counted()}.`)
  }

  view.addEventListener('popstate', ({ state }) => {
    const item = items.find(({ card }) => card.dataset.product === state?.catalog)
    if (item && !left) leave(item, false)
    else if (!item) comeBack()
  }, { signal })
  find('back').addEventListener('click', () => (left?.stepped ? view.history.back() : comeBack()), { signal })

  shelf.addEventListener('click', (event) => {
    const link = event.target.closest('.card-link')
    // A link opened in a new tab or window is the browser's.
    if (link && !(event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)) {
      event.preventDefault()
      return leave(items.find(({ card }) => card.contains(link)), true)
    }
    const button = event.target.closest('button')
    if (!button) return
    const card = button.closest('[data-product]')
    const name = card.querySelector('.card-link').textContent
    if (button.matches('[data-product-add]')) {
      const color = card.querySelector('.swatch-input:checked')?.getAttribute('aria-label')
      find('cart').textContent = inCart += 1
      button.textContent = 'Added'
      setTimeout(() => { button.textContent = 'Add to cart' }, 1600)
      settle(`${name}${color ? ` in ${color.toLowerCase()}` : ''} added. ${inCart} ${inCart === 1 ? 'item' : 'items'} in your cart.`)
    } else {
      const pressed = button.getAttribute('aria-pressed') !== 'true'
      button.setAttribute('aria-pressed', pressed)
      settle(pressed ? `We will email you when ${name} is back.` : `We will not email you about ${name}.`)
    }
  }, { signal })

  if (real) read(view.location.search)
  place()
  draw()

  return () => {
    controller.abort()
    observer.disconnect()
    view.cancelAnimationFrame(frame)
    detach()
    clearTimeout(timer)
    if (drawer.open) drawer.close()
    find('category').hidden = false
    find('product').hidden = true
    find('column').append(form)
    before = null
    inCart = 0
    read('')
    draw()
    rest.append(...items.slice(PAGE).map(({ card }) => card))
    for (const swatch of shelf.querySelectorAll('.swatch-input')) if (swatch.defaultChecked) show(swatch.closest('[data-product]'), swatch)
    for (const button of root.querySelectorAll('[data-product-notify]')) button.setAttribute('aria-pressed', 'false')
    for (const button of root.querySelectorAll('[data-product-add]')) button.textContent = 'Add to cart'
    for (const line of root.querySelectorAll('[data-catalog-status]')) line.textContent = ''
    find('cart').textContent = '0'
  }
}
