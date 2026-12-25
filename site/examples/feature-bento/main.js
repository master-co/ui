/**
 * A board of features that work. Push runs the five steps of a deployment again, a version can be made the live
 * one, and a preview can be opened to anyone. All of it is the page's own: nothing is deployed.
 * Returns the function that stops it and puts the board back.
 */
export function mount(root) {
  const controller = new AbortController()
  const { signal } = controller
  const push = root.querySelector('[data-push]')
  const status = root.querySelector('[data-push-status]')
  const steps = [...root.querySelectorAll('[data-step]')].map((element) => {
    const marker = element.querySelector('.trace-marker'), meta = element.querySelector('.trace-meta')
    return { element, marker, meta, check: marker.firstElementChild, took: meta.textContent, seconds: parseInt(meta.textContent) }
  })
  const time = root.querySelector('[data-push-time]'), digits = [...root.querySelectorAll('.odometer-digit')]
  const live = status.textContent
  let timer

  /** Steps before `at` are done, the one at `at` is running and the rest wait. */
  const draw = (at) => {
    steps.forEach(({ element, marker, meta, check, took }, index) => {
      // A marker with nothing in it is drawn as a dot, which sends out a ring while the step is busy.
      marker.replaceChildren(...index < at ? [check] : [])
      meta.textContent = index < at ? took : ''
      element.toggleAttribute('aria-busy', false)
      if (index === at) element.setAttribute('aria-busy', 'true')
    })
    // The seconds are the sum of the steps that are done, so the figure and the lines over it always agree.
    const seconds = steps.slice(0, at).reduce((sum, step) => sum + step.seconds, 0)
    time.textContent = seconds
    digits.forEach((digit, index) => digit.style.setProperty('--digit', Math.floor(seconds / (index ? 1 : 10)) % 10))
    if (at === steps.length) status.textContent = live
  }

  const run = (at) => {
    draw(at)
    // One second of building is told in 50 ms, and no step passes too fast to be seen.
    if (at < steps.length) timer = setTimeout(run, Math.max(450, steps[at].seconds * 50), at + 1)
  }

  push.addEventListener('click', () => {
    clearTimeout(timer)
    status.textContent = 'On its way'
    run(0)
  }, { signal })

  const versions = [...root.querySelectorAll('[data-version]')]
  const showLive = () => {
    for (const version of versions) {
      const on = version.querySelector('input').checked
      version.querySelector('[data-live]').hidden = !on
      version.querySelector('[data-when]').hidden = on
    }
  }
  for (const version of versions) version.addEventListener('change', showLive, { signal })

  const door = root.querySelector('[data-door]'), team = root.querySelector('[data-door-switch]')
  const showDoor = () => {
    const [open, closed] = door.querySelectorAll('svg')
    open.classList.toggle('hidden', team.checked)
    closed.classList.toggle('hidden', !team.checked)
    door.lastElementChild.textContent = team.checked ? 'Asks for a sign-in' : 'Open to anyone'
  }
  team.addEventListener('change', showDoor, { signal })

  push.disabled = false

  return () => {
    controller.abort()
    clearTimeout(timer)
    draw(steps.length)
    push.disabled = true
    versions[0].querySelector('input').checked = true
    showLive()
    team.checked = true
    showDoor()
  }
}
