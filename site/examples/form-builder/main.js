import { menu } from '@master/ui/behaviors/menu.js'
import { sortable } from '@master/ui/behaviors/sortable.js'
import { KINDS, asked, carries, changes, earlier, isChoice, lacks, shown, unseen } from './form.js'
import { workshop } from './workshop.js'

/**
 * A form that is edited where it stands. The form is data, `form.js` knows its rules, and `render` writes it into the
 * page after every change: the question that is open as fields, the others as they will be read, and the preview as a
 * phone shows it. What already stands right is left alone, so the focus and the caret stay where they are.
 *
 * Every change goes through `commit`, which keeps the form as it was, so each one can be undone by `step`. Nothing is
 * sent: an application saves the draft at the end of both, and publishes it in `publish`.
 *
 * Returns the function that stops it and puts the form back.
 */
export function mount(root, given = workshop) {
  const controller = new AbortController()
  const { signal } = controller
  const document = root.ownerDocument
  const arrived = root.innerHTML
  const prefix = root.id
  const $ = (selector, from = root) => from.querySelector(selector)
  const list = $('[data-list]')
  const phone = $('[data-phone]')
  const say = (message) => { $('[data-status]').textContent = message }

  const models = [...root.querySelectorAll('template')].flatMap((template) => [...template.content.querySelectorAll('[data-new]')])
  /** A copy that belongs to the page. What a template holds belongs to a document of its own, where nothing is heard. */
  const copy = (name) => {
    const node = document.importNode(models.find((model) => model.dataset.new === name), true)
    node.removeAttribute('data-new')
    return node
  }

  let draft = structuredClone(given.draft)
  let published = structuredClone(given.published)
  /** Since when people see what is published. Once it is published from here, that is now. */
  let { on } = given
  const people = given.people ?? 0
  const answers = { ...given.answers }
  /** The question that is open, by its id, or `head` for the title. */
  let chosen = given.chosen
  /** What was taken out last, while its place still says so. */
  let gone
  /** Whether somebody has tried to publish: from then on what is missing is said at the question. */
  let strict = false
  const past = []
  const future = []
  let typing
  let ids = 0
  let unsortAnswers
  /** What has been answered in the preview: the id of a question, and a list. */
  let tried = new Map(Object.entries(given.tried ?? {}))

  const find = (id) => draft.questions.find((question) => question.id === id)
  const before = (question) => published?.questions.find(({ id }) => id === question.id)
  const called = ({ label }) => (label ? `“${label}”` : 'The question without words')
  /** A count and its word, on one line. */
  const many = (count, one) => `${count}\u00a0${one}${count === 1 ? '' : 's'}`

  /* Changing. */

  /** Change the form and keep it as it was. Typing in one field is one change: `field` names it. */
  function commit(words, change, field) {
    if (!field || field !== typing) past.push({ draft: structuredClone(draft), chosen, words })
    typing = field
    future.length = 0
    gone = undefined
    change()
    render()
  }

  /** Go one step back, or forth. */
  function step(from, to, done) {
    const { draft: other, chosen: at, words } = from.pop()
    to.push({ draft: structuredClone(draft), chosen, words })
    draft = other
    chosen = at
    gone = typing = undefined
    render()
    if (!root.contains(document.activeElement)) (openNode() ? focus('[data-label], [data-title]') : $('[data-state]').focus())
    say(`${done}: ${words}.`)
  }
  const undo = () => past.length && step(past, future, 'Undone')
  const redo = () => future.length && step(future, past, 'Done again')

  /* Writing the form into the page. */

  /** Put nodes in their order and leave alone what already stands right. */
  function place(parent, nodes) {
    for (const child of [...parent.children]) if (!nodes.includes(child)) child.remove()
    nodes.forEach((node, i) => { if (parent.children[i] !== node) parent.insertBefore(node, parent.children[i] ?? null) })
  }
  const write = (field, value) => { if (field.value !== value) field.value = value }
  const text = (node, words) => {
    node.textContent = words
    node.hidden = !words
  }
  /** Write a part anew only when what it is made of has changed. */
  const made = new WeakMap()
  const once = (node, key, make) => {
    if (made.get(node) === key) return
    made.set(node, key)
    make()
  }

  /** The control of a question. In the form it is a picture of itself; in the preview it can be answered. */
  function control(question, id) {
    const { kind } = question
    if (isChoice(question)) {
      const box = copy('choices')
      box.replaceChildren(...question.options.filter(({ label }) => label).map((option) => {
        const row = copy(kind)
        const input = $('input', row)
        input.name = id
        input.value = option.id
        input.required = kind === 'one' && question.required && id.startsWith(prefix)
        $('[data-words]', row).textContent = option.label
        return row
      }))
      return box
    }
    const node = copy(kind)
    if (kind === 'scale') {
      for (const input of node.querySelectorAll('input')) {
        input.name = id
        input.required = question.required && id.startsWith(prefix)
      }
      const ends = $('.scale-ends', node)
      ends.hidden = !question.low && !question.high
      $('[data-low]', ends).textContent = question.low
      $('[data-high]', ends).textContent = question.high
    }
    return node
  }

  /** The rule of a question as it is read: only if “…” is “…”. */
  function rule(question) {
    const { question: other, option } = asked(draft, question)
    return option ? `Only if “${other.label}” ${other.kind === 'one' ? 'is' : 'includes'} “${option.label}”` : ''
  }

  /** What is the matter with a question, and the way out of it. */
  function fault(node, question) {
    const hidden = unseen(draft, question)
    const words = hidden || (strict && lacks(question)) || ''
    $('[data-fault]', node).hidden = !words
    $('[data-fault-words]', node).textContent = words
    $('[data-always]', node).hidden = !hidden
  }

  function name(node, question) {
    const words = question.label || KINDS[question.kind].label
    node.setAttribute('aria-label', words)
    $('.sortable-handle', node).setAttribute('aria-label', `Move “${words}”`)
  }

  /** A question as it is read. */
  function read(node, question) {
    const { label, help, required, options, kind, low, high } = question
    name(node, question)
    $('[data-choose]', node).textContent = label || 'No words yet'
    $('[data-optional]', node).hidden = required
    text($('[data-help]', node), help)
    text($('[data-rule]', node), !unseen(draft, question) && rule(question))
    once($('[data-control]', node), JSON.stringify([kind, options, low, high]), () => $('[data-control]', node).replaceChildren(control(question, `rest-${question.id}`)))
    fault(node, question)
  }

  /** What becomes of the answers that are in, when the kind of a question is no longer the published one. */
  function note(node, question) {
    const was = before(question)
    const count = answers[question.id]
    const differs = was && count && was.kind !== question.kind
    $('[data-note]', node).hidden = !differs
    if (!differs) return
    $('[data-note-words]', node).textContent = carries(was.kind, question.kind)
      ? `The ${many(count, 'answer')} so far stay, ${question.kind === 'several' ? 'each as one choice' : 'as text'}.`
      : `The ${many(count, 'answer')} so far are ${KINDS[was.kind].answers} and do not fit. They stay in the results under the question as it was, and this one starts without answers.`
    $('[data-back]', node).textContent = `Back to ${KINDS[was.kind].label.toLowerCase()}`
  }

  /** What a question of its kind asks to be written: its answers, or the names of the two ends of a scale. */
  function body(node, question) {
    const box = $('[data-body]', node)
    const { id, kind, options } = question
    const away = gone?.option && gone.question === id ? gone : undefined
    once(box, JSON.stringify([kind, options.map((option) => option.id), away?.at]), () => {
      unsortAnswers?.()
      unsortAnswers = undefined
      if (kind === 'scale') return box.replaceChildren(copy('ends'))
      if (!isChoice(question)) {
        const plain = copy('plain')
        plain.replaceChildren(control(question, `open-${id}`))
        return box.replaceChildren(plain)
      }
      const editor = copy('options')
      const rows = $('.sortable', editor)
      rows.replaceChildren(...options.map((option) => {
        const row = copy('option')
        row.dataset.option = option.id
        $('input', row).type = kind === 'one' ? 'radio' : 'checkbox'
        $('input', row).className = kind === 'one' ? 'radio' : 'checkbox'
        return row
      }))
      if (away) rows.insertBefore(farewell('option-gone'), rows.children[away.at] ?? null)
      box.replaceChildren(editor)
      unsortAnswers = sortable(rows)
    })
    if (kind === 'scale') for (const end of ['low', 'high']) write($(`[data-end=${end}]`, box), question[end])
    if (!isChoice(question)) return
    options.forEach((option, i) => {
      const row = $(`[data-option="${option.id}"]`, box)
      const words = option.label || `answer ${i + 1}`
      write($('[data-option-label]', row), option.label)
      $('[data-option-label]', row).setAttribute('aria-label', `Answer ${i + 1}`)
      row.setAttribute('aria-label', words)
      $('.sortable-handle', row).setAttribute('aria-label', `Move “${words}”`)
      $('[data-option-remove]', row).setAttribute('aria-label', `Take out “${words}”`)
    })
  }

  /** The line that stands where something was taken out, with the way back. */
  function farewell(model) {
    const row = copy(model)
    $('[data-gone-words]', row).textContent = gone.words
    return row
  }

  /** The open question: its words are fields that stand where the words stood. */
  function edit(node, question) {
    name(node, question)
    write($('[data-label]', node), question.label)
    write($('[data-help]', node), question.help)
    $('[data-kind]', node).value = question.kind
    $('[data-required]', node).checked = question.required
    body(node, question)
    note(node, question)
    fault(node, question)
    // The rule is one choice: always, or one answer to an earlier question.
    const select = $('[data-when]', node)
    const choices = earlier(draft, question)
    const { question: other } = asked(draft, question)
    const valid = question.when && !unseen(draft, question)
    once(select, JSON.stringify(choices.map(({ id, label, options }) => [id, label, options])), () => {
      const groups = choices.map((each) => {
        const group = copy('when-group')
        const words = `Only if “${each.label || 'No words yet'}” ${each.kind === 'one' ? 'is' : 'includes'}`
        group.label = words
        $('legend', group).textContent = words
        group.append(...each.options.filter(({ label }) => label).map((option) => Object.assign(new Option(option.label, `${each.id}/${option.id}`), { className: 'select-option' })))
        return group
      })
      for (const group of select.querySelectorAll('optgroup')) group.remove()
      select.append(...groups)
    })
    select.value = valid ? `${question.when.question}/${question.when.option}` : question.when ? '?' : ''
    $('[data-when-words]', node).textContent = valid ? `Only if “${other.label}” ${other.kind === 'one' ? 'is' : 'includes'}` : 'Shown'
    // Before the first question with choices there is nothing a rule could ask about.
    $('[data-when-row]', node).hidden = !choices.length
  }

  function render() {
    const nodes = draft.questions.map((question) => {
      const mode = question.id === chosen ? 'open' : 'rest'
      const node = list.querySelector(`[data-question="${question.id}"][data-mode="${mode}"]`) ?? copy(mode)
      node.dataset.question = question.id
      ;(mode === 'open' ? edit : read)(node, question)
      return node
    })
    if (gone && !gone.option) nodes.splice(gone.at, 0, farewell('question-gone'))
    place(list, nodes)
    // Without a question the kinds stand open, so the first one is one press away.
    $('[data-none]').hidden = nodes.length > 0
    $('[data-more]').hidden = !nodes.length

    const box = $('[data-head]')
    const mode = chosen === 'head' ? 'head-open' : 'head-rest'
    if (box.firstElementChild?.dataset.mode !== mode) box.replaceChildren(copy(mode))
    if (chosen === 'head') {
      write($('[data-title]', box), draft.title)
      write($('[data-text]', box), draft.text)
    } else {
      $('[data-choose]', box).textContent = draft.title || 'A form without a title'
      text($('[data-text]', box), draft.text)
    }

    preview()
    state()
  }

  /** Whether people see this form, said in words beside the button that changes it. */
  function state() {
    const count = published ? changes(published, draft) : 0
    const badge = $('[data-badge]')
    badge.textContent = published ? 'Published' : 'Draft'
    badge.classList.toggle('badge-success', Boolean(published))
    const since = on ? `${many(people, 'answer')} since ${on}.` : count ? 'People see the form you published today.' : 'This is the form people see now.'
    $('[data-state]').textContent = !published ? 'Nobody can see this form yet.'
      : [since, count && `${many(count, 'change')} ${count === 1 ? 'is' : 'are'} not published yet.`].filter(Boolean).join(' ')
    $('[data-publish]').disabled = Boolean(published) && !count
    $('[data-undo]').disabled = !past.length
    $('[data-redo]').disabled = !future.length
  }

  /* The preview: the draft as somebody would fill it in. */

  function preview() {
    once(phone, JSON.stringify([draft.title, draft.text, draft.questions]), () => {
      $('[data-phone-title]').textContent = draft.title || 'A form without a title'
      text($('[data-phone-text]'), draft.text)
      const box = $('[data-phone-questions]')
      box.replaceChildren(...draft.questions.map((question) => {
        const id = `${prefix}-phone-${question.id}`
        const { kind, label, help, required } = question
        const group = isChoice(question) || kind === 'scale'
        const field = copy(group ? 'phone-group' : 'phone-field')
        field.dataset.asks = question.id
        $('[data-words]', field).textContent = label || 'No words yet'
        $('[data-optional]', field).hidden = required
        const hint = $('[data-hint]', field)
        text(hint, help)
        hint.id = `${id}-hint`
        const node = control(question, id)
        $('[data-control]', field).replaceWith(node)
        if (group) {
          if (help) field.setAttribute('aria-describedby', hint.id)
        } else {
          $('label', field).htmlFor = id
          node.id = id
          node.name = id
          node.required = required
          if (help) node.setAttribute('aria-describedby', hint.id)
        }
        for (const input of field.querySelectorAll('input, textarea')) {
          const kept = tried.get(question.id) ?? []
          if (input.matches('[type=radio], [type=checkbox]')) input.checked = kept.includes(input.value)
          else if (input.type !== 'file') input.value = kept[0] ?? ''
        }
        return field
      }))
      $('[data-phone-none]').hidden = draft.questions.length > 0
    })
    follow()
  }

  /** Show the questions whose rule the answers in the preview meet. */
  function follow() {
    for (const field of phone.querySelectorAll('[data-asks]')) field.hidden = !shown(draft, find(field.dataset.asks), tried)
  }

  /** Bring the question that is open into the phone's screen, and leave the page where it is. */
  function reveal() {
    const field = phone.querySelector(`[data-asks="${chosen}"]`)
    if (!field) return phone.scrollTo({ top: 0 })
    const screen = phone.getBoundingClientRect()
    const box = field.getBoundingClientRect()
    if (box.top < screen.top || box.bottom > screen.bottom) phone.scrollTo({ top: phone.scrollTop + box.top - screen.top - 24 })
  }

  phone.addEventListener('input', ({ target }) => {
    const { asks } = target.closest('[data-asks]').dataset
    const inputs = [...phone.querySelectorAll(`[data-asks="${asks}"] :is(input, textarea)`)]
    tried.set(asks, target.matches('[type=radio], [type=checkbox]') ? inputs.filter((input) => input.checked).map((input) => input.value) : [target.value])
    $('[data-sent]').hidden = true
    follow()
  }, { signal })
  phone.addEventListener('submit', (event) => {
    event.preventDefault()
    $('[data-sent]').hidden = false
  }, { signal })

  /* What the reader does. */

  const openNode = () => (chosen === 'head' ? $('[data-head]') : list.querySelector(`[data-question="${chosen}"]`))
  function focus(selector, from = openNode()) {
    const node = $(selector, from)
    node?.focus()
    if (node?.matches('input:not([type=radio], [type=checkbox]), textarea')) node.setSelectionRange(node.value.length, node.value.length)
  }

  /** Open a question. The one that was open closes above it, so the page moves with the place that was pressed. */
  function choose(id) {
    const place = () => (id === 'head' ? $('[data-head]') : list.querySelector(`[data-question="${id}"]`))?.getBoundingClientRect().top
    const top = place()
    chosen = id
    gone = typing = undefined
    render()
    if (top !== undefined) document.defaultView.scrollBy(0, place() - top)
    focus('[data-label], [data-title]')
    reveal()
  }

  /** Close it and give the focus to the words that open it again. */
  function close() {
    const node = openNode()
    const { question } = node.dataset
    chosen = undefined
    render()
    ;(question ? list.querySelector(`[data-question="${question}"] [data-choose]`) : $('[data-head] [data-choose]')).focus()
  }

  const fresh = (prefixed) => {
    let id
    do id = `${prefixed}${++ids}`
    while (find(id))
    return id
  }

  function add(kind) {
    const question = { id: fresh('new'), kind, label: '', help: '', required: false, options: isChoice({ kind }) ? [{ id: 'a1', label: '' }] : [], low: '', high: '', when: null }
    commit(`${KINDS[kind].label} added`, () => {
      draft.questions.push(question)
      chosen = question.id
    })
    focus('[data-label]')
    reveal()
  }

  function addOption(question, at) {
    const option = { id: `a${Math.max(0, ...question.options.map(({ id }) => Number(id.slice(1)) || 0)) + 1}`, label: '' }
    commit('an answer added', () => question.options.splice(at, 0, option))
    focus(`[data-option="${option.id}"] [data-option-label]`)
  }

  function removeOption(question, id) {
    const at = question.options.findIndex((option) => option.id === id)
    const { label } = question.options[at]
    const was = before(question)
    const chosenBefore = was && isChoice(was) && was.options.some((option) => option.id === id)
    commit(label ? `the answer “${label}” taken out` : 'an empty answer taken out', () => question.options.splice(at, 1))
    if (!label) return focus(`[data-option="${(question.options[at - 1] ?? question.options[at])?.id}"] [data-option-label], [data-option-add]`)
    gone = { option: id, question: question.id, at, words: `“${label}” is out.${chosenBefore ? ' Whoever chose it keeps that answer.' : ''}` }
    render()
    focus('[data-gone-undo]')
    say(gone.words)
  }

  function remove(question) {
    const at = draft.questions.indexOf(question)
    const count = answers[question.id]
    const words = `${called(question)} is out.${count && before(question) ? ` Its ${many(count, 'answer')} stay in the results.` : ''}`
    commit(`${called(question)} taken out`, () => {
      draft.questions.splice(at, 1)
      chosen = undefined
    })
    gone = { at, words }
    render()
    $('[data-gone-undo]', list).focus()
    say(words)
  }

  function duplicate(question) {
    const twin = { ...structuredClone(question), id: fresh('new') }
    commit(`${called(question)} copied`, () => {
      draft.questions.splice(draft.questions.indexOf(question) + 1, 0, twin)
      chosen = twin.id
    })
    focus('[data-label]')
    say(`A copy of ${called(question)} stands under it.`)
  }

  /** Publish the draft, or lead to the first question that is not ready for it. */
  function publish() {
    if (!draft.questions.length) {
      say('A form needs a question before it can be published.')
      return ($('[data-none] button') ?? $('[data-add]')).focus()
    }
    strict = true
    const wrong = draft.questions.find((question) => unseen(draft, question) || lacks(question))
    if (wrong) {
      choose(wrong.id)
      if (wrong.label && isChoice(wrong) && !unseen(draft, wrong)) focus('[data-option-label]:placeholder-shown, [data-option-add]')
      return say(`Not published. ${unseen(draft, wrong) || lacks(wrong)}`)
    }
    strict = false
    // Answers that do not fit the new kind belong to the question as it was.
    for (const question of draft.questions) if (before(question) && !carries(before(question).kind, question.kind)) delete answers[question.id]
    published = structuredClone(draft)
    on = undefined
    gone = undefined
    render()
    say('')
    $('[data-state]').focus()
  }

  const questionOf = (target) => find(target.closest('[data-question]')?.dataset.question)

  root.addEventListener('input', ({ target }) => {
    if (phone.contains(target)) return
    const question = questionOf(target)
    const typed = (key, words, change) => commit(words, change, `${chosen} ${key}`)
    if (target.matches('[data-title]')) return typed('title', 'the title changed', () => { draft.title = target.value })
    if (target.matches('[data-text]')) return typed('text', 'the words under the title changed', () => { draft.text = target.value })
    if (target.matches('[data-label]')) return typed('label', 'the words of a question changed', () => { question.label = target.value })
    if (target.matches('[data-help]')) return typed('help', 'a line of help changed', () => { question.help = target.value })
    if (target.matches('[data-end]')) return typed(target.dataset.end, 'the end of a scale changed', () => { question[target.dataset.end] = target.value })
    if (target.matches('[data-option-label]')) {
      const { option } = target.closest('[data-option]').dataset
      typed(option, 'an answer changed', () => { question.options.find(({ id }) => id === option).label = target.value })
    }
  }, { signal })
  root.addEventListener('focusout', () => { typing = undefined }, { signal })

  root.addEventListener('change', ({ target }) => {
    if (phone.contains(target)) return
    if (target.matches('[data-questions]')) {
      const order = [...list.querySelectorAll('[data-question]')].map((node) => node.dataset.question)
      if (order.join() === draft.questions.map(({ id }) => id).join()) return
      return commit('a question moved', () => draft.questions.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id)))
    }
    const question = questionOf(target)
    if (target.matches('.sortable')) {
      const order = [...target.querySelectorAll('[data-option]')].map((node) => node.dataset.option)
      return commit('an answer moved', () => question.options.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id)))
    }
    if (target.matches('[data-kind]')) {
      commit(`${called(question)} changed to ${KINDS[target.value].label.toLowerCase()}`, () => {
        question.kind = target.value
        if (isChoice(question) && !question.options.length) question.options.push({ id: 'a1', label: '' })
        tried.delete(question.id)
      })
      const told = $('[data-note]', openNode())
      say(told.hidden ? '' : $('[data-note-words]', told).textContent)
    }
    if (target.matches('[data-required]')) commit(`${called(question)} made ${target.checked ? 'required' : 'optional'}`, () => { question.required = target.checked })
    if (target.matches('[data-when]')) {
      const [other, option] = target.value.split('/')
      commit(`the rule of ${called(question)} changed`, () => { question.when = option ? { question: other, option } : null })
    }
  }, { signal })

  root.addEventListener('click', ({ target }) => {
    const button = target.closest('button')
    if (!button || phone.contains(button)) return
    const question = questionOf(button)
    if (button.matches('[data-choose]')) return choose(question?.id ?? 'head')
    if (button.matches('[data-always]')) {
      commit(`${called(question)} shown always`, () => { question.when = null })
      return chosen === question.id ? focus('[data-label]') : list.querySelector(`[data-question="${question.id}"] [data-choose]`).focus()
    }
    if (button.matches('[data-back]')) {
      commit(`${called(question)} changed back`, () => { question.kind = before(question).kind })
      return focus('[data-kind]')
    }
    if (button.matches('[data-remove]')) return remove(question)
    if (button.matches('[data-copy]')) return duplicate(question)
    if (button.matches('[data-option-add]')) return addOption(question, question.options.length)
    if (button.matches('[data-option-remove]')) return removeOption(question, button.closest('[data-option]').dataset.option)
    if (button.matches('[data-gone-undo]')) {
      const { option, at } = gone
      undo()
      return option ? focus(`[data-option="${option}"] [data-option-label]`) : $('[data-label], [data-choose]', list.querySelector(`[data-question="${draft.questions[at].id}"]`)).focus()
    }
    if (button.matches('[data-kind-add]')) return add(button.dataset.kindAdd)
    if (button.matches('[data-publish]')) return publish()
    if (button.matches('[data-undo], [data-redo]')) {
      button.matches('[data-undo]') ? undo() : redo()
      // At the end of the way the button rests, and the other one takes the focus.
      if (button.disabled) $(button.matches('[data-undo]') ? '[data-redo]' : '[data-undo]').focus()
    }
    if (button.matches('[data-show]')) {
      for (const each of root.querySelectorAll('[data-show]')) each.setAttribute('aria-pressed', String(each === button))
      for (const panel of root.querySelectorAll('[data-panel]')) panel.classList.toggle('hidden@container(--max-4xl)', panel.dataset.panel !== button.dataset.show)
      reveal()
    }
  }, { signal })

  root.addEventListener('keydown', (event) => {
    const { key, target } = event
    const carried = root.querySelector('.sortable-handle[aria-pressed="true"]')
    if (phone.contains(target) || carried || event.isComposing) return
    const field = target.matches('input:not([type=radio], [type=checkbox]), textarea')
    if (key.toLowerCase() === 'z' && (event.metaKey || event.ctrlKey) && !field) {
      event.preventDefault()
      return event.shiftKey ? redo() : undo()
    }
    if (key === 'Escape' && chosen && openNode().contains(target) && !target.matches('select')) return close()
    // The words of a question are one line, however they wrap.
    if (key === 'Enter' && target.matches('[data-label], [data-help], [data-title]')) return event.preventDefault()
    if (!target.matches('[data-option-label]')) return
    const question = questionOf(target)
    const { option } = target.closest('[data-option]').dataset
    if (key === 'Enter') {
      event.preventDefault()
      addOption(question, question.options.findIndex(({ id }) => id === option) + 1)
    } else if (key === 'Backspace' && !target.value && question.options.length > 1) {
      event.preventDefault()
      removeOption(question, option)
    }
  }, { signal, capture: true })

  // A handle carries the node, and the form follows once it is set down: see `change`.
  const unsort = sortable($('[data-questions]'))
  const unmenu = menu($('[data-menu]'))

  render()

  return () => {
    controller.abort()
    unsort()
    unsortAnswers?.()
    unmenu()
    root.innerHTML = arrived
  }
}
