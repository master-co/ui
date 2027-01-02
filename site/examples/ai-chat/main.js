/**
 * A conversation with an assistant, on prepared answers. A prompt is sent, the steps of the work tick by, the
 * answer is written out word by word behind a caret, then its sources and actions arrive. Stop ends an answer
 * where it stands, an answer may fail and be tried again, and any answer can be written again. A question can be
 * edited: it goes back to the composer, and sending it takes the place of it and of everything after it. Timers
 * stand in for the model's stream: where `write()` waits, an application reads the next chunk.
 *
 * What is being written is `inert`, and joins the log once it is whole: a paragraph is announced once, never
 * word by word. Returns the function that stops everything.
 */
import { copy } from '@master/ui/behaviors/copy.js'
import { answers, unknown } from './data.js'

const size = (bytes) => bytes < 1024 ? `${bytes} B` : bytes < 1048576 ? `${Math.round(bytes / 1024)} KB` : `${(bytes / 1048576).toFixed(1)} MB`

/** An answer as plain text, for the clipboard: no marks, no markup. */
const plain = (answer) => {
  const line = (runs) => runs.map(run => typeof run === 'string' ? run : run.code ?? '').join('')
  return answer.blocks.map(block => block.p ? line(block.p)
    : block.code ? block.code
      : (block.list ?? block.steps).map((item, index) => `${block.steps ? `${index + 1}.` : '-'} ${line(item)}`).join('\n')).join('\n\n')
}

export function mount(root) {
  const controller = new AbortController()
  const { signal } = controller
  const doc = root.ownerDocument
  const view = doc.defaultView
  const welcome = root.querySelector('[data-welcome]')
  const turns = root.querySelector('[data-turns]')
  const foot = root.querySelector('.sticky-foot')
  const form = root.querySelector('[data-composer]')
  const field = form.querySelector('.composer-field')
  const send = form.querySelector('[data-send]')
  const stop = form.querySelector('[data-stop]')
  const picker = form.querySelector('[data-files]')
  const hint = form.querySelector('.composer-hint')
  const notice = form.querySelector('[data-editing]')
  const status = root.querySelector('[data-status]')
  /** The parts an answer is built from are in the markup, as templates, so every class is written where it is read. */
  const part = (name) => root.querySelector(`template[data-part="${name}"]`).content.cloneNode(true)
  const one = (name) => part(name).firstElementChild

  /** @type {File[]} */
  let files = []
  /** The answer being written: its turn, whether it was asked for outside the composer, and how to end it. */
  let run = null
  /** Answers are numbered, so the ids of their sources and their code are unique. The first is in the markup. */
  let count = 1
  /** Which answer a turn holds, to write it again. */
  const told = new WeakMap()
  /** What a turn of the reader's asked, to copy it and to edit it. */
  const asked = new WeakMap()
  /** The question being edited, while it is in the composer, and what was in the composer before it. */
  let editing = null
  let draft = ''
  /** The pictures shown from the reader's own files. Each holds its file in memory until it is let go. */
  const pictures = new Map()
  const picture = (file) => pictures.get(file) ?? pictures.set(file, view.URL.createObjectURL(file)).get(file)
  /** The answers that have failed once: the second try succeeds. */
  const failed = new Set()
  const detach = new Set()

  // The conversation scrolls with whatever scrolls around it: a region of its own, or the page.
  let scroller = doc.scrollingElement
  for (let parent = root.parentElement; parent && parent !== doc.body; parent = parent.parentElement) {
    if (/auto|scroll/.test(view.getComputedStyle(parent).overflowY)) { scroller = parent; break }
  }
  /** How far the end of the conversation stands under the top of the composer. */
  const over = () => turns.getBoundingClientRect().bottom - foot.getBoundingClientRect().top
  /** Whether the reader is at the end. They stop following by scrolling away and follow again by coming back. */
  let following = true
  doc.addEventListener('scroll', () => { following = over() < 8 }, { capture: true, passive: true, signal })
  const follow = () => { if (following && over() > 0) scroller.scrollBy({ top: over(), behavior: 'instant' }) }

  const still = view.matchMedia('(prefers-reduced-motion: reduce)')
  const pace = () => form.elements.model.value === 'atlas-2-fast' ? .4 : 1
  const halted = Symbol('halted')
  /** Waits, as an application waits for the next chunk. Stop, or leaving the page, ends the wait and the answer. */
  const wait = (ms) => new Promise((resolve, reject) => {
    const current = run
    const timer = view.setTimeout(() => current.halt ? reject(halted) : resolve(), ms * pace())
    current.wake = () => { view.clearTimeout(timer); reject(halted) }
  })

  const ready = () => { send.disabled = !field.value.trim() && !files.length }

  /** Send becomes Stop while an answer is written. The field stays open, so the next prompt can be drafted. */
  function writing(on, turn) {
    const held = doc.activeElement === stop
    send.hidden = on
    stop.hidden = !on
    hint.textContent = on ? 'Esc to stop' : 'Enter to send'
    // Stop had the focus and has left: the focus goes back where the answer was asked for.
    if (!on && held) (run?.away && turn.isConnected ? turn.querySelector('[data-again]') ?? field : field).focus({ preventScroll: true })
  }

  /**
   * Makes what was written out of earshot heard, once: taken out and put back without `inert`, it is one addition
   * to the log, which a screen reader announces whole.
   */
  function settle(element) {
    const parent = element.parentNode
    const next = element.nextSibling
    element.remove()
    element.removeAttribute('inert')
    parent.insertBefore(element, next)
  }

  /** Writes runs into an element, word by word behind a caret; with reduced motion, all at once. */
  async function type(element, runs, id, sources) {
    const caret = part('caret').firstElementChild
    element.append(caret)
    for (const piece of runs) {
      if (typeof piece === 'string') {
        const text = doc.createTextNode('')
        caret.before(text)
        if (still.matches) text.data = piece
        else {
          for (const word of piece.match(/\s*\S+\s*/g) ?? []) {
            text.data += word
            follow()
            await wait(34)
          }
        }
      }
      else if (piece.code) {
        const code = one('inline-code')
        code.textContent = piece.code
        caret.before(code)
      }
      else {
        const source = sources[piece.cite - 1]
        const mark = part('citation')
        const [button, popover] = mark.children
        button.textContent = String(piece.cite)
        button.setAttribute('aria-label', `Source ${piece.cite}: ${source.title}`)
        button.setAttribute('popovertarget', popover.id = `${id}-source-${piece.cite}`)
        popover.querySelector('.link').textContent = source.title
        popover.querySelector('.link + *').textContent = source.from
        caret.before(mark)
      }
      follow()
    }
    caret.remove()
    await wait(still.matches ? 260 : 90)
  }

  /** One block of an answer: written while `inert`, then settled into the log. */
  async function block(body, content, id, sources) {
    if (content.p) {
      const paragraph = one('paragraph')
      paragraph.inert = true
      body.append(paragraph)
      try { await type(paragraph, content.p, id, sources) } finally { paragraph.querySelector('.caret')?.remove(); settle(paragraph) }
    }
    else if (content.code) {
      const panel = one('code')
      const code = panel.querySelector('code')
      const button = panel.querySelector('.copy')
      panel.inert = true
      panel.querySelector('.code-title').textContent = content.title
      button.querySelector('.sr-only').textContent = ` ${content.title}`
      button.setAttribute('commandfor', code.parentElement.id = `${id}-code-${body.querySelectorAll('.code-panel').length + 1}`)
      detach.add(copy(button))
      body.append(panel)
      try {
        for (const [index, line] of content.code.split('\n').entries()) {
          code.append(`${index ? '\n' : ''}${line}`)
          follow()
          if (!still.matches) await wait(110)
        }
        await wait(still.matches ? 260 : 90)
      }
      finally { settle(panel) }
    }
    else {
      const list = one(content.steps ? 'steps' : 'list')
      body.append(list)
      for (const runs of content.steps ?? content.list) {
        const item = one('item').firstElementChild
        item.inert = true
        list.append(item)
        try { await type(item, runs, id, sources) } finally { item.querySelector('.caret')?.remove(); settle(item) }
      }
    }
  }

  /** The row under an answer: copy it, write it again, and whether it was a good one. */
  function actions(turn, answer, complete) {
    const row = one('actions').firstElementChild
    const button = row.querySelector('.copy')
    if (complete) {
      button.value = plain(answer)
      detach.add(copy(button))
    }
    // Only a whole answer is copied and rated. Half of one can only be written again, and that is said without a pointer.
    else {
      for (const control of row.querySelectorAll('.copy, .copy-status, [data-rate]')) control.remove()
      row.classList.remove('message-actions-quiet')
    }
    turn.append(row)
  }

  /** Writes an answer: into `turn` when it is written again, or at the end of the conversation. */
  async function write(answer, turn) {
    const fresh = one('answer')
    const id = `ai-chat-${++count}`
    const trace = fresh.querySelector('.trace')
    const work = trace.querySelector('details')
    const [marker, words, meta] = work.querySelector('summary').children
    const steps = work.querySelector('.trace')
    const body = fresh.querySelector('[data-body]')
    // Asked for from the answer itself or from a suggestion, the button that was pressed is about to leave.
    const away = !form.contains(doc.activeElement)
    told.set(fresh, answer)
    if (turn) turn.replaceWith(fresh)
    else turns.append(fresh)
    run = { turn: fresh, away, halt: false, wake: () => {} }
    writing(true)
    if (away) stop.focus({ preventScroll: true })
    status.textContent = 'The assistant is answering.'
    following = true
    follow()

    /** The work is over: its steps fold into one line, which is heard as the first of the answer. */
    const fold = (text, time) => {
      words.classList.remove('shimmer')
      words.replaceChildren(part('speaker'), text)
      meta.textContent = time
      work.removeAttribute('aria-busy')
      settle(trace)
      work.open = false
    }

    let state = 'working'
    try {
      for (const [index, step] of answer.steps.entries()) {
        words.textContent = step.doing
        await wait(1200)
        // A part is written inside its component in the markup; the step alone is what joins the trace.
        const line = one('step').firstElementChild
        const [icon, text, fact] = line.firstElementChild.children
        icon.append(part(step.kind))
        if (answer.error && !failed.has(answer) && index === answer.steps.length - 1) {
          failed.add(answer)
          line.classList.add('trace-failed')
          text.textContent = answer.error.step
          fact.textContent = answer.error.meta
          steps.append(line)
          work.classList.add('trace-failed')
          fold(answer.error.step, '')
          const alert = one('failed')
          alert.querySelector('.alert-title').textContent = answer.error.title
          alert.querySelector('.alert-description').textContent = answer.error.description
          body.replaceWith(alert)
          state = 'failed'
          return
        }
        text.textContent = step.done
        fact.textContent = step.meta
        steps.append(line)
        follow()
      }
      fold(answer.summary, `${answer.seconds}s`)
      state = 'writing'
      for (const content of answer.blocks) await block(body, content, id, answer.sources)
      if (answer.sources.length) {
        const row = one('sources')
        for (const [index, source] of answer.sources.entries()) {
          const link = one('source')
          link.firstElementChild.textContent = String(index + 1)
          link.lastElementChild.textContent = source.title
          row.append(link)
        }
        fresh.querySelector('.message-body').append(row)
      }
      actions(fresh, answer, true)
      state = 'whole'
    }
    catch (error) {
      if (error !== halted) throw error
      // Left the page, or a new chat: nothing more is drawn.
      if (signal.aborted || !fresh.isConnected) return
      // Stopped: what is written stays, and says that it is not the whole answer.
      if (state === 'working') fold(`Stopped while ${words.textContent.charAt(0).toLowerCase()}${words.textContent.slice(1)}`, '')
      state = 'stopped'
      const note = one('stopped')
      if (body.textContent) body.after(note)
      else {
        note.textContent = 'You stopped this answer before it was written.'
        body.replaceWith(note)
      }
      actions(fresh, answer, false)
    }
    finally {
      if (!signal.aborted) {
        fresh.removeAttribute('aria-busy')
        // The end is said in a few words: the answer itself has been heard block by block.
        status.textContent = state === 'whole' ? 'The answer is complete.' : state === 'stopped' ? 'The answer was stopped.' : ''
        if (fresh.isConnected) follow()
        writing(false, fresh)
      }
      if (run?.turn === fresh) run = null
    }
  }

  /** Puts a question back in the composer, or leaves it as it was. Nothing in the conversation changes until it is sent. */
  function edit(turn) {
    if (!editing) draft = field.value
    editing = turn
    notice.hidden = !turn
    field.value = turn ? asked.get(turn) : draft
    status.textContent = turn ? 'The question is in the composer, to be edited.' : ''
    ready()
    field.focus()
  }

  /** The row under a question: copy it, or edit it. */
  function question(turn, text) {
    asked.set(turn, text)
    const button = turn.querySelector('.copy')
    button.value = text
    detach.add(copy(button))
  }

  /** The reader's own turn, then the answer to it. */
  function ask(text, answer) {
    if (run) return
    welcome.hidden = true
    // An edited question takes the place of the one it was, and what was answered to that one goes with it.
    if (editing) {
      while (turns.lastElementChild !== editing) turns.lastElementChild.remove()
      editing.remove()
      editing = null
      notice.hidden = true
    }
    for (const file of files) {
      if (file.type.startsWith('image/')) {
        const item = one('picture')
        item.querySelector('.file-thumb').src = picture(file)
        item.querySelector('.file-name').append(file.name)
        turns.append(item)
        continue
      }
      const item = one('file')
      item.querySelector('.file-page').textContent = (file.name.includes('.') ? file.name.split('.').pop() : 'file').slice(0, 4)
      item.querySelector('.file-name').append(file.name)
      item.querySelector('.file-meta').textContent = size(file.size)
      turns.append(item)
    }
    if (text) {
      const item = one('prompt')
      // What is written is text: it is set as text, never as markup. Lines stay lines.
      item.querySelector('.message-bubble').append(...text.split('\n').flatMap((line, index) => index ? [doc.createElement('br'), line] : [line]))
      question(item, text)
      turns.append(item)
    }
    files = []
    chips()
    write(answer ?? Object.values(answers).find(known => known.prompt.toLowerCase() === text.toLowerCase()) ?? unknown(text || 'the files you attached'))
  }

  /** The files waiting to go with the prompt, a picture as itself and any other as a chip, each with a button that takes it back. */
  function chips() {
    form.querySelector('.composer-attachments')?.remove()
    if (files.length) {
      const row = doc.createElement('div')
      row.className = 'composer-attachments'
      for (const [index, file] of files.entries()) {
        const shown = file.type.startsWith('image/')
        const item = one(shown ? 'tile' : 'chip')
        if (shown) item.querySelector('.file-thumb').src = picture(file)
        item.querySelector('.file-name, .chip-label').textContent = file.name
        const remove = item.querySelector('[data-remove]')
        remove.setAttribute('aria-label', `Remove ${file.name}`)
        remove.dataset.index = String(index)
        row.append(item)
      }
      field.before(row)
    }
    ready()
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault()
    const text = field.value.trim()
    if (run || (!text && !files.length)) return
    field.value = editing ? draft : ''
    ask(text)
    field.focus()
  }, { signal })
  field.addEventListener('keydown', (event) => {
    // While an input method composes, Enter belongs to it. Safari ends the composition first and then says only keyCode 229.
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing && event.keyCode !== 229) {
      event.preventDefault()
      form.requestSubmit()
    }
    else if (event.key === 'Escape' && run) {
      event.preventDefault()
      run.halt = true
      run.wake()
    }
    else if (event.key === 'Escape' && editing) {
      event.preventDefault()
      edit(null)
    }
  }, { signal })
  field.addEventListener('input', ready, { signal })
  stop.addEventListener('click', () => { if (run) { run.halt = true; run.wake() } }, { signal })
  form.querySelector('[data-attach]').addEventListener('click', () => picker.click(), { signal })
  picker.addEventListener('change', () => {
    files = [...files, ...picker.files]
    // The field is emptied, so a file that was removed can be chosen again: the same choice sends no `change`.
    picker.value = ''
    chips()
    field.focus()
  }, { signal })

  root.addEventListener('click', (event) => {
    const target = /** @type {Element} */ (event.target)
    const remove = target.closest('[data-remove]')
    const suggestion = target.closest('[data-ask]')
    const again = target.closest('[data-again]')
    const rate = target.closest('[data-rate]')
    if (remove) {
      files.splice(Number(remove.dataset.index), 1)
      chips()
      field.focus()
    }
    else if (suggestion) ask(answers[suggestion.dataset.ask].prompt, answers[suggestion.dataset.ask])
    else if (again && !run) write(told.get(again.closest('li')), again.closest('li'))
    else if (target.closest('[data-edit]')) {
      // An answer that is still being written would be taken out with the question it answers.
      if (run) { run.halt = true; run.wake() }
      edit(target.closest('li'))
    }
    else if (target.closest('[data-keep]')) edit(null)
    else if (rate) {
      // Good and bad are one choice: pressing one lets go of the other, and pressing it again takes it back.
      const on = rate.getAttribute('aria-pressed') !== 'true'
      for (const other of rate.parentElement.querySelectorAll('[data-rate]')) other.setAttribute('aria-pressed', String(other === rate && on))
    }
    else if (target.closest('[data-new]')) {
      if (run) { run.halt = true; run.wake() }
      turns.replaceChildren()
      welcome.hidden = false
      edit(null)
    }
  }, { signal })

  // The answer in the markup is the first of the prepared ones: it can be copied and written again like the others.
  for (const turn of turns.querySelectorAll('[data-answer]')) {
    told.set(turn, answers[turn.dataset.answer])
    question(turn.previousElementSibling, answers[turn.dataset.answer].prompt)
    for (const button of turn.querySelectorAll('.copy')) {
      if (!button.hasAttribute('commandfor')) button.value = plain(answers[turn.dataset.answer])
      detach.add(copy(button))
    }
  }
  ready()

  return () => {
    controller.abort()
    run?.wake()
    for (const off of detach) off()
    for (const url of pictures.values()) view.URL.revokeObjectURL(url)
  }
}
