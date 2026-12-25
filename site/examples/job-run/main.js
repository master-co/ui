import { jobs as recorded, time } from './jobs.js'

/**
 * Job run: a pipeline whose jobs wait for one another, open at the one that stopped it.
 *
 * A job is chosen by its row and its steps are written under the stages. Running it again leaves what passed as it
 * is: the job that failed starts over, and each job after it starts once everything it waits for has passed. The
 * page arrives with the failed job's steps in its markup, so it reads before this script does.
 *
 * The second run is a clock, eight seconds to one so the end is worth waiting for. An application gives `show()`
 * what its pipeline reports instead.
 *
 * Returns the function that stops the clock and puts the run back as it arrived.
 */
const SECOND = 125
const SAID = { passed: 'Passed', failed: 'Failed', waiting: 'Not started', running: 'Running', stopped: 'Stopped' }

export function mount(root) {
  const $ = (selector) => root.querySelector(selector)
  const controller = new AbortController()
  const { signal } = controller
  const jobs = recorded.map((job) => ({ ...job, clock: job.status === 'waiting' ? 0 : job.took }))
  const find = (id) => jobs.find((job) => job.id === id)
  const row = (job) => $(`[data-job="${job.id}"]`)
  const steps = $('[data-steps]')
  const arrived = { steps: steps.innerHTML, summary: $('[data-summary]').textContent, label: $('[data-label]').textContent }
  const say = (message) => { $('[data-status]').textContent = message }
  let chosen = find('browser')
  let timer
  let ran = 0
  // The steps go along with the run until the reader opens a job that is not the one running.
  let follows = true

  function drawRow(job) {
    const node = row(job)
    const icon = node.querySelector('[data-icon]')
    if (icon.dataset.icon !== job.status) {
      icon.dataset.icon = job.status
      icon.replaceChildren($(`template[data-icon-of="${job.status}"]`).content.cloneNode(true))
      icon.style.setProperty('--icon-color', job.status === 'failed' ? 'var(--color-danger)' : '')
      node.querySelector('[data-said]').textContent = `${SAID[job.status]}, `
    }
    node.querySelector('[data-time]').textContent = job.status === 'waiting' ? 'Not run' : time(job.clock)
  }

  /** What a job waits for, in words: the ones that have not passed yet. */
  function note(job) {
    if (job.status === 'waiting') return `Waits for ${job.after.map(find).filter((other) => other.status !== 'passed').map((other) => other.name.toLowerCase()).join(' and ')}`
    if (job.status === 'running') return `Running for ${time(job.clock)}`
    return `${SAID[job.status]} ${job.status === 'passed' ? 'in' : 'after'} ${time(job.clock)}`
  }

  function drawJob() {
    const job = chosen
    $('[data-name]').textContent = job.name
    $('[data-note]').textContent = note(job)
    if (job.status === 'failed') { steps.innerHTML = arrived.steps; return }
    const key = `${job.id} ${job.status}`
    if (steps.dataset.key !== key) {
      steps.dataset.key = key
      steps.replaceChildren(...job.steps.map(([words]) => {
        const step = $('template[data-step]').content.querySelector('.trace-step').cloneNode(true)
        step.querySelector('[data-words]').textContent = words
        return step
      }))
    }
    let from = 0
    job.steps.forEach(([, seconds], i) => {
      const step = steps.children[i]
      const spent = Math.min(seconds, job.clock - from)
      const under = job.status === 'running' && spent >= 0 && spent < seconds
      if (under) step.setAttribute('aria-busy', 'true')
      else step.removeAttribute('aria-busy')
      const reached = spent > 0 || job.status === 'passed'
      step.querySelector('.trace-meta').textContent = reached ? time(spent) : ''
      step.querySelector('.trace-summary').style.color = reached || under ? '' : 'var(--color-text-muted)'
      from += seconds
    })
  }

  function show(id) {
    chosen = find(id)
    for (const job of jobs) {
      if (job === chosen) row(job).setAttribute('aria-current', 'true')
      else row(job).removeAttribute('aria-current')
    }
    delete steps.dataset.key
    drawJob()
  }

  function head(status, tone, summary) {
    const badge = $('[data-badge]')
    badge.textContent = status
    badge.className = `badge badge-dot ${tone}`
    $('[data-summary]').textContent = summary
  }

  /** One control at a time stands at the end of the header; focus goes with it when it was on the one that left. */
  function control(name) {
    const held = root.querySelector('header').contains(document.activeElement)
    for (const each of ['idle', 'busy', 'live']) $(`[data-${each}]`).hidden = each !== name
    if (held) $(`[data-${name}]`).firstElementChild.focus()
  }

  function start(job) {
    Object.assign(job, { status: 'running', clock: 0 })
    drawRow(job)
    if (follows) show(job.id)
  }

  /** Start what has nothing left to wait for, and say it once however many start together. */
  function next() {
    const ready = jobs.filter((job) => job.status === 'waiting' && job.after.every((id) => find(id).status === 'passed'))
    if (!ready.length) return
    ready.forEach(start)
    const names = ready.map((job) => job.name).join(' and ')
    const done = `${jobs.filter((job) => job.status === 'passed').length} of ${jobs.length} jobs done.`
    head('Running', 'badge-info', `${names}, ${done}`)
    say(`Running ${names}, ${done}`)
  }

  function tick() {
    ran += 1
    for (const job of jobs.filter((each) => each.status === 'running')) {
      job.clock += 1
      if (job.clock >= job.took) job.status = 'passed'
      drawRow(job)
      if (job === chosen) drawJob()
    }
    next()
    if (jobs.every((job) => job.status === 'passed')) {
      clearInterval(timer)
      head('Live', 'badge-success', `atlas.dev serves 9c3e5a2. The second try took ${time(ran)}.`)
      control('live')
      say('Every job passed. atlas.dev serves 9c3e5a2.')
    }
  }

  function begin() {
    ran = 0
    follows = true
    for (const job of jobs) if (job.status !== 'passed') { Object.assign(job, { status: 'waiting', clock: 0 }); drawRow(job) }
    next()
    control('busy')
    timer = setInterval(tick, SECOND)
  }

  function stop() {
    clearInterval(timer)
    const running = jobs.filter((job) => job.status === 'running')
    for (const job of running) {
      job.status = 'stopped'
      drawRow(job)
      if (chosen === job) drawJob()
    }
    const names = running.map((job) => job.name).join(' and ')
    head('Stopped', 'badge-warning', `You stopped it at ${names}. atlas.dev still serves 4f021c8.`)
    $('[data-label]').textContent = 'Run the rest'
    control('idle')
    say(`Stopped at ${names}. atlas.dev still serves 4f021c8.`)
  }

  // The second click of a double click would press the button that takes this one's place.
  $('[data-again]').addEventListener('click', (event) => { if (event.detail < 2) begin() }, { signal })
  $('[data-stop]').addEventListener('click', (event) => { if (event.detail < 2) stop() }, { signal })
  $('ol').addEventListener('click', (event) => {
    const button = event.target.closest('[data-job]')
    if (!button) return
    show(button.dataset.job)
    follows = chosen.status === 'running'
    // In a narrow room the steps are under a screen of jobs: the choice has to be seen to do something.
    if ($('#run-job').getBoundingClientRect().top > innerHeight - 120) $('#run-job').scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' })
  }, { signal })

  return () => {
    clearInterval(timer)
    controller.abort()
    recorded.forEach((job, i) => { Object.assign(jobs[i], job, { clock: job.status === 'waiting' ? 0 : job.took }); drawRow(jobs[i]) })
    show('browser')
    head('Failed', 'badge-danger', arrived.summary)
    $('[data-label]').textContent = arrived.label
    control('idle')
    say('')
  }
}
