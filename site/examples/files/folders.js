import { tree } from '@master/ui/behaviors/tree.js'
import { root as home } from './data.js'
import { order } from './format.js'

/** The tree of folders in the sidebar: opening a folder, moving and renaming one, and the folders, of the tree and of the list, that take what is dragged from the list. */
export function folders(app) {
  const { signal, page, store, template, later, region, folderTree, state } = app

  const rowOf = (within, id) => within.querySelector(`[role="treeitem"][data-value="${CSS.escape(id)}"]`)
  const listOf = (within, id) => id === home ? within : rowOf(within, id)?.nextElementSibling
  /** Folders in the order of their names, as the list sorts them. */
  const sort = (items) => order(items, 'name', false)

  /** A folder as a row of a tree, with the folders inside it under it. A row that holds none has no chevron to turn. */
  function branch(folder, { open = () => false, locked = () => false, chosen = () => false, handle = true } = {}) {
    const node = template('folder').firstElementChild.cloneNode(true)
    const row = node.firstElementChild
    row.dataset.value = folder.id
    row.querySelector('.tree-label').textContent = folder.name
    if (!handle) row.querySelector('.tree-handle').remove()
    // Every folder is a place: a row that says aria-selected can be selected, also when it is a branch.
    if (locked(folder)) row.setAttribute('aria-disabled', 'true')
    else row.setAttribute('aria-selected', String(chosen(folder)))
    const inside = sort(store.folders(folder.id))
    if (inside.length) row.setAttribute('aria-expanded', String(open(folder)))
    node.lastElementChild.append(...inside.map((each) => branch(each, { open, locked, chosen, handle })))
    return node
  }

  /** Put a folder's row, with the rows under it, where its name stands in the folder that holds it, and settle the chevrons of the row it left and the row it joined. */
  function seat(folder, node = rowOf(folderTree, folder.id)?.closest('li')) {
    const holder = listOf(folderTree, folder.parent)
    if (!holder || !node) return
    const left = node.parentElement
    const held = node.contains(page.activeElement) ? page.activeElement : null
    const after = [...holder.children].find((each) => each !== node && sort([folder, store.get(each.firstElementChild.dataset.value)])[0] === folder)
    if (after !== node.nextElementSibling || node.parentElement !== holder) holder.insertBefore(node, after ?? null)
    held?.focus({ preventScroll: true })
    if (left && left !== folderTree && !left.children.length) left.previousElementSibling.removeAttribute('aria-expanded')
    if (holder !== folderTree && !holder.previousElementSibling.hasAttribute('aria-expanded')) holder.previousElementSibling.setAttribute('aria-expanded', 'true')
  }

  /** Put a folder, new or restored, into the sidebar's tree; the row that receives its first folder gets a chevron. */
  function plant(folder) {
    if (!listOf(folderTree, folder.parent) || rowOf(folderTree, folder.id)) return
    seat(folder, branch(folder))
    if (folder.parent !== home) rowOf(folderTree, folder.parent).setAttribute('aria-expanded', 'true')
  }

  /** Take a folder out of the sidebar's tree; the row that lost its last folder loses its chevron. */
  function uproot(id) {
    const row = rowOf(folderTree, id)
    const holder = row?.closest('li').parentElement
    row?.closest('li').remove()
    if (holder && holder !== folderTree && !holder.children.length) holder.previousElementSibling.removeAttribute('aria-expanded')
  }

  const path = store.above(store.get(state.at.folder ?? home)).map((folder) => folder.id)
  const here = (folder) => state.at.place === 'folder' && folder.id === state.at.folder
  folderTree.append(...sort(store.folders(home)).map((folder) => branch(folder, { open: (each) => path.includes(each.id) || here(each), chosen: here })))

  /** The folder a move names: the one of its row, or the drive for the top level. */
  const named = (parent) => parent || store.get(home).name
  // The folders of a folder stand in the order of their names, as the list has them, so a move chooses only the
  // folder one goes into: the tree rings that folder, and its keys walk the folders rather than the places.
  const folders = tree(folderTree, {
    movable: true,
    sorted: true,
    rename: true,
    // Two folders of one name cannot stand in the same folder, so that place is refused before it is marked.
    allow: ({ value, parent }) => !store.taken(store.get(value).name, parent?.dataset.value ?? home, value),
    messages: {
      grab: (name, parent) => `${name}, picked up in ${named(parent)}. Up and Down choose the folder it goes into, Right a folder inside that one, Left the one that holds it. Enter drops it there, Escape cancels.`,
      into: (name, parent) => `${name}: into ${named(parent)}.`,
      refused: (name, parent) => `${named(parent)} already holds a folder named ${name}.`,
    },
  })

  // A folder's row can be selected, so a press on it, Enter and Space select it and only its chevron folds it:
  // the selected row is the folder the list shows.
  folderTree.addEventListener('change', (event) => app.go({ place: 'folder', folder: event.detail.item.dataset.value }), { signal })

  // A move the tree asks for, by a drag, by the keys or because the page called move(): the drive takes it, and
  // the page puts the row where its name stands in the folder it went into. The tree finds the row there by its
  // value, gives it focus and says the place it has.
  folderTree.addEventListener('move', (event) => {
    event.preventDefault()
    const { value, parent } = event.detail
    const folder = store.get(value)
    folder.parent = parent?.dataset.value ?? home
    seat(folder)
    later(app.render, 0)
  }, { signal })

  folderTree.addEventListener('rename', (event) => {
    const item = store.get(event.detail.value)
    const refused = refuses(item, event.detail.label)
    if (refused) {
      event.detail.item.querySelector('.tree-label').textContent = item.name
      return app.notify({ title: 'The name was not changed', description: refused })
    }
    rename(item, event.detail.label.trim())
  }, { signal })

  /** Why a name cannot be given to an item, or nothing when it can. */
  const refuses = (item, name) => !name.trim() ? 'A name cannot be empty.'
    : name.includes('/') ? 'A name cannot hold a slash: it parts the folders of a path.'
    : store.taken(name, item.parent, item.id) ? `${store.get(item.parent).name} already holds “${name.trim()}”.` : ''

  function rename(item, name) {
    item.name = name
    const label = rowOf(folderTree, item.id)?.querySelector('.tree-label')
    if (label) label.textContent = name
    // A new name may stand elsewhere among the names beside it.
    if (item.folder && label) seat(item)
    if (state.at.place === 'folder' && store.within(store.get(state.at.folder), item)) app.remember(state.at, false)
    app.render()
    app.say(`Renamed to ${name}`)
  }

  /** Whether a folder can take what is carried: something would move, and no folder goes into itself. */
  const takes = (folder, ids) => !ids.includes(folder) && ids.some((id) => store.get(id).parent !== folder)
    && ids.every((id) => !store.get(id).folder || !store.within(store.get(folder), store.get(id)))

  // Rows and tiles are dragged onto a folder: one of the tree, or one of the list itself. Dragging one of the
  // selected items carries the selection; dragging any other carries that one.
  region.addEventListener('dragstart', (event) => {
    const node = event.target.closest?.('[data-id]')
    if (!node?.draggable) return
    const { id } = node.dataset
    app.carried = state.selected.has(id) ? [...state.selected] : [id]
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData('text/plain', app.carried.map((each) => store.get(each).name).join('\n'))
  }, { signal })

  /** The row or the tile ringed as the place the carried items would land in. A table has a class for it; a card has none yet, so a tile says it in an attribute its utilities read. */
  let into = null
  function ring(node) {
    if (node === into) return
    into?.classList.remove('table-into')
    into?.querySelector('.card')?.classList.remove('card-into')
    into = node
    if (node?.matches('.table-grid-row')) node.classList.add('table-into')
    else node?.querySelector('.card').classList.add('card-into')
  }
  /** The folder of the list under the pointer, when it can take what is carried. */
  const folderAt = (event) => {
    const node = app.carried && event.target.closest?.('[data-id]')
    return node && store.get(node.dataset.id)?.folder && takes(node.dataset.id, app.carried) ? node : null
  }
  /** Whether a drag has left a box: where it is says so in every browser, which what it entered does not. */
  const left = (event, box = event.currentTarget.getBoundingClientRect()) => event.clientX <= box.left || event.clientX >= box.right || event.clientY <= box.top || event.clientY >= box.bottom
  // Entering a folder and moving over it say the same thing: this is where the items would land.
  for (const type of ['dragenter', 'dragover']) {
    region.addEventListener(type, (event) => {
      const node = folderAt(event)
      ring(node)
      if (!node) return
      event.preventDefault()
      event.dataTransfer.dropEffect = 'move'
    }, { signal })
    // On the tree the mark is the tree's own: target() rings the folder, and opens a closed one the pointer rests on.
    folderTree.addEventListener(type, (event) => {
      if (!app.carried || !folders.target(branchAt(event))) return
      event.preventDefault()
      event.dataTransfer.dropEffect = 'move'
    }, { signal })
  }
  region.addEventListener('dragleave', (event) => { if (left(event)) ring(null) }, { signal })
  region.addEventListener('drop', (event) => {
    const node = folderAt(event)
    ring(null)
    if (!node) return
    event.preventDefault()
    app.move(app.carried, node.dataset.id)
  }, { signal })

  const branchAt = (event) => {
    const row = app.carried && event.target.closest?.('[role="treeitem"]')
    return row && takes(row.dataset.value, app.carried) ? row : null
  }
  folderTree.addEventListener('dragleave', (event) => { if (left(event)) folders.target(null) }, { signal })
  folderTree.addEventListener('drop', (event) => {
    const row = branchAt(event)
    folders.target(null)
    if (!row) return
    event.preventDefault()
    app.move(app.carried, row.dataset.value)
  }, { signal })
  region.addEventListener('dragend', () => {
    app.carried = null
    ring(null)
    folders.target(null)
  }, { signal })

  Object.assign(app, { rowOf, branch, plant, uproot, path, folders, refuses, rename, takes })
}
