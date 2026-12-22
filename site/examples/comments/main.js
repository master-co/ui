/**
 * Comments under a document, on what is in the markup. A comment or a reply is posted, waits and is sent, or
 * fails and is tried again; the reader's own are edited and deleted, a thread is resolved to one line and
 * reopened, reactions are given from one emoji picker, and the threads are sorted. Every field suggests the
 * people on the document after an @, from one list. A timer stands in for the server: where `send()` waits, an
 * application posts the comment. Returns the function that stops everything.
 */
import { copy } from '@master/ui/behaviors/copy.js'
import { emoji } from '@master/ui/behaviors/emoji.js'
import { menu } from '@master/ui/behaviors/menu.js'
import { suggest } from '@master/ui/behaviors/suggest.js'

/** The people on the document: a name written after an @ becomes a mention of them. */
const people = ['Po-han Chen', 'Misaki Sato', 'Kenta Nakamura', 'Seo-yeon Kim', 'Mei-ling Wang', 'Ji-hoon Park', 'Haruto Takahashi', 'Yi-ching Lin']
/** The reader. */
const me = 'Yi-ching Lin'
const named = new RegExp(`@(${people.join('|')})`, 'g')

export function mount(root) {
  const controller = new AbortController()
  const { signal } = controller
  const doc = root.ownerDocument
  const view = doc.defaultView
  const list = root.querySelector('[data-thread-list]')
  const empty = root.querySelector('[data-empty]')
  const count = root.querySelector('[data-count]')
  const order = root.querySelector('[data-sort]')
  const form = root.querySelector('[data-composer]')
  const field = form.querySelector('.composer-field')
  const status = root.querySelector('[data-status]')
  const picker = root.querySelector('.emoji')
  /** The people a field suggests after an @: one list, which every field names in `aria-controls`. */
  const mentions = root.querySelector('.listbox[data-trigger]')
  const confirm = root.querySelector('dialog')
  /** A part is written inside its component in the markup, so every class is where it is read; `pick` takes the part alone. */
  const part = (name) => root.querySelector(`template[data-part="${name}"]`).content.cloneNode(true)
  const pick = (name, selector) => part(name).querySelector(selector)
  const detach = new Set()
  const timers = new Set()
  /** What stops the suggestions of a reply's or an edit's form, which leaves with the form. */
  const suggesting = new WeakMap()

  /** What a comment of the reader's was written as, to edit it and to send it again. */
  const source = new WeakMap()
  /** The button that opened a form or the dialog: where the focus returns. */
  let invoker = null
  /** The comment the dialog asks about. */
  let doomed = null
  /** The group the emoji picker is open for. */
  let reacting = null
  /** New comments are numbered, so their ids are unique. */
  let made = 0
  /** The first comment posted is not sent, so that Try again can be tried. */
  let failedOnce = false

  const say = (words) => { status.textContent = words }
  const later = (run, ms) => {
    const timer = view.setTimeout(() => { timers.delete(timer); run() }, ms)
    timers.add(timer)
  }
  /** The comment at the head of the thread an element is in. */
  const head = (element) => {
    let item = element.closest('.thread-item')
    while (item && item.parentElement !== list) item = item.parentElement.closest('.thread-item')
    return item
  }
  /** The comments that count: sent, standing, and in a thread that is open. */
  const standing = (scope) => [...scope.querySelectorAll('.thread-item')].filter(item => !item.matches('[data-deleted], [data-form], [data-unsent]'))

  /** The heading counts the comments in open threads; with none at all, the list gives way to a word about that. */
  function tally() {
    const open = [...list.children].filter(item => item.matches('.thread-item') && !item.hidden)
    count.textContent = String(open.reduce((sum, item) => sum + standing(item).length + (item.matches('[data-deleted], [data-unsent]') ? 0 : 1), 0))
    empty.hidden = list.childElementCount > 0
    list.hidden = list.childElementCount === 0
  }

  /** The threads in the order the reader chose, by when each was started; a resolved line stays before its thread. */
  function sort() {
    const newest = order.value === 'newest'
    const threads = [...list.children].filter(item => item.matches('.thread-item'))
    threads.sort((a, b) => (a.dataset.at < b.dataset.at ? -1 : 1) * (newest ? -1 : 1))
    for (const thread of threads) {
      const line = list.querySelector(`:scope > [data-resolved][data-thread="${thread.dataset.thread}"]`)
      if (line) list.append(line)
      list.append(thread)
    }
  }

  /** Writes what was typed as paragraphs. It is text: it is set as text, never as markup, and a name after an @ is a mention. */
  function write(body, text, before) {
    for (const block of text.trim().split(/\n{2,}/)) {
      const paragraph = pick('text', '.thread-text')
      for (const [index, line] of block.split('\n').entries()) {
        if (index) paragraph.append(doc.createElement('br'))
        let from = 0
        for (const match of line.matchAll(named)) {
          const mention = part('mention').children[match[1] === me ? 1 : 0]
          mention.textContent = match[0]
          paragraph.append(line.slice(from, match.index), mention)
          from = match.index + match[0].length
        }
        paragraph.append(line.slice(from))
      }
      body.insertBefore(paragraph, before)
    }
  }

  /** The row under a sent comment of the reader's: reactions, Reply, Resolve at the head of a thread, and its menu. */
  function actions(item) {
    const row = pick('actions', '[data-actions]')
    const more = row.querySelector('.btn-square')
    const popover = row.querySelector('.menu')
    popover.id = `${item.id}-menu`
    more.setAttribute('popovertarget', popover.id)
    popover.querySelector('.copy').value = `https://atlas.dev/docs/launch-checklist#${item.id}`
    if (item.parentElement !== list) row.querySelector('[data-resolve]').remove()
    ready(row)
    return row
  }

  /** Attaches the behaviors of whatever a piece of the thread holds. */
  function ready(scope) {
    for (const button of scope.querySelectorAll('.copy')) detach.add(copy(button, { label: 'Link copied' }))
    for (const popover of scope.querySelectorAll('.menu')) detach.add(menu(popover))
  }

  /** A form made from a template suggests people as the composer at the end does, for as long as it is open. */
  function suggests(made) {
    const off = suggest(made)
    suggesting.set(made, off)
    detach.add(off)
  }

  /** Writes text into a field as typing does, so the browser can undo it and the field says `input`. */
  function type(input, text) {
    input.focus()
    if (text && doc.execCommand?.('insertText', false, text)) return
    if (text) input.setRangeText(text, input.selectionStart, input.selectionEnd, 'end')
    input.dispatchEvent(new view.Event('input', { bubbles: true }))
  }

  /** Sends a comment: it stands in the thread at once, marked as on its way, and is sent or not a moment later. */
  function send(item) {
    const state = item.querySelector('[data-state]')
    item.setAttribute('aria-busy', 'true')
    item.dataset.unsent = ''
    for (const failed of item.querySelectorAll('[data-failed]')) failed.remove()
    state.replaceChildren(pick('comment', '.spinner'), ' Sending…')
    later(() => {
      if (!item.isConnected) return
      item.removeAttribute('aria-busy')
      if (!failedOnce) {
        failedOnce = true
        state.textContent = 'Not sent'
        // The line that says why, and Try again and Discard under it. While the line stands, the thread draws the word in its ink.
        item.querySelector('.thread-body').append(...part('failed').querySelectorAll('[data-failed]'))
        say('Your comment was not sent.')
        return
      }
      delete item.dataset.unsent
      const time = pick('time', 'time')
      time.dateTime = new Date().toISOString()
      time.textContent = 'Just now'
      state.replaceWith(time)
      item.querySelector('.thread-body').append(actions(item))
      say(item.parentElement === list ? 'Your comment was posted.' : 'Your reply was posted.')
      tally()
    }, 900)
  }

  /** Adds what the reader wrote to the end of a thread's replies, or to the threads as a new one. */
  function post(text, replies) {
    const item = pick(replies ? 'reply' : 'comment', '.thread-item')
    item.id = `comments-n${++made}`
    item.dataset.at = new Date().toISOString()
    source.set(item, text)
    write(item.querySelector('.thread-body'), text, null)
    if (replies) replies.append(item)
    else {
      item.dataset.thread = `n${made}`
      list.append(item)
      sort()
    }
    tally()
    item.scrollIntoView({ block: 'nearest' })
    send(item)
  }

  /** Closes the form that is open, a reply's or an edit's, and puts back what an edit had taken out. */
  function close(focus = true) {
    const open = root.querySelector('[data-form]')
    if (!open) return
    const made = open.matches('form') ? open : open.querySelector('form')
    const off = suggesting.get(made)
    off?.()
    detach.delete(off)
    // The list of people is in the form that was written in last: it goes back to the composer, not away with this one.
    if (open.contains(mentions)) form.prepend(mentions)
    if (open.matches('form')) for (const kept of open.kept) open.before(kept)
    const replies = open.closest('.thread-replies')
    open.remove()
    if (replies && !replies.childElementCount) replies.remove()
    if (focus && invoker?.isConnected) invoker.focus()
    invoker = null
  }

  /** The reply form, at the end of the thread the button is in. A reply to a reply starts with whom it answers. */
  function reply(button) {
    close(false)
    const item = button.closest('.thread-item')
    const top = head(item)
    let replies = top.querySelector(':scope > .thread-replies')
    if (!replies) top.append(replies = pick('replies', '.thread-replies'))
    const row = pick('reply-form', '.thread-item')
    const input = row.querySelector('.composer-field')
    const author = item.querySelector('.thread-author')?.textContent
    if (item !== top && author && author !== me) input.value = `@${author} `
    replies.append(row)
    suggests(row.querySelector('form'))
    invoker = button
    input.focus()
    input.setSelectionRange(input.value.length, input.value.length)
  }

  /** The reader's own comment as a field, in its place. */
  function edit(item, button) {
    close(false)
    const body = item.querySelector('.thread-body')
    const editor = pick('edit-form', 'form')
    const input = editor.querySelector('.composer-field')
    // What the form stands in for is taken out, not hidden, and put back if the edit is given up.
    editor.kept = [...body.querySelectorAll(':scope > .thread-text, :scope > [data-actions]')]
    input.value = source.get(item) ?? editor.kept.filter(kept => kept.matches('.thread-text')).map(kept => kept.innerText).join('\n\n')
    for (const kept of editor.kept) kept.remove()
    body.append(editor)
    suggests(editor)
    invoker = button
    input.focus()
  }

  /** A resolved thread is one line that says who resolved it and how much it holds; the thread waits behind it. */
  function resolve(item) {
    close(false)
    const line = pick('resolved', '.thread-event')
    const total = standing(item).length + (item.matches('[data-deleted]') ? 0 : 1)
    const time = line.querySelector('time')
    line.dataset.thread = item.dataset.thread
    line.querySelector('[data-number]').textContent = total === 1 ? '1 comment' : `${total} comments`
    time.dateTime = new Date().toISOString()
    time.textContent = 'Just now'
    item.before(line)
    item.hidden = true
    tally()
    say('Thread resolved.')
    line.querySelector('[data-reopen]').focus()
  }

  function reopen(line) {
    const item = list.querySelector(`:scope > .thread-item[data-thread="${line.dataset.thread}"]`)
    line.remove()
    item.hidden = false
    tally()
    say('Thread reopened.')
    ;(item.querySelector(':scope > .thread-body [data-resolve]') ?? item.querySelector('button')).focus()
  }

  /** Deletes a comment. One that was answered leaves a line in its place, so its replies still answer something. */
  function remove(item) {
    close(false)
    const top = head(item)
    const replies = item.querySelector(':scope > .thread-replies')
    // The focus goes to what stands nearest to where the comment was.
    const near = item.nextElementSibling ?? item.previousElementSibling ?? top
    if (replies?.childElementCount) {
      const stub = pick('deleted', '.thread-item')
      item.querySelector('.thread-avatar').replaceWith(stub.querySelector('.thread-avatar'))
      item.querySelector('.thread-body').replaceWith(stub.querySelector('.thread-body'))
      item.dataset.deleted = ''
      delete item.dataset.own
    }
    else {
      const holder = item.parentElement
      item.remove()
      // A deleted comment whose last reply has gone holds nothing any more.
      if (holder !== list && !holder.childElementCount) {
        holder.remove()
        if (top.matches('[data-deleted]')) top.remove()
      }
    }
    tally()
    say('Comment deleted.')
    const target = [near, item, top].find(each => each?.isConnected)?.querySelector('button:not(.reaction-add)') ?? field
    target.focus()
  }

  root.addEventListener('click', (event) => {
    const target = /** @type {Element} */ (event.target)
    const item = target.closest('.thread-item')
    const add = target.closest('.reaction-add')
    if (add) reacting = add.closest('.reaction-group')
    else if (target.closest('[data-reply]')) reply(target.closest('[data-reply]'))
    else if (target.closest('[data-resolve]')) resolve(head(item))
    else if (target.closest('[data-reopen]')) reopen(target.closest('.thread-event'))
    else if (target.closest('[data-cancel]')) close()
    else if (target.closest('[data-retry]')) send(item)
    else if (target.closest('[data-discard]')) {
      const holder = item.parentElement
      item.remove()
      if (holder !== list && !holder.childElementCount) holder.remove()
      tally()
      field.focus()
    }
    else if (target.closest('[data-edit], [data-delete]')) {
      const popover = target.closest('.menu')
      const more = root.querySelector(`[popovertarget="${popover.id}"]`)
      popover.hidePopover()
      if (target.closest('[data-edit]')) edit(item, more)
      else {
        const answers = item.querySelectorAll(':scope > .thread-replies > .thread-item:not([data-form])').length
        doomed = item
        invoker = more
        confirm.querySelector('[data-consequence]').textContent = answers
          ? `Its ${answers === 1 ? 'reply stays' : `${answers} replies stay`}, under a line that says a comment was deleted. It cannot be brought back.`
          : 'It is removed for everyone, and cannot be brought back.'
        confirm.showModal()
      }
    }
    else if (target.closest('[data-confirm]')) {
      const item = doomed
      doomed = null
      invoker = null
      confirm.close()
      remove(item)
    }
    else if (target.closest('[data-sign]')) {
      // The button types the sign for a keyboard that hides it: after a space when it follows a word, and not
      // twice. The field then opens its list, as it does for a sign that was typed.
      const input = target.closest('.composer').querySelector('.composer-field')
      const before = input.value.slice(0, input.selectionStart)
      type(input, /(^|\s)@$/.test(before) ? '' : `${before && !/\s$/.test(before) ? ' ' : ''}@`)
    }
  }, { signal })
  // A press on the button leaves the caret, and a phone's keyboard, with the field.
  root.addEventListener('mousedown', (event) => {
    if (/** @type {Element} */ (event.target).closest('[data-sign]')) event.preventDefault()
  }, { signal })
  // The one list of people serves every field: it is moved into the composer that is written in, which places it.
  root.addEventListener('focusin', (event) => {
    const input = /** @type {HTMLTextAreaElement} */ (event.target)
    if (input.matches('.composer-field') && mentions.parentElement !== input.form) input.form.prepend(mentions)
  }, { signal })

  // The one picker serves every comment: it is moved to the button that opens it before it opens.
  root.addEventListener('click', (event) => {
    const add = /** @type {Element} */ (event.target).closest('.reaction-add')
    if (add && add.nextElementSibling !== picker) add.after(picker)
  }, { capture: true, signal })
  picker.addEventListener('select', (event) => {
    if (!reacting) return
    const { emoji: chosen, name } = /** @type {CustomEvent} */ (event).detail
    let input = [...reacting.querySelectorAll('.reaction-input')].find(each => each.value === chosen)
    if (!input) {
      const reaction = pick('reaction', '.reaction')
      input = reaction.querySelector('.reaction-input')
      input.name = `${reacting.closest('.thread-item').id}-reaction`
      input.value = chosen
      input.setAttribute('aria-label', `${name.charAt(0).toUpperCase()}${name.slice(1)}, no others`)
      reaction.querySelector('.reaction-emoji').textContent = chosen
      reacting.querySelector('.reaction-add').before(reaction)
    }
    if (!input.checked) input.click()
    // The picker is closed here and not by its behavior, so the focus goes to the button in every browser.
    event.preventDefault()
    picker.hidePopover()
    reacting.querySelector('.reaction-add').focus()
  }, { signal })
  // A reaction nobody else gave leaves with the reader's own.
  root.addEventListener('change', (event) => {
    const input = /** @type {HTMLInputElement} */ (event.target)
    if (input.matches('.reaction-input') && !input.checked && input.parentElement.style.getPropertyValue('--count').trim() === '0') {
      const next = input.closest('.reaction-group').querySelector('.reaction-add')
      input.parentElement.remove()
      next.focus()
    }
    else if (input === order) {
      sort()
      say(order.value === 'newest' ? 'Newest threads first.' : 'Oldest threads first.')
    }
  }, { signal })

  root.addEventListener('submit', (event) => {
    const sent = /** @type {HTMLFormElement} */ (event.target)
    const input = sent.querySelector('.composer-field')
    const text = input.value.trim()
    if (!sent.matches('.composer')) return
    event.preventDefault()
    if (!text) return
    if (sent === form) {
      field.value = ''
      form.querySelector('.btn-primary').disabled = true
      post(text)
      field.focus()
    }
    else if (sent.matches('[data-form]')) {
      // An edit: the words change in place, and the comment says that it was edited.
      const item = sent.closest('.thread-item')
      const kept = sent.kept.filter(each => !each.matches('.thread-text'))
      sent.kept = kept
      write(sent.parentElement, text, sent)
      source.set(item, text)
      if (!item.querySelector(':scope > .thread-body > .thread-header > span.thread-meta')) item.querySelector('.thread-header').append(' ', pick('time', 'span.thread-meta'))
      close()
      say('Your comment was changed.')
    }
    else {
      const back = invoker
      post(text, sent.closest('.thread-replies'))
      close(false)
      back?.focus()
    }
  }, { signal })

  root.addEventListener('input', (event) => {
    const input = /** @type {HTMLTextAreaElement} */ (event.target)
    if (input.matches('.composer-field')) input.form.querySelector('.btn-primary').disabled = !input.value.trim()
  }, { signal })
  root.addEventListener('keydown', (event) => {
    const input = /** @type {HTMLTextAreaElement} */ (event.target)
    // A key the suggestions took is theirs: Escape closed the list and not the form, Enter accepted a name.
    if (!input.matches?.('.composer-field') || event.defaultPrevented) return
    // Enter is a new line in a comment. Ctrl or ⌘ with Enter posts it, but never while an input method composes.
    if (event.key === 'Enter' && (event.metaKey || event.ctrlKey) && !event.isComposing && event.keyCode !== 229) {
      event.preventDefault()
      input.form.requestSubmit()
    }
    else if (event.key === 'Escape' && input.form.closest('[data-form]')) {
      event.preventDefault()
      close()
    }
  }, { signal })
  // The dialog was left without an answer: nothing is deleted, and the focus goes back to the comment's menu button.
  confirm.addEventListener('close', () => {
    doomed = null
    if (invoker?.isConnected) invoker.focus()
    invoker = null
  }, { signal })

  for (const item of list.querySelectorAll('.thread-item')) item.dataset.at = item.querySelector('time')?.dateTime ?? ''
  if (/Mac|iPhone|iPad/.test(view.navigator.platform)) form.querySelector('[data-hint]').textContent = '⌘+Enter to post'
  ready(root)
  detach.add(suggest(form))
  detach.add(emoji(picker))
  tally()

  return () => {
    controller.abort()
    for (const timer of timers) view.clearTimeout(timer)
    for (const off of detach) off()
  }
}
