/**
 * Range: keeps the two thumbs of a range a distance apart.
 *
 * The two inputs stay native range inputs: their keys, their dragging, their `min`, `max` and `step` and their
 * values in the form are the platform's. Without this script the thumbs may cross, and the stylesheet still
 * fills between them. With it, `range-start` never passes `range-end`: when the reader moves one thumb closer
 * to the other than `distance`, the moved thumb stops there, so the start is always the lower value. It
 * corrects the value in the `input` it is moved with, before that event reaches the inputs or anything
 * around the range, so every listener reads the corrected pair and the thumb never shows the value it was
 * refused. The thumb that stands still is never pushed.
 *
 * Where both thumbs stand at the greatest value the end can go no further and the start lies under it. The
 * stylesheet brings the start forward from its thumb's timeline; a browser that runs none, such as Safari, is
 * told by `--range-front` on the root, or the pointer could never part the two again.
 *
 * Dragging is never the only way. A lone slider answers a press on its track, and two laid over each other cannot:
 * only their thumbs take the pointer. The script answers it for them. A press on the track brings the nearest thumb
 * there, as far as the other allows, and gives it focus; the input says `input` and `change` as when it is dragged.
 *
 * The distance is in the inputs' own units. Give a multiple of their `step`: the value is written and the
 * input rounds it to its step, so the thumb stops at the closest step that keeps the distance.
 */

import { afterReset, write } from './internal.js'

/** @type {WeakMap<Element, AbortController>} */
const attached = new WeakMap()

/**
 * @param {HTMLElement} root The element with the `range` class, holding a `range-start` and a `range-end`.
 * @param {{ distance?: number }} [options] `distance`: how close the two values may come, in the inputs'
 *   units. 0 by default: the thumbs may meet but not cross.
 * @returns {() => void} Removes the listener.
 */
export function range(root, { distance = 0 } = {}) {
  attached.get(root)?.abort()
  const controller = new AbortController()
  const { signal } = controller
  attached.set(root, controller)
  const detach = () => controller.abort()

  const start = /** @type {HTMLInputElement | null} */ (root.querySelector('.range-start'))
  const end = /** @type {HTMLInputElement | null} */ (root.querySelector('.range-end'))
  if (!start || !end) return detach
  const gap = Math.max(0, Number(distance) || 0)

  /** Bring the start's thumb forward while it stands at the greatest value, where the end cannot leave it. */
  const front = () => {
    const most = Number(start.max === '' ? 100 : start.max)
    const step = start.step === 'any' ? 0 : Number(start.step) || 1
    const value = Number(start.value)
    if (value >= most || value > most - step) root.style.setProperty('--range-front', '2')
    else root.style.removeProperty('--range-front')
  }
  front()
  afterReset(start.form, signal, front)
  signal.addEventListener('abort', () => root.style.removeProperty('--range-front'))

  /** @param {HTMLInputElement} moved */
  const keep = (moved) => {
    if (Number(end.value) - Number(start.value) >= gap) return
    if (moved === start) {
      write(start, String(Number(end.value) - gap))
      // Rounded to its step, the value may have come back up past the limit: one step down keeps the distance.
      if (Number(end.value) - Number(start.value) < gap && Number(start.value) > Number(start.min || 0)) start.stepDown()
    } else {
      write(end, String(Number(start.value) + gap))
      if (Number(end.value) - Number(start.value) < gap && Number(end.value) < Number(end.max || 100)) end.stepUp()
    }
  }

  // In the capture phase, so the value is corrected before the input itself, or anything else, hears it.
  root.addEventListener('input', (event) => {
    const moved = /** @type {HTMLInputElement} */ (event.target)
    if (moved !== start && moved !== end) return
    keep(moved)
    front()
  }, { capture: true, signal })

  // The track takes no pointer of its own, so a press on it lands on the root. A thumb dragged past where it may go
  // and let go there ends in a click on the root too: only a press that began on the track is one.
  let began = false
  root.addEventListener('pointerdown', (event) => { began = event.target === root }, { signal })
  root.addEventListener('click', (event) => {
    if (event.target !== root || !event.detail || !began) return
    began = false
    const inputs = [start, end].filter((input) => !input.disabled)
    if (!inputs.length) return
    const box = start.getBoundingClientRect()
    // Inside its padding an input is as tall as its thumb, whose middle runs from half a thumb inside one end to half
    // a thumb inside the other. A page that is scaled scales them all.
    const style = getComputedStyle(start)
    const scale = start.offsetWidth ? box.width / start.offsetWidth : 1
    const thumb = (parseFloat(style.height) || box.height) * scale
    const from = box.left + (parseFloat(style.paddingLeft) || 0) * scale
    const run = box.right - (parseFloat(style.paddingRight) || 0) * scale - from - thumb
    if (!(run > 0)) return
    const across = Math.min(1, Math.max(0, (event.clientX - from - thumb / 2) / run))
    const least = Number(start.min || 0)
    const share = getComputedStyle(root).direction === 'rtl' ? 1 - across : across
    const value = least + share * (Number(start.max === '' ? 100 : start.max) - least)
    const away = (/** @type {HTMLInputElement} */ input) => Math.abs(Number(input.value) - value)
    // Where the thumbs stand together, the side of them that was pressed says which one goes.
    const near = inputs.length === 1 ? inputs[0] : away(start) === away(end) ? (value < Number(start.value) ? start : end) : away(start) < away(end) ? start : end
    const before = near.value
    // The input rounds it to its step; one that takes any value is spared the tail of a division.
    write(near, String(Math.round(value * 1e6) / 1e6))
    keep(near)
    near.focus(/** @type {FocusOptions} */ ({ preventScroll: true, focusVisible: false }))
    if (near.value === before) return
    near.dispatchEvent(new Event('input', { bubbles: true }))
    near.dispatchEvent(new Event('change', { bubbles: true }))
  }, { signal })

  return detach
}
