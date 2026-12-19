import { me, now, root, seed } from './data.js'
import { extension, order } from './format.js'

/**
 * The drive as the page asks about it: what a folder holds, where an item is, what a place lists, and whether a
 * name is free. It draws nothing. An application asks its server the same questions.
 */
export function drive() {
  /** @type {Map<string, any>} */
  const items = new Map(seed().map((item) => [item.id, item]))
  let made = 0

  const get = (id) => items.get(id)
  /** The folders an item is in, from the drive down to its parent. */
  const above = (item) => {
    const path = []
    for (let parent = get(item.parent); parent; parent = get(parent.parent)) path.unshift(parent)
    return path
  }
  /** Whether an item can be listed: it is not in Trash, and no folder it is in was deleted. */
  const alive = (item) => !item.trashed && above(item).every((folder) => !folder.trashed)
  const children = (id) => [...items.values()].filter((item) => item.parent === id && !item.trashed)
  const folders = (id) => children(id).filter((item) => item.folder)
  /** Whether `item` is `folder` or somewhere inside it: a folder cannot go into either. */
  const within = (item, folder) => item.id === folder.id || above(item).some((each) => each.id === folder.id)
  /** Everything inside a folder, at any depth. */
  const inside = (id) => [...items.values()].filter((item) => item.id !== id && above(item).some((each) => each.id === id))

  /** A path as the address writes it: the names from the drive down, each after a slash. */
  const address = (item) => `/${[...above(item), item].slice(1).map((each) => each.name).join('/')}`
  /** The folder an address names, or nothing when a name on the way is gone. */
  const resolve = (path) => path.split('/').filter(Boolean).reduce((folder, name) => folder && folders(folder.id).find((each) => each.name === name), get(root))

  const taken = (name, parent, except) => children(parent).some((item) => item.id !== except && item.name.toLowerCase() === name.trim().toLowerCase())
  /** A name no item in the folder has: the name itself, or the name with a number before its extension. */
  const free = (name, parent, except) => {
    if (!taken(name, parent, except)) return name
    const dot = extension(name) ? name.lastIndexOf('.') : name.length
    for (let count = 2; ; count++) {
      const next = `${name.slice(0, dot)} (${count})${name.slice(dot)}`
      if (!taken(next, parent, except)) return next
    }
  }

  const places = {
    recent: () => [...items.values()].filter((item) => !item.folder && alive(item)).sort((a, b) => b.modified.localeCompare(a.modified)).slice(0, 12),
    shared: () => [...items.values()].filter((item) => item.owner !== me && alive(item) && get(item.parent)?.owner === me),
    starred: () => [...items.values()].filter((item) => item.starred && alive(item)),
    trash: () => [...items.values()].filter((item) => item.trashed),
  }

  /** What a view lists, in the order asked for. A search reads the whole drive, or the whole of Trash. */
  function list({ place, folder }, { query = '', by = 'name', descending = false } = {}) {
    const asked = query.trim().toLowerCase()
    const found = asked
      ? [...items.values()].filter((item) => item.id !== root && (place === 'trash' ? item.trashed : alive(item)) && item.name.toLowerCase().includes(asked))
      : place === 'folder' ? children(folder) : places[place]()
    return order(found, by, descending)
  }

  /** A new folder or a file that finished uploading, as an item of the drive. */
  function add(fields) {
    const item = { id: `new-${++made}`, owner: me, shared: [], modified: now.toISOString(), ...fields }
    items.set(item.id, item)
    return item
  }

  /** Takes an item out for good, with everything inside it. */
  function remove(id) {
    for (const each of inside(id)) items.delete(each.id)
    items.delete(id)
  }

  return { items, get, above, alive, children, folders, within, inside, address, resolve, taken, free, list, add, remove, trashed: () => places.trash().length }
}
