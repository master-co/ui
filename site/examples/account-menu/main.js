/** Stands in for the server. */
const keep = async (value) => { void value }

/** The dot on the photo, and the word that says the same. */
const states = { free: 'var(--color-success)', busy: 'var(--color-danger)', away: 'var(--color-text-muted)' }

/**
 * Account menu: a popover of the reader's own things, opened from their photo.
 *
 * It opens and closes without a script. What the script adds is what the choices do: the status is drawn on the photo
 * and said in the button's name, the theme is set on the document at once and with the panel still open, so it can be
 * compared, and signing out takes the page away.
 *
 * The question mark is a shortcut of one key, so it can be turned off in the list it opens: a person who dictates would
 * set it off with an ordinary sentence.
 *
 * `status`, `theme`, `single` and `leave` receive what was chosen, for the server to keep. The example opens by itself,
 * to be seen. In a product the panel waits for its button: call it with `open: false`. Returns the function that stops
 * the example.
 */
export function mount(root, { open = true, status = keep, theme = keep, single = keep, leave = async () => {} } = {}) {
  const controller = new AbortController()
  const { signal } = controller
  const { ownerDocument: page } = root
  const find = (name) => root.querySelector(`[data-account-${name}]`)
  const panel = root.querySelector('#account')
  const button = root.querySelector('#account-button')
  const keys = root.querySelector('#account-keys')
  const before = page.documentElement.style.colorScheme

  panel.addEventListener('change', ({ target }) => {
    if (target.name === 'status') {
      find('dot').style.setProperty('--avatar-status', states[target.value])
      button.setAttribute('aria-label', `Account of Yi-ching Lin, status: ${target.value}`)
      status(target.value)
    } else {
      page.documentElement.style.colorScheme = target.value || before
      theme(target.value || 'system')
    }
  }, { signal })

  // Stands in for the router: the page behind the panel becomes the one that was chosen.
  panel.addEventListener('click', (event) => {
    const link = event.target.closest('[data-account-go]')
    if (!link) return
    event.preventDefault()
    panel.hidePopover()
    root.querySelector('#account-page').textContent = link.dataset.accountGo
    root.querySelector('#account-page').focus()
    find('line').textContent = `${link.dataset.accountGo} opens here.`
    find('work').hidden = true
  }, { signal })

  panel.addEventListener('beforetoggle', (event) => { if (event.newState === 'open') keys.close() }, { signal })
  root.querySelector('[commandfor="account-keys"][command="show-modal"]').addEventListener('click', () => panel.hidePopover(), { signal })
  // From the keyboard the list opens at once, unless the person is writing, has turned the key off or is signed out.
  // The browser gives the focus back to where it was when the list closes.
  page.addEventListener('keydown', (event) => {
    if (event.key !== '?' || event.ctrlKey || event.metaKey || !find('single').checked || find('in').hidden) return
    if (event.target.closest?.('textarea, select, [contenteditable], input:not([type=radio], [type=checkbox])') || keys.open) return
    event.preventDefault()
    panel.hidePopover()
    keys.showModal()
  }, { signal })
  find('single').addEventListener('change', ({ target }) => {
    find('key').hidden = !target.checked
    single(target.checked)
  }, { signal })

  find('leave').addEventListener('click', async () => {
    await leave()
    if (signal.aborted) return
    panel.hidePopover()
    find('in').hidden = true
    find('out').hidden = false
    root.querySelector('#account-left').focus()
  }, { signal })
  find('back').addEventListener('click', () => {
    find('in').hidden = false
    find('out').hidden = true
    button.focus()
  }, { signal })

  if (open) panel.showPopover({ source: button })

  return () => {
    controller.abort()
    page.documentElement.style.colorScheme = before
    panel.hidePopover()
    keys.close()
  }
}
