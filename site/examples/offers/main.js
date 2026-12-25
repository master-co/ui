import { copy } from '@master/ui/behaviors/copy.js'

/**
 * The offers a shopper holds. Each code is text on its ticket, and a button copies it. One offer has
 * no code yet: its stub holds a button, which gives way to the code once the shop has answered, and the ticket says
 * its last day. Here the answer comes at once and nothing is sent. Returns the function that stops it and puts
 * everything back.
 */
export function mount(root) {
  const controller = new AbortController()
  const ticket = root.querySelector('[data-offer-new]')
  const ask = ticket.querySelector('[data-offer-ask]')
  const code = ticket.querySelector('[data-offer-code]')
  const end = ticket.querySelector('[data-offer-end]')
  const status = root.querySelector('[data-offer-status]')
  const said = end.textContent
  const stops = [...root.querySelectorAll('.copy')].map((button) => copy(button, { refused: 'Not copied. The code is selected: copy it with the keyboard.' }))

  ticket.querySelector('[data-offer-get]').addEventListener('click', () => {
    ask.hidden = true
    code.hidden = false
    end.textContent = 'Ends Sunday 24 January'
    status.textContent = 'The code for $20 off is YEAR20. It ends on Sunday 24 January.'
    // The button that was pressed is gone, so the focus goes to what took its place.
    code.querySelector('.copy').focus()
  }, { signal: controller.signal })

  return () => {
    controller.abort()
    for (const stop of stops) stop()
    ask.hidden = false
    code.hidden = true
    end.textContent = said
    status.textContent = ''
  }
}
