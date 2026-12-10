/**
 * Navbar: keeps a sticky navbar in sight while a phone's keyboard is open.
 *
 * Safari on a phone does not shrink the page for its keyboard. Near the end of a long form, where the page cannot
 * scroll any further, it pans the part of the page that can be seen down inside the page instead, and a bar that
 * sticks to the top of the page is left above the screen while the reader types. `navbar(root)` writes how far
 * that part has panned to `--navbar-offset` on the bar, which the bar's `top` adds, so it stays at the top of what
 * can be seen. It is written only while the page is at its own size: a reader who zooms in to read moves past the
 * bar as on any page. Nothing has panned in most browsers, at rest or with a keyboard open, so the property stays
 * unset and the bar keeps to the top of the page.
 *
 * It is for a navbar that sticks to the top of the page. A bar that sticks inside a region that scrolls by itself
 * is not left behind by the pan, and needs nothing.
 */

/** @type {WeakMap<Element, AbortController>} */
const attached = new WeakMap()

/**
 * @param {HTMLElement} root The element with the `navbar` class.
 * @returns {() => void} Removes the listeners and the offset it wrote.
 */
export function navbar(root) {
  attached.get(root)?.abort()
  const controller = new AbortController()
  const { signal } = controller
  attached.set(root, controller)
  const view = root.ownerDocument.defaultView?.visualViewport
  let frame = 0

  const write = () => {
    frame = 0
    const offset = view && Math.abs(view.scale - 1) < .01 ? Math.max(0, Math.round(view.offsetTop)) : 0
    if (offset) root.style.setProperty('--navbar-offset', `${offset}px`)
    else root.style.removeProperty('--navbar-offset')
  }
  // The visible part moves on every frame of a pan: the bar follows once a frame.
  const later = () => { if (!frame) frame = requestAnimationFrame(write) }

  if (view) {
    view.addEventListener('resize', later, { signal })
    view.addEventListener('scroll', later, { signal })
    write()
  }

  signal.addEventListener('abort', () => {
    if (frame) cancelAnimationFrame(frame)
    root.style.removeProperty('--navbar-offset')
    if (attached.get(root) === controller) attached.delete(root)
  })
  return () => controller.abort()
}
