import { action, asks, condition, events, outcome, rule, sentence, weigh, words } from './rule.js'

/**
 * Automation rule: a sentence whose words are selects, tried on the latest events with every change.
 *
 * The form is a draft of the rule. Each select is a part of the sentence, a condition or an action is a line of it,
 * and what the first select of a line says decides what its last one offers. After a change the draft is weighed
 * against the events the page already has, so whoever writes it sees what it would have done before it does anything:
 * the rule that was saved goes on running until the draft is submitted.
 *
 * Nothing is sent. An application saves the rule on submit and sends the test to the person who asked for it.
 *
 * Returns the function that stops it and puts the rule back as it arrived.
 */
export function mount(root) {
  const $ = (selector) => root.querySelector(selector)
  const controller = new AbortController()
  const { signal } = controller
  const lists = { condition: $('[data-conditions]'), action: $('[data-actions]') }
  const models = { condition: lists.condition.firstElementChild.cloneNode(true), action: lists.action.firstElementChild.cloneNode(true) }
  const parts = { condition: ['field', 'value'], action: ['action', 'to'] }
  const lead = { condition: 'if', action: 'then' }
  let saved = structuredClone(rule)
  let timer
  let weighed

  const say = (message) => { $('[data-status]').textContent = message }
  const of = (line, name) => line.querySelector(`[name="${name}"]`)

  function offer(select, part, value) {
    select.replaceChildren(...words[part].map(([key, text]) => Object.assign(new Option(text, key), { className: 'select-option' })))
    select.value = value ?? words[part][0][0]
    if (asks[part]) select.setAttribute('aria-label', asks[part])
  }

  function line(kind, { test = 'is', ...given }) {
    const node = models[kind].cloneNode(true)
    const [first, last] = parts[kind]
    offer(of(node, first), kind === 'condition' ? 'field' : 'action', given[first])
    offer(of(node, last), given[first], given[last])
    if (kind === 'condition') of(node, 'test').value = test
    return node
  }

  /** The rule as it stands in the form. */
  const read = () => ({
    event: root.elements.event.value,
    project: root.elements.project.value,
    conditions: [...lists.condition.children].map((node) => ({ field: of(node, 'field').value, test: of(node, 'test').value, value: of(node, 'value').value })),
    actions: [...lists.action.children].map((node) => ({ action: of(node, 'action').value, to: of(node, 'to').value })),
  })

  function draw() {
    for (const kind of ['condition', 'action']) {
      const lines = [...lists[kind].children]
      lines.forEach((node, i) => {
        node.querySelector('[data-lead]').textContent = i ? 'and' : lead[kind]
        // A rule without a condition always acts. One without an action is no rule, so the last one stays.
        node.querySelector('[data-remove-room]').hidden = kind === 'action' && lines.length === 1
      })
    }
    const made = read()
    ;[['condition', made.conditions.map(condition)], ['action', made.actions.map(action)]].forEach(([kind, said]) => {
      lists[kind].querySelectorAll('[data-remove]').forEach((button, i) => button.setAttribute('aria-label', `Take out “${said[i]}”`))
    })
    $('[data-words]').textContent = sentence(made)
    const verdicts = events.map((event) => weigh(made, event));
    [...$('[data-events]').children].forEach((row, i) => {
      const { acts, why } = verdicts[i]
      const mark = row.querySelector('[data-mark]')
      mark.classList.toggle('fg-text-disabled', !acts)
      mark.replaceChildren($(`template[data-mark-of="${acts ? 'acts' : 'rests'}"]`).content.cloneNode(true))
      row.querySelector('[data-verdict]').textContent = acts ? 'Yes' : `No, ${why}`
    })
    weighed = outcome(verdicts.filter((verdict) => verdict.acts).length, events.length)
    $('[data-outcome]').textContent = weighed.replace('on', 'On')
    const changed = JSON.stringify(made) !== JSON.stringify(saved)
    $('[data-changed]').hidden = !changed
    $('[data-saved]').hidden = changed
  }

  function write(made) {
    root.elements.event.value = made.event
    root.elements.project.value = made.project
    lists.condition.replaceChildren(...made.conditions.map((condition) => line('condition', condition)))
    lists.action.replaceChildren(...made.actions.map((action) => line('action', action)))
    draw()
  }

  root.addEventListener('change', (event) => {
    const { name, value } = event.target
    if (name === 'on') {
      $('[data-on]').textContent = event.target.checked ? 'On' : 'Off'
      return say(`The rule is ${event.target.checked ? 'on' : 'off'}.`)
    }
    if (name === 'field') offer(of(event.target.closest('li'), 'value'), value)
    if (name === 'action') offer(of(event.target.closest('li'), 'to'), value)
    draw()
    say(`It would have acted ${weighed}.`)
  }, { signal })

  root.addEventListener('click', (event) => {
    const button = event.target.closest('button')
    if (!button) return
    const kind = button.dataset.add
    if (kind) {
      const [first] = parts[kind]
      const used = [...lists[kind].children].map((node) => of(node, first).value)
      const options = words[first]
      const [next] = options.find(([key]) => !used.includes(key)) ?? options[0]
      const node = line(kind, { [first]: next })
      lists[kind].append(node)
      draw()
      of(node, first).focus()
    } else if (button.matches('[data-remove]')) {
      const node = button.closest('li')
      const from = node.matches('[data-condition]') ? 'condition' : 'action'
      const neighbor = node.nextElementSibling ?? node.previousElementSibling
      node.remove()
      draw()
      const there = neighbor?.querySelector('[data-remove]')
      ;(there?.checkVisibility() ? there : $(`[data-add="${from}"]`)).focus()
      say(`${from === 'condition' ? 'The condition' : 'The action'} is out. The rule would have acted ${weighed}.`)
    } else if (button.matches('[data-discard]')) {
      write(saved)
      root.elements.event.focus()
      say('Your changes are discarded.')
    } else if (button.matches('[data-try]')) {
      clearTimeout(timer)
      button.textContent = 'Sent to you only'
      say('The test is sent to you. Nobody else has it.')
      timer = setTimeout(() => { button.textContent = 'Send me a test' }, 4000)
    }
  }, { signal })

  root.addEventListener('submit', (event) => {
    event.preventDefault()
    saved = read()
    draw()
    $('[data-try]').focus()
    say(root.elements.on.checked ? 'The rule is saved and runs from now on.' : 'The rule is saved. It is off.')
  }, { signal })

  return () => {
    controller.abort()
    clearTimeout(timer)
    saved = structuredClone(rule)
    write(saved)
    root.elements.on.checked = true
    $('[data-on]').textContent = 'On'
    say('')
  }
}
