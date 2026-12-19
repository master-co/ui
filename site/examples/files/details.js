import { editable } from '@master/ui/behaviors/editable.js'
import { activity, me, now, people } from './data.js'
import { ago, kind, stamp } from './format.js'

/** Details: beside the list where the shell has an aside, in a dialog where it has not. */
export function details(app) {
  const { root, signal, page, view, the, store, draw, part, template, later, panel, aside, sheet, drawer, state } = app

  const naming = editable(part(panel, 'rename'))
  app.detach.push(naming)

  /** Fill the panel from the item that is open. */
  function describe() {
    const item = store.get(state.open)
    const preview = part(panel, 'preview')
    const large = draw.picture(item, '3x2')
    const image = part(preview, 'picture')
    image.hidden = !large
    if (large) Object.assign(image, { src: large, alt: item.alt ?? item.name })
    preview.querySelector('svg')?.remove()
    if (!large) preview.append(draw.icon(`${kind(item).icon}-lg`))
    if (naming.value !== item.name) naming.value = item.name
    part(panel, 'type').textContent = item.trashed ? `${kind(item).label}, in Trash` : kind(item).label
    part(panel, 'size').textContent = draw.amount(item)
    Object.assign(part(panel, 'modified'), { dateTime: item.modified, textContent: stamp(item.modified) })
    part(panel, 'owner').textContent = item.owner === me ? `${people[me].name} (you)` : people[item.owner]?.name ?? item.owner
    part(panel, 'location').replaceChildren(...store.above(item).map((folder) => {
      const step = template('crumb').firstElementChild.cloneNode(true)
      Object.assign(step.querySelector('a'), { href: app.hrefOf(folder), textContent: folder.name }).dataset.folder = folder.id
      return step
    }))
    const role = (id) => id === item.owner ? 'Owner' : item.roles?.[id] === 'edit' ? 'Can edit' : 'Can view'
    part(panel, 'people').replaceChildren(...[...new Set([item.owner, ...item.shared])].map((id) => {
      const row = template('person').firstElementChild.cloneNode(true)
      const person = people[id]
      if (person) row.querySelector('img').src = person.photo
      else row.querySelector('img').remove()
      row.querySelector('.avatar-fallback').textContent = person?.initials ?? id[0].toUpperCase()
      row.querySelector('.list-title').textContent = person ? `${person.name}${id === me ? ' (you)' : ''}` : id
      row.querySelector('.list-end').textContent = role(id)
      return row
    }))
    const events = activity[item.id] ?? [{ who: item.owner, what: item.folder ? 'changed what it holds' : 'changed it', when: item.modified }]
    part(panel, 'activity').replaceChildren(...events.map((event) => {
      const node = template('event').firstElementChild.cloneNode(true)
      node.querySelector('.timeline-title').textContent = `${people[event.who]?.name ?? event.who} ${event.what}`
      Object.assign(node.querySelector('time'), { dateTime: event.when, textContent: ago(event.when, now), title: stamp(event.when) })
      return node
    }))
    part(panel, 'refused').hidden = true
    for (const control of [part(panel, 'name'), panel.querySelector('[data-do="share-open"]')]) control.disabled = !!item.trashed
  }

  /** Show the details of an item, and with `rename` open its name for editing at once. */
  function show(id, { rename: edit = false } = {}) {
    state.open = id
    describe()
    arrange()
    app.mark()
    if (edit && !store.get(id).trashed) later(() => naming.edit(), sheet.open ? 120 : 0)
    else if (!sheet.open) app.say(`Details of ${store.get(id).name} are shown beside the list`)
  }

  /** Close the details. Focus that was inside them, or a press on their button, returns to the item they were about. */
  function hide() {
    const inside = (node) => Boolean(node) && (panel.contains(node) || aside.contains(node))
    const back = inside(page.activeElement) || inside(app.opener) ? app.nameOf(state.open) : null
    state.open = null
    aside.hidden = true
    if (sheet.open) sheet.close()
    app.mark()
    back?.focus()
  }
  aside.querySelector('[data-do="close-details"]').addEventListener('click', hide, { signal })
  // The dialog can also be closed by Esc, its scrim or its own button: the page follows.
  sheet.addEventListener('close', () => {
    // A close the page asked for, because the panel went back beside the list, changes nothing.
    if (moved) return void (moved = false)
    if (!state.open) return
    state.open = null
    app.mark()
  }, { signal })
  panel.querySelector('[data-do="share-open"]').addEventListener('click', () => app.share([state.open]), { signal })

  // A new name is saved when the field says change. One the folder cannot take is put back, with the reason.
  part(panel, 'rename').addEventListener('change', (event) => {
    const item = store.get(state.open)
    const refusal = part(panel, 'refused')
    refusal.hidden = true
    if (event.target.value.trim() === item.name) return
    const refused = app.refuses(item, event.target.value)
    if (!refused) return app.rename(item, event.target.value.trim())
    naming.value = item.name
    refusal.textContent = refused
    refusal.hidden = false
  }, { signal })

  /** Move a node to another holder without losing what it holds: with moveBefore() the focus moves with it. */
  function carry(node, holder) {
    if (node.parentElement === holder) return
    if ('moveBefore' in holder) return holder.moveBefore(node, null)
    const held = node.contains(page.activeElement) ? page.activeElement : null
    holder.append(node)
    held?.focus()
  }

  let moved = false
  /**
   * Put the places and the details where the shell has room for them. The shell decides: the sidebar leaves
   * below 48rem of shell and the aside below 64rem, and what they held moves into its dialog, the same nodes.
   */
  function arrange() {
    const rem = parseFloat(view.getComputedStyle(page.documentElement).fontSize)
    const sidebar = the('sidebar')
    const away = view.getComputedStyle(sidebar).display === 'none'
    carry(the('places'), away ? the('places-away') : sidebar)
    if (!away && drawer.open) drawer.close()
    const beside = root.clientWidth >= 64 * rem
    carry(panel, beside ? the('details-home') : the('details-away'))
    aside.hidden = !(beside && state.open)
    if (state.open && !beside && !sheet.open) sheet.showModal()
    if (beside && sheet.open) {
      moved = true
      sheet.close()
    }
  }
  const watching = new view.ResizeObserver(arrange)
  watching.observe(root)

  Object.assign(app, { describe, show, hide, arrange, watching })
}
