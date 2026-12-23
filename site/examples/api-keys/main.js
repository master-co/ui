import { copy } from '@master/ui/behaviors/copy.js'

/**
 * API keys: a list a server wrote, and the four things done to it: create, rename, roll and revoke.
 *
 * The rows are markup, so the list reads in full without this script. The script opens the dialogs the row
 * menus name, writes what each one did into the row it was about, says it in the status, and shows a new
 * secret once: after a key is created or rolled, the reveal dialog holds the secret until the reader says it is
 * stored, and the field is emptied the moment the dialog closes.
 *
 * Nothing here is sent anywhere. The secret is random characters made in the page; in an application the
 * server makes it, returns it once in the answer to the request that created it, and keeps only its hash.
 *
 * Returns the function that stops it and puts the list back as it arrived.
 */
export function mount(root) {
  const controller = new AbortController()
  const { signal } = controller
  const list = root.querySelector('[data-keys-list]')
  const template = root.querySelector('[data-keys-row]')
  const status = root.querySelector('[data-keys-status]')
  const opener = root.querySelector('[commandfor="keys-create"]')
  const create = root.querySelector('#keys-create')
  const reveal = root.querySelector('#keys-reveal')
  const confirm = root.querySelector('#keys-confirm')
  const rename = root.querySelector('#keys-rename')
  const secret = reveal.querySelector('#keys-reveal-secret code')
  const scopes = [...create.querySelectorAll('[name="scope"]')]
  const arrived = list.innerHTML
  const date = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
  /** The row a dialog is about, what the confirmation is for, and a key that waits for its dialog to close. */
  let subject = null
  let intent = ''
  let pending = null
  let made = 0

  const say = (message) => { status.textContent = message }
  const nameOf = (row) => row.querySelector('[data-keys-name]').textContent
  const maskOf = (row) => row.querySelector('[data-keys-mask]').textContent

  /** A secret as the server would return it once: a prefix that says what it is, then 24 random characters. */
  function generate() {
    const letters = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'
    return 'atl_live_' + [...crypto.getRandomValues(new Uint8Array(24))].map(byte => letters[byte % letters.length]).join('')
  }

  /** The secret is shown once. The list only ever holds its last four characters. */
  function show(row, value, title) {
    row.querySelector('[data-keys-mask]').textContent = `atl_live_…${value.slice(-4)}`
    reveal.querySelector('.dialog-title').textContent = title
    reveal.querySelector('[data-keys-reveal-name]').textContent = nameOf(row)
    secret.textContent = value
    reveal.showModal()
  }

  /** A row for a new key, from the template: the menu and its button are joined by an id of their own. */
  function add({ name, granted }) {
    const row = template.content.firstElementChild.cloneNode(true)
    const id = `keys-menu-new-${++made}`
    row.querySelector('[data-keys-name]').textContent = name
    row.querySelector('[data-keys-scopes]').replaceChildren(...granted.map(scope => Object.assign(document.createElement('span'), { className: 'badge badge-sm', textContent: scope })))
    const created = row.querySelector('time')
    // Both say the reader's own day: `toISOString` would give the day in UTC, another one for part of every day.
    const now = new Date()
    created.dateTime = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((part) => String(part).padStart(2, '0')).join('-')
    created.textContent = date.format(now)
    row.querySelector('[data-keys-more]').setAttribute('popovertarget', id)
    row.querySelector('[data-keys-more]').setAttribute('aria-label', `Actions for ${name}`)
    row.querySelector('[popover]').id = id
    list.prepend(row)
    return row
  }

  /** At least one scope: a key that may do nothing is a mistake, and no native rule says "one of these". */
  function check() {
    scopes[0].setCustomValidity(scopes.some(input => input.checked) ? '' : 'Tick at least one scope.')
  }
  create.addEventListener('change', check, { signal })

  // A name of spaces alone passes `required`, and would leave a key nobody can tell from another.
  for (const dialog of [create, rename]) {
    const name = dialog.querySelector('[name="name"]')
    name.addEventListener('input', () => name.setCustomValidity(name.value && !name.value.trim() ? 'Fill in this field.' : ''), { signal })
  }

  create.querySelector('form').addEventListener('submit', (event) => {
    const data = new FormData(event.target)
    pending = { name: String(data.get('name')).trim(), granted: data.getAll('scope').map(String) }
  }, { signal })

  // The reveal opens once the form's dialog has closed, so the browser has already returned focus to the
  // button that opened it, and that is where focus goes back to when the reveal closes.
  create.addEventListener('close', () => {
    const key = pending
    pending = null
    create.querySelector('form').reset()
    check()
    if (!key) return
    subject = add(key)
    intent = 'create'
    show(subject, generate(), 'Copy your key now')
  }, { signal })

  // closedby="none" keeps Esc and a click beside the dialog from closing it. An engine that does not know
  // the attribute still sends Esc as a cancel request, which is refused here.
  reveal.addEventListener('cancel', (event) => event.preventDefault(), { signal })
  reveal.addEventListener('close', () => {
    secret.textContent = ''
    reveal.querySelector('form').reset()
    say(intent === 'roll' ? `${nameOf(subject)} was rolled. Its new key is ${maskOf(subject)}.` : `${nameOf(subject)} was created. Its key is ${maskOf(subject)}.`)
    // After a roll, focus goes back to the row the key is in; the menu that started it has closed.
    if (intent === 'roll') subject.querySelector('[data-keys-more]').focus()
  }, { signal })

  list.addEventListener('click', (event) => {
    const item = event.target.closest('[data-keys-action]')
    if (!item) return
    subject = item.closest('.table-grid-row')
    intent = item.dataset.keysAction
    // Closing the menu first returns focus to its button, which is where a dialog sends it back on closing.
    item.closest('[popover]').hidePopover()
    const name = nameOf(subject)
    if (intent === 'rename') {
      const field = rename.querySelector('[name="name"]')
      field.value = name
      field.setCustomValidity('')
      rename.returnValue = ''
      rename.showModal()
      return
    }
    const rolling = intent === 'roll'
    confirm.querySelector('[data-keys-confirm-title]').textContent = rolling ? `Roll ${name}?` : `Revoke ${name}?`
    const mask = Object.assign(document.createElement('code'), { className: 'code whitespace-nowrap', textContent: maskOf(subject) })
    confirm.querySelector('[data-keys-confirm-description]').replaceChildren(...(rolling
      ? ['Atlas makes a new secret, and anything that still sends ', mask, ' is refused from now on. The name, the scopes and the expiry stay.']
      : ['Anything that sends ', mask, ' is refused from now on. A revoked key cannot be restored.']))
    confirm.querySelector('[data-keys-confirm-button]').textContent = rolling ? 'Roll key' : 'Revoke key'
    confirm.showModal()
  }, { signal })

  rename.addEventListener('close', () => {
    const next = rename.querySelector('[name="name"]').value.trim()
    if (rename.returnValue !== 'save') return
    subject.querySelector('[data-keys-name]').textContent = next
    subject.querySelector('[data-keys-more]').setAttribute('aria-label', `Actions for ${next}`)
    say(`Renamed to ${next}.`)
  }, { signal })

  confirm.addEventListener('close', () => {
    if (confirm.returnValue !== 'confirm') return
    confirm.returnValue = ''
    if (intent === 'roll') return show(subject, generate(), 'Copy your new key now')
    // Revoked: the row stays, quieter, says so in words, and has nothing left to do to it.
    const next = [...list.querySelectorAll('[data-keys-more]')].find(button => !subject.contains(button))
    subject.querySelector('[data-keys-state]').replaceChildren(Object.assign(document.createElement('span'), { className: 'badge badge-sm', textContent: 'Revoked' }))
    for (const cell of subject.querySelectorAll('[data-keys-dim]')) cell.classList.add('fg-text-muted')
    subject.querySelector('.table-actions').replaceChildren()
    subject.toggleAttribute('data-keys-revoked', true)
    // Below the keys that still work, above the ones revoked before it.
    list.insertBefore(subject, [...list.querySelectorAll('[data-keys-revoked]')].find(row => row !== subject) ?? null)
    say(`${nameOf(subject)} was revoked.`)
    ;(next ?? opener).focus()
  }, { signal })

  const detach = copy(reveal.querySelector('.copy'), { refused: 'Not copied. The key is selected: copy it with the keyboard.' })
  check()

  return () => {
    controller.abort()
    detach()
    for (const dialog of [create, reveal, confirm, rename]) dialog.close()
    secret.textContent = ''
    list.innerHTML = arrived
    say('')
  }
}
