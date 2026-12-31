import { chart, chartLayout, chartMarkup } from '@master/ui/behaviors/chart.js'
import { measured, START, STEP } from './measurements.js'
import { advice, among, MEASURES, REGIONS, reported, rings } from './rule.js'

const zone = 'Asia/Taipei'
const clock = new Intl.DateTimeFormat('en-GB', { timeZone: zone, hour: '2-digit', minute: '2-digit' })
const day = new Intl.DateTimeFormat('en-GB', { timeZone: zone, weekday: 'short', day: 'numeric', month: 'short' })
const times = (count) => (count === 1 ? 'once' : count === 2 ? 'twice' : `${count} times`)

/** How many hours stand under one point of the chart, and so how many figures it is the highest of. */
const HOURS = 3
const EACH = HOURS * 36e5 / STEP

/**
 * An alert rule that is tried as it is written. The controls hold the rule. After every change it is run over the
 * figures of the last fourteen days, and the count, the outage it would have found, the chart and the one change that
 * would help most are written anew from what came out.
 *
 * Nothing is sent and nobody is called. An application asks its server for the figures, saves the rule on submit and
 * runs it there. Returns the function that stops it and puts the block back.
 */
export function mount(root) {
  const controller = new AbortController()
  const { signal } = controller
  const arrived = root.innerHTML
  const $ = (selector) => root.querySelector(selector)
  const fields = root.elements
  const figure = $('[data-chart]')
  const people = $('[data-gap]').parentElement
  const gap = $('[data-gap]')
  const nobody = $('[data-nobody]').cloneNode(true)
  const duty = { face: $('[data-face]').src, title: $('[data-duty]').textContent, until: $('[data-until]').textContent }
  const wanted = { title: $('[data-holder]').textContent, instead: $('[data-instead]').textContent }
  /** Write words where they differ. A button whose words are replaced between press and release loses its click in Safari. */
  const put = (selector, words) => { if ($(selector).textContent !== words) $(selector).textContent = words }
  const say = (message) => { $('[data-status]').textContent = message }

  /** The rule that runs, as the controls held it, or nothing while the rule is off. */
  let live
  let timer

  /* The rule in the controls. */

  const amount = (field) => (field.value !== '' && field.valueAsNumber > 0 ? field.valueAsNumber : NaN)
  const read = () => ({
    measure: fields.measure.value,
    region: fields.region.value,
    over: amount(fields.over),
    minutes: Number(fields.minutes.value),
    night: fields.nights.value === 'over' ? amount(fields.night) : null,
    rest: Number(fields.rest.value),
  })
  /** The field that keeps the rule from being one. */
  const missing = ({ over, night }) => (Number.isNaN(over) ? fields.over : night !== null && Number.isNaN(night) ? fields.night : undefined)
  const held = () => Object.fromEntries([...root.querySelectorAll('select, input')].map((field) => [field.name, field.value]))
  const write = (values) => {
    for (const [name, value] of Object.entries(values)) fields[name].value = value
    draw()
  }

  /** The words a measure's limits are written with, and with `begin` the limits it begins with. */
  function suit(begin) {
    const { unit, step, over, night } = MEASURES[fields.measure.value]
    for (const each of root.querySelectorAll('[data-unit]')) each.textContent = unit
    for (const field of [fields.over, fields.night]) {
      field.step = field.min = step
      field.setAttribute('aria-label', `${field === fields.over ? 'Limit' : 'Limit at night'}, in ${unit}`)
    }
    if (begin) [fields.over.value, fields.night.value] = [over, night]
  }

  /* What is said about it. */

  const words = ({ measure, region, over, minutes, night, rest }) => {
    const { write: said } = MEASURES[measure]
    const chosen = (name) => fields[name].selectedOptions[0].text
    return `When ${chosen('measure')} in ${REGIONS[region]} ${measure === 'failed' ? 'are' : 'is'} over ${said(over)} for ${minutes} minutes, then ${chosen('how')} ${chosen('who')}. ${night === null ? 'The night is like the day' : `At night only over ${said(night)}`}. It rings again once it has been under the limit for ${rest ? chosen('rest') : 'a moment'}.`
  }

  /** What became of the trouble people reported in these days. */
  function about(rule, found) {
    const trouble = reported(rule)
    if (!trouble) return `Nothing was reported in ${REGIONS[rule.region]} in these days${found.length ? '' : ' either'}.`
    const [first] = among(found, trouble)
    const name = `${trouble.name} on ${trouble.day}`
    return first ? `It rings for ${name}, ${Math.round((first.at - trouble.began) / 6e4)} minutes after it began.` : `It does not ring for ${name}.`
  }

  /** The chart: the highest figure of every three hours in a quiet ink, and in full ink where the rule rings. */
  function picture(rule, found) {
    const { title, write: said } = MEASURES[rule.measure]
    const figures = measured(rule.measure, rule.region)
    const points = Array.from({ length: figures.length / EACH }, (_, i) => {
      const from = START + i * HOURS * 36e5
      const inside = found.filter(({ at }) => at > from && at <= from + HOURS * 36e5)
      return { from, high: Math.max(...figures.slice(i * EACH, (i + 1) * EACH)), rung: inside.map(({ at }) => clock.format(at)).join(', ') }
    })
    // A ring stands on the line, and its readout says when it rang and not how high the line is there.
    const told = new Map()
    const marks = points.map(({ high, rung }, i) => {
      if (!rung) return null
      told.set(high + i * 1e-9, rung)
      return high + i * 1e-9
    })
    const made = document.createElement('div')
    made.innerHTML = chartMarkup(chartLayout({
      type: 'line',
      curve: 'linear',
      locale: 'en-GB',
      timeZone: zone,
      label: `${title} in ${REGIONS[rule.region]}, the highest of every three hours from 11 to 24 December`,
      times: points.map(({ from }) => from),
      labels: points.map(({ from }) => `${day.format(from)}, ${clock.format(from)} to ${clock.format(from + HOURS * 36e5)}`),
      series: [
        { name: 'Rings', values: marks, format: (value) => told.get(value) ?? '' },
        { name: 'Highest in three hours', values: points.map(({ high }) => high), quiet: true },
      ],
      dots: true,
      toggle: false,
      format: said,
      tickFormat: said,
      references: [
        ...(rule.over ? [{ value: rule.over, label: `Over ${said(rule.over)}` }] : []),
        ...(rule.night ? [{ value: rule.night, label: `At night ${said(rule.night)}` }] : []),
      ],
    }))
    // The rings are dots on the plot, so their key is a dot as well.
    made.querySelector('.chart-key-mark')?.classList.remove('chart-key-line')
    follow(figure, made)
  }

  /** Bring what is on the page in line with new markup and leave every element that stays, so the line does not draw itself in at each key. */
  function follow(old, made) {
    const next = [...made.childNodes]
    next.forEach((node, i) => {
      const there = old.childNodes[i]
      if (!there) return old.append(node)
      if (there.nodeType !== 1 || there.nodeName !== node.nodeName) return there.replaceWith(node)
      // The readout and the point in the tab order are the behavior's.
      if (there.matches('.chart-tip')) return
      for (const { name } of [...there.attributes]) if (name !== 'tabindex' && !node.hasAttribute(name)) there.removeAttribute(name)
      for (const { name, value } of node.attributes) if (name !== 'tabindex' && there.getAttribute(name) !== value) there.setAttribute(name, value)
      follow(there, node)
    })
    while (old.childNodes.length > next.length) old.lastChild.remove()
  }

  let suggestion
  function draw() {
    const rule = read()
    const wrong = missing(rule)
    const found = wrong ? [] : rings(rule)
    $('[data-night]').hidden = fields.nights.value !== 'over'
    put('[data-title]', `${MEASURES[rule.measure].title} in ${REGIONS[rule.region]}`)
    for (const field of [fields.over, fields.night]) if (field !== wrong) field.removeAttribute('aria-invalid')
    if (wrong) {
      suggestion = undefined
      put('[data-count]', 'There is no limit to try yet')
      put('[data-about]', `Give ${wrong === fields.night ? 'the night' : 'the rule'} a number above zero.`)
      put('[data-advice]', '')
    } else {
      suggestion = advice(rule, found)
      put('[data-count]', found.length ? `It would have rung ${times(found.length)} in 14 days` : 'It would never have rung in 14 days')
      put('[data-about]', found.length || !reported(rule) ? about(rule, found) : `The highest figure was ${MEASURES[rule.measure].write(Math.max(...measured(rule.measure, rule.region)))}.`)
      put('[data-advice]', suggestion.words)
      put('[data-words]', words(rule))
    }
    $('[data-help]').hidden = !suggestion?.button
    if (suggestion?.button) put('[data-use]', suggestion.button)
    picture(rule, found)
    stand()
  }

  function stand() {
    const changed = live && JSON.stringify(live) !== JSON.stringify(held())
    $('[data-off]').hidden = Boolean(live)
    $('[data-on]').hidden = !live || changed
    $('[data-changed]').hidden = !changed
    put('[data-standing]', live ? 'On. It looks at the figures every five minutes.' : 'A new rule. It calls nobody until you turn it on.')
  }
  const outcome = () => [$('[data-count]').textContent, $('[data-advice]').textContent].filter(Boolean).join('. ').replace(/\.?$/, '.')

  /** Who is called: the person on duty with the day nobody has, or one person at any hour. */
  function call() {
    const one = fields.who.value !== 'duty'
    $('[data-face]').src = one ? '/demo/people/jihoon-park.webp' : duty.face
    $('[data-duty]').textContent = one ? 'Ji-hoon Park, at any hour' : duty.title
    $('[data-until]').textContent = one ? 'On days off as well, whoever is on call' : duty.until
    if (one) gap.remove()
    else people.append(gap)
  }

  /* What the reader does. */

  root.addEventListener('input', ({ target }) => { if (target.matches('[data-limit]')) draw() }, { signal })
  root.addEventListener('change', ({ target }) => {
    if (target.name === 'measure') suit(true)
    if (target.name === 'who') call()
    draw()
    say(target.name === 'who' ? `${$('[data-duty]').textContent}.` : outcome())
  }, { signal })
  root.addEventListener('keydown', (event) => {
    // Enter in a number would turn the rule on, and nobody should be called by the way.
    if (event.key === 'Enter' && event.target.matches('[data-limit]')) event.preventDefault()
  }, { signal })

  root.addEventListener('click', ({ target }) => {
    const button = target.closest('button')
    if (!button) return
    if (button.matches('[data-use]')) {
      const { over, night, rest } = suggestion.rule
      const before = read()
      fields.over.value = over
      fields.nights.value = night === null ? 'same' : 'over'
      if (night !== null) fields.night.value = night
      fields.rest.value = rest
      draw()
      // The button may be gone, so the focus goes to what it changed.
      ;(before.over !== over ? fields.over : before.rest !== rest ? fields.rest : fields.night).focus()
      say(outcome())
    } else if (button.matches('[data-take]')) {
      const taken = $('[data-nobody]') === null
      if (taken) gap.querySelector('.avatar').replaceWith(nobody.cloneNode(true))
      else {
        const face = $('[data-face]').cloneNode()
        face.removeAttribute('data-face')
        face.src = '/demo/people/yiching-lin.webp'
        const avatar = Object.assign(document.createElement('span'), { className: 'list-media avatar' })
        avatar.append(face)
        $('[data-nobody]').replaceWith(avatar)
      }
      $('[data-holder]').textContent = taken ? wanted.title : 'You, on Thursday 31 December'
      $('[data-instead]').textContent = taken ? wanted.instead : 'Until Friday at 09:00'
      button.textContent = taken ? 'Take it' : 'Undo'
      button.setAttribute('aria-label', taken ? 'Take it, Thursday 31 December' : 'Undo, give Thursday 31 December back')
      say(taken ? 'Nobody is on call on Thursday 31 December.' : 'You are on call on Thursday 31 December.')
    } else if (button.matches('[data-try]')) {
      clearTimeout(timer)
      button.textContent = 'Sent to you only'
      say('The alarm is sent to you. Nobody else has it.')
      timer = setTimeout(() => { button.textContent = 'Try it on me' }, 4000)
    } else if (button.matches('[data-stop]')) {
      live = undefined
      stand()
      $('[data-off] button').focus()
      say('The rule is off.')
    } else if (button.matches('[data-discard]')) {
      const values = live
      suitTo(values)
      $('[data-stop]').focus()
      say('Your changes are discarded.')
    }
  }, { signal })

  /** Put the values of a rule back into the controls, with the units they are in. */
  function suitTo(values) {
    fields.measure.value = values.measure
    suit()
    write(values)
    call()
  }

  root.addEventListener('submit', (event) => {
    event.preventDefault()
    const wrong = missing(read())
    if (wrong) {
      wrong.setAttribute('aria-invalid', 'true')
      wrong.focus()
      return say($('[data-about]').textContent)
    }
    const first = !live
    live = held()
    stand()
    $('[data-stop]').focus()
    say(first ? 'The rule is on.' : 'The rule is saved.')
  }, { signal })

  draw()
  figure.removeAttribute('aria-busy')
  figure.removeAttribute('aria-label')
  // The page writes the chart, so the behavior only works it: the readout and the keys.
  const stop = chart(figure, { draw() {} })

  return () => {
    controller.abort()
    clearTimeout(timer)
    stop()
    root.innerHTML = arrived
  }
}
