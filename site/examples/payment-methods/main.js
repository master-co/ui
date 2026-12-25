/** How a method is called inside a sentence: a card's network keeps its capital, a bank account does not. */
const called = ({ name, last }) => `${name === 'Bank account' ? 'bank account' : name} ending in ${last}`

/**
 * The payment methods of a workspace: which one is charged next, drawn as the card it is, and the others to change to.
 *
 * Everything comes from the rows a server wrote: `data-name`, `data-last`, `data-holder` and `data-date`, which are
 * what a payment provider returns. The rows keep their order when the default moves, so nothing jumps under the
 * pointer; the default has no way out until another one has taken its place. In a narrow room the card stands for the
 * default's row, which is then only read aloud.
 *
 * `choose` and `remove` receive the id of a method and may reject. Returns the function that stops the example.
 */
export function mount(root, { choose = async (id) => { void id }, remove = async (id) => { void id } } = {}) {
  const controller = new AbortController()
  const { signal } = controller
  const list = root.querySelector('[data-payment-list]')
  const status = root.querySelector('[data-payment-status]')
  const note = root.querySelector('[data-payment-note]')
  const dialog = root.querySelector('[data-payment-dialog]')
  const facts = (row) => row.dataset
  const next = () => `The next $100 is charged on Friday 1 January, to the ${called(facts(current))}.`
  let current = list.querySelector('[data-method-badge]:not([hidden])').closest('[data-method]')
  let leaving = null

  /** Show the default: its mark in the list, its face, and what the others can do. */
  function draw() {
    for (const row of list.children) {
      const isDefault = row === current
      const badge = row.querySelector('[data-method-badge]')
      const button = row.querySelector('[data-method-default]')
      if (badge) badge.hidden = !isDefault
      if (button) button.hidden = isDefault
      row.querySelector('[data-method-remove]').hidden = isDefault
      row.classList.toggle('sr-only@container(--max-2xl)', isDefault)
    }
    for (const part of ['name', 'last', 'holder', 'date']) root.querySelector(`[data-face-${part}]`).textContent = facts(current)[part]
    note.textContent = list.querySelector('[data-method-default]:not([hidden])')
      ? 'To remove the default, choose another one first.'
      : 'To remove the default, add another method first.'
  }

  list.addEventListener('click', async (event) => {
    const row = event.target.closest('[data-method]')
    if (event.target.closest('[data-method-remove]')) {
      leaving = row
      root.querySelector('[data-payment-which]').textContent = called(facts(row))
      dialog.showModal()
      return
    }
    const button = event.target.closest('[data-method-default]')
    if (!button || list.querySelector('[aria-busy="true"]')) return
    button.setAttribute('aria-busy', 'true')
    try {
      await choose(facts(row).method)
      if (signal.aborted) return
      current = row
      draw()
      row.focus()
      status.textContent = next()
    } catch {
      if (!signal.aborted) status.textContent = `Nothing has changed. The ${called(facts(current))} is still the default; try again in a moment.`
    } finally {
      button.removeAttribute('aria-busy')
    }
  }, { signal })

  root.querySelector('[data-payment-confirm]').addEventListener('click', async ({ currentTarget: button }) => {
    if (button.getAttribute('aria-busy') === 'true') return
    const row = leaving
    button.setAttribute('aria-busy', 'true')
    try {
      await remove(facts(row).method)
      if (signal.aborted) return
      const neighbor = row.nextElementSibling ?? row.previousElementSibling
      dialog.close()
      row.remove()
      draw()
      neighbor.focus()
      status.textContent = `The ${called(facts(row))} is removed. ${next()}`
    } catch {
      if (signal.aborted) return
      // The dialog gives the focus back to the button that opened it, and the page behind it can speak again.
      dialog.close()
      status.textContent = `Nothing has changed. The ${called(facts(row))} could not be removed; try again in a moment.`
    } finally {
      button.removeAttribute('aria-busy')
    }
  }, { signal })

  return () => controller.abort()
}
