import { root as home, now } from './data.js'
import { size } from './format.js'

/** What can be done to items: moving, Trash and its undo, restoring, deleting for good, starring and opening. */
export function actions(app) {
  const { signal, page, the, store, draw, later, title, folderTree, state, nodes } = app

  /** The item focus goes to once these have left the list: the next one, or the one before, or the heading. */
  function beside(ids) {
    const order = app.selectable()
    const last = Math.max(...ids.map((id) => order.indexOf(id)))
    return order.slice(last + 1).find((id) => !ids.includes(id)) ?? order.slice(0, last).findLast((id) => !ids.includes(id))
  }
  const settle = (id) => later(() => (app.nameOf(id) ?? title).focus(), 0)

  /** Move items into a folder. A name that is taken there gets a number, as Keep both gives one. */
  function move(ids, folder, { undo = true } = {}) {
    const next = beside(ids)
    const moved = []
    for (const id of ids) {
      const item = store.get(id)
      if (!item || item.parent === folder || (item.folder && store.within(store.get(folder), item))) continue
      moved.push({ id, from: item.parent, name: item.name })
      const name = store.free(item.name, folder)
      if (name !== item.name) app.rename(item, name)
      if (!item.folder) item.parent = folder
      // A folder moves in the tree, and the drive follows the tree's own move.
      else app.folders.move(app.rowOf(folderTree, id), folder === home ? null : app.rowOf(folderTree, folder), store.folders(folder).length)
    }
    if (!moved.length) return
    state.selected.clear()
    later(() => {
      app.render()
      if (undo) settle(next)
    }, 0)
    const renamed = moved.filter((each) => store.get(each.id).name !== each.name)
    if (undo) app.notify({
      title: `Moved ${app.named(moved.map((each) => each.id))} to ${store.get(folder).name}`,
      description: renamed.length ? `${app.count(renamed.length, 'name was', 'names were')} taken there, and got a number.` : '',
      action: 'Undo',
      run: () => { for (const each of moved) move([each.id], each.from, { undo: false }) },
    })
  }

  function trash(ids) {
    const next = beside(ids)
    for (const id of ids) {
      const item = store.get(id)
      item.trashed = now.toISOString()
      if (item.folder) app.uproot(id)
      if (state.open === id) app.hide()
    }
    state.selected.clear()
    app.render()
    settle(next)
    app.notify({ title: `Moved ${app.named(ids)} to Trash`, action: 'Undo', run: () => restore(ids, { quiet: true }) })
  }

  function restore(ids, { quiet = false } = {}) {
    const next = beside(ids)
    for (const id of ids) {
      const item = store.get(id)
      if (!item) continue
      delete item.trashed
      // A folder that was deleted for good in the meantime cannot take it back: it returns to the drive.
      if (!store.get(item.parent) || !store.alive(store.get(item.parent))) item.parent = home
      item.name = store.free(item.name, item.parent, item.id)
      if (item.folder) app.plant(item)
    }
    state.selected.clear()
    app.render()
    if (state.at.place === 'trash') settle(next)
    if (!quiet) app.notify({ title: `Restored ${app.named(ids)}`, description: ids.length === 1 ? `It is back in ${store.get(store.get(ids[0]).parent).name}.` : '' })
    else app.say(`Restored ${app.named(ids)}`)
  }

  /** Deleting for good is asked about first, in an alert dialog whose focus starts on the answer that loses nothing. */
  function forever(ids) {
    app.chosen = ids
    const bytes = ids.flatMap((id) => [store.get(id), ...store.inside(id)]).reduce((sum, item) => sum + (item.size ?? 0), 0)
    page.getElementById('files-forever-title').textContent = `Delete ${app.named(ids)} forever?`
    page.getElementById('files-forever-description').textContent = `${ids.length === 1 ? 'It' : 'They'} cannot be restored after this. ${size(bytes)} of storage is freed.`
    the('forever').showModal()
  }
  the('forever').querySelector('[data-do="forever-go"]').addEventListener('click', () => {
    const next = beside(app.chosen)
    for (const id of app.chosen) {
      const freed = [store.get(id), ...store.inside(id)].reduce((sum, item) => sum + (item.size ?? 0), 0)
      state.used -= freed
      store.remove(id)
      for (const form of ['row', 'tile']) nodes[form].delete(id)
      if (state.open === id) app.hide()
    }
    the('forever').close()
    state.selected.clear()
    app.render()
    settle(next)
    app.say(`Deleted ${app.count(app.chosen.length, 'item')} forever`)
  }, { signal })

  function star(ids) {
    const on = !ids.every((id) => store.get(id).starred)
    for (const id of ids) store.get(id).starred = on
    app.render()
    app.say(`${on ? 'Starred' : 'Removed the star from'} ${app.named(ids)}`)
  }

  /** Open an item: a folder becomes the list, a picture opens in the lightbox at its slide, anything else shows its details. */
  function open(id) {
    const item = store.get(id)
    if (item.trashed) return app.show(id)
    if (item.folder) return app.go({ place: 'folder', folder: id })
    // The picture's own button opens the lightbox, so the carousel hears the press and shows its slide at once.
    if (draw.picture(item, '3x2') && app.nameOf(id)) return app.nameOf(id).click()
    app.show(id)
  }

  function act(doing, ids) {
    if (!ids.length) return
    switch (doing) {
      case 'open': return open(ids[0])
      case 'details': return app.show(ids[0])
      case 'rename': return app.show(ids[0], { rename: true })
      case 'move': return app.choose(ids)
      case 'share': return app.share(ids)
      case 'download': return app.notify({ title: `Downloading ${app.named(ids)}`, description: ids.length > 1 || store.get(ids[0]).folder ? 'As one archive, Atlas Drive.zip.' : size(store.get(ids[0]).size) })
      case 'star': return star(ids)
      case 'delete': return trash(ids)
      case 'restore': return restore(ids)
      case 'forever': return forever(ids)
    }
  }

  Object.assign(app, { beside, settle, move, trash, restore, forever, star, open, act })
}
