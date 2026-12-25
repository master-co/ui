import { toast } from '@master/ui/behaviors/toast.js'

/** How a version of the live site stands to the one that is live. */
const states = {
  live: { word: 'Live', tone: ['badge-success', 'badge-dot'] },
  newer: { word: 'Rolled back', tone: [] },
  older: { word: 'Replaced', tone: [] },
}

/**
 * A project and the one thing that is done from its overview: putting an earlier version back. The table of
 * deployments is the data; what is live is written from the row that is live. Rolling back asks first and says
 * what leaves the site, going forward again is the same step the other way, and a toast undoes either. Serving a
 * version belongs to the application: here a timer stands in for it. Returns the function that releases all of it.
 */
export function mount(root) {
  const controller = new AbortController()
  const { signal } = controller
  const page = root.ownerDocument
  const view = page.defaultView
  const one = (selector, from = root) => from.querySelector(selector)
  const all = (selector, from = root) => [...from.querySelectorAll(selector)]

  const versions = all('[data-production]')
  const menu = one('[data-menu]')
  const change = one('[data-switch]')
  const dialog = one('[data-dialog]')
  const confirm = one('[data-confirm]')
  const status = one('[data-status]')
  const toasts = one('[data-toasts]')
  const back = one('[data-back]')
  const detachToast = toast(toasts)
  const timers = new Set()
  const later = (run, wait) => { const timer = view.setTimeout(() => { timers.delete(timer); run() }, wait); timers.add(timer); return timer }

  let live = versions[0]
  /** The row the menu was opened from, and the version the dialog asks about. */
  let row
  let target
  /** The change that was confirmed and is not done yet. */
  let pending

  const title = (version) => one('[data-title]', version).textContent
  const when = (version) => one('[data-when]', version).textContent
  /** Rows run from the newest down, so a row further down is an earlier version. */
  const earlier = (version) => versions.indexOf(version) > versions.indexOf(live)

  function draw() {
    for (const version of versions) {
      const badge = one('[data-state]', version)
      const { word, tone } = states[version === live ? 'live' : earlier(version) ? 'older' : 'newer']
      badge.textContent = word
      badge.classList.remove('badge-success', 'badge-dot')
      badge.classList.add(...tone)
    }
    one('[data-live="title"]').textContent = title(live)
    one('[data-live="when"]').replaceChildren(one('[data-when]', live).cloneNode(true))
    one('[data-live="who"]').textContent = one('[data-who]', live).textContent
    one('[data-live="version"]').textContent = live.dataset.version
    one('[data-live="took"]').textContent = live.dataset.took
    back.hidden = live === versions.at(-1)
  }

  /** Ask before a version is put live, and name every change that leaves the site or comes back to it. */
  function ask(version) {
    target = version
    const down = earlier(version)
    const [from, to] = [versions.indexOf(live), versions.indexOf(version)]
    const between = down ? versions.slice(from, to) : versions.slice(to, from)
    one('[data-dialog-title]').textContent = `${down ? 'Roll back' : 'Go forward'} to ${when(version).replace('Today', 'today')}?`
    one('[data-leaving-title]').textContent = down ? 'Leaves the site until you go forward again' : 'Comes back to the site'
    one('[data-leaving]').replaceChildren(...between.map((each) => {
      const item = page.createElement('li')
      item.className = 'bullets-item'
      item.textContent = title(each)
      return item
    }))
    confirm.textContent = down ? 'Roll back' : 'Go forward'
    dialog.showModal()
  }

  /** Take the reader to what is live now: the facts there are what has just changed. */
  function look() {
    one('#project-live').focus({ preventScroll: true })
    one('#project-live').scrollIntoView({ block: 'nearest' })
  }

  function put(version) {
    const before = live
    live = version
    draw()
    status.textContent = `${title(version)} is live.`
    // An earlier notice names a version that is no longer live.
    for (const old of all('.toast', toasts)) old.close()
    const notice = one('template').content.firstElementChild.cloneNode(true)
    one('.toast-title', notice).textContent = versions.indexOf(version) > versions.indexOf(before) ? 'Rolled back' : 'Gone forward'
    one('.toast-description', notice).textContent = `Live now: ${title(version)}`
    one('.toast-action .btn', notice).textContent = 'Undo'
    toasts.append(notice)
    notice.addEventListener('close', () => {
      if (notice.returnValue === 'act') { live = before; draw(); look(); status.textContent = `${title(before)} is live again.` }
      later(() => notice.remove(), 400)
    }, { signal })
  }

  // A press reaches the button before its menu opens, so the menu can be written for the row it belongs to.
  root.addEventListener('click', ({ target: pressed }) => {
    const button = pressed.closest('[popovertarget="project-actions"]')
    if (!button || button === change) return
    row = button.closest('[data-version]')
    const can = versions.includes(row) && row !== live
    change.hidden = !can
    if (can) one('[data-switch-words]').textContent = earlier(row) ? 'Roll back to this…' : 'Go forward to this…'
  }, { capture: true, signal })
  change.addEventListener('click', () => ask(row), { signal })
  back.addEventListener('click', () => ask(versions[versions.indexOf(live) + 1]), { signal })

  confirm.addEventListener('click', () => {
    if (confirm.getAttribute('aria-disabled') === 'true') return
    confirm.setAttribute('aria-disabled', 'true')
    confirm.textContent = confirm.textContent === 'Roll back' ? 'Rolling back…' : 'Going forward…'
    pending = later(() => {
      dialog.close()
      put(target)
      look()
    }, 900)
  }, { signal })
  // Closed before it was done, the change is given up: what a later opening asks about is another one.
  dialog.addEventListener('close', () => {
    timers.delete(pending)
    view.clearTimeout(pending)
    confirm.removeAttribute('aria-disabled')
  }, { signal })

  draw()

  return () => {
    controller.abort()
    for (const timer of timers) view.clearTimeout(timer)
    detachToast()
    if (dialog.open) dialog.close()
  }
}
