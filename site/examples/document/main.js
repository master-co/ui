import { Editor, Extension } from '@tiptap/core'
import { Plugin, PluginKey } from '@tiptap/pm/state'
import { Decoration, DecorationSet } from '@tiptap/pm/view'
import StarterKit from '@tiptap/starter-kit'
import { copy } from '@master/ui/behaviors/copy.js'
import { toast } from '@master/ui/behaviors/toast.js'
import { toolbar } from '@master/ui/behaviors/toolbar.js'
import { caretAfter, guide, quotes } from './content.js'

/** A heading writes the class of its level: the engine's own Heading renders no attribute for it. */
const headingClass = Extension.create({
  name: 'headingClass',
  addGlobalAttributes: () => [{
    types: ['heading'],
    attributes: { headingClass: { default: null, parseHTML: () => null, renderHTML: ({ level }) => ({ class: level === 3 ? 'editor-subheading' : 'editor-heading' }) } },
  }],
})

/** What the toolbar's buttons do, and how each asks whether it is on. */
const commands = {
  bold: { run: (chain) => chain.toggleBold(), active: 'bold' },
  italic: { run: (chain) => chain.toggleItalic(), active: 'italic' },
  code: { run: (chain) => chain.toggleCode(), active: 'code' },
  bulletList: { run: (chain) => chain.toggleBulletList(), active: 'bulletList' },
  orderedList: { run: (chain) => chain.toggleOrderedList(), active: 'orderedList' },
  blockquote: { run: (chain) => chain.toggleBlockquote(), active: 'blockquote' },
  undo: { run: (chain) => chain.undo() },
  redo: { run: (chain) => chain.redo() },
}

const move = (node, target) => ('moveBefore' in target ? target.moveBefore(node, null) : target.append(node))

/** The range some words stand at in a document. */
function find(doc, words) {
  let range
  doc.descendants((node, pos) => {
    const at = node.isTextblock ? node.textContent.indexOf(words) : -1
    if (!range && at >= 0) range = { from: pos + 1 + at, to: pos + 1 + at + words.length }
  })
  return range
}

const anchors = new PluginKey('comments')

/**
 * A document being written: its text, its outline, the comments on it and who else is here. Tiptap owns the
 * text. A comment is tied to words by a decoration, which the engine moves with every edit and never saves into
 * the text. The comments are one set of elements, in the aside while the shell shows it and in a drawer while it
 * does not. Saving belongs to the application: here a pause in the typing counts as saved. Returns the function
 * that releases all of it.
 */
export function mount(root) {
  const controller = new AbortController()
  const { signal } = controller
  const page = root.ownerDocument
  const view = page.defaultView
  const one = (selector, from = root) => from.querySelector(selector)
  const all = (selector, from = root) => [...from.querySelectorAll(selector)]
  const part = (selector) => {
    const found = all('template').map((template) => one(selector, template.content)).find(Boolean).cloneNode(true)
    found.removeAttribute('data-part')
    return found
  }

  const bar = one('.editor-toolbar')
  const style = one('[data-command="style"]')
  /** The tools a narrow toolbar has no room for, as the checkboxes of a menu. */
  const tools = one('[data-more-tools]')
  const paper = one('[data-paper]')
  const title = one('[data-title]')
  const name = one('[data-name]')
  const saved = one('[data-saved]')
  const status = one('[data-status]')
  const home = one('[data-home]')
  const away = one('[data-away]')
  const comments = one('[data-comments]')
  const list = one('[data-list]')
  const none = one('[data-none]')
  const toggle = one('[data-comments-toggle]')
  const drawer = one('#document-comments')
  const navigation = one('#document-nav')
  const toasts = one('[data-toasts]')
  /** The reply field and the button that resolves: one of each, under the comment that is chosen. */
  const more = part('[data-part="more"]')
  const timers = new Set()
  const later = (run, wait) => { const timer = view.setTimeout(() => { timers.delete(timer); run() }, wait); timers.add(timer); return timer }

  /** The comment that is chosen, and how many were written here. */
  let chosen = 'misaki'
  let written = 0
  /** The words each comment quotes, to find them again, and the comment that was chosen before a new one was begun. */
  const quoted = new Map(Object.entries(quotes))
  let before = chosen

  // ---------------------------------------------------------------- The engine

  /** The words a comment is about: a stroke under them, and a wash when the comment is chosen. */
  const highlight = ({ from, to, id, resolved }) => Decoration.inline(from, to, resolved ? {} : { class: `mark${id === chosen ? '' : ' mark-underline'}`, 'data-anchor': id }, { id, resolved })
  const commenting = Extension.create({
    name: 'commenting',
    addProseMirrorPlugins: () => [new Plugin({
      key: anchors,
      state: {
        init(_, { doc }) {
          const caret = find(doc, caretAfter)
          return DecorationSet.create(doc, [
            ...Object.entries(quotes).map(([id, words]) => highlight({ id, ...find(doc, words) })),
            Decoration.widget(caret.to, () => part('[data-part="caret"]'), { side: 1 }),
          ])
        },
        apply(change, held) {
          const set = held.map(change.mapping, change.doc)
          const asked = change.getMeta(anchors)
          if (!asked) return set
          const inline = set.find(undefined, undefined, (spec) => spec.id)
          const ranges = inline.map(({ from, to, spec }) => ({ from, to, ...spec }))
          return set.remove(inline).add(change.doc, asked(ranges).map(highlight))
        },
      },
      props: { decorations: (state) => anchors.getState(state) },
    })],
  })
  const ranges = () => anchors.getState(editor.state).find(undefined, undefined, (spec) => spec.id).map(({ from, to, spec }) => ({ from, to, ...spec }))
  const anchor = (change = (each) => each) => editor.view.dispatch(editor.state.tr.setMeta(anchors, change))

  const editor = new Editor({
    element: one('[data-editor]'),
    content: guide,
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3] },
        paragraph: { HTMLAttributes: { class: 'editor-paragraph' } },
        bulletList: { HTMLAttributes: { class: 'editor-list' } },
        orderedList: { HTMLAttributes: { class: 'editor-list editor-list-numbered' } },
        listItem: { HTMLAttributes: { class: 'editor-item' } },
        blockquote: { HTMLAttributes: { class: 'editor-quote' } },
        code: { HTMLAttributes: { class: 'code' } },
        codeBlock: { HTMLAttributes: { class: 'code-block' } },
        horizontalRule: { HTMLAttributes: { class: 'editor-rule' } },
        link: { openOnClick: false, autolink: true, defaultProtocol: 'https', HTMLAttributes: { class: 'editor-link', rel: 'noopener noreferrer nofollow', target: null } },
      }),
      headingClass,
      commenting,
    ],
    // The paper scrolls, not the text: a name that stands on a caret at the end of a line is cut there, and moves nothing.
    editorProps: { attributes: { id: 'document-text', class: 'editor-document', style: 'overflow: clip visible', role: 'textbox', 'aria-multiline': 'true', 'aria-label': 'Text' } },
  })
  bar.setAttribute('aria-controls', 'document-text')
  const detachToolbar = toolbar(bar)
  const detachToast = toast(toasts)
  const detachCopy = copy(one('[data-copy]'))

  // ------------------------------------------------------------------- Writing

  let pause
  /** Saving is said beside the name and never announced: it happens after every sentence. */
  function touch() {
    view.clearTimeout(pause)
    timers.delete(pause)
    if (!view.navigator.onLine) { saved.textContent = 'Offline, kept here'; return }
    saved.textContent = 'Saving…'
    pause = later(() => { saved.textContent = 'Saved' }, 900)
  }
  view.addEventListener('offline', touch, { signal })
  view.addEventListener('online', touch, { signal })

  function sync() {
    for (const button of all('button[data-command]', bar)) {
      const command = commands[button.dataset.command]
      if (command?.active) button.setAttribute('aria-pressed', String(editor.isActive(command.active)))
      const can = command ? command.run(editor.can().chain()).run() : !editor.state.selection.empty
      button.setAttribute('aria-disabled', String(!can))
    }
    for (const tool of all('input', tools)) {
      const { run, active } = commands[tool.dataset.command]
      tool.checked = editor.isActive(active)
      tool.disabled = !run(editor.can().chain()).run()
    }
    style.value = editor.isActive('heading', { level: 2 }) ? 'heading' : editor.isActive('heading', { level: 3 }) ? 'subheading' : 'paragraph'
  }

  bar.addEventListener('click', ({ target }) => {
    const button = target.closest('button[data-command]')
    if (!button) return
    if (button.dataset.command === 'comment') draft()
    else commands[button.dataset.command].run(editor.chain().focus()).run()
  }, { signal })
  style.addEventListener('change', () => {
    const chain = editor.chain().focus()
    if (style.value === 'paragraph') chain.setParagraph().run()
    else chain.setHeading({ level: style.value === 'heading' ? 2 : 3 }).run()
  }, { signal })

  tools.addEventListener('change', ({ target }) => {
    tools.hidePopover()
    commands[target.dataset.command].run(editor.chain().focus()).run()
  }, { signal })

  title.addEventListener('input', () => { name.textContent = title.textContent.trim() || 'Untitled'; touch() }, { signal })
  title.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.isComposing) { event.preventDefault(); editor.commands.focus('start') }
  }, { signal })

  // ------------------------------------------------------------------- Outline

  let headings = []
  let drawn = ''
  /** The heading that was chosen in the outline, by its place, until the page is moved or written in. */
  let aimed = null
  /** Write the outline from the headings the text has now, into the sidebar and into the drawer. */
  function outline() {
    headings = []
    editor.state.doc.forEach((node, pos) => { if (node.type.name === 'heading' && node.textContent.trim()) headings.push({ pos, level: node.attrs.level, text: node.textContent }) })
    const words = headings.map(({ level, text }) => `${level}${text}`).join('\n')
    if (words !== drawn) {
      drawn = words
      for (const holder of all('[data-outline]')) {
        holder.replaceChildren(...headings.map(({ level, text }, index) => {
          const item = part('[data-part="link"]')
          const link = one('.toc-link', item)
          link.textContent = text
          link.dataset.heading = String(index)
          link.classList.toggle('pxs(28)', level === 3)
          return item
        }))
      }
    }
    locate()
  }
  /**
   * Mark the section being read: the last heading over a line that goes from the top of the page to its foot as
   * the text is scrolled, so the short sections at the end are reached as well. A heading chosen in the outline
   * stays marked until the reader moves the page.
   */
  function locate() {
    const { top, height } = paper.getBoundingClientRect()
    const line = top + 96 + (height - 96) * (paper.scrollTop / Math.max(1, paper.scrollHeight - paper.clientHeight))
    const at = aimed ?? Math.max(0, headings.findLastIndex(({ pos }) => editor.view.nodeDOM(pos)?.getBoundingClientRect().top <= line))
    for (const link of all('[data-heading]')) {
      if (link.dataset.heading === String(at)) link.setAttribute('aria-current', 'true')
      else link.removeAttribute('aria-current')
    }
  }
  paper.addEventListener('scroll', locate, { passive: true, signal })
  for (const type of ['wheel', 'touchmove', 'pointerdown', 'keydown']) paper.addEventListener(type, () => { aimed = null }, { passive: true, signal })

  const smooth = () => (view.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth')
  const bring = (element, room = 32) => paper.scrollTo({ top: paper.scrollTop + element.getBoundingClientRect().top - paper.getBoundingClientRect().top - room, behavior: smooth() })

  // ------------------------------------------------------------------ Comments

  const remark = (id) => one(`[data-remark="${id}"]`, list)
  const open = () => all('[data-remark]', list)

  function count() {
    const total = open().length
    for (const figure of all('[data-count]')) figure.textContent = String(total)
    toggle.setAttribute('aria-label', `Comments, ${total} open`)
    none.hidden = total > 0 || Boolean(one('[data-drafting]', list))
  }

  /** Choose a comment: it rises, takes the reply field, and its words are washed in the text. */
  function choose(id) {
    chosen = id
    for (const item of open()) {
      const on = item.dataset.remark === id
      for (const name of ['sheet', 'sheet-flat']) item.classList.toggle(name, on)
      one('[data-find]', item).setAttribute('aria-pressed', String(on))
      const place = one('[data-more]', item)
      place.hidden = !on
      if (on && more.parentNode !== place) { place.append(more); one('form', more).reset(); one('[data-send]', more).disabled = true }
    }
    anchor()
    remark(id)?.scrollIntoView({ block: 'nearest', behavior: smooth() })
  }

  /** A comment whose words were deleted stays and says so; when the words come back, by Undo or by hand, it finds them. */
  function mend() {
    const tied = new Set(ranges().map(({ id }) => id))
    for (const item of open()) {
      const { remark: id } = item.dataset
      const range = tied.has(id) ? undefined : find(editor.state.doc, quoted.get(id))
      if (range) anchor((held) => [...held, { ...range, id }])
      const label = one('[data-find] .truncate', item)
      const words = `“${quoted.get(id)}”${tied.has(id) || range ? '' : ', deleted'}`
      if (label.textContent !== words) label.textContent = words
    }
  }

  /** Stand the comments in the order of the words they are about. */
  function sort() {
    const order = ranges().sort((a, b) => a.from - b.from).map(({ id }) => id)
    for (const id of order.reverse()) { const item = remark(id); if (item) list.prepend(item) }
  }

  /** Begin a comment on the selected words. */
  function draft() {
    const { from, to, empty } = editor.state.selection
    if (empty) { status.textContent = 'Select the words you want to comment on first.'; return }
    drop()
    before = chosen
    anchor((held) => [...held, { from, to, id: 'draft' }])
    const item = part('[data-part="draft"]')
    item.dataset.drafting = ''
    quoted.set('draft', editor.state.doc.textBetween(from, to, ' ').trim())
    one('[data-quote]', item).textContent = `“${quoted.get('draft')}”`
    list.prepend(item)
    choose('draft')
    count()
    if (away.contains(comments) && !drawer.open) drawer.showModal()
    list.scrollTop = 0
    one('.composer-field', item).focus()
  }
  function drop() {
    one('[data-drafting]', list)?.remove()
    anchor((held) => held.filter(({ id }) => id !== 'draft'))
    if (chosen === 'draft') choose(before)
    count()
  }
  /** Give a new comment up, and go back to the text it was begun from. */
  function cancel() {
    drop()
    if (drawer.open) drawer.close()
    editor.commands.focus()
  }

  function post(words) {
    const id = `written-${++written}`
    const item = part('[data-remark="new"]')
    item.dataset.remark = id
    quoted.set(id, quoted.get('draft'))
    one('[data-find] .truncate', item).textContent = `“${quoted.get(id)}”`
    one('.thread-text', item).textContent = words
    one('[data-drafting]', list).replaceWith(item)
    anchor((held) => held.map((each) => (each.id === 'draft' ? { ...each, id } : each)))
    sort()
    count()
    choose(id)
    one('[data-find]', item).focus({ preventScroll: true })
    status.textContent = 'Comment added.'
  }

  function answer(words) {
    const top = one('.thread-item', remark(chosen))
    let replies = one('.thread-replies', top)
    if (!replies) top.append(replies = part('[data-part="replies"]'))
    const item = part('[data-part="answer"]')
    one('.thread-text', item).textContent = words
    one('.thread-replies', item)?.remove()
    replies.append(item)
    status.textContent = 'Reply added.'
  }

  /** Resolve the chosen comment. Its words stay tied to it out of sight, so Undo finds them after any edit. */
  function resolve() {
    const id = chosen
    const item = remark(id)
    const next = open()[open().indexOf(item) + 1] ?? open()[open().indexOf(item) - 1]
    item.remove()
    anchor((held) => held.map((each) => (each.id === id ? { ...each, resolved: true } : each)))
    count()
    if (next) { choose(next.dataset.remark); one('[data-find]', next).focus({ preventScroll: true }) }
    else { chosen = ''; one('#document-comments-title').focus() }
    const notice = part('[data-part="toast"]')
    one('.toast-title', notice).textContent = 'Comment resolved'
    one('.toast-description', notice).textContent = one('[data-find]', item).textContent.trim()
    one('.toast-action .btn', notice).textContent = 'Undo'
    toasts.append(notice)
    notice.addEventListener('close', () => {
      if (notice.returnValue === 'act') {
        list.prepend(item)
        anchor((held) => held.map((each) => (each.id === id ? { ...each, resolved: false } : each)))
        mend()
        sort()
        count()
        choose(id)
        one('[data-find]', item).focus({ preventScroll: true })
      }
      later(() => notice.remove(), 400)
    }, { signal })
  }

  root.addEventListener('submit', (event) => {
    const form = event.target
    if (!form.matches('[data-reply], [data-draft]')) return
    event.preventDefault()
    const words = form.elements.words.value.trim()
    if (!words) return
    if (form.matches('[data-draft]')) post(words)
    else { answer(words); form.reset(); one('[data-send]', form).disabled = true }
  }, { signal })
  root.addEventListener('input', ({ target }) => {
    if (target.name === 'words') one('[data-send]', target.form).disabled = !target.value.trim()
  }, { signal })
  root.addEventListener('keydown', (event) => {
    const { target } = event
    if (target.name === 'words') {
      if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) { event.preventDefault(); target.form.requestSubmit() }
      else if (event.key === 'Escape' && target.form.matches('[data-draft]')) { event.preventDefault(); cancel() }
    }
    else if (event.code === 'KeyM' && event.altKey && (event.metaKey || event.ctrlKey)) { event.preventDefault(); draft() }
  }, { signal })

  root.addEventListener('click', (event) => {
    const { target } = event
    const link = target.closest('[data-heading]')
    const found = target.closest('[data-find]')
    if (link) {
      event.preventDefault()
      if (navigation.open) navigation.close()
      const { pos } = headings[aimed = Number(link.dataset.heading)]
      locate()
      // The caret goes with the reader; on a touch screen that would only bring up the keyboard. It goes first,
      // since a change of the selection ends a scroll that is under way.
      if (!view.matchMedia('(pointer: coarse)').matches) editor.view.dom.focus({ preventScroll: true })
      editor.commands.setTextSelection(pos + 1)
      view.requestAnimationFrame(() => bring(editor.view.nodeDOM(pos)))
    }
    else if (found) {
      const { remark: id } = found.closest('[data-remark]').dataset
      choose(id)
      if (drawer.open) drawer.close()
      const words = one(`[data-anchor="${id}"]`, paper)
      if (words) bring(words, 120)
    }
    else if (target.closest('[data-resolve]')) resolve()
    else if (target.closest('[data-cancel]')) cancel()
  }, { signal })

  // ------------------------------------------------------------------ The room

  /** Stand the comments in the aside while the shell shows it, and in the drawer while it does not. */
  function place() {
    const beside = view.getComputedStyle(home).display !== 'none'
    const target = beside ? home : away
    toggle.hidden = beside
    if (comments.parentNode === target) return
    if (beside && drawer.open) drawer.close()
    move(comments, target)
  }
  const observer = new view.ResizeObserver(() => { place(); locate() })
  observer.observe(root)

  editor.on('transaction', sync)
  editor.on('update', () => { touch(); outline(); mend() })
  // The caret stands in words somebody commented on: that comment comes forward.
  editor.on('selectionUpdate', () => {
    const { from, empty } = editor.state.selection
    const about = empty && ranges().find((each) => !each.resolved && each.id !== 'draft' && each.from <= from && from <= each.to)
    if (about && about.id !== chosen) choose(about.id)
  })
  one('[data-more]', remark(chosen)).append(more)
  place()
  sync()
  outline()

  return () => {
    controller.abort()
    observer.disconnect()
    for (const timer of timers) view.clearTimeout(timer)
    detachToolbar()
    detachToast()
    detachCopy()
    editor.destroy()
    for (const dialog of [drawer, navigation]) if (dialog.open) dialog.close()
    move(comments, home)
  }
}
