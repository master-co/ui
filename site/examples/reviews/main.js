import { vote } from '@master/ui/behaviors/vote.js'

/**
 * A product's reviews, with nothing behind them. Every review is in the markup, as a server would send the
 * list, with its rating, its date and how many found it helpful as data attributes. This module puts them in
 * the order the select names, shows the ones a pressed rating holds, four to a page, and says what is shown.
 * A review that is written is checked by the browser (`required`, `minlength`), then shown back in place of
 * the form: nothing leaves the page, and the list and its figures do not change, since a review is read
 * before it is shown. Returns the function that stops it and puts everything back.
 */
export function mount(root) {
  const controller = new AbortController()
  const { signal } = controller
  const size = 4

  const list = root.querySelector('[data-reviews-list]')
  const written = [...list.querySelectorAll('[data-review]')]
  const reviews = written.map((element) => ({
    element,
    rating: Number(element.dataset.rating),
    date: element.dataset.date,
    helpful: Number(element.dataset.helpful),
  }))
  const ratings = root.querySelector('[data-reviews-ratings]')
  const status = root.querySelector('[data-reviews-status]')
  const chip = root.querySelector('[data-reviews-chip]')
  const sort = root.querySelector('[data-reviews-sort]')
  const range = root.querySelector('[data-reviews-range]')
  const pages = root.querySelector('[data-reviews-pages]')

  const orders = {
    helpful: (a, b) => b.helpful - a.helpful,
    newest: (a, b) => b.date.localeCompare(a.date),
    highest: (a, b) => b.rating - a.rating || b.helpful - a.helpful,
    lowest: (a, b) => a.rating - b.rating || b.helpful - a.helpful,
  }
  const stars = (rating) => rating === 1 ? '1 star' : `${rating} stars`
  const state = { rating: 0, page: 1 }

  function draw() {
    const ordered = [...reviews].sort(orders[sort.value])
    const shown = ordered.filter((review) => !state.rating || review.rating === state.rating)
    const last = Math.max(1, Math.ceil(shown.length / size))
    state.page = Math.min(state.page, last)
    const from = (state.page - 1) * size
    const page = new Set(shown.slice(from, from + size))
    // The list is put in the order it is read in, so a screen reader and a search meet it as the eye does.
    for (const review of ordered) {
      list.append(review.element)
      review.element.hidden = !page.has(review)
    }

    for (const button of ratings.querySelectorAll('.breakdown-label[aria-pressed]')) {
      button.setAttribute('aria-pressed', String(Number(button.closest('[data-rating]').dataset.rating) === state.rating))
    }
    // One line says how many are shown, and of how many; the chip beside it names the rating they are narrowed to.
    status.textContent = state.rating ? `${shown.length} of ${reviews.length} reviews` : `${reviews.length} reviews`
    chip.hidden = !state.rating
    chip.querySelector('[data-reviews-chip-label]').textContent = state.rating ? stars(state.rating) : ''
    chip.querySelector('[data-reviews-clear]').setAttribute('aria-label', `Remove the filter: ${stars(state.rating)}`)
    range.textContent = `${from + 1}–${from + page.size} of ${shown.length}`

    for (const button of pages.querySelectorAll('[data-reviews-page]')) {
      const to = button.dataset.reviewsPage
      if (to === 'previous' || to === 'next') {
        // At an end the arrow stays where focus may be and says it leads nowhere.
        const end = to === 'previous' ? state.page === 1 : state.page === last
        if (end) button.setAttribute('aria-disabled', 'true')
        else button.removeAttribute('aria-disabled')
        continue
      }
      button.parentElement.hidden = Number(to) > last
      if (Number(to) === state.page) button.setAttribute('aria-current', 'page')
      else button.removeAttribute('aria-current')
    }
  }

  // A press on a segment of the bar lands on its item, and is handed to the item's button.
  ratings.addEventListener('click', (event) => {
    const item = event.target.closest('[data-rating]')
    if (!item) return
    const rating = Number(item.dataset.rating)
    state.rating = state.rating === rating ? 0 : rating
    state.page = 1
    draw()
  }, { signal })

  chip.querySelector('[data-reviews-clear]').addEventListener('click', () => {
    const pressed = ratings.querySelector('[aria-pressed="true"]')
    state.rating = 0
    state.page = 1
    draw()
    // The chip leaves with its button: focus goes to the rating that was let go.
    pressed?.focus()
  }, { signal })

  sort.addEventListener('change', () => {
    state.page = 1
    draw()
  }, { signal })

  pages.addEventListener('click', (event) => {
    const button = event.target.closest('[data-reviews-page]')
    if (!button || button.getAttribute('aria-disabled') === 'true') return
    const to = button.dataset.reviewsPage
    const next = to === 'previous' ? state.page - 1 : to === 'next' ? state.page + 1 : Number(to)
    if (next === state.page) return
    state.page = next
    draw()
    // A new page is read from its top: focus goes to the list, which is named, and the page follows it there.
    list.focus({ preventScroll: true })
    list.scrollIntoView({ block: 'nearest' })
  }, { signal })

  // A second press on the arrow that holds a vote takes the vote back.
  const votes = [...root.querySelectorAll('.vote')].map((each) => vote(each))

  const dialog = root.querySelector('#review-dialog')
  const form = dialog.querySelector('form')
  const submit = dialog.querySelector('[data-review-submit]')
  const open = root.querySelector('[data-review-open]')
  const note = root.querySelector('[data-review-note]')
  const before = { open: open.textContent, note: note.textContent }
  let sent = false

  /** A field's error is read with the field only while it shows: its id joins aria-describedby, and leaves with it. */
  const describe = (control, invalid) => {
    const ids = (control.getAttribute('aria-describedby') ?? '').split(' ').filter((id) => id && id !== control.dataset.error)
    if (invalid) ids.push(control.dataset.error)
    if (ids.length) control.setAttribute('aria-describedby', ids.join(' '))
    else control.removeAttribute('aria-describedby')
  }
  for (const control of form.querySelectorAll('[data-error]')) {
    control.addEventListener('invalid', () => describe(control, true), { signal })
    for (const type of ['input', 'change', 'blur']) {
      control.addEventListener(type, () => describe(control, !control.validity.valid && control.matches(':user-invalid')), { signal })
    }
  }
  // A choice of any star answers for all five radios.
  form.addEventListener('change', (event) => {
    if (event.target.name !== 'rating') return
    for (const radio of form.elements.rating) describe(radio, false)
  }, { signal })
  /** `required` is satisfied by a space: a title or a review of spaces alone is refused in the browser's own words. */
  for (const control of [form.elements.title, form.elements.text]) {
    control.addEventListener('input', () => control.setCustomValidity(control.value && !control.value.trim() ? 'Fill in this field.' : ''), { signal })
  }

  const step = (name) => {
    for (const part of dialog.querySelectorAll('[data-review-step]')) part.hidden = part.dataset.reviewStep !== name
  }

  // A submit event means every constraint passed; an invalid form never gets here.
  form.addEventListener('submit', (event) => {
    event.preventDefault()
    const review = new FormData(form)
    const rating = dialog.querySelector('[data-review-sent="rating"]')
    rating.style.setProperty('--rating-value', String(review.get('rating')))
    rating.setAttribute('aria-label', `Rated ${review.get('rating')} out of 5`)
    // What was typed is set as text, never as markup.
    for (const name of ['title', 'text']) dialog.querySelector(`[data-review-sent="${name}"]`).textContent = String(review.get(name)).trim()
    sent = true
    step('thanks')
    dialog.querySelector('[data-review-thanks]').focus()
  }, { signal })

  // Closed, the dialog goes back to its form, which keeps what was written, and the page says a review is waiting.
  dialog.addEventListener('close', () => {
    step('ask')
    if (!sent) return
    open.textContent = 'Edit your review'
    note.textContent = 'Your review is being checked. It shows here within a day.'
  }, { signal })

  submit.disabled = false
  draw()

  return () => {
    controller.abort()
    for (const detach of votes) detach()
    if (dialog.open) dialog.close()
    form.reset()
    step('ask')
    submit.disabled = true
    open.textContent = before.open
    note.textContent = before.note
    sort.value = 'helpful'
    state.rating = 0
    state.page = 1
    for (const review of written) list.append(review)
    draw()
  }
}
