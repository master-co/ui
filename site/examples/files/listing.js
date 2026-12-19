import { root as home, me, storage } from './data.js'
import { size } from './format.js'

/**
 * What is listed: the title, the path and the places around the list, the words for a list that holds nothing,
 * and the rows or the tiles of the folder that is open.
 */
export function listing(app) {
  const { root, page, the, store, draw, part, template, places, region, table, body, tiles, blank, title, folderTree, search, state, nodes } = app

  /** The uploads on their way to the folder that is open, as the items they will be. */
  const arriving = () => state.at.place === 'folder' && !state.query.trim()
    ? [...app.queue.all.values()].filter((upload) => upload.folder === state.at.folder).map((upload) => ({ id: upload.id, name: upload.name, upload: true, shared: [], owner: me }))
    : []
  const listed = () => state.loading || state.failed ? [] : [...arriving(), ...store.list(state.at, state)]
  /** The ids a selection can hold: what is listed, less the uploads. */
  const selectable = () => listed().filter((item) => !item.upload).map((item) => item.id)
  const nodeOf = (id) => (state.grid ? tiles : body).querySelector(`[data-id="${CSS.escape(id)}"]`)
  const nameOf = (id) => nodeOf(id)?.querySelector('[data-part="link"], [data-part="button"]')

  const hrefOf = (step) => app.query(step.place ? { place: step.place } : { place: 'folder', folder: step.id })

  /** The steps of a path as links. A path of four or more folds its middle into a menu where the pane is narrow. */
  function crumbs(steps) {
    const [plain, folded, more] = template('crumb').children
    const entry = template('step').firstElementChild
    const link = (source, step, current) => {
      const node = source.cloneNode(true)
      const anchor = node.matches('a') ? node : node.querySelector('a')
      anchor.href = hrefOf(step)
      if (step.place) anchor.dataset.place = step.place
      else anchor.dataset.folder = step.id
      ;(anchor.querySelector('span') ?? anchor).textContent = step.name
      if (current) anchor.setAttribute('aria-current', 'page')
      return node
    }
    const middle = steps.length >= 4 ? steps.slice(1, -1) : []
    if (!middle.length) return steps.map((step, index) => link(plain, step, index === steps.length - 1))
    const button = more.cloneNode(true)
    button.querySelector('button').setAttribute('aria-label', `Show ${app.count(middle.length, 'more folder')}`)
    the('crumbs').replaceChildren(...middle.map((step) => link(entry, step)))
    return [link(plain, steps[0]), ...middle.map((step) => link(folded, step)), button, link(plain, steps.at(-1), true)]
  }

  /** What stands around the list: the title, the path, the place that is current, and the folder selected in the tree. */
  function frame() {
    const { at } = state
    const folder = at.place === 'folder' ? store.get(at.folder) : null
    const asked = state.query.trim()
    title.textContent = asked ? `Results for “${asked}”` : folder ? folder.name : places[at.place]
    const steps = folder ? [...store.above(folder), folder] : [store.get(home), { name: places[at.place], place: at.place }]
    the('path').replaceChildren(...crumbs(steps))
    const up = the('up')
    const parent = steps.at(-2)
    up.hidden = !parent
    if (parent) {
      up.href = hrefOf(parent)
      up.dataset.folder = parent.id
      part(up, 'name').textContent = parent.name
    }
    const current = at.place === 'folder' ? (at.folder === home ? 'drive' : '') : at.place
    for (const link of root.querySelectorAll('.nav-item[data-place]')) {
      if (link.dataset.place === current) link.setAttribute('aria-current', 'page')
      else link.removeAttribute('aria-current')
    }
    // The folder the list shows is the selected row of the tree; a place that is not a folder selects none.
    for (const row of folderTree.querySelectorAll('[role="treeitem"]')) row.setAttribute('aria-selected', String(row.dataset.value === folder?.id))
    if (folder && folder.id !== home) {
      // The way to the open folder is unfolded, and the folder itself, so the folders in it are one press away.
      for (const each of [...store.above(folder), folder]) {
        const row = app.rowOf(folderTree, each.id)
        if (row?.hasAttribute('aria-expanded')) row.setAttribute('aria-expanded', 'true')
      }
    }
    const trashed = store.trashed()
    the('trashed').textContent = trashed || ''
    the('trashed').hidden = !trashed
    search.placeholder = at.place === 'trash' ? 'Search Trash' : 'Search the drive'
    search.setAttribute('aria-label', search.placeholder)
    part(the('drop'), 'title').textContent = `Drop files to upload them to ${store.get(app.target()).name}`
    const gigabytes = new Intl.NumberFormat('en-GB', { style: 'unit', unit: 'gigabyte', maximumFractionDigits: 1 })
    the('storage').textContent = `${gigabytes.format(state.used / 1e9)} of ${gigabytes.format(storage.total / 1e9)} used`
    the('meter').value = state.used / 1e9
    // From nine tenths of the storage an alert says what is left, in words, and where some can be freed.
    const full = the('full')
    full.hidden = state.used < storage.total * .9
    const waiting = store.list({ place: 'trash' }, {}).flatMap((item) => [item, ...store.inside(item.id)]).reduce((sum, item) => sum + (item.size ?? 0), 0)
    part(full, 'left').textContent = `${size(Math.max(0, storage.total - state.used))} is left. ${waiting ? `Deleting what is in Trash forever frees ${size(waiting)}.` : 'Trash is empty, so the room has to come from files you delete.'}`
  }

  /** The words for a list that holds nothing, by why it holds nothing. */
  function nothing() {
    const asked = state.query.trim()
    if (state.failed) return { symbol: 'alert', title: 'This folder did not load', description: 'The connection dropped before its list arrived. Nothing in the folder has changed.', actions: ['retry-load'] }
    if (asked) return { symbol: 'search', title: `Nothing is named “${asked}”`, description: 'A search reads names across the whole drive. Try part of a name, or one word of it.', actions: ['clear-search'] }
    return {
      folder: { symbol: 'open', title: 'This folder is empty', description: 'Drop files anywhere here, or start with one of these.', actions: ['upload', 'folder'] },
      recent: { symbol: 'clock', title: 'Nothing recent', description: 'Files that were added or changed lately show here.', actions: [] },
      shared: { symbol: 'users', title: 'Nothing is shared with you', description: 'What other people share with you shows here.', actions: [] },
      starred: { symbol: 'star', title: 'Nothing is starred', description: 'Star what you come back to, from its menu.', actions: [] },
      trash: { symbol: 'trash', title: 'Trash is empty', description: 'What you delete waits here until you delete it forever.', actions: [] },
    }[state.at.place]
  }

  /** Draw the list in the form asked for. A node that was drawn before is filled again and keeps its place in the tab order. */
  function list() {
    const form = state.grid ? 'tile' : 'row'
    const holder = state.grid ? tiles : body
    const held = page.activeElement
    const grip = held?.closest?.('[data-id]') && { id: held.closest('[data-id]').dataset.id, part: held.dataset.part, doing: held.dataset.do }
    region.setAttribute('aria-busy', String(state.loading))
    const items = listed()
    table.hidden = state.grid || (!state.loading && !items.length)
    tiles.hidden = !state.grid || (!state.loading && !items.length)
    blank.hidden = state.loading || items.length > 0
    for (const other of [body, tiles]) if (other !== holder) other.replaceChildren()

    if (state.loading) {
      holder.replaceChildren(...draw.waiting(state.grid ? 'waiting-tile' : 'waiting', 6))
      the('count').textContent = ''
      return app.select()
    }
    holder.replaceChildren(...items.map((item) => {
      if (!nodes[form].has(item.id)) nodes[form].set(item.id, draw.make(form, item))
      const node = draw.fill(nodes[form].get(item.id), item, { place: state.at.place, query: state.query.trim() })
      node.draggable = !item.upload && !item.trashed
      if (item.upload) draw.progress(node, app.queue.all.get(item.id))
      return node
    }))
    if (!items.length) {
      const words = draw.blank(nothing())
      // A list that failed is told at once; an empty one is found where the list would be.
      if (state.failed) words.setAttribute('role', 'alert')
      blank.replaceChildren(words)
    }
    const files = items.filter((item) => !item.upload).length
    the('count').textContent = state.failed ? '' : state.query.trim() ? app.count(files, 'result') : app.count(files, 'item')

    // The pictures of this list are the set the lightbox steps through.
    the('slides').replaceChildren(...items.filter((item) => !item.upload && draw.picture(item, '3x2')).map((item) => {
      const slide = template('slide').firstElementChild.cloneNode(true)
      slide.id = `files-slide-${item.id}`
      Object.assign(slide.querySelector('img'), { src: draw.picture(item, '3x2'), alt: item.alt ?? item.name })
      slide.querySelector('figcaption').textContent = item.name
      return slide
    }))

    if (grip && !held.isConnected) {
      const again = nodeOf(grip.id)?.querySelector(grip.part ? `[data-part="${grip.part}"]` : `[data-do="${grip.doing}"]`)
      again?.focus({ preventScroll: true })
    }
    mark()
    app.select()
  }

  /** The row or the tile whose details are open is the current one. */
  function mark() {
    for (const link of region.querySelectorAll('[aria-current]')) link.removeAttribute('aria-current')
    if (state.open) nameOf(state.open)?.setAttribute('aria-current', 'true')
  }

  function render() {
    frame()
    list()
    if (state.open && store.get(state.open)) app.describe()
  }

  Object.assign(app, { arriving, listed, selectable, nodeOf, nameOf, hrefOf, crumbs, frame, nothing, list, mark, render })
}
