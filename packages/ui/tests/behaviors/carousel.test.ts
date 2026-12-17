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
