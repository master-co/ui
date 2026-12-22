import { calendar } from '@master/ui/behaviors/calendar.js'
import { chart } from '@master/ui/behaviors/chart.js'
import { listbox } from '@master/ui/behaviors/listbox.js'
import { reading } from './data.js'

/**
 * The page's locale, `document.documentElement.lang` in a product. The catalog writes a date day first, so the
 * example names en-GB, as the other examples do. A native date input is the one thing it cannot reach: the
 * field writes its date in the browser's own locale.
 */
const locale = 'en-GB'
/** A report covers at most this many months. */
const limit = 12
/** How long the made-up server takes to answer. */
const wait = 700
/** The finest grouping first: the one a range falls back to when its own makes no sense. */
const grains = ['day', 'week', 'month']

const pad = (number) => String(number).padStart(2, '0')
/** A day is a date on the reader's own calendar, so it is written from the local parts, never `toISOString()`. */
const iso = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
/** `YYYY-MM-DD` as a local day at noon, where no change of the clocks can move it to the day before. */
const local = (day) => { const [year, month, date] = day.split('-').map(Number); return new Date(year, month - 1, date, 12) }
const shift = (day, days) => { const date = local(day); date.setDate(date.getDate() + days); return iso(date) }
/** The same day a number of months away, or the last day of that month when it is shorter. */
function months(day, count) {
  const date = local(day)
  const last = new Date(date.getFullYear(), date.getMonth() + count + 1, 0, 12).getDate()
  return iso(new Date(date.getFullYear(), date.getMonth() + count, Math.min(date.getDate(), last), 12))
}
/** How many days a range holds, both ends counted. */
const length = (range) => Math.round((local(range[1]) - local(range[0])) / 864e5) + 1
/** Every day of a range, in order. */
const days = (range) => Array.from({ length: length(range) }, (_, index) => shift(range[0], index))
const valid = (day) => /^\d{4}-\d{2}-\d{2}$/.test(day ?? '') && iso(local(day)) === day

const whole = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric' })
// A date in a sentence is kept on one line: its spaces do not break.
const kept = (date) => whole.format(local(date)).replaceAll(' ', '\u00a0')
const brief = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' })
const count = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 })
const share = new Intl.NumberFormat(locale, { style: 'percent', minimumFractionDigits: 1, maximumFractionDigits: 1 })
/** A range in words, as the locale writes one: `13–19 Dec 2026`. */
const spoken = (range) => whole.formatRange(local(range[0]), local(range[1]))
const plural = (number, word) => `${count.format(number)} ${word}${number === 1 ? '' : 's'}`
const duration = (seconds) => seconds < 60 ? `${Math.round(seconds)}s` : `${Math.floor(Math.round(seconds) / 60)}m ${pad(Math.round(seconds) % 60)}s`

/**
 * A report's period: a button that says the range, a panel of presets, a calendar and two dates to choose it
 * in, and a comparison. The panel is a draft: nothing is asked of the server until Apply, since every answer
 * is a query and a redraw, and Cancel, Escape and a press outside all leave the report as it was.
 *
 * What is applied goes four ways at once: the words on the button, the line under it, the address of the page
 * and the request. The stats and the chart wait under a veil for the answer, then are drawn from it; with
 * nothing recorded in the range they say so. The grouping is a regrouping of what is already loaded, so it
 * redraws at once, and an option the range makes meaningless is disabled.
 *
 * Returns the function that stops it.
 */
export function mount(root) {
  const view = root.ownerDocument.defaultView
  const controller = new AbortController()
  const { signal } = controller
  const part = (name) => root.querySelector(`[data-df="${name}"]`)
  const button = root.querySelector('#df-button')
  const panel = root.querySelector('#df-panel')
  const select = part('select')
  const from = part('from')
  const to = part('to')
  const compare = part('compare')
  const results = part('results')
  const figure = part('chart')
  const by = [...root.querySelectorAll('[name="df-by"]')]
  const say = (words) => { part('status').textContent = words }

  const today = iso(new Date())
  const ago = (number) => shift(today, -number)
  const now = local(today)
  // What a preset means is the product's to say: here every "last" counts today, and a week is seven days back.
  const presets = {
    'today': [today, today],
    'yesterday': [ago(1), ago(1)],
    '7d': [ago(6), today],
    '30d': [ago(29), today],
    '90d': [ago(89), today],
    'month': [iso(new Date(now.getFullYear(), now.getMonth(), 1, 12)), today],
    'last-month': [iso(new Date(now.getFullYear(), now.getMonth() - 1, 1, 12)), iso(new Date(now.getFullYear(), now.getMonth(), 0, 12))],
    'quarter': [iso(new Date(now.getFullYear(), now.getMonth() - now.getMonth() % 3, 1, 12)), today],
    'ytd': [`${now.getFullYear()}-01-01`, today],
  }
  const same = (a, b) => a[0] === b[0] && a[1] === b[1]
  /** The preset a range is: the one that was chosen while it still fits, then the first that fits, then none. */
  const named = (range, chosen) => (presets[chosen] && same(presets[chosen], range) ? chosen : Object.keys(presets).find((name) => same(presets[name], range))) ?? 'custom'
  const title = (name) => [...select.options].find((option) => option.value === name).text
  /** The last day a range may end on when it starts on this one. */
  const latest = (start) => shift(months(start, limit), -1)
  const over = (range) => range[1] > latest(range[0])
  /** The range a period is compared with: as many days just before it, or the same days a year earlier. */
  const against = (range, how) => how === 'previous'
    ? [shift(range[0], -length(range)), shift(range[0], -1)]
    : how === 'year' ? [months(range[0], -12), months(range[1], -12)] : null

  /** The view a query string asks for; anything it does not say, or says wrongly, is the default. */
  function read(search) {
    const asked = new URLSearchParams(search)
    const typed = [asked.get('from'), asked.get('to')]
    const custom = typed.every(valid) && typed[0] <= typed[1] && typed[1] <= today && !over(typed)
    const preset = presets[asked.get('range')] ? asked.get('range') : custom ? named(typed) : '7d'
    return {
      preset,
      range: presets[preset] ?? typed,
      compare: ['previous', 'year'].includes(asked.get('compare')) ? asked.get('compare') : '',
      by: grains.includes(asked.get('by')) ? asked.get('by') : 'day',
    }
  }
  /** The same view as a query: a preset stays a preset, so its link means "the last 7 days" on any day it is opened. */
  function query() {
    const asked = new URLSearchParams(state.preset === 'custom' ? { from: state.range[0], to: state.range[1] } : { range: state.preset })
    if (state.compare) asked.set('compare', state.compare)
    if (state.by !== 'day') asked.set('by', state.by)
    return asked
  }
  /**
   * The view goes into the address, so a link opens the same report. An Apply is a step in the history, which
   * Back undoes; a change of grouping rewrites the step it is on, so Back never walks through three groupings.
   */
  function remember(step) {
    // A preview is a document without an address of its own, so there is nothing to write to.
    if (!/^https?:$/.test(view.location.protocol)) return
    const address = new URL(view.location.href)
    address.search = query().toString()
    view.history[step ? 'pushState' : 'replaceState'](null, '', address)
  }

  let state = read(view.location.search)
  /** What the panel holds before Apply. */
  let draft = state.preset
  let timer = 0
  let stop = () => {}

  // Two months where the panel has the room for them beside the presets, in smaller cells; one month below
  // that, in cells a finger takes on a phone. The calendar follows the hidden attribute by itself.
  const wide = view.matchMedia('(width >= 44rem)')
  const narrow = view.matchMedia('(width < 37.5rem)')
  function fit() {
    part('second').hidden = !wide.matches
    part('next').hidden = wide.matches
    part('calendar').style.setProperty('--calendar-cell', wide.matches ? '2rem' : narrow.matches ? 'min(2.75rem, (100vw - 3rem) / 7)' : '')
  }
  fit()
  wide.addEventListener('change', fit, { signal })
  narrow.addEventListener('change', fit, { signal })

  from.max = to.max = today
  part('presets').hidden = part('pick').hidden = false
  const picker = calendar(part('calendar'), { range: true, value: state.range, max: today, locale })
  const chooser = listbox(part('list'))

  /** One place writes what the panel says: the two dates, the preset, the line that is announced and the limit. */
  function show(range) {
    const both = Boolean(range[1])
    const long = both && over(range)
    from.value = range[0]
    to.value = both ? range[1] : ''
    select.value = chooser.value = both ? named(range, draft) : 'custom'
    const words = long ? `A report covers up to ${limit} months. From ${kept(range[0])} the last day can be ${kept(latest(range[0]))}.` : ''
    // The browser stops Apply and says the same words at the field; the line under the dates says them at once.
    to.setCustomValidity(words)
    if (long) to.setAttribute('aria-invalid', 'true')
    else to.removeAttribute('aria-invalid')
    part('limit').textContent = words
    part('limit').hidden = !long
    part('said').textContent = long ? '' : both ? `${spoken(range)} · ${plural(length(range), 'day')}` : 'Choose the last day'
  }
  function preset(name) {
    draft = name
    select.value = chooser.value = name
    if (!presets[name]) return
    picker.value = presets[name]
    show(presets[name])
  }
  part('calendar').addEventListener('input', (event) => show(event.detail.value), { signal })
  select.addEventListener('change', () => preset(select.value), { signal })
  part('list').addEventListener('change', () => {
    preset(chooser.value)
    // Custom is not a range: in the list it sends the reader to the first date, to type one.
    if (chooser.value === 'custom') from.focus()
  }, { signal })
  for (const field of [from, to]) field.addEventListener('change', () => {
    if (!from.value || !to.value) return
    const range = [from.value, to.value].sort()
    picker.value = range
    show(range)
  }, { signal })

  // Opening starts from what is applied, so Cancel, Escape and a press outside all leave it as it was.
  panel.addEventListener('beforetoggle', (event) => {
    if (event.newState !== 'open') return
    draft = state.preset
    compare.value = state.compare
    picker.value = state.range
    show(state.range)
  }, { signal })
  // The presets scroll in the height the calendar column gives them, which on a touch screen is less than ten
  // rows a finger takes: once the panel is drawn, the checked one is brought to the middle of that room, clear of
  // its faded edges. Only the list scrolls, never the page.
  panel.addEventListener('toggle', (event) => {
    const room = part('list').closest('.scroll-area')
    const checked = part('list').querySelector('[aria-checked="true"]')
    if (event.newState === 'open' && checked) room.scrollTop = checked.offsetTop - (room.clientHeight - checked.offsetHeight) / 2
  }, { signal })

  /** What a grouping needs, in the words the hint gives when the range leaves it off. */
  const reasons = { day: 'Day shows up to 92 days.', week: 'Week needs 14 days or more.', month: 'Month needs days in two months.' }
  /** The groupings a range leaves: a day for up to 92 of them, a week from two, a month from two. */
  function allowed() {
    const span = length(state.range)
    const touched = (local(state.range[1]).getFullYear() - local(state.range[0]).getFullYear()) * 12 + local(state.range[1]).getMonth() - local(state.range[0]).getMonth() + 1
    return { day: span <= 92, week: span >= 14, month: touched >= 2 }
  }
  /** Writes what is applied onto the page: the button, the line under it and the grouping. Says a grouping it had to change. */
  function describe() {
    const may = allowed()
    const asked = state.by
    if (!may[state.by]) state.by = grains.find((grain) => may[grain])
    for (const input of by) {
      input.disabled = !may[input.value]
      input.checked = input.value === state.by
    }
    // Why a grouping is off, under the title: the keys pass over a disabled radio, so the reason is in the page.
    const why = part('by-hint')
    why.textContent = grains.filter((grain) => !may[grain]).map((grain) => reasons[grain]).join(' ')
    why.hidden = !why.textContent
    const other = against(state.range, state.compare)
    part('text').textContent = state.preset === 'custom' ? spoken(state.range) : title(state.preset)
    part('about').textContent = `${state.preset === 'custom' ? plural(length(state.range), 'day') : spoken(state.range)}${other ? `, compared with ${spoken(other)}` : ''}.`
    return asked === state.by ? '' : ` Grouped by ${state.by}: this range is too ${asked === 'day' ? 'long' : 'short'} to show by ${asked}.`
  }

  /** The periods of a range under a grouping: where each begins and ends among the days, and its name. */
  function periods(list) {
    const starts = list.map((day, index) => index === 0 || state.by === 'day' || (state.by === 'week' ? local(day).getDay() === 1 : day.endsWith('-01')))
    const years = list[0].slice(0, 4) !== list.at(-1).slice(0, 4)
    const month = new Intl.DateTimeFormat(locale, years ? { month: 'short', year: 'numeric' } : { month: 'short' })
    const found = []
    for (const [index, begins] of starts.entries()) {
      if (begins) found.push({ from: index, to: index })
      found.at(-1).to = index
    }
    return found.map((period) => ({
      ...period,
      name: state.by === 'day' ? brief.format(local(list[period.from])) : state.by === 'week' ? brief.formatRange(local(list[period.from]), local(list[period.to])) : month.format(local(list[period.from])),
    }))
  }
  /** What a run of days adds up to; null when nothing was recorded on any of them. */
  function total(readings) {
    const known = readings.filter(Boolean)
    if (!known.length) return null
    const sum = (key) => known.reduce((value, each) => value + each[key], 0)
    return { deployments: sum('deployments'), failed: sum('failed'), seconds: sum('seconds'), slowest: Math.max(...known.map((each) => each.seconds / Math.max(1, each.deployments))) }
  }

  /** A stat's change against the other period: an arrow and a color where a direction is good or bad, plain words where it is not. */
  function delta(name, words, direction, other) {
    const mark = part(`${name}-delta`)
    mark.hidden = !words
    if (!words) return
    mark.className = `stat-delta${direction ? ` stat-delta-${direction}` : ''}`
    const reference = Object.assign(root.ownerDocument.createElement('span'), { className: 'sr-only', textContent: ` on ${other}` })
    if (!direction) return mark.replaceChildren(words, reference)
    const way = Object.assign(root.ownerDocument.createElement('span'), { className: 'sr-only', textContent: direction === 'up' ? 'Up ' : 'Down ' })
    mark.replaceChildren(part('arrows').content.querySelector(`[data-df="${direction}"]`).cloneNode(true), way, words, reference)
  }

  /** Draws the stats and the chart from what the range holds, and returns the sentence that says it. */
  function draw() {
    const list = days(state.range)
    const range = spoken(state.range)
    const other = against(state.range, state.compare)
    // The other period is read day for day beside this one, so the fifth point of each stands on the same step.
    const readings = list.map(reading)
    const before = other ? (state.compare === 'year' ? list.map((day) => months(day, -12)) : days(other)).map(reading) : []
    const sums = total(readings)
    const then = total(before)
    const versus = state.compare === 'year' ? 'the same days last year' : 'the period before'

    part('deployments').textContent = count.format(sums?.deployments ?? 0)
    part('deployments-note').textContent = !sums ? 'None in these dates' : list.length > 1 ? `${count.format(sums.deployments / list.length)} a day on average` : 'In one day'
    part('rate').textContent = sums?.deployments ? share.format(1 - sums.failed / sums.deployments) : '–'
    part('rate-note').textContent = !sums?.deployments ? 'Nothing to count' : sums.failed ? `${count.format(sums.failed)} failed` : 'None failed'
    part('build').textContent = sums?.deployments ? duration(sums.seconds / sums.deployments) : '–'
    part('build-note').textContent = !sums?.deployments ? 'Nothing was built' : list.length > 1 ? `${duration(sums.slowest)} on the slowest day` : `Across ${plural(sums.deployments, 'build')}`

    const moved = sums?.deployments && then?.deployments ? sums.deployments / then.deployments - 1 : null
    // A change too small to show in the figure is said as none, and takes no arrow and no color.
    const flat = (value) => Math.abs(value) < 0.05
    delta('deployments', moved === null ? '' : flat(moved * 100) ? 'No change' : share.format(Math.abs(moved)), moved === null || flat(moved * 100) ? '' : moved < 0 ? 'down' : 'up', versus)
    const points = moved === null ? null : (then.failed / then.deployments - sums.failed / sums.deployments) * 100
    delta('rate', points === null ? '' : flat(points) ? 'No change' : `${count.format(Math.abs(points))} pts`, points === null || flat(points) ? '' : points < 0 ? 'down' : 'up', versus)
    // A shorter build is the good news, so the change is said in words and takes no color.
    const faster = moved === null ? null : Math.round(then.seconds / then.deployments - sums.seconds / sums.deployments)
    delta('build', faster === null ? '' : faster === 0 ? 'No change' : `${Math.abs(faster)}s ${faster > 0 ? 'faster' : 'slower'}`, '', versus)

    const steps = periods(list)
    const add = (values, period) => { const known = values.slice(period.from, period.to + 1).filter(Boolean); return known.length ? known.reduce((value, each) => value + each.deployments, 0) : null }
    const label = `Deployments per ${state.by}, ${range}${other ? `, beside ${spoken(other)}` : ''}`
    // The two periods are named the same way, and so that each reads alone in the legend and the readout: a
    // preset by its words beside "Previous 7 days", typed dates beside dates, with the year only where the two differ.
    const one = list[0].slice(0, 4) === list.at(-1).slice(0, 4) && (!other || (other[0].slice(0, 4) === list[0].slice(0, 4) && other[1].slice(0, 4) === list[0].slice(0, 4)))
    const dated = (each) => (one ? brief : whole).formatRange(local(each[0]), local(each[1]))
    const names = state.preset !== 'custom'
      ? [title(state.preset), state.compare === 'year' ? `Same ${list.length === 1 ? 'day' : 'days'} last year` : list.length === 1 ? 'Previous day' : `Previous ${plural(list.length, 'day')}`]
      : [dated(state.range), other && dated(other)]
    const running = Boolean(sums) && state.range[1] === today
    // The chart marks a period still running on every series at once, and the other period is over: beside it the words say so instead.
    part('chart-about').textContent = `${range}${other ? ` beside ${spoken(other)}` : ''}${other && running ? `. ${state.by === 'day' ? 'Today' : `This ${state.by}`} is not over.` : ''}`
    figure.removeAttribute('aria-busy')
    figure.removeAttribute('aria-label')
    stop()
    stop = chart(figure, {
      // A few periods are amounts to compare, so they are bars; many are a course to follow, so they are a line.
      type: steps.length > 14 ? 'line' : 'bar',
      label,
      labels: steps.map((period) => period.name),
      series: !sums ? [] : [
        { name: names[0], values: steps.map((period) => add(readings, period)) },
        ...(other ? [{ name: names[1], category: 'gray', values: steps.map((period) => add(before, period)) }] : []),
      ],
      // A period that runs to today is not over: its bar is hatched and its name says "so far".
      partial: running && !other ? steps.length - 1 : undefined,
      empty: 'No deployments in these dates',
      locale,
    })
    return sums ? `${plural(sums.deployments, 'deployment')}, ${range}, by ${state.by}.` : `No deployments, ${range}.`
  }

  /** Asks for the range again: what is shown waits under a veil, with the keyboard kept out, until the answer is drawn. */
  function load(extra = '') {
    view.clearTimeout(timer)
    results.setAttribute('aria-busy', 'true')
    results.inert = true
    say(`Loading ${spoken(state.range)}.`)
    timer = view.setTimeout(() => {
      const words = draw()
      results.removeAttribute('aria-busy')
      results.inert = false
      say(words + extra)
    }, wait)
  }

  // Apply is the form's own submit, so a date that is missing, in the future or past the limit is stopped by
  // the browser, which names the field. What passes is applied in one step: one request, one entry in the history.
  panel.addEventListener('submit', (event) => {
    event.preventDefault()
    const range = [from.value, to.value].sort()
    state = { ...state, range, preset: named(range, draft), compare: compare.value }
    const moved = describe()
    remember(true)
    panel.hidePopover()
    button.focus()
    load(moved)
  }, { signal })

  // A grouping is another reading of the days already loaded: it redraws at once, with no request.
  for (const input of by) input.addEventListener('change', () => {
    state.by = input.value
    remember()
    say(draw())
  }, { signal })

  view.addEventListener('popstate', () => {
    state = read(view.location.search)
    load(describe())
  }, { signal })

  part('zone').textContent = `Days are counted in ${new Intl.DateTimeFormat(locale, { timeZoneName: 'longGeneric' }).formatToParts(now).find((each) => each.type === 'timeZoneName').value}.`
  show(state.range)
  describe()
  // The first answer: the markup holds the shape of the numbers until it comes.
  timer = view.setTimeout(draw, wait)

  return () => {
    controller.abort()
    view.clearTimeout(timer)
    if (panel.matches(':popover-open')) panel.hidePopover()
    picker()
    chooser()
    stop()
  }
}
