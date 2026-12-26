import { combobox } from '@master/ui/behaviors/combobox.js'
import { city, zones } from './zones.js'

/** The few words of the specimen, and the way back, in each language. Everything else is written by Intl. */
const WORDS = {
  'en-GB': { live: 'Docs went live', quote: 'Quote', back: 'Back to English (UK)' },
  'en-US': { live: 'Docs went live', quote: 'Quote', back: 'Back to English (US)' },
  de: { live: 'Docs ist live', quote: 'Angebot', back: 'Zurück zu Deutsch' },
  fr: { live: 'Docs est en ligne', quote: 'Devis', back: 'Revenir au français' },
  ja: { live: 'Docs を公開しました', quote: '見積書', back: '日本語に戻す' },
  ko: { live: 'Docs 배포 완료', quote: '견적서', back: '한국어로 돌아가기' },
  'zh-Hant': { live: 'Docs 已上線', quote: '報價單', back: '改回繁體中文' }
}
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

/** One moment written the way a person chose. `date` is `long`, `short` or `iso`, `clock` is `h23` or `h12`. */
export function writeDate(moment, { language, zone, date }) {
  const format = (locale, options) => new Intl.DateTimeFormat(locale, { timeZone: zone, ...options }).format(moment)
  if (date === 'iso') return format('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit' })
  if (date === 'short') return format(language, { year: 'numeric', month: '2-digit', day: '2-digit' })
  return format(language, { year: 'numeric', month: 'long', day: 'numeric' })
}

export function writeTime(moment, { language, zone, clock }) {
  return new Intl.DateTimeFormat(language, { timeZone: zone, hour: clock === 'h12' ? 'numeric' : '2-digit', minute: '2-digit', hourCycle: clock }).format(moment)
}

/** The language decides where the currency stands, and `numbers` only which marks part the digits. */
export function writeAmount(amount, { language, numbers }, options = {}) {
  const parts = (locale, given) => new Intl.NumberFormat(locale, { minimumFractionDigits: 2, useGrouping: 'always', ...given }).formatToParts(amount)
  const marks = Object.fromEntries(parts(numbers).map(({ type, value }) => [type, value]))
  return parts(language, options).map(({ type, value }) => (type === 'group' || type === 'decimal' ? marks[type] : value)).join('')
}

/**
 * Preferences: how a product looks and writes for one person, saved as each is chosen.
 *
 * One specimen holds a moment and an amount, and every choice writes them again, so nobody has to know what
 * `DD/MM/YYYY` stands for. The options are written the same way: each one is its own result. The appearance is a
 * `color-scheme` on the specimen alone, and every color in it follows.
 *
 * `save` receives the name of what changed and its value, and rejects when it was not kept: the control goes back.
 * `device` is the time zone this device reports and `now` the clock. Returns the function that stops the example and
 * puts everything back as it arrived.
 */
export function mount(root, {
  moment = new Date('2026-12-25T14:05+08:00'),
  amount = 12600,
  device = Intl.DateTimeFormat().resolvedOptions().timeZone,
  now = () => new Date(),
  save = async (name, value) => { void name, value }
} = {}) {
  const controller = new AbortController()
  const { signal } = controller
  const arrived = root.innerHTML
  const find = (name) => root.querySelector(`[data-prefs-${name}]`)
  const out = (name) => root.querySelector(`[data-out="${name}"]`)
  const form = find('form')
  const status = find('status')
  const specimen = find('specimen')
  const list = root.querySelector('[role="listbox"]')
  const back = find('back')

  const kept = { theme: '', language: 'en-GB', zone: 'Asia/Taipei', date: 'long', clock: 'h23', numbers: 'en', week: '1' }
  /** The language that was left, for whoever cannot read the one they are in now. */
  let left = null

  // Every zone the browser knows, in place of the one a server wrote.
  const empty = list.querySelector('.listbox-empty')
  list.replaceChildren(...zones(device, kept.zone).map(({ zone, name, near }) => {
    const option = Object.assign(document.createElement('div'), { className: 'listbox-option' })
    option.setAttribute('role', 'option')
    option.setAttribute('aria-checked', String(zone === kept.zone))
    option.dataset.value = zone
    const body = Object.assign(document.createElement('span'), { className: 'listbox-body', textContent: name })
    if (near) body.append(Object.assign(document.createElement('span'), { className: 'listbox-description', textContent: near }))
    option.append(body, Object.assign(document.createElement('span'), { className: 'listbox-end' }))
    return option
  }), empty)
  const picker = combobox(find('zone'))

  /** The hour in a zone at this moment, on the clock the reader chose. The controls are in the page's own language. */
  const clockIn = (zone) => writeTime(now(), { language: 'en-GB', zone, clock: kept.clock })
  list.addEventListener('beforetoggle', (event) => {
    if (event.newState !== 'open') return
    // Four hundred clocks are written when somebody looks at them, and not before.
    for (const option of list.querySelectorAll('[role="option"]')) option.querySelector('.listbox-end').textContent = clockIn(option.dataset.value)
    // The city that is chosen is not a search: opened on it, the list holds every other one too.
    if (!picker.value) return
    picker.query = ''
    form.elements.zone.value = city(picker.value)
  }, { signal })
  list.addEventListener('toggle', (event) => {
    if (event.newState === 'open') list.querySelector('[aria-checked="true"]')?.scrollIntoView({ block: 'nearest' })
  }, { signal })
  // What is typed takes the place of the city that is there.
  form.elements.zone.addEventListener('focus', ({ target }) => target.select(), { signal })

  function week() {
    const day = (options, each) => new Intl.DateTimeFormat(kept.language, { timeZone: 'UTC', ...options }).format(each)
    // The day the moment falls on in this zone, as a day of its own, without an hour that could move it.
    const today = new Date(`${writeDate(moment, { ...kept, date: 'iso' })}T00:00Z`)
    const first = today.getTime() - ((today.getUTCDay() - Number(kept.week) + 7) % 7) * 86400000
    for (const [index, item] of [...out('week').children].entries()) {
      const each = new Date(first + index * 86400000)
      const current = each.getTime() === today.getTime()
      item.toggleAttribute('aria-current', current)
      if (current) item.setAttribute('aria-current', 'date')
      item.firstElementChild.textContent = day({ weekday: 'short' }, each)
      item.lastElementChild.textContent = each.getUTCDate()
      item.lastElementChild.className = current ? 'badge badge-ink' : 'h(22) leading-md'
    }
  }

  function zoneLine() {
    find('clock').textContent = `${clockIn(kept.zone)} now`
    const same = clockIn(device) === clockIn(kept.zone)
    find('device').textContent = same ? 'This device is on the same time.' : `This device is on ${city(device)} time, ${clockIn(device)} now.`
    find('use').hidden = same
  }

  function draw() {
    const words = WORDS[kept.language]
    specimen.lang = kept.language
    specimen.style.colorScheme = kept.theme
    out('live').textContent = words.live
    out('time').textContent = writeTime(moment, kept)
    out('date').textContent = writeDate(moment, kept)
    out('quote').textContent = `${words.quote} Q-2026-0057`
    out('amount').textContent = writeAmount(amount, kept, { style: 'currency', currency: 'USD', currencyDisplay: 'narrowSymbol' })
    week()
    zoneLine()
    for (const option of form.elements.date.options) option.textContent = writeDate(moment, { ...kept, date: option.value })
    for (const option of form.elements.numbers.options) option.textContent = writeAmount(amount, { language: 'en', numbers: option.value })
    for (const label of form.querySelectorAll('[data-label]')) label.textContent = writeTime(moment, { ...kept, clock: label.dataset.label })
    for (const name of ['theme', 'language', 'date', 'clock', 'numbers', 'week']) form.elements[name].value = kept[name]
    if (picker.value !== kept.zone) picker.value = kept.zone
    find('own').hidden = Boolean(left)
    back.hidden = !left
    if (left) Object.assign(back, { lang: left, textContent: WORDS[left].back })
  }

  /** What a choice did, as a sentence. The specimen shows it; this says it to whoever cannot see the specimen. */
  const said = {
    theme: () => ({ '': 'Atlas is light or dark as each device is.', light: 'Atlas is light on every device.', dark: 'Atlas is dark on every device.' })[kept.theme],
    language: () => `Atlas writes to you in ${new Intl.DisplayNames('en-GB', { type: 'language' }).of(kept.language)}.`,
    zone: () => `Every time you read is ${city(kept.zone)} time.`,
    date: () => `Dates are written ${writeDate(moment, kept)}.`,
    clock: () => `Times are written ${writeTime(moment, kept)}.`,
    numbers: () => `Numbers are written ${writeAmount(amount, { language: 'en', numbers: kept.numbers })}.`,
    week: () => `A week starts on ${DAYS[kept.week]}.`
  }

  async function keep(name, value) {
    const before = kept[name]
    const wayBack = left
    if (value === before) return
    if (name === 'language') left = value === left ? null : before
    kept[name] = value
    draw()
    status.textContent = `Saved. ${said[name]()}`
    try { await save(name, value) } catch {
      if (signal.aborted || kept[name] !== value) return
      kept[name] = before
      left = wayBack
      draw()
      status.textContent = 'Not saved, so it is as it was. Try again in a moment.'
    }
  }

  form.addEventListener('change', ({ target }) => {
    if (target.name !== 'zone') return keep(target.name, target.value)
    // The browser says `change` once more when the field is left, and then nothing has been chosen.
    if (!picker.value || picker.value === kept.zone) return
    keep('zone', picker.value)
    target.select()
  }, { signal })
  form.addEventListener('submit', (event) => event.preventDefault(), { signal })
  // A city that was typed and not chosen is not a time zone: the field goes back to the one that is.
  find('zone').addEventListener('focusout', (event) => {
    if (!event.currentTarget.contains(event.relatedTarget) && picker.value !== kept.zone) picker.value = kept.zone
  }, { signal })
  find('use').addEventListener('click', () => {
    keep('zone', device)
    form.elements.zone.focus()
  }, { signal })
  back.addEventListener('click', () => {
    keep('language', left)
    form.elements.language.focus()
  }, { signal })
  const ticking = setInterval(zoneLine, 15000)
  draw()

  return () => {
    clearInterval(ticking)
    controller.abort()
    picker()
    root.innerHTML = arrived
  }
}
