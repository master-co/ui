import { carousel } from '@master/ui/behaviors/carousel.js'
import { actions } from './actions.js'
import { details } from './details.js'
import { dialogs } from './dialogs.js'
import { folders } from './folders.js'
import { going } from './going.js'
import { listing } from './listing.js'
import { menus } from './menus.js'
import { receive } from './receive.js'
import { selection } from './selection.js'
import { root as home, storage } from './data.js'
import { drive } from './drive.js'
import { rows } from './rows.js'

/**
 * A file manager: a drive in a shell. The sidebar holds the places and the tree of folders, the main region
 * the folder that is open as a table or a grid, and the aside the details of one item.
 *
 * The page keeps one model, the drive, and draws it into the templates the markup holds. It adds what the
 * components leave to a page: which folder is open and its address, the selection and its ranges, the menu
 * that knows its item, moving by a drag and by a dialog, uploads, Trash and its undo. The drive is seeded and
 * nothing leaves the page: an upload is a timer, and Download and Share end at a toast that says what an
 * application would have started.
 *
 * This module holds what the others share, the parts of the page, the state, the words said once and the
 * address, and starts each of them in turn. Each adds to `app` what the others call.
 *
 * Returns the function that stops it and puts the markup back.
 */
export function mount(root) {
  const controller = new AbortController()
  const { signal } = controller
  const written = root.innerHTML
  const page = root.ownerDocument
  const view = page.defaultView
  const the = (name) => root.querySelector(`[data-files="${name}"]`)
  const store = drive()
  const draw = rows(root, store)
  const { part, template } = draw
  const timers = new Set()
  const later = (run, wait) => {
    const timer = view.setTimeout(() => { timers.delete(timer); run() }, wait)
    timers.add(timer)
    return timer
  }
  /** Object URLs of the pictures uploaded in this visit, released when the example stops. */
  const pictures = new Set()

  const places = { recent: 'Recent', shared: 'Shared with me', starred: 'Starred', trash: 'Trash' }
  const main = the('main')
  const region = the('region')
  const table = the('table')
  const body = the('rows')
  const tiles = the('tiles')
  const blank = the('blank')
  const bar = the('selection')
  const title = the('title')
  const folderTree = the('tree')
  const moveTree = the('move-tree')
  const panel = the('details')
  const aside = the('aside')
  const sheet = the('details-dialog')
  const drawer = the('drawer')
  const search = the('search')

  const state = {
    /** Where the reader is: a folder, or one of the places. */
    at: { place: 'folder', folder: 'launch' },
    query: '',
    by: 'name',
    descending: false,
    grid: false,
    /** The ids of the selected items, and the one a Shift click measures a range from. */
    selected: new Set(),
    anchor: null,
    /** The item whose details are shown. */
    open: null,
    loading: false,
    failed: false,
    used: storage.used,
  }
  /** Folders whose list fails the first time it is asked for, so the error and its way out can be seen. */
  const unreliable = new Set(['partners'])
  /** The nodes of the items drawn so far: a row and a tile keep their node, so they keep their focus. */
  const nodes = { row: new Map(), tile: new Map() }

  /**
   * What the modules share. `chosen` and `carried` are what the menu, the dialogs and a drag are about; `opener`
   * is the control a menu was opened from, which a dialog that a menu item opened gives its focus back to.
   */
  const app = {
    root, controller, signal, page, view, the, store, draw, part, template, timers, later, pictures, places,
    main, region, table, body, tiles, blank, bar, title, folderTree, moveTree, panel, aside, sheet, drawer, search,
    state, unreliable, nodes, chosen: [], carried: null, opener: null, toasts: 0, picking: null,
  }

  // ---------------------------------------------------------------------------------------------------------
  // Words said once

  const status = the('status')
  /** Say something politely. The region is emptied first, so the same words are said again. */
  function say(words) {
    status.textContent = ''
    later(() => { status.textContent = words }, 60)
  }

  const count = (number, one, many = `${one}s`) => `${number} ${number === 1 ? one : many}`
  const named = (ids) => ids.length === 1 ? store.get(ids[0])?.name ?? 'It' : count(ids.length, 'item')

  /** A toast with one action at most. The action is a shortcut: Trash keeps what Undo would bring back. */
  function notify({ title: words, description, action, run }) {
    const node = template('toast').firstElementChild.cloneNode(true)
    const heading = node.querySelector('.toast-title')
    heading.id = `files-toast-${++app.toasts}`
    heading.textContent = words
    node.setAttribute('aria-labelledby', heading.id)
    if (description) node.querySelector('.toast-description').textContent = description
    else node.querySelector('.toast-description').remove()
    if (action) node.querySelector('.toast-action button').textContent = action
    else node.querySelector('.toast-action').remove()
    node.addEventListener('close', () => { if (node.returnValue === 'act') run() }, { signal })
    the('toasts').append(node)
    return node
  }

  // ---------------------------------------------------------------------------------------------------------
  // The address

  const real = /^https?:$/.test(view.location.protocol)
  /** A view as a query: a folder by the names on its path, a place by its own. */
  const query = (at) => `?${new URLSearchParams(at.place === 'folder' ? { path: store.address(store.get(at.folder)) } : { place: at.place })}`
  function read(asked) {
    const from = new URLSearchParams(asked)
    if (from.get('place') in places) return { place: from.get('place') }
    // With no path the example opens in a folder that has one of everything; "/" is the drive itself.
    const folder = from.has('path') ? store.resolve(from.get('path')) ?? store.get(home) : store.get('launch')
    return { place: 'folder', folder: folder.id }
  }
  /** A step in the history, so Back returns to the folder before. A preview has no address to write, and keeps the step alone. */
  function remember(at, step) {
    try {
      view.history[step ? 'pushState' : 'replaceState']({ files: at }, '', ...(real ? [query(at)] : []))
    } catch { /* A document that may not write its history still shows the folder. */ }
  }

  Object.assign(app, { say, count, named, notify, query, read, remember })
  // Where the reader arrives is known before anything is drawn, so the tree starts with its folder selected and in the tab order.
  state.at = read(real ? view.location.search : '')
  for (const start of [listing, going, selection, folders, actions, menus, details, dialogs, receive]) start(app)

  // ---------------------------------------------------------------------------------------------------------
  // The lightbox, and the first view

  app.detach.push(carousel(the('lightbox').querySelector('.carousel-view'), { status: (index, total) => `${index} of ${total}` }))

  for (const link of root.querySelectorAll('a[data-place="drive"]')) link.href = query({ place: 'folder', folder: home })
  remember(state.at, false)
  app.sorted()
  app.arrange()
  app.render()

  return () => {
    controller.abort()
    app.watching.disconnect()
    app.queue.stop()
    app.picking?.()
    for (const each of app.detach) each()
    for (const timer of timers) view.clearTimeout(timer)
    for (const picture of pictures) view.URL.revokeObjectURL(picture)
    root.innerHTML = written
  }
}
