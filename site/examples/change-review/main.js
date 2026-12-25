/**
 * Change review: a diff a server wrote, the threads on its lines and the reviewer's answer.
 *
 * The file is one `pre`, cut in two where a thread stands: a block of code holds words and nothing else, so what is
 * said about a line stands between two blocks. Opening a thread moves the lines after it into a second `pre`, and
 * giving it up puts them back. A selection that runs over a thread copies the lines and leaves out what was said.
 *
 * The line numbers are buttons and one stop in the tab order: ArrowUp and ArrowDown move along them, and Enter opens
 * a comment on the line or goes to the thread that is there. Escape goes back to the number, and what was typed waits
 * in its form. Nothing is sent anywhere; an application saves a comment and an answer where this script
 * writes them.
 *
 * Returns the function that stops it and puts the review back as it arrived.
 */
export function mount(root) {
  const $ = (selector) => root.querySelector(selector)
  const copy = (name) => $(`template[${name}]`).content.firstElementChild.cloneNode(true)
  const controller = new AbortController()
  const { signal } = controller
  const diff = $('[data-diff]')
  const answer = $('[data-answer]')
  const words = answer.elements.words
  const arrived = diff.innerHTML
  const say = (message) => { $('[data-status]').textContent = message }
  const number = (line) => line.querySelector('button')
  const lineOf = (place) => diff.querySelector(`[data-line="${place.dataset.thread}"]`)
  const where = (key) => key.replace('+', 'added line ').replace('-', 'removed line ').replace(/^(?=\d)/, 'line ')
  let verdict = ''

  /** Cut the block after a line and stand something between the two halves. */
  function insert(line, element) {
    const block = line.parentElement
    const after = []
    for (let next = line.nextSibling; next; next = next.nextSibling) after.push(next)
    block.after(element)
    if (!after.some((node) => node.nodeType === 1)) return
    const rest = block.cloneNode(false)
    rest.append(...after)
    element.after(rest)
  }

  /** Take it away again and join the halves. */
  function remove(element) {
    const [before, after] = [element.previousElementSibling, element.nextElementSibling]
    element.remove()
    if (after?.matches('pre') && before?.matches('pre')) {
      before.append(...after.childNodes)
      after.remove()
    }
  }

  function comment(text) {
    const item = copy('data-comment').querySelector('li')
    item.querySelector('time').dateTime = new Date().toISOString()
    item.querySelector('.thread-text').textContent = text
    return item
  }

  /** What the answer leads to, with the threads that are still open: approving with one open is allowed, not unseen. */
  function count() {
    const open = [...diff.querySelectorAll('[data-live]')].filter((live) => !live.hidden).length
    const threads = open === 1 ? '1 thread' : `${open} threads`
    $('[data-open]').textContent = verdict === 'approve'
      ? open ? `Kenta can merge, with ${threads} still open.` : 'Kenta can merge.'
      : verdict
        ? `Kenta cannot merge yet.${open ? ` ${threads} ${open === 1 ? 'is' : 'are'} still open.` : ''}`
        : open ? `Approving lets Kenta merge with ${threads} open.` : 'Approving lets Kenta merge.'
  }

  function start(line) {
    const key = line.dataset.line
    const there = diff.querySelector(`[data-thread="${key}"]`)
    // One thread to a line: a second press goes to the one that is there.
    if (there) return (there.querySelector('textarea') ?? there.querySelector('[data-live]:not([hidden]) [data-reply]') ?? there.querySelector('[data-reopen]')).focus()
    const form = copy('data-new')
    form.dataset.thread = key
    form.elements.words.setAttribute('aria-label', `Comment on ${where(key)}`)
    insert(line, form)
    form.elements.words.focus()
  }

  diff.addEventListener('click', (event) => {
    const button = event.target.closest('button')
    if (!button) return
    const line = button.closest('[data-line]')
    if (line) return start(line)
    const place = button.closest('[data-thread]')
    const live = place.querySelector('[data-live]')
    if (button.matches('[data-cancel]')) {
      if (live) {
        button.form.remove()
        place.querySelector('[data-actions]').hidden = false
        place.querySelector('[data-reply]').focus()
      } else {
        remove(place)
        number(lineOf(place)).focus()
      }
    } else if (button.matches('[data-reply]')) {
      const form = live.querySelector('form') ?? copy('data-answer-form')
      live.firstElementChild.append(form)
      place.querySelector('[data-actions]').hidden = true
      form.elements.words.focus()
    } else if (button.matches('[data-resolve], [data-reopen]')) {
      const resolved = button.matches('[data-resolve]')
      live.hidden = resolved
      place.querySelector('[data-closed]').hidden = !resolved
      place.querySelector(resolved ? '[data-reopen]' : '[data-reply]').focus()
      count()
      say(`The thread on ${where(place.dataset.thread)} is ${resolved ? 'resolved' : 'open again'}.`)
    }
  }, { signal })

  diff.addEventListener('submit', (event) => {
    event.preventDefault()
    const form = event.target
    const text = form.elements.words.value.trim()
    const place = form.closest('[data-thread]')
    if (place !== form) {
      form.remove()
      place.querySelector('.thread').append(comment(text))
      place.querySelector('[data-actions]').hidden = false
      place.querySelector('[data-reply]').focus()
      return say('Your reply is in the thread.')
    }
    const thread = copy('data-article')
    thread.dataset.thread = form.dataset.thread
    thread.querySelector('article').setAttribute('aria-label', `Thread on ${where(form.dataset.thread)}`)
    thread.querySelector('.thread').append(comment(text))
    form.replaceWith(thread)
    number(lineOf(thread)).setAttribute('aria-label', `Go to the thread on ${where(form.dataset.thread)}`)
    thread.querySelector('[data-reply]').focus()
    count()
    say(`Your comment is on ${where(form.dataset.thread)}.`)
  }, { signal })

  diff.addEventListener('keydown', (event) => {
    const place = event.target.closest('[data-thread]')
    if (event.key === 'Escape' && place && !event.isComposing) {
      event.preventDefault()
      // An empty comment is given up. One with words in it stays open: a key pressed by habit must not lose them.
      if (event.target.matches('textarea') && !event.target.value.trim()) event.target.form.querySelector('[data-cancel]').click()
      else number(lineOf(place)).focus()
      return
    }
    if (!event.target.closest('[data-line]') || !['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return
    event.preventDefault()
    const all = [...diff.querySelectorAll('[data-line]')].map(number)
    const at = all.indexOf(event.target)
    const to = event.key === 'Home' ? 0 : event.key === 'End' ? all.length - 1 : Math.min(all.length - 1, Math.max(0, at + (event.key === 'ArrowDown' ? 1 : -1)))
    all[to].focus()
  }, { signal })
  diff.addEventListener('focusin', (event) => {
    if (!event.target.closest('[data-line]')) return
    for (const line of diff.querySelectorAll('[data-line]')) number(line).tabIndex = number(line) === event.target ? 0 : -1
  }, { signal })
  diff.addEventListener('copy', (event) => {
    const range = getSelection().rangeCount && getSelection().getRangeAt(0)
    const over = range && [...diff.querySelectorAll('[data-thread]')].some((place) => range.intersectsNode(place)
      && !place.contains(range.startContainer) && !place.contains(range.endContainer))
    if (!over) return
    const lines = [...diff.querySelectorAll('[data-line] > :last-child')].filter((text) => range.intersectsNode(text)).map((text) => {
      const part = document.createRange()
      part.selectNodeContents(text)
      if (text.contains(range.startContainer)) part.setStart(range.startContainer, range.startOffset)
      if (text.contains(range.endContainer)) part.setEnd(range.endContainer, range.endOffset)
      return part.toString()
    })
    event.clipboardData.setData('text/plain', lines.join('\n'))
    event.preventDefault()
  }, { signal })
  // A field with nothing but spaces is empty, and what the browser says about an empty field is right for it.
  diff.addEventListener('input', (event) => {
    event.target.setCustomValidity(event.target.value && !event.target.value.trim() ? 'Write something first.' : '')
  }, { signal })

  words.addEventListener('input', () => words.removeAttribute('aria-invalid'), { signal })

  answer.addEventListener('submit', (event) => {
    event.preventDefault()
    const text = words.value.trim()
    const approved = event.submitter?.value !== 'changes'
    if (!approved && !text) {
      words.setAttribute('aria-invalid', 'true')
      return words.focus()
    }
    verdict = approved ? 'approve' : 'changes'
    const badge = $('[data-verdict]')
    badge.className = `badge badge-dot ${approved ? 'badge-success' : 'badge-warning'}`
    badge.textContent = approved ? 'You approved this' : 'You asked for changes'
    $('[data-said]').textContent = text && `“${text}”`
    $('[data-said]').hidden = !text
    count()
    answer.hidden = true
    answer.parentElement.querySelector('[data-given]').hidden = false
    $('[data-back]').focus()
    say(`${badge.textContent}. ${$('[data-open]').textContent}`)
  }, { signal })

  $('[data-back]').addEventListener('click', () => {
    $('[data-given]').hidden = true
    answer.hidden = false
    verdict = ''
    count()
    words.focus()
    say('Your answer is taken back.')
  }, { signal })

  return () => {
    controller.abort()
    diff.innerHTML = arrived
    answer.reset()
    words.removeAttribute('aria-invalid')
    answer.hidden = false
    $('[data-given]').hidden = true
    verdict = ''
    count()
    say('')
  }
}
