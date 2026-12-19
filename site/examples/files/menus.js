import { contextMenu, menu } from '@master/ui/behaviors/menu.js'
import { toast } from '@master/ui/behaviors/toast.js'
import { toolbar } from '@master/ui/behaviors/toolbar.js'

/** The menu of an item, from its button and from a right click or a long press, and the keys of the list. */
export function menus(app) {
  const { root, signal, page, the, store, part, template, main, region, bar, search, state } = app

  const menus = [the('actions'), the('context')]
  for (const each of menus) {
    each.append(...[...template('actions').children].map((item) => {
      const node = item.cloneNode(true)
      if (node.matches('button')) node.setAttribute('popovertarget', each.id)
      return node
    }))
    // Before a menu shows, it is made the menu of its item: Trash offers its two ways out and nothing else.
    each.addEventListener('beforetoggle', (event) => {
      if (event.newState !== 'open') return
      const item = store.get(app.chosen[0])
      if (!item) return event.preventDefault()
      for (const button of each.querySelectorAll('[data-do]')) button.hidden = ['restore', 'forever'].includes(button.dataset.do) !== !!item.trashed
      each.querySelector('.menu-separator').hidden = !!item.trashed
      part(each, 'star').textContent = item.starred ? 'Remove the star' : 'Star'
      each.setAttribute('aria-label', `Actions for ${item.name}`)
    }, { signal })
    each.addEventListener('click', (event) => {
      const button = event.target.closest('[data-do]')
      if (button) app.act(button.dataset.do, app.chosen)
    }, { signal })
  }
  const detach = [menu(menus[0]), menu(menus[1]), menu(the('new')), menu(the('crumbs')), toolbar(bar.firstElementChild), toast(the('toasts')), app.folders]

  // A menu and a dialog give focus back to the control the reader pressed. Focus cannot say which that was:
  // WebKit does not focus a button that is clicked. A press inside a menu or a dialog keeps the control it was
  // opened from, and a click a script makes, as on the file picker, is not a press.
  root.addEventListener('click', (event) => {
    const control = event.isTrusted && event.target.closest?.('button, a[href], input, select, textarea, [role="treeitem"]')
    if (control && !control.closest('dialog, [popover]')) app.opener = control
  }, { capture: true, signal })
  /** Whether focus has nowhere to be: on the page, on the region a press landed in, or in a menu that has closed. */
  const lost = (within) => !page.activeElement || page.activeElement === page.body || page.activeElement === main || Boolean(within?.contains(page.activeElement))
  // A menu that closes with focus inside it gives focus back to its opener. Where the browser has none to give,
  // as WebKit after a click, the page does: an item that does its work in place leaves focus where it was.
  for (const each of [...menus, the('new'), the('crumbs')]) {
    each.addEventListener('toggle', (event) => {
      if (event.newState === 'closed' && lost(each) && app.opener?.isConnected) app.opener.focus({ preventScroll: true })
    }, { signal })
  }

  // The item a context menu is for is learned on the way down, before the behavior shows the menu.
  region.addEventListener('contextmenu', (event) => {
    const node = event.target.closest('[data-id]:not([aria-busy])')
    if (!node) return
    app.chosen = [node.dataset.id]
    app.opener = app.nameOf(node.dataset.id)
  }, { capture: true, signal })
  detach.push(contextMenu(region, menus[1], { on: '[data-id]:not([aria-busy])' }))

  region.addEventListener('click', (event) => {
    const node = event.target.closest('[data-id]')
    const doing = event.target.closest('[data-do]')?.dataset.do
    if (doing === 'upload') return the('picker').click()
    if (doing === 'folder') return app.create()
    if (doing === 'clear-search') {
      search.value = ''
      search.dispatchEvent(new Event('input'))
      return search.focus()
    }
    if (doing === 'retry-load') return app.go(state.at, { step: false })
    if (bar.contains(event.target)) return doing === 'clear' ? app.clear() : doing && app.act(doing, [...state.selected])
    if (!node) return
    const { id } = node.dataset
    // The button of a row's menu says which item the menu is for before the browser opens it.
    if (doing === 'more') return void (app.chosen = [id])
    if (doing === 'cancel') return app.queue.cancel(id), app.forget(id)
    if (doing === 'retry') return app.queue.retry(id)
    const box = event.target.closest('[data-part="select"]')
    if (box) return app.pick(id, box.checked, event.shiftKey)
    const button = event.target.closest('[data-part="button"]')
    // A picture's button opens the lightbox by itself; any other file shows its details.
    if (button && !button.hasAttribute('commandfor')) app.show(id)
    else if (button && store.get(id).trashed) app.show(id)
  }, { signal })

  // The keys of the list. Each acts on the row or the tile that holds focus, or on the selection it is part of.
  region.addEventListener('keydown', (event) => {
    const node = event.target.closest('[data-id]:not([aria-busy])')
    if (event.target.matches('input:not([type="checkbox"]), textarea, select')) return
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'a') {
      event.preventDefault()
      state.selected = new Set(app.selectable())
      return app.select(true)
    }
    if (!node || event.metaKey || event.ctrlKey || event.altKey) return
    const { id } = node.dataset
    const ids = state.selected.has(id) ? [...state.selected] : [id]
    if (event.key === 'F2') app.act('rename', [id])
    else if (event.key === 'Delete') app.act(store.get(id).trashed ? 'forever' : 'delete', ids)
    else return
    event.preventDefault()
  }, { signal })

  // Escape clears the selection, unless something that Escape closes is open over the page.
  root.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !state.selected.size || root.querySelector(':popover-open, dialog:modal') || event.target.matches('.editable-field, [type="search"]')) return
    app.clear()
  }, { signal })

  for (const button of the('new').querySelectorAll('[data-do]')) {
    button.addEventListener('click', () => ({ folder: app.create, upload: () => the('picker').click(), 'upload-folder': () => the('folder-picker').click() })[button.dataset.do](), { signal })
  }

  Object.assign(app, { detach, lost })
}
