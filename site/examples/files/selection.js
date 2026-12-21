/** The selection: each checkbox and its row, ranges with Shift, the box that selects all, and the bar that acts on it. */
export function selection(app) {
  const { signal, page, the, part, region, body, tiles, bar, title, state } = app

  /** Write the selection where it shows: each checkbox and row, the box that selects all, and the bar. */
  function select(announce = false) {
    const ids = app.selectable()
    for (const id of state.selected) if (!ids.includes(id)) state.selected.delete(id)
    for (const node of [...body.children, ...tiles.children]) {
      const box = part(node, 'select')
      if (!box) continue
      const on = state.selected.has(node.dataset.id)
      box.checked = on
      // Selection is said twice on purpose: on the row, where the table draws it, and by the checkbox.
      if (node.matches('tr')) on ? node.setAttribute('aria-selected', 'true') : node.removeAttribute('aria-selected')
    }
    const all = the('all')
    all.checked = ids.length > 0 && state.selected.size === ids.length
    all.indeterminate = state.selected.size > 0 && state.selected.size < ids.length
    all.disabled = !ids.length
    bar.hidden = !state.selected.size
    the('selected').textContent = `${state.selected.size} selected`
    const trash = state.at.place === 'trash'
    for (const button of bar.querySelectorAll('[data-live]')) button.hidden = trash
    for (const button of bar.querySelectorAll('[data-trashed]')) button.hidden = !trash
    if (announce) app.say(state.selected.size ? `${state.selected.size} selected` : 'Selection cleared')
  }

  /** Select or unselect one item, or with Shift every item from the one chosen last to this one. */
  function pick(id, on, range) {
    const ids = app.selectable()
    const from = ids.indexOf(state.anchor)
    const to = ids.indexOf(id)
    const span = range && from > -1 ? ids.slice(Math.min(from, to), Math.max(from, to) + 1) : [id]
    for (const each of span) on ? state.selected.add(each) : state.selected.delete(each)
    state.anchor = id
    select(true)
  }

  function clear() {
    if (!state.selected.size) return
    const inBar = bar.contains(page.activeElement)
    state.selected.clear()
    select(true)
    // The bar leaves with the selection; focus goes back to the list it acted on.
    if (inBar) (region.querySelector('[data-part="select"]') ?? title).focus()
  }

  the('all').addEventListener('change', (event) => {
    state.selected = new Set(event.target.checked ? app.selectable() : [])
    select(true)
  }, { signal })

  Object.assign(app, { select, pick, clear })
}
