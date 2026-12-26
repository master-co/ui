const DAY = 1440
const DAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa']
const written = (date, options) => new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', ...options }).format(date)
const pad = (number) => String(number).padStart(2, '0')
const clock = (minutes) => `${pad(Math.floor(minutes / 60) % 24)}:${pad(minutes % 60)}`
const units = (minutes) => (minutes === 1 ? 'minute' : 'minutes')
const capital = (text) => text[0].toUpperCase() + text.slice(1)

/** The date and the minutes since midnight on the clocks of a zone. The date is kept as midnight in UTC, to count days with. */
function wall(moment, zone) {
  const part = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: zone, year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' }).formatToParts(moment).map(({ type, value }) => [type, Number(value)]))
  return { date: Date.UTC(part.year, part.month - 1, part.day), minutes: part.hour * 60 + part.minute }
}

/** `11:00-14:00,17:00-01:00` as minutes since midnight. A span that ends before it starts runs into the next day. */
const spans = (text) => text.split(',').filter(Boolean).map((span) => {
  const [from, to] = span.split('-').map((time) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3)))
  return [from, to > from ? to : to + DAY]
})

/** `Mo,We-Su 11:00-20:00` as the days it is about and their spans. */
function rule(text) {
  const [days, times] = text.split(' ')
  const on = days.split(',').flatMap((days) => {
    const [first, last = first] = days.split('-').map((day) => DAYS.indexOf(day))
    return Array.from({ length: (last - first + 7) % 7 + 1 }, (_, index) => (first + index) % 7)
  })
  return { on, spans: spans(times) }
}

/** Kilometers between two points, in a straight line. */
function distance([latitude, longitude], [otherLatitude, otherLongitude]) {
  const radians = Math.PI / 180
  const across = Math.sin((otherLongitude - longitude) * radians / 2) ** 2
  const up = Math.sin((otherLatitude - latitude) * radians / 2) ** 2
  return 12742 * Math.asin(Math.sqrt(up + Math.cos(latitude * radians) * Math.cos(otherLatitude * radians) * across))
}
const far = (kilometers) => (kilometers < 0.95
  ? `${Math.max(1, Math.round(kilometers * 20)) * 50} m`
  : `${kilometers < 9.95 ? kilometers.toFixed(1) : Math.round(kilometers).toLocaleString('en-US')} km`)

/** Where the reader is, from the browser, which asks them first. */
const ask = () => new Promise((resolve, reject) => {
  if (!navigator.geolocation) reject(new Error('No geolocation'))
  else navigator.geolocation.getCurrentPosition(({ coords }) => resolve([coords.latitude, coords.longitude]), reject, { timeout: 10_000, maximumAge: 300_000 })
})

/**
 * The places of a company, each with whether it is open and until when, and the nearest first for whoever says where
 * they are.
 *
 * The hours are in the markup only: `data-open` on a line for the days of the week, and with `data-date` for a day, or
 * a `first/last` pair of days, that is different; an empty `data-open` is closed. They are read on the clocks of the
 * zone in `data-zone`, on the root or on one place. `data-at` is where a place stands, as latitude and longitude.
 *
 * `now` returns the present moment; here it stands still, so give it `() => new Date()`. `locate` resolves with the
 * reader's `[latitude, longitude]` and rejects when they or the browser would not say. Nothing is sent.
 * Returns the function that stops it and puts everything back.
 */
export function mount(root, { now = () => new Date('2026-12-25T11:22+08:00'), locate = ask } = {}) {
  const controller = new AbortController()
  const { signal } = controller
  const arrived = root.innerHTML
  const find = (name, from = root) => from.querySelector(`[data-locations-${name}]`)
  const [list, me, from, status, time] = ['list', 'me', 'from', 'status', 'clock'].map((name) => find(name))
  const places = [...root.querySelectorAll('[data-locations-place]')].map((element) => ({
    element,
    name: find('name', element).textContent,
    zone: element.dataset.zone ?? root.dataset.zone,
    at: element.dataset.at?.split(',').map(Number),
    lines: [...element.querySelectorAll('[data-open]')].map((line) => {
      const [first, last = first] = (line.dataset.date ?? '').split('/').map((date) => Date.parse(date))
      return line.dataset.date ? { line, first, last, spans: spans(line.dataset.open) } : { line, rules: line.dataset.open.split(';').map((text) => rule(text.trim())) }
    }),
  }))

  /** The line that decides a day, and the spans it gives it. A day that is named goes before the days of the week. */
  function day({ lines }, date) {
    const named = lines.find(({ first, last }) => first <= date && date <= last)
    if (named) return { line: named.line, spans: named.spans }
    for (const { line, rules = [] } of lines) {
      const found = rules.filter(({ on }) => on.includes(new Date(date).getUTCDay()))
      if (found.length) return { line, spans: found.flatMap((one) => one.spans) }
    }
    return { spans: [] }
  }

  /** Whether a place is open, what to say about it, and the line of its hours that says so. */
  function state(place) {
    const { date, minutes } = wall(now(), place.zone)
    const ahead = Array.from({ length: 32 }, (_, index) => index - 1).flatMap((offset) => {
      const { line, spans } = day(place, date + offset * DAY * 6e4)
      return spans.map(([from, to]) => ({ line, offset, from: from + offset * DAY, to: to + offset * DAY }))
    })
    const today = day(place, date).line
    const open = ahead.find(({ from, to }) => from <= minutes && minutes < to)
    if (open) {
      let end = open.to
      for (const next of ahead) if (next.from <= end && next.to > end) end = next.to
      const left = end - minutes
      return { open: true, line: open.line, date, words: left > DAY ? 'open day and night' : left <= 60 ? `open ${left} more ${units(left)}` : `open until ${clock(end)}` }
    }
    const next = ahead.find(({ from }) => from > minutes)
    if (!next) return { open: false, line: today, date, words: 'closed for now' }
    const wait = next.from - minutes
    const opens = date + next.offset * DAY * 6e4
    // After midnight "tomorrow" is a different day to whoever is still out, so the day has its name.
    const when = next.offset === 0 ? ''
      : next.offset === 1 && minutes >= 300 ? 'tomorrow '
        : next.offset < 7 ? `${written(opens, { weekday: 'long' })} ` : `on ${written(opens, { day: 'numeric', month: 'long' })} `
    return { open: false, line: today, date, words: wait <= 60 ? `opens in ${wait} ${units(wait)}` : `opens ${when}at ${clock(next.from)}` }
  }

  const put = (element, text) => { if (element.textContent !== text) element.textContent = text }
  function draw() {
    for (const place of places) {
      const { open, line, date, words } = place.state = state(place)
      const element = find('state', place.element)
      put(element, capital(words))
      element.classList.toggle('fg-text-muted', !open)
      element.classList.toggle('fg-text-strong', open)
      for (const { line: one, last } of place.lines) {
        // A day that was different and is over says nothing any more, unless the shop is still open from it.
        one.hidden = last < date && one !== line
        one.classList.toggle('fg-text-strong', one === line)
      }
    }
    const { date, minutes } = wall(now(), root.dataset.zone)
    if (time) put(time, `It is ${clock(minutes)} in ${time.dataset.in}, ${written(date, { weekday: 'long', day: 'numeric', month: 'long' }).replace(',', '')}.`)
  }

  const say = (text) => {
    status.textContent = text
    time.hidden = Boolean(text)
  }

  /** Puts the nearest first and says which it is, or with no point puts the list back in its own order. */
  function sort(point) {
    const sorted = places.map((place) => ({ ...place, away: point ? distance(point, place.at) : 0 })).sort((one, other) => one.away - other.away)
    for (const { element, away } of sorted) find('away', element).textContent = point ? far(away) : ''
    list.append(...sorted.map(({ element }) => element))
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) list.animate([{ opacity: .3 }, { opacity: 1 }], { duration: 240, easing: 'ease-out' })
    if (!point) return say('')
    const [first, ...others] = sorted
    const open = first.state.open ? undefined : others.find(({ state, away }) => state.open && away < 20)
    say(`${first.name} is nearest, ${far(first.away)} away, and ${first.state.words}.${open ? ` ${open.name}, ${far(open.away)} away, is open now.` : ''}`)
  }

  let turn = 0
  me?.addEventListener('click', async () => {
    const mine = ++turn
    if (me.ariaPressed === 'true') {
      me.ariaPressed = 'false'
      return sort()
    }
    me.ariaBusy = 'true'
    say('Asking your browser where you are.')
    try {
      const point = await locate()
      if (mine !== turn || signal.aborted) return
      from.value = ''
      me.ariaPressed = 'true'
      sort(point)
    } catch (error) {
      if (mine !== turn || signal.aborted) return
      say(`${error?.code === 1 ? 'Your browser did not share where you are.' : 'Your place could not be found.'}${from.value ? '' : ' Choose a station instead.'}`)
    } finally {
      if (mine === turn) me.removeAttribute('aria-busy')
    }
  }, { signal })
  from?.addEventListener('change', () => {
    turn++
    me.ariaPressed = 'false'
    me.removeAttribute('aria-busy')
    sort(from.value ? from.value.split(',').map(Number) : undefined)
  }, { signal })

  draw()
  for (const control of [me, from]) if (control) control.disabled = false
  const timer = setInterval(draw, 15_000)

  return () => {
    controller.abort()
    clearInterval(timer)
    root.innerHTML = arrived
  }
}
