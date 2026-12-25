/**
 * The model for the next message, chosen from the composer. The browser opens the panel, moves the choice with the
 * arrow keys and closes it with Escape; this file writes the chosen name on the button and closes the panel once
 * the choice is made, with a press or with Enter. The answers stand in for your models, and come sooner than the
 * times beside them say. Returns the function that stops it.
 */
const models = {
  'atlas-2-fast': { name: 'Atlas 2 Fast', time: '2 s', cost: '1¢', wait: 700, answer: '“$20 a month for each member.”' },
  'atlas-2': { name: 'Atlas 2', time: '5 s', cost: '3¢', wait: 1500, answer: '“$20 for each member, every month.” The word they missed now stands beside the price, and it still fits on one line of a phone.' },
  'atlas-2-deep': { name: 'Atlas 2 Deep', time: '40 s', cost: '25¢', wait: 4000, answer: '“$20 for each member, every month. A team of five pays $100.” The 3 people took $20 for the whole bill, so the example adds it up for them. It takes two lines on a phone. Give Hobby and Enterprise a second line too, or the three buttons no longer stand level.' },
}

export function mount(root) {
  const controller = new AbortController()
  const { signal } = controller
  const one = (name) => root.querySelector(`[data-${name}]`)
  const composer = one('composer')
  const field = composer.elements.namedItem('message')
  const panel = one('models')
  const question = field.value
  let timer

  const chosen = () => models[composer.elements.namedItem('model').value]
  const make = (tag, className, ...children) => {
    const element = document.createElement(tag)
    element.className = className
    element.append(...children)
    return element
  }

  const show = () => scrollTo({ top: document.documentElement.scrollHeight, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' })

  composer.addEventListener('change', (event) => {
    if (event.target.name === 'model') one('name').textContent = chosen().name
  }, { signal })

  // An arrow key chooses too, and the reader may go on to the next one: only a press and Enter mean "this one".
  // With the choice made, the next thing to do is to write or to send. A finger is not given the keyboard unasked,
  // and Escape leaves the focus on the button, where the browser puts it.
  function accept() {
    panel.hidePopover()
    if (matchMedia('(hover: hover)').matches) field.focus()
  }
  panel.addEventListener('click', (event) => {
    if (event.detail > 0 && event.target.matches('input')) accept()
  }, { signal })
  panel.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || !event.target.matches('input')) return
    event.preventDefault()
    accept()
  }, { signal })

  // Enter sends and Shift+Enter starts a line, except while an input method is still choosing its characters.
  field.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || event.shiftKey || event.isComposing || event.keyCode === 229) return
    event.preventDefault()
    if (!one('send').disabled) composer.requestSubmit()
  }, { signal })

  composer.addEventListener('submit', (event) => {
    event.preventDefault()
    const words = field.value.trim()
    if (!words) return field.focus()
    const { name, time, cost, wait, answer } = chosen()
    one('messages').append(make('li', 'message message-sent', make('div', 'message-bubble', words)))
    const dots = make('span', 'message-typing')
    const meta = make('span', 'message-meta', `${name} · usually ${time}`)
    const bubble = make('div', 'message-bubble', dots)
    const turn = make('li', 'message', bubble, meta)
    one('messages').append(turn)
    one('status').textContent = `${name} is answering.`
    field.value = ''
    field.focus()
    one('send').disabled = true
    show()
    timer = setTimeout(() => {
      const reply = words === question ? answer : `This page has no model behind it. In your application the answer of ${name} stands here.`
      bubble.replaceChildren(reply)
      meta.textContent = `${name} · ${time} · ${cost}`
      one('status').textContent = `${name}: ${reply}`
      one('send').disabled = false
      show()
    }, wait)
  }, { signal })

  // The example opens by itself, to be seen, and leaves the focus where it is. In a product the panel waits for its button.
  const first = panel.querySelector('[autofocus]')
  first.autofocus = false
  panel.showPopover({ source: one('open') })
  first.autofocus = true
  return () => {
    controller.abort()
    clearTimeout(timer)
    if (panel.matches(':popover-open')) panel.hidePopover()
  }
}
