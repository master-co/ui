/**
 * Dock: Escape puts away the label over a tile.
 *
 * The label of the tile under the pointer or with the focus lies over what the page has above the dock, and the
 * stylesheet alone can only take it away with the pointer. `dock(root)` lets a reader press Escape instead, wherever
 * the focus is, and read what is under it: it writes `--dock-label: 0` on the tile, which the label's size and ink
 * read, until the pointer and the focus have left the tile. The name stays in the page for a screen reader.
 */

/** @type {WeakMap<Element, AbortController>} */
const attached = new WeakMap()

/**
 * @param {HTMLElement} root The element with the `dock` class.
 * @returns {() => void} Removes the listeners and shows the labels again.
 */
export function dock(root) {
  attached.get(root)?.abort()
  const controller = new AbortController()
  const { signal } = controller
  attached.set(root, controller)
  /** @type {Set<HTMLElement>} The tiles whose label was put away. */
  const quiet = new Set()

  const back = (/** @type {HTMLElement} */ tile) => {
    tile.style.removeProperty('--dock-label')
    quiet.delete(tile)
  }

  root.ownerDocument.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || event.defaultPrevented) return
    const tiles = /** @type {HTMLElement[]} */ ([...root.querySelectorAll('.dock-item:is(:hover, :focus-visible)')]).filter((tile) => !quiet.has(tile) && tile.querySelector('.dock-label'))
    if (!tiles.length) return
    // The Escape that puts a label away closes nothing around the dock.
    event.preventDefault()
    for (const tile of tiles) {
      tile.style.setProperty('--dock-label', '0')
      quiet.add(tile)
    }
  }, { signal })

  const left = (/** @type {Event} */ event) => {
    for (const tile of quiet) if (event.target === tile && !tile.matches(event.type === 'pointerleave' ? ':focus-visible' : ':hover')) back(tile)
  }
  root.addEventListener('pointerleave', left, { capture: true, signal })
  root.addEventListener('focusout', left, { signal })

  signal.addEventListener('abort', () => {
    for (const tile of quiet) back(tile)
    if (attached.get(root) === controller) attached.delete(root)
  })
  return () => controller.abort()
}
