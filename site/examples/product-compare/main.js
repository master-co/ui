/**
 * Products side by side. The whole table is in the markup. A narrow table shows its first two columns, and a
 * list stands where each name would: choosing a product there trades places with the column that holds it, so
 * the two in view are never the same. Rows on which every product in view agrees take a quieter ink, and the
 * switch leaves them out. "Add to cart" says so on the button for a moment. Nothing is sent. Returns the
 * function that stops it and puts everything back.
 */
export function mount(root) {
  const controller = new AbortController()
  const { signal } = controller
  const picks = [...root.querySelectorAll('[data-compare-pick]')]
  const facts = [...root.querySelectorAll('[data-compare-fact]')]
  const only = root.querySelector('[data-compare-only]')
  const none = root.querySelector('[data-compare-none]')
  const status = root.querySelector('[data-compare-status]')
  const names = [...picks[0].options].map((option) => option.text)
  /** Which product stands in each column, by its place in the lists. */
  const order = names.map((_, index) => index)
  /** A button says "Added" for a moment; the timers are kept to be stopped. */
  const timers = new Map()
  let count = 0

  const column = (index) => [...root.querySelectorAll(`[data-compare-column="${index}"]`)]

  /** The contents of two columns change places; the cells, and the lists in the headings, stay. */
  function trade(from, to) {
    const there = column(to)
    column(from).forEach((cell, index) => {
      const mine = [...cell.childNodes]
      cell.replaceChildren(...there[index].childNodes)
      there[index].replaceChildren(...mine)
    })
    ;[order[from], order[to]] = [order[to], order[from]]
    picks.forEach((pick, index) => { pick.selectedIndex = order[index] })
  }

  /** A row is the same when the columns in view say the same, two on a phone and all of them on a desktop. */
  function mark() {
    let differ = 0
    for (const row of facts) {
      row.hidden = false
      const words = [...row.querySelectorAll('[data-compare-column]')].filter((cell) => cell.checkVisibility()).map((cell) => cell.textContent)
      const same = new Set(words).size === 1
      row.toggleAttribute('data-same', same)
      row.hidden = same && only.checked
      if (!same) differ += 1
    }
    none.hidden = !only.checked || differ > 0
    return differ
  }

  picks.forEach((pick, index) => pick.addEventListener('change', () => {
    const from = order.indexOf(pick.selectedIndex)
    trade(index, from)
    mark()
    // The other list changed too: only then is there something to say that the list itself does not.
    if (from < picks.length) status.textContent = `They changed places: ${names[order[0]]}, then ${names[order[1]]}.`
  }, { signal }))
  only.addEventListener('change', () => {
    const differ = mark()
    status.textContent = only.checked ? `${differ} of ${facts.length} facts differ.` : `All ${facts.length} facts are shown.`
  }, { signal })
  root.addEventListener('click', (event) => {
    const add = event.target.closest('[data-compare-add]')
    if (!add) return
    count += 1
    status.textContent = `One ${add.dataset.compareAdd} added. ${count} ${count === 1 ? 'item' : 'items'} in your cart.`
    add.textContent = 'Added'
    clearTimeout(timers.get(add))
    timers.set(add, setTimeout(() => { add.textContent = 'Add to cart' }, 1600))
  }, { signal })

  // The columns in view change with the room, and with them what they have in common.
  const observer = new ResizeObserver(mark)
  observer.observe(root)

  return () => {
    controller.abort()
    observer.disconnect()
    for (const [button, timer] of timers) {
      clearTimeout(timer)
      button.textContent = 'Add to cart'
    }
    order.forEach((_, index) => { if (order[index] !== index) trade(index, order.indexOf(index)) })
    only.checked = false
    mark()
    status.textContent = ''
  }
}
