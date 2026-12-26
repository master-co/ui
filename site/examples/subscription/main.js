/** What the shop knows: how long before its day a parcel is packed and charged, and when the day before that closes. */
const PACKING = 5
const CLOSES = '18:00'
/** The drawing is 27 weeks long, and a parcel in it is four weeks wide. */
const SPAN = 189
const WIDTH = 28

/** What stands under the choices while none is made. */
const HINT = 'Choose one, and the parcels move to where they would be. Nothing is kept until you say so.'
const COUNTS = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve']
const wait = () => new Promise((resolve) => { setTimeout(resolve, 700) })

// A day is counted in whole days, so no clock and no time zone can move it.
const read = (iso) => Date.parse(iso) / 864e5
const iso = (day) => new Date(day * 864e5).toISOString().slice(0, 10)
const written = (options) => {
  const format = new Intl.DateTimeFormat('en-GB', { ...options, timeZone: 'UTC' })
  return (day) => format.format(day * 864e5).replace(',', '').replace(/(\d) /, '$1\u00a0')
}
const short = written({ day: 'numeric', month: 'long' })
const long = written({ weekday: 'long', day: 'numeric', month: 'long' })
const full = written({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
const weekday = written({ weekday: 'short' })
const month = written({ month: 'short' })

/**
 * A subscription: the parcels to come on a line of months, and five ways to change them.
 *
 * A choice moves the parcels before it is kept. The places they leave stay open under them until the reader keeps
 * the change or leaves it, and one press takes a kept change back. What it starts from is in the markup: `data-today`, `data-next`
 * (the first parcel that can still change), `data-weeks`, `data-packed` (the one that no longer can, if there is
 * one) and `data-card-ends`, the last day of the card.
 *
 * `keep` receives the new plan, `{ next, weeks, ended }`, and is called again with the old one by Undo. When it
 * rejects, nothing has changed, and the page says so. A choice that is `checked` in the markup is open from the start,
 * as when the reader comes from a letter that says "Skip it". Returns the function that stops it and puts everything
 * back.
 */
export function mount(root, { keep = wait } = {}) {
  const controller = new AbortController()
  const { signal } = controller
  const find = (name) => root.querySelector(`[data-subscription-${name}]`)
  const all = (name) => [...root.querySelectorAll(`[data-subscription-${name}]`)]
  const form = find('form')
  const outcome = find('outcome')
  const act = find('act')
  const undo = find('taken').querySelector('button')
  const parcels = all('parcel')
  const slots = all('slot')
  const today = read(root.dataset.today)
  const packed = root.dataset.packed ? read(root.dataset.packed) : null
  const cardEnds = read(root.dataset.cardEnds)
  const first = { next: read(root.dataset.next), weeks: Number(root.dataset.weeks), ended: false }
  let plan = first
  /** The plan before the last change, for as long as it can be taken back. */
  let before = null

  /** The days of a plan from its first parcel on. */
  const days = ({ next, weeks, ended }, count) => (ended ? [] : Array.from({ length: count }, (_, index) => next + index * weeks * 7))
  /** The first of the plan's weekday on or after a day: a pause until 1 March ends on Tuesday 2 March. */
  const from = (day) => day + ((plan.next - day) % 7 + 7) % 7

  /** What a choice would make of the plan, the sentence that says so and the words on the button. */
  const changes = {
    skip() {
      const to = { ...plan, next: plan.next + plan.weeks * 7 }
      const [next, second, third] = days(to, 3)
      return [to, `Nothing comes on ${short(plan.next)}, and nothing is charged. The next ones are on ${short(next)}, ${short(second)} and ${short(third)}.`, `Skip ${short(plan.next)}`, `Kept. Nothing comes on ${short(plan.next)}.`]
    },
    later() {
      const to = { ...plan, next: plan.next + form.elements.later.value * 7 }
      const [next, second, third] = days(to, 3)
      return [to, `Instead of ${short(plan.next)} it comes on ${long(next)}, then on ${short(second)} and ${short(third)}.`, `Move it to ${short(next)}`, `Kept. It comes on ${long(next)}.`]
    },
    often() {
      const to = { ...plan, weeks: Number(form.elements.often.value) }
      const every = `every ${COUNTS[to.weeks - 1]} weeks`
      if (to.weeks === plan.weeks) return [to, `It comes ${every} already.`]
      const [next, second, third, fourth] = days(to, 4)
      return [to, `After ${short(next)} one comes ${every}: on ${short(second)}, ${short(third)} and ${short(fourth)}.`, `Make it ${every}`, `Kept. After ${short(next)} one comes ${every}.`]
    },
    pause() {
      const to = { ...plan, next: from(read(form.elements.pause.value)) }
      return [to, `Nothing comes and nothing is charged until then. It starts again by itself on ${long(to.next)}, and we write to you a week before.`, `Pause until ${short(to.next)}`, `Paused. It starts again on ${long(to.next)}.`]
    },
    end() {
      return [{ ...plan, ended: true }, `${packed ? `The parcel of ${short(packed)} still comes. After it nothing more comes` : 'Nothing more comes'}, and nothing more is charged. You can start again whenever you like.`, 'End the subscription']
    },
  }

  const place = (element, day) => { element.style.setProperty('--at', day - today) }
  const write = (element, day) => {
    element.querySelector('[data-day-week]').textContent = weekday(day)
    element.querySelector('[data-day-date]').textContent = new Date(day * 864e5).getUTCDate()
    element.querySelector('[data-day-month]').textContent = month(day)
  }

  /**
   * The parcels stand where the new plan has them, and the open places where the old one had them. A parcel whose
   * day is in both plans stays; the others slide to theirs.
   */
  function drawDays(shown) {
    const inside = (day) => day - today + WIDTH <= SPAN
    const now = days(shown, parcels.length).filter(inside)
    const then = days(plan.ended ? before : plan, slots.length).filter(inside)
    const free = parcels.filter((parcel) => parcel.hidden || !now.includes(Number(parcel.dataset.day)))
    const taken = now.map((day) => parcels.find((parcel) => !parcel.hidden && Number(parcel.dataset.day) === day))
    const places = now.map((day, index) => taken[index] ?? free.shift())
    for (const parcel of parcels) parcel.hidden = !places.includes(parcel)
    places.forEach((parcel, index) => {
      parcel.dataset.day = now[index]
      place(parcel, now[index])
      write(parcel, now[index])
      // Ink is the parcel that comes next, and that is the packed one while there is one.
      const ink = !index && !packed
      parcel.classList.toggle('sheet-inverse', ink)
      parcel.classList.toggle('sheet-raised', !ink)
      parcel.querySelector('[data-day-date]').classList.toggle('fg-text-strong', !ink)
    })
    slots.forEach((slot, index) => {
      slot.hidden = index >= then.length
      if (slot.hidden) return
      place(slot, then[index])
      write(slot, then[index])
      // The date of an open place is read only where no parcel lies across it.
      slot.firstElementChild.style.visibility = now.some((day) => Math.abs(day - then[index]) < WIDTH) ? 'hidden' : ''
    })
    const listed = [...packed ? [packed] : [], ...days(shown, 3)]
    find('dates').hidden = !listed.length
    find('dates').replaceChildren(...listed.map((day) => {
      const time = Object.assign(document.createElement('time'), { dateTime: iso(day), textContent: full(day) })
      const item = document.createElement('li')
      item.append(time)
      return item
    }))
  }

  /** The title and the line under it, which only a kept change writes again. */
  function drawPlan() {
    const next = packed ?? plan.next
    find('title').textContent = plan.ended && !packed ? 'Your subscription has ended' : `Your next parcel comes on ${long(next)}`
    find('note').textContent = plan.ended
      ? packed ? 'It is the last one. Nothing comes and nothing is charged after it.' : 'Nothing more comes, and nothing more is charged.'
      : packed
        ? `It is being packed, so what you change now counts from the one after, on ${long(plan.next)}.`
        : `Candles and oil, every ${COUNTS[plan.weeks - 1]} weeks. You can change this parcel until ${long(plan.next - PACKING - 1)}, ${CLOSES}.`
    find('choices').hidden = plan.ended
  }

  const say = (words) => { if (outcome.textContent !== words) outcome.textContent = words }

  function draw() {
    const chosen = form.elements.change.value
    for (const part of all('for')) part.hidden = part.dataset.subscriptionFor !== chosen
    const [to, words, button] = chosen ? changes[chosen]() : [plan]
    drawDays(to)
    find('error').textContent = ''
    // The card has to outlive the day the next parcel is charged.
    const late = !to.ended && to.next - PACKING > cardEnds
    find('card').hidden = !late
    if (late) find('charge').textContent = `The parcel of ${short(to.next)} is charged on ${short(to.next - PACKING)}.`
    find('actions').hidden = !chosen
    find('taken').hidden = Boolean(chosen) || !before
    outcome.classList.toggle('fg-text-strong', Boolean(chosen))
    // While one choice is tried after another, the buttons under a sentence of one line stand where they stood.
    outcome.style.minHeight = chosen ? '' : '0'
    if (chosen) {
      say(words)
      act.textContent = button ?? 'Nothing to change'
      act.parentElement.toggleAttribute('disabled', !button)
    }
    return to
  }

  /** The months a pause may last until: the first of each, from four weeks after the next parcel on. */
  function drawMonths() {
    const start = new Date((plan.next + WIDTH) * 864e5)
    for (const [index, input] of [...form.elements.pause].entries()) {
      const day = Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1 + index, 1) / 864e5
      input.value = iso(day)
      input.nextSibling.textContent = short(day)
    }
  }

  const choose = (value) => {
    for (const radio of form.elements.change) radio.checked = radio.value === value
  }

  /** The pressed button waits and keeps the focus. Nothing on the page changes before the server has answered. */
  async function send(button, next) {
    if (root.querySelector('[aria-busy="true"]')) return false
    const spinner = Object.assign(document.createElement('span'), { className: 'spinner spinner-inline', ariaHidden: 'true' })
    find('error').textContent = ''
    button.setAttribute('aria-busy', 'true')
    button.prepend(spinner)
    try {
      await keep({ next: iso(next.next), weeks: next.weeks, ended: next.ended })
      return !signal.aborted
    } catch {
      if (!signal.aborted) find('error').textContent = `That did not go through, so nothing has changed${plan.ended ? '' : ` and the next parcel still comes on ${short(packed ?? plan.next)}`}. Try again in a moment.`
      return false
    } finally {
      spinner.remove()
      button.removeAttribute('aria-busy')
    }
  }

  form.addEventListener('change', draw, { signal })

  form.addEventListener('submit', async (event) => {
    event.preventDefault()
    const chosen = form.elements.change.value
    if (!chosen) return
    const [to, , button, kept] = changes[chosen]()
    if (!button || !await send(act.parentElement, to)) return
    before = plan
    plan = to
    choose('')
    drawPlan()
    if (!plan.ended) drawMonths()
    draw()
    undo.firstElementChild.textContent = plan.ended ? 'Start it again' : 'Undo'
    say(kept ?? `What you chose stays here. One press starts it again, with a parcel on ${long(before.next)}.`)
    ;(plan.ended ? find('title') : undo).focus()
  }, { signal })

  undo.addEventListener('click', async ({ currentTarget }) => {
    if (!await send(currentTarget, before)) return
    plan = before
    before = null
    drawPlan()
    drawMonths()
    draw()
    say(`Everything is as it was. The next parcel comes on ${long(packed ?? plan.next)}.`)
    find('title').focus()
  }, { signal })

  find('back').addEventListener('click', () => {
    const { value } = form.elements.change
    choose('')
    draw()
    say(HINT)
    form.querySelector(`[name="change"][value="${value}"]`).focus()
  }, { signal })

  for (const parcel of parcels) parcel.dataset.day = today + Number(parcel.style.getPropertyValue('--at'))
  draw()

  return () => {
    controller.abort()
    plan = first
    before = null
    form.reset()
    drawPlan()
    drawMonths()
    draw()
    if (!form.elements.change.value) say(HINT)
  }
}
