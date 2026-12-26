import { hold } from '../send-document/hold.js'

const TONES = {
  friendly: 'Hello Seo-yeon,\n\nI hope the end of the year is a calm one. Our quote from 10 December is still open, and I am glad to go through it with you if that helps. It can be accepted until Thursday 31 December.\n\nYi-ching',
  firm: 'Hello Seo-yeon,\n\nQuote Q-2026-031 ends on Thursday 31 December. Please accept it by then if you want to keep the price. After that day we would have to write a new one.\n\nYi-ching'
}

/**
 * A reminder for a quote that was not answered. A tone writes the message. Words that were changed by hand are kept
 * aside when another tone is chosen, and one press puts them back. Sending waits ten seconds with a way back.
 *
 * Nothing is sent. Returns the function that stops it and puts the reminder back.
 */
export function mount(root) {
  const controller = new AbortController()
  const { signal } = controller
  const $ = (selector) => root.querySelector(selector)
  const form = $('form')
  const message = form.elements['send-document-reminder-message']
  const tones = { ...TONES, plain: message.defaultValue }
  const tone = () => form.elements['send-document-reminder-tone']
  /** The tone the message was written from, and the reader's own words when a tone took their place. */
  let from = tone().value
  let mine
  let stop

  const say = (text) => { $('[data-status]').textContent = text }
  const words = (text) => { $('[data-words]').textContent = text }
  function show(phase) {
    $('[data-fields]').disabled = phase !== 'writing'
    $('[data-foot="writing"]').hidden = phase !== 'writing'
    $('[data-foot="holding"]').hidden = phase !== 'holding'
    $('[data-foot="replaced"]').hidden = phase !== 'writing' || !mine
    words(phase === 'writing' && mine ? 'Your own words were replaced.' : '')
  }

  form.addEventListener('change', ({ target }) => {
    if (!target.matches('.segmented-input')) return
    // Words from an earlier tone stay aside: a second tone does not replace them with the first one's.
    if (message.value.trim() && message.value !== tones[from]) mine = { text: message.value, from }
    from = target.value
    message.value = tones[from]
    message.removeAttribute('aria-invalid')
    show('writing')
    say(mine ? 'The message changed. Your own words can be put back.' : 'The message changed.')
  }, { signal })

  message.addEventListener('input', () => message.removeAttribute('aria-invalid'), { signal })

  $('[data-mine]').addEventListener('click', () => {
    message.value = mine.text
    from = mine.from
    tone().value = from
    mine = undefined
    show('writing')
    message.focus()
  }, { signal })

  form.addEventListener('submit', (event) => {
    event.preventDefault()
    if (!$('[data-foot="holding"]').hidden || $('[data-fields]').disabled) return
    if (!message.value.trim()) {
      message.setAttribute('aria-invalid', 'true')
      return message.focus()
    }
    show('holding')
    $('[data-undo]').focus()
    say('Sending in 10 seconds. Undo stops it.')
    stop = hold({
      seconds: 10,
      tick: (left) => words(`Sending in ${left} ${left === 1 ? 'second' : 'seconds'}`),
      done() {
        const held = $('[data-undo]') === root.ownerDocument.activeElement
        const text = `Sent to Seo-yeon today at ${new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Taipei', hour: '2-digit', minute: '2-digit' }).format(new Date(root.dataset.now))}.`
        show('sent')
        words(text)
        if (held) $('[data-words]').focus()
        else say(text)
      }
    })
  }, { signal })

  $('[data-undo]').addEventListener('click', () => {
    stop()
    show('writing')
    form.querySelector('[type="submit"]').focus()
    say('Not sent. The message is as you left it.')
  }, { signal })

  return () => {
    controller.abort()
    stop?.()
    form.reset()
    mine = undefined
    from = tone().value
    message.removeAttribute('aria-invalid')
    show('writing')
    say('')
  }
}
