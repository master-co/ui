import { sortable } from '@master/ui/behaviors/sortable.js'
import { CUSTOMERS } from './customers.js'
import { FIELDS, meets, named, said, sentence, testOf, trim, whole } from './rule.js'

/**
 * A rule with groups. The controls hold it: `read` takes the rule from them, and everything that is said about it, the
 * sentence, the count and what each condition finds on its own, is written anew from that after every change.
 *
 * The conditions of the rule and of its groups are one sortable list. A group's first and last row are items of it as
 * well, without a grip, so a condition that is carried past one of them goes into the group or out of it, by the pointer
 * and by the arrow keys alike.
 *
 * Nothing is sent. An application saves the rule on submit and asks its server for the counts. Returns the function that
 * stops it and puts the rule back.
 */
export function mount(root) {
  const controller = new AbortController()
  const { signal } = controller
  const arrived = root.innerHTML
  const $ = (selector) => root.querySelector(selector)
  const list = $('[data-rule]')
  const number = new Intl.NumberFormat('en-US')
  const customers = (count) => `${number.format(count)} ${count === 1 ? 'customer' : 'customers'}`

  /** What the page wrote once, to be written again: a row of each kind, and the controls a value can have. */
  const models = [...root.querySelectorAll('template')].flatMap((template) => [...template.content.querySelectorAll('[data-new]')])
  const copy = (name) => {
    const node = models.find((model) => model.dataset.new === name).cloneNode(true)
    node.removeAttribute('data-new')
    return node
  }
  const conditionsIn = (parent) => [...parent.children].filter((node) => node.matches('[data-condition]'))
  const itemsOf = () => [...list.children].filter((node) => node.matches('[data-condition], [data-group]'))
  const heldBy = (group) => group.querySelector('[data-list]')
  const control = (node, name) => node.querySelector(`[name="${name}"]`)
  const say = (message) => { $('[data-status]').textContent = message }
  /** What a list asks of a customer. A group always asks the other way round than the rule it is in. */
  const asks = (all) => (all ? 'all of these' : 'any of these')
  /** A row of a group is a stretch of its band, so the band opens where a carried row would land. */
  const band = 'bg-surface-tray:not(:has([aria-pressed=true]))'

  /** What was taken out last, and the row that offers it back. */
  let removed
  /** The draft that was discarded last. */
  let dropped
  /** What a rule that finds nobody would be better off without. */
  let culprit
  /** The condition that holds the focus: its words are marked in the sentence. */
  let current
  let ids = 0

  /* The rule in the controls. */

  const readOne = (node) => ({ field: control(node, 'field').value, test: control(node, 'test').value, value: control(node, 'value')?.value ?? '', node })
  const read = () => ({
    all: root.elements.all.value === 'all',
    items: itemsOf().map((node) => (node.matches('[data-group]') ? { items: conditionsIn(heldBy(node)).map(readOne), node } : readOne(node))),
  })
  const plain = (rule) => JSON.parse(JSON.stringify(rule, (key, value) => (key === 'node' ? undefined : value)))
  let saved = plain(read())

  function offer(select, choices, value) {
    const prompt = select.querySelector('option[value=""]')
    select.replaceChildren(...(prompt ? [prompt] : []), ...choices.map(([key, words]) => Object.assign(new Option(words, key), { className: 'select-option' })))
    select.value = value
  }

  /** The control a comparison needs for its value: a choice, a number with its unit, a date, or none. */
  function ask(node, value) {
    const needs = testOf(readOne(node))?.needs
    const cell = node.querySelector('[data-value]')
    const kind = needs ? [needs.kind, needs.unit].filter(Boolean).join(' ') : ''
    // “Less than” takes the same number as “at least”, so what was typed stays.
    const kept = value ?? (cell.dataset.value === kind ? control(node, 'value')?.value : '')
    cell.dataset.value = kind
    if (!needs) return cell.replaceChildren()
    cell.replaceChildren(copy(needs.kind))
    const input = control(node, 'value')
    if (needs.kind === 'choice') return offer(input, FIELDS[readOne(node).field].choices.map((each) => [each, each]), kept)
    if (needs.kind === 'number') {
      input.min = needs.min
      cell.querySelector('[data-unit]').textContent = needs.unit ?? ''
    }
    input.value = kept
  }

  /** Write a condition into its row. One without a field yet has nothing to compare. */
  function fill(node, { field = '', test, value = '' } = {}) {
    control(node, 'field').value = field
    node.querySelector('[data-test]').hidden = !field
    offer(control(node, 'test'), Object.entries(FIELDS[field]?.tests ?? {}).map(([key, { label }]) => [key, label]), test ?? Object.keys(FIELDS[field]?.tests ?? {})[0] ?? '')
    ask(node, value)
    return node
  }

  function make(item) {
    if (!item.items) return fill(copy('condition'), item)
    const group = copy('group')
    heldBy(group).append(...item.items.map(make))
    return group
  }

  function write({ all, items }) {
    settle()
    current = undefined
    root.elements.all.value = all ? 'all' : 'any'
    list.replaceChildren(...items.map(make))
    draw()
  }

  /* What is said about it. */

  const found = (rule) => CUSTOMERS.filter((customer) => meets(customer, trim(rule))).length

  /** The item without which a rule that finds nobody would find the most, and how many. */
  function worst(rule) {
    const { items } = trim(rule)
    return items.map((item) => ({ item, count: found({ ...rule, items: items.filter((each) => each !== item) }) })).sort((a, b) => b.count - a.count)[0]
  }

  /** The line at the foot: what the rule leads to, or what is the matter with it. */
  function note(rule, count, changed) {
    if (dropped) return 'Your changes are discarded.'
    const open = rule.items.flatMap((item) => item.items ?? [item]).filter((item) => !whole(item)).length
    if (open) return open === 1 ? 'One condition is not finished, so it is not in the rule yet.' : `${open} conditions are not finished, so they are not in the rule yet.`
    if (culprit) return `Nobody meets all of these. Without ${culprit.item.items ? 'the group' : `“${named(culprit.item)}”`} it would be ${number.format(culprit.count)}.`
    if (!count) return 'Nobody meets this rule.'
    if (count === CUSTOMERS.length) return trim(rule).items.length ? 'Everybody meets this rule, so it leaves nobody out.' : 'Without a condition the rule finds everybody.'
    return changed && `Not saved. The letter still goes by the saved rule, to ${customers(found(saved))}.`
  }

  function draw() {
    const rule = read()
    const { all } = rule
    const [outer, inner] = all ? ['and', 'or'] : ['or', 'and']
    let place = 0
    const alone = (node, item) => {
      node.querySelector('[data-found]').textContent = item ? number.format(found({ all, items: [item] })) : '–'
      node.querySelector('[data-uncounted]').hidden = Boolean(item)
    }
    const one = (item, i, joiner, grouped) => {
      const { node } = item
      const name = named(item)
      const at = ++place
      const unit = testOf(item)?.needs?.unit
      node.querySelector('[data-joiner]').textContent = i ? joiner : ''
      node.classList.toggle(band, grouped)
      node.setAttribute('aria-label', name)
      node.querySelector('.sortable-handle').setAttribute('aria-label', `Move “${name}”`)
      node.querySelector('[data-remove]').setAttribute('aria-label', `Take out “${name}”`)
      control(node, 'field').setAttribute('aria-label', `Field of condition ${at}`)
      control(node, 'test').setAttribute('aria-label', `Comparison of condition ${at}`)
      control(node, 'value')?.setAttribute('aria-label', `Value of condition ${at}${unit ? `, in ${unit === '%' ? 'percent' : unit}` : ''}`)
      alone(node, whole(item) && item)
      if (whole(item)) warn(node, '')
    }
    rule.items.forEach((item, i) => {
      if (!item.items) return one(item, i, outer, false)
      const { node, items } = item
      node.querySelector('[data-joiner]').textContent = i ? outer : ''
      node.querySelector('[data-word]').textContent = asks(!all)
      node.querySelector('[data-empty]').hidden = items.length > 0
      node.querySelector('[data-head] [data-remove]').setAttribute('aria-label', items.length ? `Take out the group of ${items.length}` : 'Take out the empty group')
      heldBy(node).setAttribute('aria-label', `A group, ${asks(!all)}`)
      alone(node.querySelector('[data-head]'), trim({ all, items: [item] }).items[0])
      items.forEach((each, j) => one(each, j, inner, true))
    })
    list.setAttribute('aria-label', `The rule, ${asks(all)}`)
    const count = found(rule)
    $('[data-count]').textContent = number.format(count)
    $('[data-words]').replaceChildren(...sentence(trim(rule)).map((piece) => {
      if (!piece.words) return piece
      const marked = piece.item.node === current
      return Object.assign(root.ownerDocument.createElement(marked ? 'mark' : 'span'), { textContent: piece.words, className: marked ? 'mark fg-text-strong' : 'fg-text-strong' })
    }))
    const nobody = !count && all && worst(rule)
    culprit = nobody?.count ? nobody : undefined
    const changed = JSON.stringify(plain(rule)) !== JSON.stringify(saved)
    const words = note(rule, count, changed)
    $('[data-note]').textContent = words || ''
    $('[data-fix]').hidden = !culprit || !words.startsWith('Nobody')
    $('[data-use]').hidden = Boolean(words)
    $('[data-used]').textContent = customers(count)
    $('[data-changed]').hidden = !changed
    $('[data-dropped]').hidden = !dropped
    return count
  }
  const counted = () => `${number.format(draw())} of ${customers(CUSTOMERS.length)}.`

  /* Taking out, and the way back. */

  /** One thing at a time can come back. The one before it is gone for good. */
  function settle() {
    removed?.row.remove()
    removed = undefined
  }

  function remove(node) {
    dropped = undefined
    const group = node.matches('[data-group]')
    const conditions = group ? conditionsIn(heldBy(node)) : [node]
    const next = node.nextElementSibling ?? node.previousElementSibling
    const home = node.parentElement
    settle()
    if (!conditions.some((each) => control(each, 'field').value)) {
      // Nothing was written yet, so there is nothing to bring back.
      node.remove()
      draw()
      ;(next?.querySelector('[data-remove]') ?? (home === list ? $('[data-add-out] [data-add]') : home.closest('[data-group]').querySelector('[data-add]'))).focus()
      return
    }
    const what = group ? `The group of ${conditions.length}` : `“${named(readOne(node))}”`
    const row = copy('removed')
    row.classList.toggle(band, home !== list)
    row.querySelector('[data-what]').textContent = `${what} is out.`
    node.replaceWith(row)
    removed = { node, row }
    row.querySelector('[data-undo]').focus()
    say(`${what} is out. ${counted()}`)
  }

  function restore() {
    const { node, row } = removed
    removed = undefined
    row.replaceWith(node)
    node.querySelector('[data-remove]').focus()
    say(`It is back. ${counted()}`)
  }

  /* Saving. */

  function warn(node, message, wrong) {
    const words = node.querySelector('[data-wrong]')
    words.hidden = !message
    words.textContent = message
    for (const each of node.querySelectorAll('[aria-invalid]')) {
      each.removeAttribute('aria-invalid')
      each.removeAttribute('aria-describedby')
    }
    if (!wrong) return
    words.id ||= `segment-wrong-${++ids}`
    wrong.setAttribute('aria-invalid', 'true')
    wrong.setAttribute('aria-describedby', words.id)
    wrong.focus()
  }

  function save() {
    const open = read().items.flatMap((item) => item.items ?? [item]).find((item) => !whole(item))
    if (open) {
      warn(open.node, open.field ? 'Give it a value, or take it out.' : 'Choose what it is about, or take it out.', control(open.node, open.field ? 'value' : 'field'))
      return say('One condition is not finished, so nothing is saved.')
    }
    settle()
    // A group that holds nothing asks for nothing, so the saved rule does without it.
    for (const { items, node } of read().items) if (items && !items.length) node.remove()
    dropped = undefined
    saved = plain(read())
    draw()
    // The line that takes the focus says that it is saved, so the status does not say it again.
    say('')
    $('[data-end]').focus()
  }

  /* What the reader does. */

  root.addEventListener('focusin', ({ target }) => {
    const node = target.closest('[data-condition]') ?? undefined
    if (node === current) return
    current = node
    draw()
  }, { signal })
  root.addEventListener('focusout', ({ relatedTarget }) => {
    if (relatedTarget || !current) return
    current = undefined
    draw()
  }, { signal })

  root.addEventListener('input', () => {
    dropped = undefined
    draw()
  }, { signal })
  root.addEventListener('change', ({ target }) => {
    // The list says itself where a condition was put down.
    if (target === list) return draw()
    const node = target.closest('[data-condition]')
    if (target.name === 'field') fill(node, { field: target.value })
    if (target.name === 'test') ask(node)
    const words = target.name === 'all' && root.querySelector('[data-group]') ? `A group now asks for ${target.value === 'all' ? 'any' : 'all'} of its own. ` : ''
    say(words + counted())
  }, { signal })
  root.addEventListener('keydown', (event) => {
    // Enter in a number would send the form, and a rule in use is not saved by the way.
    if (event.key === 'Enter' && event.target.matches('input[name="value"]')) event.preventDefault()
  }, { signal })

  root.addEventListener('click', ({ target }) => {
    const button = target.closest('button')
    if (!button) return
    if (button.matches('[data-undo]')) return restore()
    if (button.matches('[data-fix]')) return remove(culprit.item.node)
    if (button.matches('[data-remove]')) return remove(button.closest('[data-condition], [data-group]'))
    if (button.matches('[data-add]')) {
      dropped = undefined
      const node = make(button.dataset.add === 'group' ? { items: [{}] } : {})
      ;(button.closest('[data-group]') ? heldBy(button.closest('[data-group]')) : list).append(node)
      draw()
      control(node, 'field').focus()
    } else if (button.matches('[data-discard]')) {
      const draft = plain(read())
      write(saved)
      dropped = draft
      draw()
      $('[data-again]').focus()
      say('Your changes are discarded.')
    } else if (button.matches('[data-again]')) {
      const draft = dropped
      dropped = undefined
      write(draft)
      $('[data-end]').focus()
      say(`Your changes are back. ${counted()}`)
    }
  }, { signal })
  root.addEventListener('submit', (event) => {
    event.preventDefault()
    save()
  }, { signal })

  /* Moving. */

  const rows = () => [...list.querySelectorAll('.sortable-item')]
  /** Put the row at one place where another is. Before a group's first row is outside it, and before its last row inside. */
  function move(from, to) {
    const all = rows()
    const [node] = all.splice(from, 1)
    const next = all[to]
    const [home, mark] = !next ? [list, null]
      : next.matches('[data-head]') ? [list, next.closest('[data-group]')]
        : next.matches('[data-foot]') ? [heldBy(next.closest('[data-group]')), null]
          : [next.parentElement, next]
    // `moveBefore` keeps the focus and the state of what is moved, where the browser has it.
    if (home.moveBefore) home.moveBefore(node, mark)
    else home.insertBefore(node, mark)
    draw()
  }
  const where = (position) => {
    const node = rows()[position - 1]
    const { all } = read()
    return node.closest('[data-group]') ? `in a group, ${asks(!all)}` : `in the rule itself, ${asks(all)}`
  }
  const unsort = sortable(list, {
    move,
    messages: {
      grab: (name, position) => `${name}, picked up ${where(position)}. Use the arrow keys to move it, also into a group and out of it, Space to drop it, Escape to cancel.`,
      point: (name, position) => `${name}, picked up ${where(position)}. Press the handle of another condition to move it there, or this one to drop it.`,
      move: (name, position) => `${name}, ${where(position)}.`,
      drop: (name, position) => `${name}, dropped ${where(position)}. ${counted()}`,
      cancel: (name, position) => `${name}, move cancelled. Back ${where(position)}.`,
    },
  })

  draw()

  return () => {
    controller.abort()
    unsort()
    root.innerHTML = arrived
  }
}
