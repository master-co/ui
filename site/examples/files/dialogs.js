import { tree } from '@master/ui/behaviors/tree.js'
import { root as home } from './data.js'

/** The dialogs that ask: where items go, what a new folder is called, and who something is shared with. */
export function dialogs(app) {
  const { signal, page, the, store, later, moveTree, state } = app

  // A row of this tree can be selected, a branch too, so a press on it chooses that folder and only its
  // chevron folds it. The button says where the items would go.
  moveTree.addEventListener('change', (event) => {
    const button = the('move').querySelector('[data-do="move-here"]')
    button.disabled = false
    button.textContent = `Move to ${store.get(event.detail.item.dataset.value).name}`
  }, { signal })

  /** Ask where items go. A folder cannot go into itself, and the folder they are all in already changes nothing. */
  function choose(ids) {
    app.chosen = ids
    app.picking?.()
    const items = ids.map(store.get)
    const here = items.every((item) => item.parent === items[0].parent) ? items[0].parent : null
    const locked = (folder) => folder.id === here || items.some((item) => item.folder && store.within(folder, item))
    moveTree.replaceChildren(app.branch(store.get(home), { open: () => true, locked, handle: false }))
    app.picking = tree(moveTree)
    page.getElementById('files-move-title').textContent = `Move ${app.named(ids)}`
    Object.assign(the('move').querySelector('[data-do="move-here"]'), { disabled: true, textContent: 'Move here' })
    the('move').showModal()
  }
  the('move').querySelector('[data-do="move-here"]').addEventListener('click', () => {
    const to = moveTree.querySelector('[aria-selected="true"]')?.dataset.value
    the('move').close()
    if (to) app.move(app.chosen, to)
  }, { signal })

  const fresh = the('folder-form').elements.name
  const unfit = page.getElementById('files-folder-error')
  /** Say why the name cannot be given, under the field and on it, or take the words away. */
  function object(reason) {
    unfit.textContent = reason
    unfit.hidden = !reason
    if (reason) fresh.setAttribute('aria-invalid', 'true')
    else fresh.removeAttribute('aria-invalid')
  }
  function create() {
    fresh.value = store.free('Untitled folder', app.target())
    object('')
    the('folder').showModal()
    fresh.select()
  }
  fresh.addEventListener('input', () => object(''), { signal })
  the('folder-form').addEventListener('submit', (event) => {
    const refused = app.refuses({ parent: app.target() }, fresh.value)
    object(refused)
    if (refused) {
      event.preventDefault()
      return fresh.focus()
    }
    const folder = store.add({ name: fresh.value.trim(), parent: app.target(), folder: true })
    app.plant(folder)
    if (state.at.place !== 'folder') return app.go({ place: 'folder', folder: app.target() })
    app.render()
    later(() => app.nameOf(folder.id)?.focus(), 0)
    app.say(`Folder ${folder.name} created`)
  }, { signal })

  function share(ids) {
    app.chosen = ids
    page.getElementById('files-share-title').textContent = `Share ${app.named(ids)}`
    the('share-form').reset()
    the('share').showModal()
  }
  the('share-form').addEventListener('submit', (event) => {
    const { email, role } = event.target.elements
    for (const id of app.chosen) {
      const item = store.get(id)
      if (!item.shared.includes(email.value)) item.shared.push(email.value)
      item.roles = { ...item.roles, [email.value]: role.value }
    }
    app.render()
    app.notify({ title: `Shared ${app.named(app.chosen)}`, description: `${email.value} can ${role.value} ${app.chosen.length === 1 ? 'it' : 'them'}.` })
  }, { signal })

  Object.assign(app, { choose, create, share })
}
