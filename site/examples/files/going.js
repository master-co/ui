import { root as home } from './data.js'

/** Going somewhere: opening a folder or a place, and the order, the search and the view of what is listed there. */
export function going(app) {
  const { root, signal, view, the, store, later, table, title, drawer, search, state, unreliable } = app

  /** Open a folder or a place. The list is asked for, so it is busy for a moment, and the heading takes focus when it arrives. */
  function go(at, { step = true, settle = true } = {}) {
    Object.assign(state, { at, query: '', loading: settle, failed: false })
    search.value = ''
    state.selected.clear()
    if (at.place === 'recent') Object.assign(state, { by: 'modified', descending: true })
    if (state.open) app.hide()
    if (step) app.remember(at, true)
    if (drawer.open) drawer.close()
    sorted()
    app.render()
    if (!settle) return
    later(() => {
      state.loading = false
      state.failed = at.place === 'folder' && unreliable.delete(at.folder)
      app.render()
      // Focus goes to the heading of what opened, which a screen reader then reads with the count beside it.
      title.focus({ preventScroll: true })
      app.say(state.failed ? '' : `${title.textContent}, ${the('count').textContent}`)
    }, 360)
  }

  /** The folder a new folder or an upload goes into: the open one, or the drive from a place that is not a folder. */
  const target = () => state.at.place === 'folder' ? state.at.folder : home

  root.addEventListener('click', (event) => {
    const link = event.target.closest('a[data-folder], a[data-place]')
    // A click that asks for a new tab or a download is the browser's.
    if (!link || event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    const item = link.dataset.folder && store.get(link.dataset.folder)
    if (link.closest('.menu')?.matches(':popover-open')) link.closest('.menu').hidePopover()
    // A folder in Trash cannot be opened: its row shows its details, where Restore is.
    if (item?.trashed) return app.show(item.id)
    go(link.dataset.place && link.dataset.place !== 'drive' ? { place: link.dataset.place } : { place: 'folder', folder: item?.id ?? home })
  }, { signal })

  view.addEventListener('popstate', (event) => go(event.state?.files ?? app.read(view.location.search), { step: false }), { signal })

  /** Say the order where it is read: on the one heading that is sorted, and in the select beside the view switch. */
  function sorted() {
    for (const button of table.querySelectorAll('[data-sort]')) {
      const heading = button.closest('th')
      if (button.dataset.sort === state.by) heading.setAttribute('aria-sort', state.descending ? 'descending' : 'ascending')
      else heading.removeAttribute('aria-sort')
    }
    the('sort').value = `${state.by}${state.descending ? '-desc' : ''}`
  }

  table.addEventListener('click', (event) => {
    const button = event.target.closest('[data-sort]')
    if (!button) return
    // The first press sorts a column upward and the next turns it over; a new column starts upward again.
    state.descending = button.dataset.sort === state.by && !state.descending
    state.by = button.dataset.sort
    sorted()
    app.list()
  }, { signal })

  the('sort').addEventListener('change', (event) => {
    const [by, descending] = event.target.value.split('-')
    Object.assign(state, { by, descending: !!descending })
    sorted()
    app.list()
  }, { signal })

  let typing
  search.addEventListener('input', () => {
    view.clearTimeout(typing)
    typing = later(() => {
      state.query = search.value
      app.frame()
      app.list()
      if (state.query.trim()) app.say(`${the('count').textContent} for ${state.query.trim()}`)
    }, 160)
  }, { signal })

  for (const radio of root.querySelectorAll('input[name="files-view"]')) {
    radio.addEventListener('change', () => {
      state.grid = radio.value === 'grid'
      app.list()
    }, { signal })
  }

  Object.assign(app, { go, target, sorted })
}
