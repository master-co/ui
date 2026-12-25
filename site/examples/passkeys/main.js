import { editable } from '@master/ui/behaviors/editable.js'

/**
 * Stands in for `navigator.credentials.create()` and for the server that stores the public key: no device is asked
 * here. The real one asks for a face, a finger or a PIN while the promise waits, and rejects with `NotAllowedError`
 * when the person cancels or waits too long. Here every second one does, so that both answers can be seen.
 */
let asked = 0
async function askDevice() {
  await new Promise((resolve) => setTimeout(resolve, 1200))
  if (++asked % 2 === 0) throw new DOMException('The operation was cancelled', 'NotAllowedError')
  return { id: `new-${asked}`, name: 'Android phone', where: 'In Google Password Manager, on your phone and in Chrome', home: 'Google Password Manager' }
}

/**
 * Passkeys: a list a server wrote, each named in place, one added by the device and one removed after a question.
 *
 * A new passkey arrives with the name of its device and its name field open, because the person knows a better one now
 * and will not come back to write it. Removing it here takes it from the account and not from its keychain, which is
 * why the question names the place.
 *
 * `create` answers `{ id, name, where, home }` or rejects as `navigator.credentials.create()` does; `rename` and
 * `remove` receive the id and reject when nothing was kept. Returns the function that stops the example.
 */
export function mount(root, { create = askDevice, rename = async (id, name) => { void id, name }, remove = async (id) => { void id } } = {}) {
  const controller = new AbortController()
  const { signal } = controller
  const find = (name) => root.querySelector(`[data-passkeys-${name}]`)
  const list = find('list')
  const status = find('status')
  const dialog = find('dialog')
  const add = find('add')
  const names = new WeakMap()
  const attached = []
  let leaving = null

  const nameOf = (row) => names.get(row).value

  /** The name stands in three places: the preview, its label, and the end of "Remove" for a screen reader. */
  function label(row) {
    row.querySelector('.editable-preview').setAttribute('aria-label', `${nameOf(row)}, rename`)
    row.querySelector('[data-passkey-remove] .sr-only').textContent = ` ${nameOf(row)}`
  }

  function start(row) {
    const name = editable(row.querySelector('[data-passkey-name]'))
    let kept = name.value
    names.set(row, name)
    attached.push(name)
    row.querySelector('.editable-field').addEventListener('change', async () => {
      label(row)
      try {
        await rename(row.dataset.passkey, nameOf(row))
        if (signal.aborted) return
        kept = nameOf(row)
        status.textContent = `Renamed to “${kept}”.`
      } catch {
        if (signal.aborted) return
        name.value = kept
        label(row)
        status.textContent = `Not renamed, so it is still “${kept}”. Try again.`
      }
    }, { signal })
  }

  function draw() {
    find('some').hidden = !list.children.length
    find('none').hidden = list.children.length > 0
  }

  /** While the device is asked, the plus gives its place to a spinner, so the button keeps its width. */
  function wait(is) {
    add.setAttribute('aria-busy', String(is))
    add.querySelector('.icon').toggleAttribute('hidden', is)
    find('waiting').hidden = !is
  }

  add.addEventListener('click', async () => {
    if (add.getAttribute('aria-busy') === 'true') return
    wait(true)
    status.textContent = 'Confirm on your device.'
    try {
      const key = await create()
      if (signal.aborted) return
      const row = find('row').content.querySelector('.list-row').cloneNode(true)
      row.dataset.passkey = key.id
      row.dataset.home = key.home
      row.querySelector('.list-description').textContent = key.where
      const field = row.querySelector('.editable-field')
      field.value = key.name
      row.querySelector('.editable-preview').firstChild.data = key.name
      list.prepend(row)
      start(row)
      label(row)
      draw()
      status.textContent = 'Added. Give it a name you will know it by.'
      names.get(row).edit()
    } catch (error) {
      if (signal.aborted) return
      status.textContent = error.name === 'InvalidStateError'
        ? 'This device holds a passkey for your account already.'
        : error.name === 'NotAllowedError'
          ? 'Nothing was added, because the device did not confirm it. You can try again.'
          : 'Nothing was added. Check your connection and try again.'
    } finally {
      wait(false)
    }
  }, { signal })

  list.addEventListener('click', (event) => {
    const row = event.target.closest('[data-passkey-remove]')?.closest('[data-passkey]')
    if (!row) return
    leaving = row
    find('which').textContent = nameOf(row)
    find('home').textContent = row.dataset.home
    find('last').hidden = list.children.length > 1
    dialog.showModal()
  }, { signal })

  find('confirm').addEventListener('click', async () => {
    const row = leaving
    const name = nameOf(row)
    try { await remove(row.dataset.passkey) } catch {
      if (signal.aborted) return
      dialog.close()
      status.textContent = `“${name}” was not removed. Check your connection and try again.`
      return
    }
    if (signal.aborted) return
    dialog.close()
    const next = row.nextElementSibling ?? row.previousElementSibling
    row.remove()
    draw()
    ;(next?.querySelector('[data-passkey-remove]') ?? add).focus()
    status.textContent = `“${name}” no longer opens your account.`
  }, { signal })

  for (const row of list.children) start(row)
  draw()

  return () => {
    controller.abort()
    for (const detach of attached) detach()
  }
}
