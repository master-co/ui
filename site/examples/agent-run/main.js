/**
 * A run in progress on a plan that is written below, where an application follows its agent's events. Each beat adds
 * a line to the step under way, changes a file or closes the step; Stop holds the beats and Continue goes on with the
 * same one. What the reader writes stands in the trace where the agent read it. A minute of the run passes in six
 * seconds here. Returns the function that stops the timers.
 */
const beats = [
  { ends: 'Wrote the words under the price', fact: '+12 −4', file: 'pricing.astro', lines: '+41 −12' },
  { closes: 'A switch above the plans, set to monthly' },
  { starts: 'Reading checkout.ts' },
  { ends: 'Read checkout.ts', fact: '1 file' },
  { starts: 'Adding the period to the order' },
  { ends: 'Added the period to the order', fact: '+24 −3', file: 'checkout.ts', lines: '+24 −3' },
  { closes: 'The order says 12 months and the full amount' },
  { starts: 'Writing a test for a yearly order' },
  { ends: 'Wrote a test for a yearly order', fact: '+16 −0', file: 'checkout.test.ts', lines: '+16 −0' },
  { starts: 'Running 48 tests' },
  { ends: 'Ran 48 tests', fact: '22 s' },
  { closes: '48 passed, 1 of them new' }
]

const minute = 6000

export function mount(root) {
  const controller = new AbortController()
  const { signal } = controller
  const one = (name) => root.querySelector(`[data-${name}]`)
  const steps = [...root.querySelectorAll('[data-step]')]
  const steer = one('steer')
  const field = steer.querySelector('textarea')
  const badge = one('badge')
  const chevron = root.querySelector('.steps-description .icon')
  let trace = one('trace')
  let at = 0
  let running = true
  /** The time worked before the last stop, and when the work went on. A timer that a hidden tab holds back loses none. */
  let worked = 7 * minute
  let since = 0
  let clock = 0
  let next = 0

  const make = (tag, className, ...children) => {
    const element = document.createElement(tag)
    element.className = className
    element.append(...children)
    return element
  }
  const step = (words, fact = '') => make('div', 'trace-step',
    make('p', 'trace-summary', make('span', 'trace-marker'), words, make('span', 'trace-meta', fact)))

  /** The lines added and removed in every file that shows, as the sum over the list. */
  function total() {
    const sums = [0, 0]
    for (const lines of root.querySelectorAll('[data-file]:not([hidden]) [data-lines]')) {
      lines.textContent.match(/\d+/g).forEach((count, index) => { sums[index] += Number(count) })
    }
    one('total').textContent = `+${sums[0]} −${sums[1]}`
  }

  /** A step that is done keeps what was done in it, folded under its result, unless the pointer is on it to read. */
  function close(result) {
    const current = steps.findIndex(each => each.hasAttribute('aria-current'))
    const summary = make('summary', chevron.parentElement.className, result, chevron.cloneNode(true))
    const details = document.createElement('details')
    details.open = trace.matches(':hover')
    details.append(summary)
    trace.replaceWith(details)
    details.append(trace)
    steps[current].removeAttribute('aria-current')
    const following = steps[current + 1]
    if (!following) return finish()
    following.setAttribute('aria-current', 'step')
    one('status').textContent = `Step ${current + 1} of ${steps.length} is done. Now: ${following.querySelector('.steps-title').textContent}`
    trace = make('div', 'trace mt-2xs')
    following.firstElementChild.append(trace)
  }

  function finish() {
    running = false
    clearInterval(clock)
    one('steps').classList.add('steps-complete')
    badge.className = 'badge badge-dot badge-success'
    badge.textContent = 'Done'
    const open = make('a', 'btn btn-primary', 'Open pull request')
    open.href = '#agent-run-title'
    const held = root.contains(document.activeElement) && document.activeElement
    one('stop-slot').replaceChildren(open)
    // Words that are not sent yet are not taken away: they can still start the next run.
    one('hint').textContent = 'The run is done. This starts the next one'
    one('steer-slot').hidden = !field.value.trim()
    one('foot').classList.toggle('mt-auto', !one('steer-slot').hidden)
    one('status').textContent = 'Done. 4 files are changed, all 48 tests pass, and nothing is live.'
    if (held && !held.checkVisibility()) root.querySelector('h2').focus()
  }

  function beat() {
    const { starts, ends, fact, file, lines, closes } = beats[at++]
    if (starts) {
      const busy = step(starts)
      busy.setAttribute('aria-busy', 'true')
      trace.append(busy)
    }
    if (ends) trace.querySelector('[aria-busy]').replaceWith(step(ends, fact))
    if (file) {
      const row = root.querySelector(`[data-file="${file}"]`)
      row.hidden = false
      row.querySelector('[data-lines]').textContent = lines
      total()
    }
    if (closes) close(closes)
    if (running) next = setTimeout(beat, at < beats.length ? 2200 : 1200)
  }

  function run() {
    running = true
    since = performance.now()
    clock = setInterval(() => { one('time').textContent = `${Math.floor((worked + performance.now() - since) / minute)} min` }, 1000)
    next = setTimeout(beat, 4000)
    badge.className = 'badge badge-dot badge-live'
    badge.textContent = 'Working'
    one('stop-label').textContent = 'Stop'
  }

  function stop() {
    running = false
    worked += performance.now() - since
    clearInterval(clock)
    clearTimeout(next)
    badge.className = 'badge badge-dot'
    badge.textContent = 'Stopped'
    one('stop-label').textContent = 'Continue'
  }

  one('stop').addEventListener('click', () => {
    if (running) stop()
    else run()
    one('stop-icon').toggleAttribute('hidden', !running)
    one('continue-icon').toggleAttribute('hidden', running)
    // The running line keeps its place and stops moving while nothing works on it.
    const line = trace.lastElementChild
    if (line?.hasAttribute('aria-busy')) line.setAttribute('aria-busy', String(running))
    one('status').textContent = running ? 'Going on where it stopped.' : 'Stopped. What is changed so far stays on the branch.'
  }, { signal })

  steer.addEventListener('submit', (event) => {
    event.preventDefault()
    const words = field.value.trim()
    if (!words) return field.focus()
    if (at === beats.length) {
      one('steer-slot').hidden = true
      one('foot').classList.remove('mt-auto')
      one('status').textContent = 'Sent. The next run starts with it.'
      return root.querySelector('h2').focus()
    }
    const said = step(`You: ${words}`)
    const busy = trace.querySelector('[aria-busy]')
    if (busy) busy.before(said)
    else trace.append(said)
    field.value = ''
    field.focus()
    one('status').textContent = running ? 'Read. It counts from the next step on.' : 'Kept. It is read when the run goes on.'
  }, { signal })
  field.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || event.shiftKey || event.isComposing || event.keyCode === 229) return
    event.preventDefault()
    steer.requestSubmit()
  }, { signal })

  run()
  return () => {
    controller.abort()
    clearInterval(clock)
    clearTimeout(next)
  }
}
