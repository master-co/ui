import { LIVE, NOW, points as kept, TESTED } from './points.js'

const zone = 'Asia/Taipei'
const clock = new Intl.DateTimeFormat('en-GB', { timeZone: zone, hour: '2-digit', minute: '2-digit' })
const long = new Intl.DateTimeFormat('en-GB', { timeZone: zone, weekday: 'long', day: 'numeric', month: 'long' })
const short = new Intl.DateTimeFormat('en-GB', { timeZone: zone, day: 'numeric', month: 'long' })
const number = new Intl.NumberFormat('en-US')
/** The day and its month stay on one line. */
const day = (at) => long.format(at).replace(',', '').replace(/ (?=\D+$)/, '\u00a0')
const midnight = (at) => Math.floor((at + 288e5) / 864e5)

const count = (amount, one, many = `${one}s`) => `${number.format(amount)} ${amount === 1 ? one : many}`
/** What replacing takes away, in words: new rows go, changed ones are put back. */
const TAKES = {
  orders: (n) => count(n, 'order'),
  customers: (n) => count(n, 'customer'),
  products: (n) => `puts ${count(n, 'product')} back`,
}
const SINCE = {
  orders: (n) => `${count(n, 'order')} ${n === 1 ? 'has' : 'have'} come in`,
  customers: (n) => `${count(n, 'customer')} ${n === 1 ? 'has' : 'have'} signed up`,
  products: (n) => `${count(n, 'product')} ${n === 1 ? 'has' : 'have'} changed`,
}

const wait = (time, signal) => new Promise((done, fail) => {
  const timer = setTimeout(done, time)
  signal?.addEventListener('abort', () => { clearTimeout(timer); fail(signal.reason) }, { once: true })
})

/**
 * The backups of a database and the way back to one. A slider walks through the nights, and the table says what has
 * come since the one that is chosen. A restore goes to a copy beside the live database; only the copy can replace it,
 * and what it replaces is kept, so that can be undone.
 *
 * `copy` restores a point to a copy and reports how far it is, `replace` puts the copy in the place of the live
 * database, `undo` takes that back, `drop` deletes the copy and `backup` makes a backup now. All of them reject when
 * they fail. Returns the function that stops it and puts the block back.
 */
export function mount(root, {
  copy = async (point, scope, { signal, progress }) => { for (let done = 0; done <= 100; done += 4) { progress(done); await wait(110, signal) } },
  replace = () => wait(900),
  undo = () => wait(500),
  drop = () => wait(300),
  backup = () => wait(1800),
} = {}) {
  const controller = new AbortController()
  const { signal } = controller
  const arrived = root.innerHTML
  const $ = (selector) => root.querySelector(selector)
  const slider = $('[name=point]')
  const scope = $('[name=scope]')
  const points = [...kept]
  const last = points.length - 1
  /** Write words where they differ. A button whose words are replaced between press and release loses its click in Safari. */
  const put = (element, words) => { if (element.textContent !== words) element.textContent = words }
  const say = (words) => { $('[data-status]').textContent = words }

  /** Where the restore stands: idle, copying, ready or replaced. */
  let stage = 'idle'
  let copying
  /** What went wrong with the last press, until the next one. */
  let wrong = ''

  const chosen = () => points[slider.valueAsNumber]
  const tables = () => (scope.value === 'all' ? Object.keys(LIVE) : [scope.value])

  function ago({ at }) {
    const days = midnight(NOW) - midnight(at)
    return days === 0 ? 'Today' : days === 1 ? 'Yesterday' : `${days} days ago`
  }
  function loss(point) {
    if (stage === 'replaced') return `${scope.value === 'all' ? 'The live database is' : `The ${scope.value} are`} back to ${short.format(point.at)}`
    if (point.failed) return 'There is nothing from this night'
    const first = tables().find((table) => point.since[table])
    return first ? `Since then ${SINCE[first](point.since[first])}` : 'Nothing has changed since then'
  }
  function foot(point) {
    if (wrong) return wrong
    if (stage === 'copying') return `The backup of ${short.format(point.at)} is being copied.`
    if (stage === 'replaced') return 'What was there before is kept as a copy.'
    if (stage === 'ready') {
      const words = (names) => names.filter((table) => tables().includes(table) && point.since[table]).map((table) => TAKES[table](point.since[table]))
      const out = words(['orders', 'customers']).join(' and ')
      const takes = [out && `takes out ${out}`, ...words(['products'])].filter(Boolean)
      return takes.length ? `Replacing ${takes.join(', and ')}.` : 'It holds the same as the live one.'
    }
    return point.failed ? 'A night that failed cannot be restored.' : `It is restored to a copy first. The live database stays as it is.`
  }

  function draw() {
    const point = chosen()
    put($('[data-when]'), `${day(point.at)}, ${clock.format(point.at)}`)
    put($('[data-about]'), point.failed ? 'It failed, and nothing was kept' : `${ago(point)}, ${point.size} GB${point === points[0] ? '. It is deleted tonight at 03:00.' : ''}`)
    // The tick over the thumb takes full ink. A night that failed keeps its red.
    for (const [index, night] of [...$('[data-nights]').children].entries()) night.classList.toggle('bg-surface-inverse', index === slider.valueAsNumber && !point.failed)
    slider.setAttribute('aria-valuetext', `${day(point.at)}, ${loss(point).toLowerCase()}`)
    put($('[data-loss]'), loss(point))
    for (const row of root.querySelectorAll('[data-row]')) {
      const table = row.dataset.row
      const since = point.failed ? 0 : point.since[table]
      const before = point.failed ? 'none' : number.format(table === 'products' ? LIVE[table] : LIVE[table] - since)
      const taken = tables().includes(table)
      const back = stage === 'replaced' && taken
      for (const cell of row.cells) cell.classList.toggle('fg-text-muted', !taken)
      put(row.querySelector('[data-now]'), back ? before : number.format(LIVE[table]))
      put(row.querySelector('[data-then]'), before)
      put(row.querySelector('[data-since]'), !taken ? 'stays' : point.failed || back || !since ? 'none' : `${number.format(since)} ${table === 'products' ? 'changed' : 'new'}`)
    }
    put($('[data-line]'), foot(point))
    const shown = stage === 'idle' && point.failed ? 'none' : stage
    for (const part of root.querySelectorAll('[data-foot]')) part.hidden = part.dataset.foot !== shown
    $('[data-points]').disabled = scope.disabled = stage !== 'idle'
    for (const button of root.querySelectorAll('[data-step]')) {
      const next = slider.valueAsNumber + Number(button.dataset.step)
      // An arrow at its end keeps the focus, so it is not disabled.
      if (next < 0 || next > last) button.setAttribute('aria-disabled', 'true')
      else button.removeAttribute('aria-disabled')
    }
  }
  function choose(night) {
    if (night < 0 || night > last) return
    slider.value = night
    wrong = ''
    draw()
  }

  // Safari does not focus a button that is pressed, and what comes after a press goes by where the focus is.
  root.addEventListener('click', ({ target }) => target.closest('button')?.focus(), { capture: true, signal })
  slider.addEventListener('input', () => choose(slider.valueAsNumber), { signal })
  scope.addEventListener('change', () => { wrong = ''; draw(); say(`${$('[data-loss]').textContent}.`) }, { signal })
  for (const button of root.querySelectorAll('[data-step]')) {
    button.addEventListener('click', () => {
      choose(slider.valueAsNumber + Number(button.dataset.step))
      say(`${slider.getAttribute('aria-valuetext')}.`)
    }, { signal })
  }
  $('[data-tested]').addEventListener('click', () => { choose(TESTED); slider.focus() }, { signal })
  $('[data-before]').addEventListener('click', () => { choose(slider.valueAsNumber - 1); slider.focus() }, { signal })

  /* The restore. */

  /** Go to a stage and put the focus where the reader goes on, if it stood on a button that has gone. */
  function go(next, focus) {
    const held = $('footer').contains(document.activeElement)
    stage = next
    wrong = ''
    draw()
    if (held) $(focus).focus()
    say(`${{ idle: '', copying: '', ready: 'The copy is ready. ', replaced: `${loss(chosen())}. ` }[next]}${$('[data-line]').textContent}`)
  }
  /** Do what a button says, once, and say so when it fails. */
  async function press(button, work, failed) {
    if (button.getAttribute('aria-busy')) return false
    button.setAttribute('aria-busy', 'true')
    try {
      await work()
      return !signal.aborted
    } catch {
      if (signal.aborted) return false
      wrong = failed
      draw()
      say(failed)
      return false
    } finally {
      button.removeAttribute('aria-busy')
    }
  }

  $('[data-copy]').addEventListener('click', async () => {
    const work = copying = new AbortController()
    const bar = $('progress')
    bar.value = 0
    go('copying', '[data-cancel]')
    try {
      await copy(chosen(), scope.value, { signal: work.signal, progress: (done) => { if (!signal.aborted) bar.value = done } })
    } catch {
      if (signal.aborted || copying !== work) return
      go('idle', '[data-copy]')
      wrong = 'The copy failed. The live database is as it was.'
      draw()
      say(wrong)
      return
    }
    if (signal.aborted || copying !== work) return
    go('ready', '[data-open]')
  }, { signal })
  $('[data-cancel]').addEventListener('click', () => {
    const work = copying
    copying = undefined
    work.abort()
    go('idle', '[data-copy]')
  }, { signal })
  $('[data-drop]').addEventListener('click', async ({ currentTarget }) => {
    if (await press(currentTarget, drop, 'The copy was not deleted.')) go('idle', '[data-copy]')
  }, { signal })
  $('[data-replace]').addEventListener('click', async ({ currentTarget }) => {
    if (await press(currentTarget, replace, 'It was not replaced. The live database is as it was.')) go('replaced', '[data-undo]')
  }, { signal })
  $('[data-undo]').addEventListener('click', async ({ currentTarget }) => {
    if (await press(currentTarget, undo, 'It was not undone. Both databases are still there.')) go('ready', '[data-open]')
  }, { signal })

  /* The backup that failed. */

  $('[data-try]').addEventListener('click', async ({ currentTarget }) => {
    const why = $('[data-why]')
    if (currentTarget.getAttribute('aria-busy')) return
    currentTarget.setAttribute('aria-busy', 'true')
    try {
      await backup()
    } catch {
      if (signal.aborted) return
      put(why, 'It failed again. It is tried once more at 12:00.')
      say(why.textContent)
      return
    } finally {
      currentTarget.removeAttribute('aria-busy')
    }
    if (signal.aborted) return
    points[last] = { at: NOW, size: '2.1', since: { orders: 0, customers: 0, products: 0 } }
    const night = $('[data-nights]').lastElementChild
    night.classList.remove('uptime-down')
    night.textContent = `${short.format(NOW)}, kept`
    $('[data-mark]').classList.replace('badge-danger', 'badge-success')
    put($('[data-state]'), `Backed up at ${clock.format(NOW)}`)
    put($('[data-end]'), 'Today')
    const held = document.activeElement === currentTarget
    $('[data-trying]').hidden = true
    put(why, 'It takes the place of the one that failed.')
    if (held) $('[data-last]').focus()
    draw()
    say('Backed up.')
  }, { signal })

  draw()
  return () => {
    controller.abort()
    copying?.abort()
    root.innerHTML = arrived
  }
}
