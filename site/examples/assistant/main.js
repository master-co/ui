import { copy } from '@master/ui/behaviors/copy.js'
import { follow } from '@master/ui/behaviors/follow.js'
import { answers, unsure } from './data.js'

/** Put a node at the end of another, keeping its focus and its scroll position where the browser can. */
const move = (node, target) => ('moveBefore' in target ? target.moveBefore(node, null) : target.append(node))

/**
 * An assistant's workspace: past conversations, the one that is open, and beside it the documents it makes. The
 * documents are one set of elements: they stand in the aside while the shell has room for it, and in a drawer
 * while it has not. The answers are prepared, and a timer stands in for the model's stream: where `wait()` waits,
 * an application reads the next chunk. This module returns the function that stops and releases all of it.
 */
export function mount(root) {
  const controller = new AbortController()
  const { signal } = controller
  const doc = root.ownerDocument
  const view = doc.defaultView
  const one = (selector, from = root) => from.querySelector(selector)
  const all = (selector, from = root) => [...from.querySelectorAll(selector)]
  const part = (name) => one('template').content.querySelector(`[data-part="${name}"]`).cloneNode(true)

  const title = one('[data-title]')
  const log = one('[data-log]')
  const welcome = one('[data-welcome]')
  const suggestions = one('[data-suggestions]')
  const form = one('[data-composer]')
  const field = one('.composer-field', form)
  const send = one('[data-send]', form)
  const stop = one('[data-stop]', form)
  const hint = one('.composer-hint', form)
  const status = one('[data-status]')
  const home = one('[data-home]')
  const away = one('[data-away]')
  const drawer = one('#assistant-document')
  const navigation = one('#assistant-nav')
  const made = one('[data-made]')
  const sheet = one('[data-sheet]')
  const which = one('[data-which]')
  const version = one('[data-version]')
  const paper = one('[data-paper]')
  const show = one('[data-show]')
  const still = view.matchMedia('(prefers-reduced-motion: reduce)')

  /** The conversation on screen; whether its documents were left open; and how many were begun here. */
  let current = 'harbor'
  let open = true
  let begun = 0
  /** The answer being written, with the way to end it. */
  let run = null
  const latest = follow(log)
  const release = copy(one('[data-copy]'))

  const turns = (id = current) => one(`[data-turns="${id}"]`)
  /**
   * Chrome keeps the faded edge of a scrolled area when what replaces its content fits, until the animation that
   * draws the edge starts again.
   */
  const unfade = (area) => {
    area.style.animationName = 'none'
    void area.offsetWidth
    area.style.animationName = ''
  }
  const wide = () => root.clientWidth >= 64 * parseFloat(view.getComputedStyle(doc.documentElement).fontSize)

  // ------------------------------------------------------------------ Documents

  /** Show one document, at one of its versions: what a version does not have is hidden. */
  function read(key, at) {
    which.value = key
    version.hidden = key !== 'plan'
    if (at) version.value = String(at)
    for (const article of all('[data-document]', paper)) {
      const on = article.dataset.document === key
      if (on && article.hidden) paper.scrollTop = 0
      article.hidden = !on
    }
    for (const piece of all('[data-versions]', paper)) piece.hidden = !piece.dataset.versions.split(' ').includes(version.value)
    paper.setAttribute('aria-label', which.selectedOptions[0].textContent)
    unfade(paper)
  }

  /** Stand the documents where there is room: beside the conversation, or in the drawer. */
  function place() {
    const beside = wide()
    const here = current === 'harbor'
    home.hidden = !(here && open)
    show.hidden = !here || (beside && open)
    if (beside && drawer.open) drawer.close()
    const target = beside ? home : away
    if (made.parentNode !== target) move(made, target)
    sheet.classList.toggle('sheet', beside)
  }

  /** Open a document from a card or from the header: in the drawer, the dialog takes the focus and gives it back. */
  function present(key, at) {
    read(key, at)
    open = true
    place()
    if (!wide() && !drawer.open) drawer.showModal()
    else status.textContent = `${which.selectedOptions[0].textContent} is open beside the conversation.`
  }

  which.addEventListener('change', () => read(which.value), { signal })
  version.addEventListener('change', () => read('plan', version.value), { signal })
  // The copy behavior hands over the button's value, so the words are read just before it does.
  root.addEventListener('click', (event) => {
    if (event.target.closest('[data-copy]')) one('[data-copy]').value = one('[data-document]:not([hidden])', paper).innerText.replace(/\n{3,}/g, '\n\n')
  }, { capture: true, signal })

  // --------------------------------------------------------------- Conversations

  /** Open a conversation. The log is quiet meanwhile, or a screen reader would be read all of it. */
  function enter(id) {
    halt()
    current = id
    log.setAttribute('aria-live', 'off')
    for (const list of all('[data-turns]')) list.hidden = list.dataset.turns !== id
    for (const link of all('[data-chat]')) link.toggleAttribute('aria-current', false)
    for (const link of all(`[data-chat="${id}"]`)) link.setAttribute('aria-current', 'page')
    welcome.hidden = id !== 'new'
    field.placeholder = id === 'harbor' ? 'Ask for a change' : id === 'new' ? 'Ask about your projects' : 'Reply'
    title.textContent = id === 'new' ? 'New conversation' : one(`[data-chat="${id}"]`).textContent
    offer()
    place()
    latest.value = true
    if (id === 'new') log.scrollTop = 0
    unfade(log)
    view.requestAnimationFrame(() => log.removeAttribute('aria-live'))
  }

  /** The suggestions that fit the conversation and have not been used. */
  function offer() {
    const kind = current === 'harbor' ? 'harbor' : current === 'new' ? 'new' : ''
    for (const button of all('[data-ask]', suggestions)) button.hidden = button.dataset.for !== kind || 'used' in button.dataset
    suggestions.hidden = Boolean(run) || all('[data-ask]', suggestions).every((button) => button.hidden)
  }

  /** The first message of a new conversation names it, and puts it at the top of today's. */
  function begin(text) {
    const id = `begun-${++begun}`
    const list = turns('new')
    const next = list.cloneNode(false)
    list.dataset.turns = id
    list.after(next)
    for (const nav of all('.nav[aria-label^="Past"]')) {
      const link = part('chat')
      link.dataset.chat = id
      one('.truncate', link).textContent = text
      one('.nav-label', nav).after(link)
    }
    for (const button of all('[data-for="new"]')) delete button.dataset.used
    enter(id)
  }

  // --------------------------------------------------------------------- Answers

  const halted = Symbol('halted')
  const wait = (ms) => new Promise((resolve, reject) => {
    const mine = run
    if (mine.over) return reject(halted)
    const timer = view.setTimeout(resolve, still.matches ? Math.min(ms, 200) : ms)
    mine.end = () => { mine.over = true; view.clearTimeout(timer); reject(halted) }
  })
  const halt = () => run?.end()

  /** Send becomes Stop while an answer is written. The field stays open, so the next message can be drafted. */
  function writing(on) {
    const held = doc.activeElement === stop
    send.hidden = on
    stop.hidden = !on
    hint.textContent = on ? 'Esc to stop' : 'Enter to send'
    if (held && !on) field.focus({ preventScroll: true })
    offer()
  }

  /** Heard once and whole: what was written out of earshot is taken out and put back as one addition to the log. */
  function settle(element) {
    const mark = doc.createComment('')
    element.replaceWith(mark)
    element.inert = false
    mark.replaceWith(element)
  }

  async function write(answer, list, suggestion) {
    const turn = part('answer')
    const body = one('.message-body', turn)
    const trace = one('.trace', turn)
    const step = one('.trace-step', turn)
    const words = one('[data-doing]', turn)
    const mine = run = { over: false, end() { this.over = true } }
    words.textContent = answer.doing
    list.append(turn)
    latest.value = true
    writing(true)
    status.textContent = 'The assistant is answering.'
    /** The work is over: its line says what was done, and is heard as the first of the answer. */
    const fold = (text, time) => {
      words.classList.remove('shimmer')
      words.textContent = text
      one('.trace-meta', turn).textContent = time
      step.removeAttribute('aria-busy')
      settle(trace)
    }
    let folded = false
    try {
      await wait(1400)
      fold(answer.done, `${answer.seconds}s`)
      folded = true
      for (const text of answer.paragraphs) {
        const paragraph = part('paragraph')
        const caret = part('caret')
        const written = doc.createTextNode('')
        paragraph.inert = true
        paragraph.append(written, caret)
        body.append(paragraph)
        try {
          if (still.matches) written.data = text
          else for (const word of text.match(/\S+\s*/g)) { written.data += word; await wait(36) }
        }
        finally { caret.remove(); settle(paragraph) }
      }
      if (answer.made) {
        const { key, version: at, part: section, name, meta } = answer.made
        const option = one(`option[value="${at ?? key}"]`, at ? version : which)
        option.hidden = option.disabled = false
        if (name) {
          const card = part('made')
          card.dataset.open = key
          one('.file-name', card).textContent = name
          one('.file-meta', card).textContent = meta
          body.append(card)
        }
        // Beside the conversation the change is shown at once. A drawer over it would take the reader away.
        if (wide()) {
          present(key, at)
          if (section) paper.scrollTo({ top: one(`#${section}`).offsetTop - paper.offsetTop - 24, behavior: still.matches ? 'instant' : 'smooth' })
        }
        else read(key, at)
      }
      status.textContent = 'The answer is complete.'
    }
    catch (error) {
      if (error !== halted) throw error
      if (signal.aborted) return
      if (!folded) fold('Stopped before the answer', '')
      else {
        const note = part('paragraph')
        note.textContent = 'You stopped this answer.'
        note.classList.add('fg-text-muted')
        body.append(note)
      }
      // What it would have written is not there, so it can be asked for again.
      if (suggestion) delete suggestion.dataset.used
      status.textContent = 'The answer was stopped.'
    }
    finally {
      turn.removeAttribute('aria-busy')
      if (run === mine) run = null
      if (!signal.aborted) writing(false)
    }
  }

  function ask(text, key) {
    if (run) return
    if (current === 'new') begin(text)
    // An answer that changes the documents belongs to their conversation, and is given once.
    const fits = (each) => !answers[each].made || (current === 'harbor' && !('used' in one(`[data-ask="${each}"]`).dataset))
    const known = key ?? Object.keys(answers).find((each) => fits(each) && answers[each].prompt.toLowerCase() === text.toLowerCase())
    const suggestion = known && one(`[data-ask="${known}"]`)
    if (suggestion) suggestion.dataset.used = ''
    const item = part('asked')
    // What was written is text, and is set as text. Its lines stay lines.
    one('.message-bubble', item).append(...text.split('\n').flatMap((line, index) => index ? [doc.createElement('br'), line] : [line]))
    turns().append(item)
    write(known ? answers[known] : unsure, turns(), suggestion)
  }

  const ready = () => { send.disabled = !field.value.trim() }
  form.addEventListener('submit', (event) => {
    event.preventDefault()
    const text = field.value.trim()
    if (run || !text) return
    field.value = ''
    ready()
    ask(text)
    field.focus()
  }, { signal })
  field.addEventListener('input', ready, { signal })
  field.addEventListener('keydown', (event) => {
    // While an input method composes, Enter belongs to it. Safari ends the composition first and then says only keyCode 229.
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing && event.keyCode !== 229) {
      event.preventDefault()
      form.requestSubmit()
    }
    else if (event.key === 'Escape' && run) {
      event.preventDefault()
      halt()
    }
  }, { signal })
  stop.addEventListener('click', halt, { signal })

  root.addEventListener('click', (event) => {
    const { target } = event
    const chat = target.closest('[data-chat]')
    const suggestion = target.closest('[data-ask]')
    const card = target.closest('[data-open]')
    if (chat) {
      event.preventDefault()
      enter(chat.dataset.chat)
      if (navigation.open) { navigation.close(); title.focus() }
      else status.textContent = `Opened ${title.textContent}.`
    }
    else if (target.closest('[data-new]')) {
      enter('new')
      navigation.close()
      field.focus()
    }
    else if (suggestion) {
      // The suggestions leave while the answer is written, so the focus goes to the way to stop it.
      ask(answers[suggestion.dataset.ask].prompt, suggestion.dataset.ask)
      stop.focus({ preventScroll: true })
    }
    else if (card) present(card.dataset.open)
    else if (target.closest('[data-show]')) {
      present(which.value, version.value)
      if (wide()) which.focus()
    }
    else if (target.closest('[data-close]')) {
      if (drawer.open) return drawer.close()
      open = false
      place()
      show.focus()
      status.textContent = 'The document is closed.'
    }
  }, { signal })

  const observer = new view.ResizeObserver(place)
  observer.observe(root)
  read('plan', 2)
  ready()
  place()

  return () => {
    halt()
    controller.abort()
    observer.disconnect()
    latest()
    release()
    if (drawer.open) drawer.close()
    move(made, home)
  }
}
