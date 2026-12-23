import { test } from 'node:test'
import assert from 'node:assert/strict'
import { dom } from './dom.ts'
import { carousel } from '../../behaviors/carousel.js'

const markup = `<div class="carousel-view">
  <div class="carousel" role="region" aria-label="Projects" tabindex="0">
    <article class="carousel-slide" id="s-atlas" data-value="atlas">Atlas</article>
    <article class="carousel-slide" id="s-borealis" data-value="borealis">Borealis</article>
    <article class="carousel-slide" id="s-cirrus" data-value="cirrus">Cirrus</article>
  </div>
  <button type="button" class="btn btn-square carousel-previous" aria-label="Previous slide"></button>
  <button type="button" class="btn btn-square carousel-next" aria-label="Next slide"></button>
  <div class="carousel-dots">
    <button type="button" class="carousel-dot" aria-controls="s-atlas" aria-label="Slide 1 of 3"></button>
    <button type="button" class="carousel-dot" aria-controls="s-borealis" aria-label="Slide 2 of 3"></button>
    <button type="button" class="carousel-dot" aria-controls="s-cirrus" aria-label="Slide 3 of 3"></button>
  </div>
</div>`

function setup(options = {}) {
  const page = dom(markup)
  const scrolled: string[] = []
  for (const slide of page.all('.carousel-slide')) slide.scrollIntoView = (init: any) => { scrolled.push(`${slide.id} ${init?.inline} ${init?.behavior}`) }
  const heard: string[] = []
  for (const type of ['input', 'change']) page.document.body.addEventListener(type, () => heard.push(type))
  const handle = carousel(page.one('.carousel-view'), options)
  const current = () => page.all('.carousel-dot').findIndex(dot => dot.getAttribute('aria-current') === 'true')
  return { ...page, handle, scrolled, heard, current, previous: page.one<HTMLButtonElement>('.carousel-previous'), next: page.one<HTMLButtonElement>('.carousel-next') }
}

test('carousel: the first slide is current, and previous has nowhere to go', () => {
  const { handle, current, previous, next } = setup()
  assert.equal(handle.value, 'atlas')
  assert.equal(current(), 0)
  assert.equal(previous.disabled, true)
  assert.equal(next.disabled, false)
})

test('carousel: next and previous scroll the neighbor into view through the platform and say so once', () => {
  const { handle, click, current, previous, next, scrolled, heard } = setup()
  click(next)
  assert.equal(handle.value, 'borealis')
  assert.equal(current(), 1)
  assert.deepEqual(scrolled, ['s-borealis start smooth'], 'the slide is scrolled to its own snap alignment')
  assert.deepEqual(heard, ['input', 'change'])
  click(next)
  assert.equal(next.disabled, true, 'at the last slide next is disabled')
  click(previous)
  assert.equal(handle.value, 'borealis')
})

test('carousel: a dot goes to its slide', () => {
  const { handle, click, all } = setup()
  click(all('.carousel-dot')[2])
  assert.equal(handle.value, 'cirrus')
})

test('carousel: a value set from outside scrolls to it and says nothing; an unknown one changes nothing', () => {
  const { handle, heard, current, scrolled } = setup()
  handle.value = 'cirrus'
  assert.equal(current(), 2)
  assert.equal(scrolled.length, 1)
  assert.deepEqual(heard, [])
  handle.value = 'nimbus'
  assert.equal(handle.value, 'cirrus')
})

test('carousel: the first value is shown at once, without gliding', () => {
  const { handle, scrolled } = setup({ value: 'borealis' })
  assert.equal(handle.value, 'borealis')
  assert.deepEqual(scrolled, ['s-borealis start instant'])
})

test('carousel: detach removes the listeners, and attaching twice is safe', () => {
  const page = setup()
  const again = carousel(page.one('.carousel-view'))
  again()
  page.click(page.next)
  assert.equal(page.handle.value, 'atlas')
  assert.deepEqual(page.errors, [])
})

test('carousel: a slide chosen while several are equally in view stays current when the track comes to rest', async () => {
  // Three slides in view at once, as in carousel-3 at the end of its track: the observer sees each whole.
  let notify: (entries: { target: Element, intersectionRatio: number }[]) => void = () => {}
  const watched: Element[] = []
  ;(globalThis as any).IntersectionObserver = class {
    constructor(callback: typeof notify) { notify = callback }
    observe(target: Element) { watched.push(target) }
    disconnect() { watched.length = 0 }
    takeRecords() { return [] }
  }
  try {
    const { handle, click, all, heard, next, one, window } = setup()
    notify(watched.map(target => ({ target, intersectionRatio: 1 })))
    assert.equal(handle.value, 'atlas')
    click(all('.carousel-dot')[2])
    assert.equal(handle.value, 'cirrus')
    assert.deepEqual(heard, ['input', 'change'])
    // The scroll comes to rest: a pause in scroll, then the observer's frame.
    one('.carousel').dispatchEvent(new window.Event('scroll'))
    await new Promise(resolve => setTimeout(resolve, 250))
    assert.equal(handle.value, 'cirrus', 'the chosen slide is still current, not the first in view')
    assert.equal(next.disabled, true)
    assert.deepEqual(heard, ['input', 'change'], 'nothing changed, so nothing is said again')
  } finally {
    delete (globalThis as any).IntersectionObserver
  }
})

test('carousel: a vertical track scrolls a slide to the block value of its snap alignment, a horizontal one to the inline value', () => {
  const page = dom(markup)
  const track = page.one<HTMLElement>('.carousel')
  const scrolled: string[] = []
  for (const slide of page.all('.carousel-slide')) slide.scrollIntoView = (init: any) => { scrolled.push(`${init?.block} ${init?.inline}`) }
  const computed = globalThis.getComputedStyle
  let direction = 'column'
  globalThis.getComputedStyle = ((element: any, pseudo?: string) => {
    if (element === track) return { ...computed(element), flexDirection: direction }
    if (element.classList?.contains('carousel-slide')) return { ...computed(element), scrollSnapAlign: 'center end' }
    return computed(element, pseudo)
  }) as any
  try {
    const handle = carousel(page.one('.carousel-view'))
    handle.value = 'borealis'
    direction = 'row'
    handle.value = 'cirrus'
  } finally {
    globalThis.getComputedStyle = computed
  }
  assert.deepEqual(scrolled, ['center nearest', 'nearest end'])
})

test('carousel: focus that leaves a button with nowhere to go does not scroll the page', () => {
  const { click, next, previous } = setup()
  const options: unknown[] = []
  previous.focus = (init?: unknown) => { options.push(init) }
  next.focus()
  click(next)
  click(next)
  assert.equal(next.disabled, true)
  assert.deepEqual(options, [{ preventScroll: true }])
})

test('carousel: focus that leaves a button after a press moves without the keyboard\'s ring; after a key, as the browser gives it', () => {
  const { click, key, pointer, next, previous, document } = setup()
  const options: unknown[] = []
  previous.focus = (init?: unknown) => { options.push(init) }
  next.focus = (init?: unknown) => { options.push(init) }
  // A tap on next, twice, reaches the last slide: focus goes to previous, quietly.
  pointer(next, 'pointerdown', { pointerType: 'touch' })
  Object.defineProperty(document, 'activeElement', { value: next, configurable: true })
  click(next)
  click(next)
  assert.equal(next.disabled, true)
  assert.deepEqual(options, [{ preventScroll: true, focusVisible: false }])
  // Enter on previous, twice, reaches the first: focus goes to next, and the ring is the browser's to draw.
  options.length = 0
  Object.defineProperty(document, 'activeElement', { value: previous, configurable: true })
  key(previous, 'Enter')
  click(previous)
  click(previous)
  assert.equal(previous.disabled, true)
  assert.deepEqual(options, [{ preventScroll: true }])
})

test('carousel: previous and next written as links inside the slides are left to the browser', () => {
  const page = dom(`<div class="carousel-view">
  <div class="carousel" role="region" aria-label="Projects" tabindex="0">
    <article class="carousel-slide" id="l-atlas">Atlas<a class="btn btn-square carousel-next" href="#l-borealis" aria-label="Next slide"></a></article>
    <article class="carousel-slide" id="l-borealis"><a class="btn btn-square carousel-previous" href="#l-atlas" aria-label="Previous slide"></a>Borealis<a class="btn btn-square carousel-next" href="#l-cirrus" aria-label="Next slide"></a></article>
    <article class="carousel-slide" id="l-cirrus"><a class="btn btn-square carousel-previous" href="#l-borealis" aria-label="Previous slide"></a>Cirrus</article>
  </div>
</div>`)
  const scrolled: string[] = []
  for (const slide of page.all('.carousel-slide')) slide.scrollIntoView = () => { scrolled.push(slide.id) }
  const handle = carousel(page.one('.carousel-view'))
  assert.equal(handle.value, 'l-atlas')
  for (const link of page.all<HTMLAnchorElement>('.carousel-previous, .carousel-next')) {
    assert.equal('disabled' in link, false, 'a link is never disabled')
    assert.equal(page.click(link), true, 'its click is not taken from the browser')
  }
  assert.deepEqual(scrolled, [], 'the script scrolls nothing for a link')
  assert.equal(handle.value, 'l-atlas', 'the current slide waits for the scroll the browser makes')
  assert.deepEqual(page.errors, [])
  handle()
})

test('carousel: a slide hidden when it attached and shown later is watched, and one hidden later is let go', async () => {
  const watched = new Set<Element>()
  ;(globalThis as any).IntersectionObserver = class {
    observe(target: Element) { watched.add(target) }
    disconnect() { watched.clear() }
    takeRecords() { return [] }
  }
  try {
    const page = dom(markup.replace('id="s-cirrus"', 'id="s-cirrus" hidden'))
    const handle = carousel(page.one('.carousel-view'))
    const cirrus = page.one<HTMLElement>('#s-cirrus')
    assert.equal(watched.has(cirrus), false)
    cirrus.hidden = false
    await new Promise(resolve => setTimeout(resolve, 0))
    assert.equal(watched.has(cirrus), true, 'the slide shown is watched')
    handle.value = 'borealis'
    assert.equal(page.one<HTMLButtonElement>('.carousel-next').disabled, false, 'and there is a slide after the second again')
    cirrus.hidden = true
    await new Promise(resolve => setTimeout(resolve, 0))
    assert.equal(watched.has(cirrus), false)
    assert.equal(page.one<HTMLButtonElement>('.carousel-next').disabled, true, 'the second is the last one now')
    // What changes inside a slide is not the set: nothing is watched anew.
    watched.clear()
    page.one('#s-atlas').append('More')
    await new Promise(resolve => setTimeout(resolve, 0))
    assert.equal(watched.size, 0)
  } finally {
    delete (globalThis as any).IntersectionObserver
  }
})

const gallery = `<button type="button" id="open-tide" aria-controls="g-tide">Open the tide</button>
<div class="carousel-view">
  <div class="carousel" role="region" aria-label="Field notes" tabindex="0">
    <figure class="carousel-slide" id="g-jetty" data-value="jetty"><img src="/jetty.webp" alt="A jetty" loading="lazy"></figure>
    <figure class="carousel-slide" id="g-tide" data-value="tide"><img src="/tide.webp" alt="Low tide" loading="lazy"></figure>
    <figure class="carousel-slide" id="g-light" data-value="light"><img src="/light.webp" alt="A lighthouse" loading="lazy"></figure>
    <figure class="carousel-slide" id="g-pines" data-value="pines"><img src="/pines.webp" alt="Pines" loading="lazy"></figure>
  </div>
  <button type="button" class="btn btn-square carousel-previous" aria-label="Previous picture"></button>
  <button type="button" class="btn btn-square carousel-next" aria-label="Next picture"></button>
  <output class="badge carousel-status">1 of 4</output>
  <nav class="carousel-thumbnails" aria-label="Choose a picture">
    <a class="carousel-thumbnail" href="#g-jetty" aria-label="Show picture 1 of 4: the jetty"><img class="carousel-thumbnail-image" src="/jetty-s.webp" alt=""></a>
    <a class="carousel-thumbnail" href="#g-tide" aria-label="Show picture 2 of 4: low tide"><img class="carousel-thumbnail-image" src="/tide-s.webp" alt=""></a>
    <button type="button" class="carousel-thumbnail" aria-controls="g-light" aria-label="Show picture 3 of 4: the lighthouse"><img class="carousel-thumbnail-image" src="/light-s.webp" alt=""></button>
    <a class="carousel-thumbnail" href="#g-pines" aria-label="Show picture 4 of 4: pines"><img class="carousel-thumbnail-image" src="/pines-s.webp" alt=""></a>
  </nav>
</div>`

function stage(options = {}) {
  const page = dom(gallery)
  const scrolled: string[] = []
  for (const slide of page.all('.carousel-slide')) slide.scrollIntoView = (init: any) => { scrolled.push(`${slide.id} ${init?.behavior}`) }
  const followed: string[] = []
  const focused: string[] = []
  for (const thumbnail of page.all<HTMLElement>('.carousel-thumbnail')) {
    thumbnail.scrollIntoView = (init: any) => { followed.push(`${thumbnail.getAttribute('aria-label')} ${init?.container}`) }
    thumbnail.focus = () => { focused.push(thumbnail.getAttribute('aria-label')!) }
  }
  const heard: string[] = []
  page.document.body.addEventListener('change', () => heard.push('change'))
  const handle = carousel(page.one('.carousel-view'), options)
  const thumbnails = () => page.all<HTMLElement>('.carousel-thumbnail')
  const marked = () => thumbnails().map(thumbnail => `${thumbnail.getAttribute('aria-current') ?? '-'}/${thumbnail.getAttribute('tabindex')}`)
  return { ...page, handle, scrolled, followed, focused, heard, thumbnails, marked, status: () => page.one('.carousel-status').textContent }
}

test('carousel: the thumbnail of the current slide is marked and is the one in the tab order', () => {
  const { handle, marked } = stage()
  assert.deepEqual(marked(), ['true/0', '-/-1', '-/-1', '-/-1'])
  handle.value = 'light'
  assert.deepEqual(marked(), ['-/-1', '-/-1', 'true/0', '-/-1'], 'a button that names its slide in aria-controls is a thumbnail too')
})

test('carousel: a thumbnail that is a link moves the track alone, and one asked for in a new tab is the browser\'s', () => {
  const { handle, click, thumbnails, scrolled, heard, window } = stage()
  assert.equal(click(thumbnails()[1]), false, 'the link is not followed: the page stays and the address does not change')
  assert.equal(handle.value, 'tide')
  assert.deepEqual(scrolled, ['g-tide smooth'])
  assert.deepEqual(heard, ['change'])
  const asked = new window.MouseEvent('click', { bubbles: true, cancelable: true, metaKey: true })
  assert.equal(thumbnails()[3].dispatchEvent(asked), true)
  assert.equal(handle.value, 'tide', 'a click with a modifier chooses nothing')
})

test('carousel: the arrow keys, Home and End walk the strip, show each picture and take the focus along', () => {
  const { handle, key, thumbnails, focused, marked } = stage()
  assert.equal(key(thumbnails()[0], 'ArrowRight'), true)
  assert.equal(handle.value, 'tide')
  assert.deepEqual(focused, ['Show picture 2 of 4: low tide'])
  key(thumbnails()[1], 'ArrowDown')
  assert.equal(handle.value, 'light', 'down is after too, for a strip that stands in a column')
  key(thumbnails()[2], 'End')
  assert.equal(handle.value, 'pines')
  assert.equal(key(thumbnails()[3], 'ArrowRight'), true, 'at the end the key is still the strip\'s')
  assert.equal(handle.value, 'pines', 'and there is nowhere further to go')
  key(thumbnails()[3], 'ArrowUp')
  assert.equal(handle.value, 'light')
  key(thumbnails()[2], 'Home')
  assert.equal(handle.value, 'jetty')
  assert.deepEqual(marked(), ['true/0', '-/-1', '-/-1', '-/-1'])
  assert.equal(key(thumbnails()[0], 'a'), false, 'a key it does not handle is left alone')
})

test('carousel: right to left, the left arrow is the one that goes on', () => {
  const page = stage()
  const computed = globalThis.getComputedStyle
  globalThis.getComputedStyle = ((element: any, pseudo?: string) => element === page.one('.carousel-view') ? { ...computed(element), direction: 'rtl' } : computed(element, pseudo)) as typeof getComputedStyle
  try {
    page.key(page.thumbnails()[0], 'ArrowLeft')
    assert.equal(page.handle.value, 'tide')
    page.key(page.one('.carousel'), 'ArrowRight')
    assert.equal(page.handle.value, 'jetty')
  } finally {
    globalThis.getComputedStyle = computed
  }
})

test('carousel: in a view the arrow keys step a slide from the track and its buttons, Home and End from the track', () => {
  const { handle, key, one, heard } = stage()
  const track = one('.carousel')
  assert.equal(key(track, 'ArrowRight'), true)
  assert.equal(handle.value, 'tide')
  key(one('.carousel-next'), 'ArrowRight')
  assert.equal(handle.value, 'light')
  key(track, 'End')
  assert.equal(handle.value, 'pines')
  key(track, 'Home')
  assert.equal(handle.value, 'jetty')
  assert.equal(heard.length, 4, 'each of them is the reader\'s change')
  assert.equal(key(one('.carousel-next'), 'End'), false, 'End on a button is not the track\'s')
  assert.equal(key(track, 'ArrowDown'), false, 'a row leaves the up and down arrows to the page')
  assert.equal(key(one('.carousel-slide img'), 'ArrowRight'), false, 'what a slide holds keeps its own keys')
})

test('carousel: the status says which slide of how many, in the page\'s words when it gives them', () => {
  const first = stage()
  assert.equal(first.status(), '1 of 4')
  first.click(first.one('.carousel-next'))
  assert.equal(first.status(), '2 of 4')
  const named = stage({ value: 'light', status: (index: number, count: number, slide: HTMLElement) => `${index} / ${count}: ${slide.id}` })
  assert.equal(named.status(), '3 / 4: g-light')
  // The words of the last slide are handed to the stylesheet, which holds the badge at their width.
  assert.equal(first.one<HTMLElement>('.carousel-status').style.getPropertyValue('--carousel-status-widest'), '"4 of 4"')
  assert.equal(named.one<HTMLElement>('.carousel-status').style.getPropertyValue('--carousel-status-widest'), '"4 / 4: g-pines"')
})

test('carousel: a control outside the view that names a slide goes to it', () => {
  const { handle, click, one, heard, marked } = stage()
  click(one('#open-tide'))
  assert.equal(handle.value, 'tide')
  assert.deepEqual(heard, ['change'])
  assert.deepEqual(marked(), ['-/-1', 'true/0', '-/-1', '-/-1'])
  handle()
  click(one('.carousel-next'))
  assert.equal(handle.value, 'tide', 'detached, it hears nothing')
})

test('carousel: the current thumbnail is kept in view by the strip alone, never by a call that could move the page', () => {
  const plain = stage()
  const strip = plain.one<HTMLElement>('.carousel-thumbnails')
  const moved: string[] = []
  strip.scrollBy = ((init: any) => { moved.push(`${init.left} ${init.top} ${init.behavior}`) }) as typeof strip.scrollBy
  strip.getBoundingClientRect = () => ({ left: 0, right: 200, top: 0, bottom: 64 }) as DOMRect
  plain.thumbnails().forEach((thumbnail, index) => {
    thumbnail.getBoundingClientRect = () => ({ left: index * 72, right: index * 72 + 64, top: 0, bottom: 64 }) as DOMRect
  })
  plain.click(plain.thumbnails()[3])
  assert.deepEqual(plain.followed, [], 'a browser that does not read the container option is not asked')
  assert.deepEqual(moved, ['80 0 smooth'], 'the strip is moved by what the thumbnail lacks')
  plain.click(plain.thumbnails()[1])
  assert.deepEqual(moved, ['80 0 smooth'], 'a thumbnail already in view moves nothing')
  const page = stage()
  const create = page.document.createElement.bind(page.document)
  page.document.createElement = ((name: string) => {
    const element = create(name)
    if (name === 'div') element.scrollIntoView = (init: any) => { void init?.container }
    return element
  }) as typeof page.document.createElement
  page.click(page.thumbnails()[3])
  assert.deepEqual(page.followed, ['Show picture 4 of 4: pines nearest'])
})

test('carousel: a track that appears shows its slide at once, and only the pictures beside it stop waiting', () => {
  let measure: (entries: { contentRect: { width: number, height: number } }[]) => void = () => {}
  ;(globalThis as any).ResizeObserver = class {
    constructor(callback: typeof measure) { measure = callback }
    observe() {}
    disconnect() {}
  }
  try {
    const { handle, all, scrolled, click, one } = stage()
    const waiting = () => all<HTMLImageElement>('.carousel-slide img').map(picture => picture.getAttribute('loading'))
    // In a dialog that is closed the track is not drawn: nothing is fetched early.
    measure([{ contentRect: { width: 0, height: 0 } }])
    click(one('#open-tide'))
    assert.deepEqual(waiting(), ['lazy', 'lazy', 'lazy', 'lazy'])
    scrolled.length = 0
    measure([{ contentRect: { width: 640, height: 480 } }])
    assert.deepEqual(scrolled, ['g-tide instant'], 'the slide chosen while it was closed is shown without gliding')
    assert.deepEqual(waiting(), ['eager', 'eager', 'eager', 'lazy'])
    handle.value = 'light'
    assert.deepEqual(waiting(), ['eager', 'eager', 'eager', 'eager'])
    scrolled.length = 0
    measure([{ contentRect: { width: 700, height: 500 } }])
    assert.deepEqual(scrolled, [], 'a track that only changes size is left where it is')
  } finally {
    delete (globalThis as any).ResizeObserver
  }
})

test('carousel: a track drawn from the start is not scrolled by its first measure', () => {
  let measure: (entries: { contentRect: { width: number, height: number } }[]) => void = () => {}
  ;(globalThis as any).ResizeObserver = class {
    constructor(callback: typeof measure) { measure = callback }
    observe() {}
    disconnect() {}
  }
  try {
    const { scrolled } = stage()
    measure([{ contentRect: { width: 640, height: 480 } }])
    assert.deepEqual(scrolled, [])
  } finally {
    delete (globalThis as any).ResizeObserver
  }
})

test('carousel: a carousel inside a slide keeps its own slides, dots, buttons and status', () => {
  const inner = `<div class="carousel-view" id="inner">
    <div class="carousel"><div class="carousel-slide" id="i-one">1</div><div class="carousel-slide" id="i-two">2</div></div>
    <button type="button" class="carousel-previous"></button><button type="button" class="carousel-next"></button>
    <div class="carousel-dots"><button type="button" class="carousel-dot" aria-controls="i-one"></button><button type="button" class="carousel-dot" aria-controls="i-two"></button></div>
    <output class="carousel-status"></output>
  </div>`
  const page = dom(markup.replace('>Atlas<', `>${inner}<`))
  const root = page.one<HTMLElement>('.carousel-view')
  const nested = page.one<HTMLElement>('#inner')
  const within = carousel(nested)
  const handle = carousel(root)
  const marked = () => [...nested.querySelectorAll('.carousel-dot')].map(dot => dot.getAttribute('aria-current'))
  assert.deepEqual(marked(), ['true', null], 'the outer one leaves the inner dots alone')
  assert.equal(nested.querySelector('.carousel-status')!.textContent, '1 of 2')
  page.click(nested.querySelector('.carousel-next'))
  assert.equal(within.value, 'i-two', 'the inner buttons are its own, though they stand in a slide')
  assert.equal(handle.value, 'atlas')
  const next = [...root.querySelectorAll('.carousel-next')].find(each => !nested.contains(each))
  page.click(next)
  assert.equal(handle.value, 'borealis', 'next goes to the next slide of the outer one')
  assert.deepEqual(marked(), [null, 'true'])
  assert.equal(nested.querySelector('.carousel-status')!.textContent, '2 of 2')
  assert.deepEqual(page.errors, [])
})

test('carousel: when the current slide goes, the one that takes its place is current and next keeps its focus', async () => {
  let answer: (entries: any[]) => void = () => {}
  ;(globalThis as any).IntersectionObserver = class {
    constructor(callback: (entries: any[]) => void) { answer = callback }
    observe() {}
    disconnect() {}
    takeRecords() { return [] }
  }
  try {
    const { handle, one, all, next, previous, current, document, heard } = setup({ value: 'borealis' })
    next.focus()
    one('#s-borealis').remove()
    await new Promise(resolve => setTimeout(resolve, 0))
    assert.equal(handle.value, 'cirrus')
    assert.equal(current(), 2)
    assert.equal(previous.disabled, false, 'there is a slide before it')
    assert.equal(document.activeElement, previous, 'the last slide is current, so next hands its focus to previous')
    // The browser shows another than the one that took the place: the observer has the last word.
    answer(all('.carousel-slide').map((target, index) => ({ target, intersectionRatio: index === 0 ? 1 : 0 })))
    assert.equal(handle.value, 'atlas')
    assert.deepEqual(heard, [], 'the reader changed nothing')
  } finally {
    delete (globalThis as any).IntersectionObserver
  }
})
