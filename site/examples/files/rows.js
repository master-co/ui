import { me, now, people } from './data.js'
import { ago, kind, parts, size, stamp } from './format.js'

/**
 * What an item is drawn as: a row of the table and a tile of the grid, cloned from the templates in the markup,
 * so every class the page uses is written there. One function fills both, and the same node is filled again
 * when its item changes, so a row keeps its place, its focus and its checkbox.
 */
export function rows(root, store) {
  /**
   * What a template holds. A part that stands only inside its component is written inside that component's
   * root, so the markup is whole where it is read; the element marked data-holder is the one that holds the parts.
   */
  const template = (name) => {
    const { content } = root.querySelector(`template[data-template="${name}"]`)
    return content.querySelector('[data-holder]') ?? content
  }
  const part = (node, name) => node.querySelector(`[data-part="${name}"]`)

  /** A Master Icon from the set in the markup, by the name a kind gives it. */
  function icon(name) {
    const svg = template('icons').querySelector(`[data-icon="${name}"]`).cloneNode(true)
    svg.removeAttribute('data-icon')
    return svg
  }

  /** The two crops of a picture: a seeded one names a scene, an uploaded one is the file itself. */
  const picture = (item, crop) => item.src ?? (item.scene ? `/demo/scenes/${item.scene}-${crop}.webp` : '')

  /** How much a folder holds, or how large a file is. */
  const amount = (item) => {
    if (!item.folder) return size(item.size)
    const count = store.children(item.id).length
    return count ? `${count} ${count === 1 ? 'item' : 'items'}` : 'Empty'
  }

  /** Who else can open an item: its owner when that is someone else, then the people it is shared with. */
  const audience = (item) => [...new Set([item.owner, ...item.shared])].filter((id) => id !== me)

  /** A stack of faces named once, with a count for those it does not show. */
  function faces(item) {
    const ids = audience(item)
    const source = template('faces')
    if (!ids.length) return part(source, 'none').cloneNode(true)
    const group = source.querySelector('.avatar-group').cloneNode(false)
    const names = ids.map((id) => people[id]?.name ?? id)
    const shown = ids.length > 3 ? 2 : ids.length
    for (const id of ids.slice(0, shown)) {
      const face = source.querySelector('.avatar').cloneNode(true)
      const person = people[id]
      if (person) face.querySelector('img').src = person.photo
      else face.querySelector('img').remove()
      face.querySelector('.avatar-fallback').textContent = person?.initials ?? id[0].toUpperCase()
      group.append(face)
    }
    if (ids.length > shown) {
      const more = source.querySelector('.avatar[aria-hidden]').cloneNode(true)
      more.textContent = `+${ids.length - shown}`
      group.append(more)
    }
    group.setAttribute('aria-label', `Shared with ${new Intl.ListFormat('en', { type: 'conjunction' }).format(names)}`)
    return group
  }

  /** Where an item is, for a list that gathers from many folders. */
  const where = (item) => store.above(item).map((folder) => folder.name).join(' › ')

  /**
   * Fill a row or a tile from its item. `listed` says what the list is: in a folder a row has no need to say
   * where it is, anywhere else it does.
   */
  function fill(node, item, listed) {
    const [stem, tail] = parts(item.name, item.folder)
    for (const each of node.querySelectorAll('[data-part="stem"]')) each.textContent = stem
    for (const each of node.querySelectorAll('[data-part="tail"]')) each.textContent = tail

    const thumbnail = picture(item, '4x3')
    const link = part(node, 'link')
    if (link) {
      // A folder's name links to its address, as each step of the path does, and names the folder, so a press opens
      // it in place, as a row of the tree does. A click that asks for a new tab is still the browser's.
      link.href = `?${new URLSearchParams({ path: store.address(item) })}`
      link.dataset.folder = item.id
    }
    const button = part(node, 'button')
    if (button && thumbnail) {
      // A picture opens in the lightbox, at its own slide: the carousel hears the press and shows it at once.
      button.setAttribute('commandfor', 'files-lightbox')
      button.setAttribute('command', 'show-modal')
      button.setAttribute('aria-controls', `files-slide-${item.id}`)
    }

    const starred = part(node, 'starred')
    if (starred) starred.hidden = !item.starred

    const place = part(node, 'where')
    const facts = part(node, 'facts')
    if (item.upload) {
      place?.remove()
      facts?.remove()
    } else {
      place.hidden = listed.place === 'folder' && !listed.query
      place.textContent = item.trashed ? `Deleted ${ago(item.trashed, now)}, from ${where(item)}` : `In ${where(item)}`
      facts.textContent = `${amount(item)} · ${ago(item.modified, now)}`
    }

    const modified = part(node, 'modified')
    if (modified && !item.upload) {
      modified.dateTime = item.modified
      modified.textContent = ago(item.modified, now)
      modified.title = stamp(item.modified)
    }
    const amountCell = part(node, 'size')
    if (amountCell && !item.upload) amountCell.textContent = amount(item)
    const shared = part(node, 'shared')
    if (shared && !item.upload) shared.replaceChildren(faces(item))

    part(node, 'select')?.setAttribute('aria-label', `Select ${item.name}`)
    const more = node.querySelector('[data-do="more"]')
    more?.setAttribute('aria-label', `Actions for ${item.name}`)
    return node
  }

  /** A row or a tile for an item, with the one form of name it needs and the button of its menu. */
  function make(name, item) {
    const node = template(name).firstElementChild.cloneNode(true)
    node.dataset.id = item.id
    const wanted = item.upload ? 'plain' : item.folder ? 'link' : 'button'
    for (const form of ['link', 'button', 'plain']) if (form !== wanted) part(node, form).remove()
    // A picture is its own thumbnail; anything else shows the icon of its kind, larger on a tile.
    const thumbnail = picture(item, '4x3')
    if (thumbnail) {
      part(node, 'picture').src = thumbnail
      if (name === 'tile') part(node, 'media').remove()
    } else {
      part(node, 'picture').remove()
      part(node, 'media').append(icon(name === 'tile' ? `${kind(item).icon}-lg` : kind(item).icon))
    }
    const end = part(node, 'end')
    if (item.upload) {
      // An upload is not a file yet: nothing selects it, drags it or opens a menu for it.
      const box = part(node, 'select')
      ;(box.closest('label') ?? box).remove()
      part(node, 'starred')?.remove()
      const upload = template('upload')
      part(node, 'line').append(part(upload, 'running').cloneNode(true), part(upload, 'failed').cloneNode(true))
      end.remove()
      if (name === 'row') {
        // Its row has nothing to say of a date, a size or people yet, so one cell takes their room for its buttons.
        for (const cell of ['modified', 'size', 'shared']) part(node, cell).closest('td').remove()
        part(node, 'waits').append(part(upload, 'buttons').cloneNode(true))
      } else {
        const foot = part(node, 'foot')
        foot.hidden = false
        // The footer of a narrow card stacks from its last button up, so Retry, the one to press, is written last.
        foot.append(part(upload, 'tile-cancel').cloneNode(true), part(upload, 'tile-retry').cloneNode(true))
      }
      for (const cancel of node.querySelectorAll('[data-do="cancel"]')) cancel.setAttribute('aria-label', `Cancel the upload of ${item.name}`)
      for (const retry of node.querySelectorAll('[data-do="retry"]')) retry.setAttribute('aria-label', `Retry the upload of ${item.name}`)
      part(node, 'running').querySelector('progress').setAttribute('aria-label', `Upload of ${item.name}`)
    } else {
      part(node, 'waits')?.remove()
      end.append(template('more').children[name === 'row' ? 0 : 1].cloneNode(true))
      // A row and a tile are dragged onto a folder of the sidebar. A finger scrolls instead: its way is Move to.
      node.draggable = !item.trashed
    }
    return node
  }

  /** How far an upload is, in its row or its tile. */
  function progress(node, upload) {
    const failed = upload.state === 'failed'
    part(node, 'running').hidden = failed
    const words = part(node, 'failed')
    words.hidden = !failed
    if (failed && !words.textContent) words.textContent = upload.reason
    if (!failed) words.textContent = ''
    const percent = Math.round(upload.loaded / upload.size * 100)
    part(node, 'running').querySelector('progress').value = percent
    // A tile has room for the figure alone; a row says what it is a part of.
    part(node, 'words').textContent = upload.state === 'waiting' ? 'Waiting' : node.matches('tr') ? `${percent}% of ${size(upload.size)}` : `${percent}%`
    for (const retry of node.querySelectorAll('[data-do="retry"]')) retry.hidden = !failed
    node.setAttribute('aria-busy', String(!failed))
  }

  /** Placeholders of a list that is on its way, in the form of what will arrive. */
  const waiting = (name, count) => Array.from({ length: count }, () => template(name).firstElementChild.cloneNode(true))

  /** The words that stand where a list would be: an empty folder, a search with no match, a list that failed. */
  function blank({ symbol, title, description, actions }) {
    const node = template('blank').firstElementChild.cloneNode(true)
    part(node, 'media').append(icon(`${symbol}-md`))
    part(node, 'title').textContent = title
    part(node, 'description').textContent = description
    for (const button of part(node, 'actions').querySelectorAll('button')) if (!actions.includes(button.dataset.do)) button.remove()
    if (!actions.length) part(node, 'actions').remove()
    return node
  }

  return { template, part, icon, picture, amount, audience, where, fill, make, progress, waiting, blank }
}
