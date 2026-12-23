/**
 * Password: shows a password field's characters from the button beside it, and hides them again by itself.
 *
 * The root is the reveal button, `input-group-reveal`: a toggle with `aria-pressed` whose name stays the same in
 * both states ("Show password"). Its field is the one of the input group it stands in, which it names with
 * `aria-controls`; the script writes the attribute where the markup has none, giving the field an id where it
 * has none. A button outside a group shows the field its `aria-controls` names. A press
 * changes the field's `type` between `password` and `text` and nothing else about it: the value, the caret and
 * the selection are put back as they were, and a press of the pointer never takes the focus from the field, so
 * typing goes on. Nothing stops a paste, and `autocomplete` is the markup's, so a password manager fills and
 * saves the field as before.
 *
 * A password that shows is hidden again when its form is submitted or reset and when the page is left
 * (`pagehide`), so the browser never stores it as the text of a text field, restores it into a form on the way
 * back, or leaves it on the screen in a page kept for the back button. While it shows the field is a text field,
 * so the script makes sure nothing proofreads it: a field without `spellcheck`, `autocapitalize` or `autocorrect`
 * is given `false`, `none` and `off`, which `detach` takes back.
 *
 * A `field-caps` in the same `field` is the line that says Caps Lock is on. The script shows it while a key
 * pressed in the field reports the lock (`getModifierState('CapsLock')`), adds it to the field's
 * `aria-describedby` for as long as it shows, and hides it when the field is left. The words are the markup's.
 */

/** @type {WeakMap<Element, AbortController>} */
const attached = new WeakMap()

/** Counts the ids the script gives out, so each is its own on the page. */
let ids = 0

/** What keeps a browser from proofreading a password while it shows as text. */
const plain = /** @type {const} */ ([['spellcheck', 'false'], ['autocapitalize', 'none'], ['autocorrect', 'off']])

/**
 * The field a reveal button shows: the field of its input group, or the one its `aria-controls` names. The
 * group comes first, so two copies of one form on a page, with the same ids, each show their own.
 * @param {HTMLButtonElement} button
 * @returns {HTMLInputElement | null}
 */
function fieldOf(button) {
  const own = button.closest('.input-group')?.querySelector('input.input-group-field')
  if (own) return /** @type {HTMLInputElement} */ (own)
  const tree = /** @type {Document | ShadowRoot} */ (button.getRootNode())
  const scope = 'getElementById' in tree ? tree : button.ownerDocument
  const named = (button.getAttribute('aria-controls') ?? '').split(/\s+/).filter(Boolean)
    .map((id) => scope.getElementById(id))
    .find((element) => element?.matches('input'))
  return /** @type {HTMLInputElement | null} */ (named ?? null)
}

/**
 * @param {HTMLButtonElement} root The button with the `input-group-reveal` class.
 * @returns {() => void} Removes the listeners, hides the password and takes back the attributes the script added.
 */
export function password(root) {
  attached.get(root)?.abort()
  const controller = new AbortController()
  const { signal } = controller
  attached.set(root, controller)
  const field = fieldOf(root)
  if (!field) return () => controller.abort()
  const view = root.ownerDocument.defaultView

  /** @type {(() => void)[]} What `detach` takes back. */
  const added = []
  if (!root.hasAttribute('aria-controls')) {
    if (!field.id) {
      field.id = `password-${++ids}`
      added.push(() => field.removeAttribute('id'))
    }
    root.setAttribute('aria-controls', field.id)
    added.push(() => root.removeAttribute('aria-controls'))
  }
  for (const [name, value] of plain) {
    if (field.hasAttribute(name)) continue
    field.setAttribute(name, value)
    added.push(() => field.removeAttribute(name))
  }

  const shown = () => field.type === 'text'

  /**
   * Show or hide the characters. A change of type may move the caret to an end or drop the selection, so both
   * are read first and written back; a field that does not have the focus is not given it.
   * @param {boolean} show
   */
  const set = (show) => {
    if (show !== shown()) {
      const { selectionStart, selectionEnd, selectionDirection } = field
      field.type = show ? 'text' : 'password'
      if (selectionStart !== null && selectionEnd !== null) {
        try {
          field.setSelectionRange(selectionStart, selectionEnd, selectionDirection ?? undefined)
        } catch {}
      }
    }
    root.setAttribute('aria-pressed', String(show))
  }

  // A press of the pointer on a button takes the focus to it. Refusing that leaves the caret in the field, so a
  // reader who looks at what they typed goes on typing; the keys reach the button through Tab as they always do.
  root.addEventListener('mousedown', (event) => event.preventDefault(), { signal })
  root.addEventListener('click', () => {
    if (root.disabled || root.getAttribute('aria-disabled') === 'true' || field.disabled) return
    set(!shown())
  }, { signal })

  // Hidden again before the form's values are read or stored, and after a reset has put the first value back.
  const hide = () => set(false)
  field.form?.addEventListener('submit', hide, { signal, capture: true })
  field.form?.addEventListener('reset', hide, { signal })
  view?.addEventListener('pagehide', hide, { signal })

  /** The line that says Caps Lock is on, where the field's `field` has one. */
  const caps = /** @type {HTMLElement | null} */ (field.closest('.field')?.querySelector('.field-caps') ?? null)
  if (caps) {
    if (!caps.id) {
      caps.id = `${field.id || 'password'}-caps-${++ids}`
      added.push(() => caps.removeAttribute('id'))
    }
    /**
     * The line shows, and describes the field, only while the lock is on.
     * @param {boolean} on
     */
    const warn = (on) => {
      if (caps.hidden === !on) return
      caps.hidden = !on
      const ids = (field.getAttribute('aria-describedby') ?? '').split(/\s+/).filter((id) => id && id !== caps.id)
      if (on) ids.push(caps.id)
      if (ids.length) field.setAttribute('aria-describedby', ids.join(' '))
      else field.removeAttribute('aria-describedby')
    }
    /** @param {Event} event */
    const read = (event) => {
      const state = /** @type {KeyboardEvent} */ (event).getModifierState?.('CapsLock')
      // An event that is not a real key press (a password manager's, an autofill's) knows nothing of the lock.
      if (typeof state === 'boolean') warn(state)
    }
    // Both ends of a press: the lock's own key reports the new state on the way down on one system and on the way up on another.
    field.addEventListener('keydown', read, { signal })
    field.addEventListener('keyup', read, { signal })
    field.addEventListener('blur', () => warn(false), { signal })
    // Nothing is known of the lock until a key says so.
    warn(false)
    added.push(() => warn(false))
  }

  set(shown())

  signal.addEventListener('abort', () => {
    set(false)
    for (const undo of added.reverse()) undo()
    if (attached.get(root) === controller) attached.delete(root)
  })
  return () => controller.abort()
}
