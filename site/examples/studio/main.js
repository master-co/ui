/** What a word field shows in the preview while it is empty. */
const fallback = { name: 'Untitled site' }

/** Put a node at the end of another, keeping its focus and its state where the browser can. */
const move = (node, target) => ('moveBefore' in target ? target.moveBefore(node, null) : target.append(node))

/**
 * A studio: a form at the start and, at the end, a preview of what it edits, which follows every keystroke. The
 * preview is one set of elements: it stands in the aside while the shell shows it and in a drawer while it does
 * not, and inside it the site stands in a window or on a phone. Each move is of the same elements, so the frame
 * that was chosen, and the focus with moveBefore(), go with them. Publishing belongs to the application: here
 * what was published is kept in memory, to say what has changed since. This module returns the function that
 * releases all of it.
 */
export function mount(root) {
  const controller = new AbortController()
  const { signal } = controller
  const document = root.ownerDocument
  const form = root.querySelector('[data-form]')
  const summary = root.querySelector('[data-summary]')
  const status = root.querySelector('[data-status]')
  const discard = form.querySelector('[type="reset"]')
  const publish = form.querySelector('.btn-primary')
  const preview = root.querySelector('[data-preview]')
  const home = root.querySelector('[data-preview-home]')
  const away = root.querySelector('[data-preview-away]')
  const drawer = root.querySelector('#studio-preview-drawer')
  const toggle = root.querySelector('[data-preview-toggle]')
  const site = preview.querySelector('[data-site]')
  const frames = [...preview.querySelectorAll('[data-frame]')]

  const fields = [...form.elements].filter((field) => field.name)
  const read = () => Object.fromEntries(fields.map((field) => [field.name, field.type === 'checkbox' ? field.checked : field.value]))
  let published = read()
  let note = 'Everything is published.'

  /** Set a text only when it changes, so the status is announced once for each change and not for each key. */
  const say = (element, text) => {
    if (element.textContent !== text) element.textContent = text
  }

  /**
   * Show what the form holds now: a word field as the text of the parts that name it, a switch as a part that is
   * there or not. Then say how far the form is from what was published, in the foot and in the header's badge.
   */
  function render() {
    const values = read()
    for (const [name, value] of Object.entries(values)) {
      if (typeof value === 'boolean') {
        for (const part of root.querySelectorAll(`[data-part="${name}"]`)) part.hidden = !value
      } else {
        for (const out of root.querySelectorAll(`[data-out="${name}"]`)) say(out, value.trim() || fallback[name] || '')
      }
    }
    const changed = fields.filter((field) => values[field.name] !== published[field.name]).length
    say(summary, changed ? `${changed} ${changed === 1 ? 'change' : 'changes'} not published` : note)
    say(status, changed ? 'Changes not published' : 'Published')
    status.classList.toggle('badge-success', !changed)
    status.classList.toggle('badge-warning', changed > 0)
    // With nothing to discard or publish, both buttons say so and stay in the tab order, where they were found.
    for (const button of [discard, publish]) button.setAttribute('aria-disabled', String(!changed))
  }

  form.addEventListener('input', render, { signal })

  // Discard goes back to what was published, which is not what the page first held once something has been.
  form.addEventListener('reset', (reset) => {
    reset.preventDefault()
    for (const field of fields) {
      if (field.type === 'checkbox') field.checked = published[field.name]
      else field.value = published[field.name]
    }
    render()
  }, { signal })

  form.addEventListener('submit', (submit) => {
    submit.preventDefault()
    if (publish.getAttribute('aria-disabled') === 'true') return
    published = read()
    note = `Published at ${new Date().toLocaleTimeString(document.documentElement.lang || undefined, { hour: 'numeric', minute: '2-digit' })}.`
    render()
  }, { signal })

  /** Stand the site in the frame that was chosen: the window for a desktop, the phone for a phone. */
  function show(device) {
    for (const frame of frames) frame.hidden = frame.dataset.frame !== device
    const slot = preview.querySelector(`[data-frame="${device}"] [data-slot]`)
    if (site.parentNode !== slot) move(site, slot)
  }
  preview.addEventListener('change', (change) => {
    if (change.target.name === 'studio-device') show(change.target.value)
  }, { signal })

  /**
   * Put the preview where the shell has room for it: in the aside while it is displayed, in the drawer while it
   * is not. A focus inside it stays with it, and when it leaves for a closed drawer, the Preview button takes it.
   */
  function place() {
    const shown = getComputedStyle(home).display !== 'none'
    const target = shown ? home : away
    if (preview.parentNode === target) return
    const active = document.activeElement
    const focused = preview.contains(active) ? active : active === toggle ? null : undefined
    // The aside is back: its drawer has nothing left to show.
    if (shown && drawer.open) drawer.close()
    move(preview, target)
    if (focused) (shown ? focused : toggle).focus()
    else if (focused === null && shown) preview.querySelector('.segmented-input:checked').focus()
  }
  const observer = new ResizeObserver(place)
  observer.observe(root)

  render()
  return () => {
    controller.abort()
    observer.disconnect()
    if (drawer.open) drawer.close()
    move(preview, home)
  }
}
