/**
 * Carousel: the slide in view, and the page's own controls that move the track.
 *
 * The track (`carousel`) is still a scroll container that snaps; this script never moves a slide or sets a
 * position. It watches which slide is most in view with an IntersectionObserver (among slides equally in
 * view, the current one, or else the first in the DOM order), and once a scroll has come to rest (`scrollend`,
 * or a pause in `scroll` where the browser has no `scrollend`) that slide is the current one. The current slide's dot
 * (`carousel-dot`) is marked `aria-current="true"`; previous and next (`carousel-previous`,
 * `carousel-next`) are disabled at the first and the last slide, where there is nowhere to go.
 *
 * Previous and next go to the slide before and after the current one, a dot to its slide, and setting the
 * returned function's `value` to its slide; each asks the platform to scroll the slide into view at its own
 * snap alignment, at once when the reader asks for reduced motion. Several slides may be in view; there is
 * still one current slide, and the others are not hidden.
 *
 * A slide stands for its `data-value`, or its `id`. A dot names its slide with `aria-controls`. The value
 * follows its slide, not its place, so a slide added before it does not change what is current. A change the
 * reader makes dispatches a bubbling `input` and `change` from the root; setting `value` dispatches nothing.
 * The carousel never moves by itself.
 *
 * A page that runs no script writes previous and next as links inside each slide, to the slides beside it. They
 * are the browser's to follow and this script leaves them alone: it is the scroll they make that names the
 * current slide, as a swipe's does.
 *
 * A thumbnail (`carousel-thumbnail`) names its slide as a dot does, or as a link to it (`href="#id"`). The
 * current one is marked `aria-current="true"`, is the one thumbnail in the tab order and is kept in view in its
 * strip; the arrow keys, Home and End walk the strip and show each picture as they reach it. A press on a
 * thumbnail that is a link moves the track alone: the page stays where it is and the address does not change.
 * A control anywhere else on the page that names a slide in `aria-controls`, such as the button of a picture
 * that opens the set in a lightbox, goes to that slide too.
 *
 * In a view the arrow keys step a slide at a time from the track and from the view's own buttons and dots,
 * and Home and End on the track go to the first and the last slide. A `carousel-status` is told which slide of
 * how many is current, in the words `status` returns, and the words of the last slide (`--carousel-status-widest`),
 * whose width the stylesheet holds it at. The pictures of the current slide and of the one on
 * either side of it that wait with `loading="lazy"` are loaded, so the next picture is there before it is
 * asked for, and no other is fetched early. A track that was not rendered when a slide was chosen, in a dialog
 * that was closed, shows that slide at once when it appears.
 */
import { pressed, treeOf } from './internal.js'

/**
 * @typedef {object} CarouselOptions
 * @property {string} [value] The slide to show first: its `data-value` or `id`.
 * @property {(index: number, count: number, slide: HTMLElement) => string} [status] What a `carousel-status`
 *   says: the current slide's place, from 1, among how many. `3 of 8` unless it is given.
 */

/**
 * Whether `scrollIntoView()` can be kept to the nearest scroll container. A browser that knows the option
 * reads it from the dictionary; on an element outside the document nothing scrolls.
 * @param {Document} document
 */
function contained(document) {
  let read = false
  try {
    document.createElement('div').scrollIntoView(/** @type {ScrollIntoViewOptions} */ ({ get container() { read = true; return 'nearest' } }))
  } catch { /* An environment with no layout has nothing to scroll. */ }
  return read
}

/**
 * Words as a CSS string, for a custom property that a pseudo-element's `content` reads.
 * @param {string} words
 */
const quoted = (words) => `"${words.replace(/[\\"]/g, '\\$&').replace(/\s+/g, ' ')}"`

/** @type {WeakMap<Element, AbortController>} */
const attached = new WeakMap()

/**
 * @param {HTMLElement} root The element with the `carousel-view` class, or a `carousel` track on its own.
 * @param {CarouselOptions} [options]
 * @returns {(() => void) & { value: string | null }} Removes the listeners and the observers. Its `value` is
 *   the current slide.
 */
export function carousel(root, options = {}) {
  // Listen for how the reader acts from now on, so the first focus this moves already knows whether it was a press.
  pressed(root.ownerDocument)
  attached.get(root)?.abort()
  const controller = new AbortController()
  const { signal } = controller
  attached.set(root, controller)

  const track = /** @type {HTMLElement | null} */ (root.classList.contains('carousel') ? root : root.querySelector('.carousel'))
  /** @type {string | null} */
  let current = null
  /** Where the current slide stood among the slides, for when it goes. */
  let place = 0
  /** Whether the current slide only took the place of one that went: the observer then says which is in view. */
  let guessed = false

  const detach = /** @type {(() => void) & { value: string | null }} */ (Object.defineProperty(() => controller.abort(), 'value', {
    enumerable: true,
    get: () => current,
    set: (/** @type {string | null} */ next) => {
      // A root with no track returned before the slides could be read: there is nothing to go to.
      if (!track) return
      const slide = next === null ? null : find(next)
      if (!slide || key(slide) === current) return
      go(slide)
      commit(key(slide), false)
    }
  }))
  signal.addEventListener('abort', () => { if (attached.get(root) === controller) attached.delete(root) })
  if (!track) return detach

  /** @param {Element} slide */
  const key = (slide) => slide.getAttribute('data-value') ?? slide.id
  const slides = () => /** @type {HTMLElement[]} */ ([...track.querySelectorAll('.carousel-slide')].filter((slide) => !(/** @type {HTMLElement} */ (slide)).hidden && slide.closest('.carousel') === track))
  /**
   * The parts of this view, without those of a carousel inside one of its slides, which has its own script.
   * @param {string} name
   */
  const parts = (name) => /** @type {HTMLElement[]} */ ([...root.querySelectorAll(name)]).filter((each) => {
    const view = each.closest('.carousel-view')
    return !view || view === root || !track.contains(view)
  })
  /** @param {string} value */
  const find = (value) => slides().find((slide) => key(slide) === value) ?? null
  const dots = () => /** @type {HTMLButtonElement[]} */ (parts('.carousel-dot'))
  const thumbnails = () => parts('.carousel-thumbnail')
  /**
   * The slide a control names: in `aria-controls`, or as a link to it.
   * @param {Element} control
   */
  const named = (control) => {
    let id = control.getAttribute('aria-controls')
    if (id === null) {
      // A link to a place on this page, as it is written or as the browser resolved it.
      const href = control.getAttribute('href') ?? ''
      const { href: resolved = '', hash = '' } = /** @type {Partial<HTMLAnchorElement>} */ (control)
      const here = href.startsWith('#') ? href : hash && resolved.split('#')[0] === root.ownerDocument.URL.split('#')[0] ? hash : ''
      if (here.length > 1) try { id = decodeURIComponent(here.slice(1)) } catch { id = here.slice(1) }
    }
    return id ? slides().find((slide) => slide.id === id) ?? null : null
  }
  const status = options.status ?? ((/** @type {number} */ index, /** @type {number} */ count) => `${index} of ${count}`)
  /** Whether the track is drawn: unknown until the first measure. A track in a closed dialog is not. */
  /** @type {boolean | null} */
  let rendered = null
  /** Whether a strip can be scrolled without the page: asked once, the first time a thumbnail is followed. */
  /** @type {boolean | null} */
  let keeps = null
  // The view's own buttons, which stand outside the slides. A previous or next inside a slide is a link to the
  // slide beside it, for a page that runs no script: the browser follows it, and it is never disabled.
  const own = (/** @type {string} */ name) => /** @type {HTMLButtonElement | null} */ (parts(name).find((each) => !track.contains(each)) ?? null)
  const previous = own('.carousel-previous')
  const next = own('.carousel-next')

  /** How much of each slide is in view, from the observer. */
  /** @type {Map<Element, number>} */
  const seen = new Map()

  /**
   * The slide most in view. Among equals the current one stays, so a slide chosen while several are in view,
   * such as the last of a track that ends with three in view, is still current once the track comes to rest;
   * otherwise the first in the DOM order.
   */
  function primary() {
    let best = /** @type {HTMLElement | null} */ (null)
    let most = 0
    for (const slide of slides()) {
      const ratio = seen.get(slide) ?? 0
      if (ratio > most + .001) {
        best = slide
        most = ratio
      }
    }
    const held = current === null ? null : find(current)
    return best && held && (seen.get(held) ?? 0) >= most - .001 ? held : best
  }

  /** Mark the dots and the buttons for the current slide. */
  function paint() {
    const all = slides()
    const at = all.findIndex((slide) => key(slide) === current)
    if (at !== -1) place = at
    for (const dot of dots()) {
      const slide = all.find((each) => each.id && each.id === dot.getAttribute('aria-controls'))
      if (slide && key(slide) === current) dot.setAttribute('aria-current', 'true')
      else dot.removeAttribute('aria-current')
    }
    // The current thumbnail is the one in the tab order; the arrow keys reach the others. While none is
    // current, each of them keeps its own place in it.
    const strip = thumbnails()
    const chosen = strip.find((thumbnail) => { const slide = named(thumbnail); return slide !== null && key(slide) === current })
    for (const thumbnail of strip) {
      if (thumbnail === chosen) thumbnail.setAttribute('aria-current', 'true')
      else thumbnail.removeAttribute('aria-current')
      if (chosen) thumbnail.tabIndex = thumbnail === chosen ? 0 : -1
      else thumbnail.removeAttribute('tabindex')
    }
    // Words are written only when they change, so a region that announces itself says each slide once.
    const shown = all[at]
    if (shown) {
      const words = status(at + 1, all.length, shown)
      // The last slide's words are the longest a count writes. The stylesheet holds the badge at their width, so
      // going from "9 of 10" to "10 of 10" does not change its size.
      const widest = quoted(status(all.length, all.length, /** @type {HTMLElement} */ (all.at(-1))))
      for (const each of parts('.carousel-status')) {
        if (each.textContent !== words) {
          // Words a framework rendered are one text node, which it goes on writing to: the words go into it.
          const only = each.childNodes.length === 1 ? each.firstChild : null
          if (only && only.nodeType === 3) only.nodeValue = words
          else each.textContent = words
        }
        const held = /** @type {HTMLElement} */ (each).style
        if (held && held.getPropertyValue('--carousel-status-widest') !== widest) held.setProperty('--carousel-status-widest', widest)
      }
    }
    if (rendered) near(all, at)
    // At an end, the button that has nowhere to go is disabled; focus it held moves to the other one.
    const limit = (/** @type {HTMLButtonElement | null} */ button, /** @type {boolean} */ reached, /** @type {HTMLButtonElement | null} */ other) => {
      if (!button || button.disabled === reached) return
      // The other button stands beside it: focus moves there without scrolling the page, as a popover gives it back.
      // After a press it moves without the keyboard's ring, which Safari would draw on it after a tap; after a key
      // the browser draws the ring where focus went.
      if (reached && treeOf(root).activeElement === button) (other && !other.disabled ? other : track)?.focus(/** @type {FocusOptions} */ ({ preventScroll: true, ...(pressed(root.ownerDocument) ? { focusVisible: false } : {}) }))
      button.disabled = reached
    }
    limit(previous, at <= 0, next)
    limit(next, at === -1 || at >= all.length - 1, previous)
  }

  /**
   * Make a slide the current one.
   * @param {string | null} value @param {boolean} said Whether the reader made the change, which is told.
   */
  function commit(value, said) {
    if (value === current) return paint()
    current = value
    paint()
    follow()
    if (!said) return
    root.dispatchEvent(new Event('input', { bubbles: true }))
    root.dispatchEvent(new Event('change', { bubbles: true }))
  }

  /**
   * The pictures of the current slide and of the one on either side of it stop waiting to be scrolled to.
   * @param {HTMLElement[]} all @param {number} at
   */
  function near(all, at) {
    if (at === -1) return
    for (const slide of [all[at - 1], all[at], all[at + 1]]) {
      for (const picture of slide?.querySelectorAll('[loading="lazy"]') ?? []) picture.setAttribute('loading', 'eager')
    }
  }

  const still = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

  /**
   * Keep the current thumbnail in view in its strip. Where the browser can scroll the strip alone it is asked
   * to; elsewhere the call could move the page to a strip the reader is not looking at, so the strip is moved
   * by what the thumbnail lacks, clear of the strip's scroll padding.
   */
  function follow() {
    const thumbnail = thumbnails().find((each) => each.getAttribute('aria-current') === 'true')
    if (!thumbnail) return
    const behavior = still() ? 'instant' : 'smooth'
    keeps ??= contained(root.ownerDocument)
    if (keeps) {
      thumbnail.scrollIntoView(/** @type {ScrollIntoViewOptions} */ ({ behavior, block: 'nearest', inline: 'nearest', container: 'nearest' }))
      return
    }
    const strip = thumbnail.closest('.carousel-thumbnails')
    if (!strip || typeof strip.scrollBy !== 'function') return
    const box = strip.getBoundingClientRect()
    const place = thumbnail.getBoundingClientRect()
    const style = getComputedStyle(strip)
    /** @param {string} side */
    const room = (side) => parseFloat(style.getPropertyValue(`scroll-padding-${side}`)) || 0
    /** @param {number} start @param {number} end @param {number} from @param {number} to */
    const lack = (start, end, from, to) => start < from ? start - from : end > to ? end - to : 0
    const left = lack(place.left, place.right, box.left + room('left'), box.right - room('right'))
    const top = lack(place.top, place.bottom, box.top + room('top'), box.bottom - room('bottom'))
    if (left || top) strip.scrollBy({ left, top, behavior })
  }

  /**
   * Scroll a slide into view at its own snap alignment, through the platform.
   * @param {HTMLElement} slide @param {boolean} [now] Jump instead of gliding, as for the first slide.
   */
  function go(slide, now = false) {
    const vertical = track && getComputedStyle(track).flexDirection.startsWith('column')
    // `scroll-snap-align` names the block axis first and the inline axis second; one value is both. A track that
    // scrolls down snaps on the first, one that scrolls across on the last.
    const values = (getComputedStyle(slide).scrollSnapAlign || 'start').split(' ')
    const align = /** @type {ScrollLogicalPosition} */ (((vertical ? values[0] : values.at(-1)) || 'start').replace('none', 'start'))
    slide.scrollIntoView(/** @type {ScrollIntoViewOptions} */ ({
      behavior: now || still() ? 'instant' : 'smooth',
      block: vertical ? align : 'nearest',
      inline: vertical ? 'nearest' : align,
      // Where the browser has it, only the track scrolls, never the page around it.
      container: 'nearest'
    }))
  }

  /** @param {number} step */
  const turn = (step) => {
    const all = slides()
    const at = all.findIndex((slide) => key(slide) === current)
    const to = all[Math.max(0, Math.min(all.length - 1, (at === -1 ? 0 : at) + step))]
    if (!to) return
    go(to)
    commit(key(to), true)
  }
  previous?.addEventListener('click', () => turn(-1), { signal })
  next?.addEventListener('click', () => turn(1), { signal })
  /** @param {HTMLElement} slide */
  const show = (slide) => {
    go(slide)
    commit(key(slide), true)
  }
  root.addEventListener('click', (event) => {
    const control = /** @type {Element} */ (event.target).closest('.carousel-dot, .carousel-thumbnail')
    const slide = control && named(control)
    if (!slide) return
    // A thumbnail that is a link is followed by the browser where no script runs. Here the track moves alone,
    // unless the reader asked for the link itself, in a new tab or a new window.
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    if (control.matches('a')) event.preventDefault()
    show(slide)
  }, { signal })
  // A control outside the view that names a slide: the button of a picture that opens the set in a lightbox.
  // It is heard before its own action runs, so a dialog it opens appears at that slide.
  root.ownerDocument.addEventListener('click', (event) => {
    const control = /** @type {Element | null} */ (/** @type {Element} */ (event.target).closest?.('[aria-controls]'))
    if (!control || root.contains(control)) return
    const slide = named(control)
    if (slide) show(slide)
  }, { signal, capture: true })

  root.addEventListener('keydown', (event) => {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return
    const target = /** @type {HTMLElement} */ (event.target)
    const thumbnail = /** @type {HTMLElement | null} */ (target.closest('.carousel-thumbnail'))
    // The keys of the track, of the view's own buttons and dots and of a thumbnail; what a slide holds keeps its own.
    if (!thumbnail && target !== track && !target.closest('.carousel-dot') && target !== previous && target !== next) return
    const rtl = getComputedStyle(root).direction === 'rtl'
    const vertical = getComputedStyle(track).flexDirection.startsWith('column')
    const before = thumbnail ? ['ArrowUp', rtl ? 'ArrowRight' : 'ArrowLeft'] : [vertical ? 'ArrowUp' : rtl ? 'ArrowRight' : 'ArrowLeft']
    const after = thumbnail ? ['ArrowDown', rtl ? 'ArrowLeft' : 'ArrowRight'] : [vertical ? 'ArrowDown' : rtl ? 'ArrowLeft' : 'ArrowRight']
    const ends = thumbnail || target === track
    const all = slides()
    const at = all.findIndex((slide) => key(slide) === current)
    /** @type {HTMLElement | undefined} */
    let to
    if (before.includes(event.key)) to = all[at - 1] ?? all[0]
    else if (after.includes(event.key)) to = all[at + 1] ?? all.at(-1)
    else if (ends && event.key === 'Home') to = all[0]
    else if (ends && event.key === 'End') to = all.at(-1)
    else return
    event.preventDefault()
    if (!to || key(to) === current) return
    show(to)
    // The strip is walked: focus goes with the picture, to the thumbnail that is now the one in the tab order.
    if (thumbnail) thumbnails().find((each) => each.getAttribute('aria-current') === 'true')?.focus({ preventScroll: true })
  }, { signal })

  /** @type {IntersectionObserver | null} */
  let observer = null

  /**
   * A scroll has come to rest: the slide most in view is the current one. The observer measures in the rendering
   * of the frame after the scroll ends, after that frame's animation callbacks, so this waits two frames and
   * takes what the observer has not yet delivered.
   */
  const settle = () => requestAnimationFrame(() => requestAnimationFrame(() => {
    if (signal.aborted) return
    for (const entry of observer?.takeRecords() ?? []) seen.set(entry.target, entry.intersectionRatio)
    const slide = primary()
    if (slide) commit(key(slide), true)
    else paint()
  }))
  if ('onscrollend' in /** @type {object} */ (track)) {
    track.addEventListener('scrollend', settle, { signal })
  } else {
    let timer = 0
    track.addEventListener('scroll', () => {
      clearTimeout(timer)
      timer = setTimeout(settle, 150)
    }, { signal, passive: true })
    signal.addEventListener('abort', () => clearTimeout(timer))
  }

  if (typeof IntersectionObserver === 'function') {
    observer = new IntersectionObserver((entries) => {
      for (const entry of entries) seen.set(entry.target, entry.intersectionRatio)
      if (current === null || guessed) {
        guessed = false
        const slide = primary()
        if (slide) commit(key(slide), false)
      } else {
        paint()
      }
    }, { root: track, threshold: [0, .25, .5, .75, .99, 1] })
    const watching = observer
    const watch = () => {
      watching.disconnect()
      seen.clear()
      for (const slide of slides()) watching.observe(slide)
    }
    watch()
    signal.addEventListener('abort', () => watching.disconnect())
    // Slides that come and go, added or removed, or shown and hidden with `hidden`: watch the new set, and keep
    // the current one if it is still there. What changes inside a slide is not the set.
    if (typeof MutationObserver === 'function') {
      const mutations = new MutationObserver((records) => {
        if (!records.some((record) => record.target === track || (record.type === 'attributes' && /** @type {Element} */ (record.target).classList.contains('carousel-slide')))) return
        watch()
        if (current !== null && !find(current)) {
          // The slide that took its place is the one in view: with none current, both buttons would be disabled until
          // the observer answers, and the one that has focus would lose it.
          const all = slides()
          const after = all[Math.min(place, all.length - 1)]
          current = after ? key(after) : null
          guessed = true
        }
        paint()
      })
      mutations.observe(track, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] })
      signal.addEventListener('abort', () => mutations.disconnect())
    }
  }

  // A track that was not drawn when its slide was chosen, in a dialog that was closed, shows that slide at once
  // as it appears: the observer is heard after layout and before the frame is painted. The first measure only
  // says whether the track is drawn, since a track that is there from the start is already where it should be.
  if (typeof ResizeObserver === 'function') {
    const sized = new ResizeObserver(([entry]) => {
      const now = !!entry && entry.contentRect.width > 0 && entry.contentRect.height > 0
      const appeared = now && rendered === false
      rendered = now
      if (!now) return
      const all = slides()
      const at = all.findIndex((slide) => key(slide) === current)
      const held = all[at]
      if (appeared && held) go(held, true)
      near(all, at)
    })
    sized.observe(track)
    signal.addEventListener('abort', () => sized.disconnect())
  } else {
    rendered = true
  }

  const first = options.value ? find(options.value) : null
  if (first) {
    go(first, true)
    current = key(first)
  } else {
    const all = slides()
    current = all.length ? key(all[0]) : null
  }
  paint()
  return detach
}
