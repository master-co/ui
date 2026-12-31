import { editable } from '@master/ui/behaviors/editable.js'
import { sortable } from '@master/ui/behaviors/sortable.js'
import { VALUES, amount, money, sums } from './lines.js'

/**
 * The lines of a quote, written where they are read. Each value is an editable: words at rest, a field once it is
 * pressed. This module adds what a sheet of lines needs on top of that. Tab goes from one open field to the next,
 * and Enter to the line under it or, in the last one, to a new line. The amounts follow every key. A value that
 * cannot be read stays open with its reason, and the sums go on with the last one that could.
 *
 * Nothing is saved here. An application saves on the `change` that reaches the root. Returns the function that stops
 * it and puts the lines back.
 */
export function mount(root) {
  const controller = new AbortController()
  const { signal } = controller
  const $ = (selector) => root.querySelector(selector)
  const list = $('[data-lines]')
  const before = [...list.children].map((node) => node.cloneNode(true))
  const totals = $('dl')
  const sumsBefore = totals.innerHTML
  /** The editables of each line, by the value they hold. */
  const lines = new Map()
  /** The line that was taken out last, and the row that offers it back. */
  let removed
  let count = 0
  let pressed = false

  const cellsOf = (line) => [...line.querySelectorAll('[data-cell]')]
  const cellOf = (line, name) => line.querySelector(`[data-cell="${name}"]`)
  const fieldOf = (cell) => cell.querySelector('.editable-field')
  const shown = () => [...list.children].filter((line) => lines.has(line) && !line.hidden)
  const lineOf = (node) => node.closest('[data-line]')
  const say = (message) => { $('[data-status]').textContent = message }

  /** What a cell holds: what is typed, or while that cannot be read, what was saved. */
  function read(line, name) {
    const saved = VALUES[name].read(lines.get(line)[name].value)
    const field = fieldOf(cellOf(line, name))
    return field.hidden ? saved : VALUES[name].read(field.value) ?? saved
  }
  const valuesOf = (line) => ({
    ...Object.fromEntries(Object.keys(VALUES).map((name) => [name, read(line, name)])),
    rate: Number(line.querySelector('.menu-input:checked').value),
  })
  const nameOf = (line) => lines.get(line).name.value || 'the new line'
  /** A line that nobody has written in. */
  const blank = (line) => cellsOf(line).every((cell) => {
    const field = fieldOf(cell)
    return !(field.hidden ? lines.get(line)[cell.dataset.cell].value : field.value).trim()
  })

  function draw() {
    const all = shown().map((line) => {
      const values = valuesOf(line)
      const { gross, net } = amount(values)
      line.toggleAttribute('data-blank', blank(line))
      line.querySelector('[data-amount]').textContent = money(net)
      line.querySelector('[data-gross]').textContent = money(gross)
      return { line, net, rate: values.rate }
    })
    const { subtotal, taxes, total } = sums(all)
    // The rate most of the quote is taxed at goes without saying. A line that has another one says so.
    const usual = [...taxes].sort((a, b) => b.of - a.of)[0]?.rate
    for (const { line, rate } of all) {
      const tax = line.querySelector('[data-tax]')
      tax.hidden = rate === usual
      tax.textContent = `Tax ${rate}%`
      line.querySelector('[data-note]').hidden = tax.hidden && line.querySelector('[data-discount]').hidden
    }
    $('[data-subtotal]').textContent = money(subtotal)
    $('[data-total]').textContent = money(total)
    // A row for each rate, one after another in the list: a <dl> takes no wrapper around several of its groups.
    const [row, ...others] = root.querySelectorAll('[data-tax-row]')
    others.forEach(other => other.remove())
    row.replaceWith(...(taxes.length ? taxes : [{ rate: 5, tax: 0 }]).map(({ rate, of, tax }) => {
      const node = row.cloneNode(true)
      node.firstElementChild.textContent = taxes.length > 1 ? `Tax, ${rate}% of ${money(of)}` : `Tax, ${rate}%`
      node.lastElementChild.textContent = money(tax)
      return node
    }))
    return money(total)
  }

  /** Say what is wrong with an open field, or take back what was said. Returns whether anything is. */
  function refuse(cell) {
    const line = lineOf(cell)
    const field = fieldOf(cell)
    const name = cell.dataset.cell
    const nameless = name === 'name' && !field.value.trim() && !blank(line)
    const wrong = nameless || !VALUES[name].read(field.value)
    field.toggleAttribute('aria-invalid', false)
    if (wrong) field.setAttribute('aria-invalid', 'true')
    warn(line)
    return wrong
  }
  function warn(line) {
    const words = line.querySelector('[data-wrong]')
    const cell = cellsOf(line).find((each) => fieldOf(each).matches('[aria-invalid="true"]:not([hidden])'))
    words.hidden = !cell
    words.dataset.wrong = cell?.dataset.cell ?? ''
    words.textContent = cell ? VALUES[cell.dataset.cell].ask : ''
    for (const each of cellsOf(line)) {
      if (each === cell) fieldOf(each).setAttribute('aria-describedby', words.id)
      else fieldOf(each).removeAttribute('aria-describedby')
    }
  }

  function open(cell) {
    lines.get(lineOf(cell))[cell.dataset.cell].edit()
    fieldOf(cell).focus()
  }

  function wire(line) {
    lines.set(line, Object.fromEntries(cellsOf(line).map((cell) => [cell.dataset.cell, editable(cell)])))
    return line
  }
  function forget(line) {
    Object.values(lines.get(line)).forEach((detach) => detach())
    lines.delete(line)
    line.remove()
  }

  /** A new line at the end, or the empty one that is there already. */
  function add(values = {}) {
    let line = shown().at(-1)
    if (!line || !blank(line)) {
      line = $('[data-line-of]').content.firstElementChild.cloneNode(true)
      const id = `new-${++count}`
      line.dataset.value = id
      for (const node of line.querySelectorAll('[id], [popovertarget], [name], [aria-labelledby]')) {
        for (const name of ['id', 'popovertarget', 'name', 'aria-labelledby']) {
          if (node.hasAttribute(name)) node.setAttribute(name, node.getAttribute(name).replaceAll('-n-', `-${id}-`))
        }
      }
      list.append(line)
      wire(line)
    }
    for (const [name, value] of Object.entries(values)) lines.get(line)[name].value = value
    label(line)
    draw()
    return line
  }

  /** The grip and the menu are named for what the line is called now. */
  function label(line) {
    line.querySelector('.sortable-handle').setAttribute('aria-label', `Move ${nameOf(line)}`)
    line.querySelector('[popovertarget]').setAttribute('aria-label', `More for ${nameOf(line)}`)
  }

  function remove(line) {
    settle()
    if (blank(line)) {
      forget(line)
      $('[data-add]').focus()
      return draw()
    }
    const row = $('[data-removed]').content.firstElementChild.cloneNode(true)
    row.querySelector('[data-name]').textContent = nameOf(line)
    line.after(row)
    line.hidden = true
    removed = { line, row }
    row.querySelector('[data-undo]').focus()
    say(`${nameOf(line)} is removed. Total ${draw()}.`)
  }
  function restore() {
    const { line, row } = removed
    removed = undefined
    line.hidden = false
    line.querySelector('[popovertarget]').focus()
    row.remove()
    say(`${nameOf(line)} is back. Total ${draw()}.`)
  }
  /** One line at a time can come back. The one before it is gone for good. */
  function settle() {
    if (!removed) return
    removed.row.remove()
    forget(removed.line)
    removed = undefined
  }

  /**
   * An empty line that is left behind goes without a word, unless it is the only one, and so does a discount of nothing.
   * Both wait for the pointer to come up: a button that moved between the press and the release would not hear the click.
   */
  function sweep() {
    if (pressed) return
    setTimeout(() => {
      if (signal.aborted) return
      const { activeElement } = root.ownerDocument
      for (const line of shown()) {
        const cell = cellOf(line, 'discount')
        if (!lines.get(line).discount.value && fieldOf(cell).hidden && !cell.contains(activeElement)) offer(line, false)
        if (blank(line) && !line.contains(activeElement) && !line.querySelector(':popover-open') && shown().length > 1) forget(line)
      }
      draw()
    })
  }
  root.ownerDocument.addEventListener('pointerdown', () => { pressed = true }, { signal, capture: true })
  for (const type of ['pointerup', 'pointercancel']) {
    root.ownerDocument.addEventListener(type, () => { pressed = false; sweep() }, { signal, capture: true })
  }
  root.addEventListener('focusout', sweep, { signal })

  // An editable puts back the saved value when it is left with a wrong one. Here the wrong one stays, to be put right.
  root.addEventListener('blur', (event) => {
    if (event.target.matches('.editable-field:not([hidden])') && refuse(event.target.parentElement)) event.stopPropagation()
  }, { signal, capture: true })

  root.addEventListener('keydown', (event) => {
    const { target, key } = event
    const cell = target.closest('[data-cell]')
    if (!cell || event.isComposing || event.keyCode === 229 || event.altKey || event.ctrlKey || event.metaKey) return
    const line = lineOf(cell)
    if (target.matches('.editable-preview')) {
      // Typing on a value replaces it, as in a cell: the field opens with its text selected, and takes the key.
      if (key.length === 1 && key !== ' ') open(cell)
    } else if (key === 'Tab') {
      const cells = shown().flatMap(cellsOf).filter((each) => each.checkVisibility())
      const next = cells[cells.indexOf(cell) + (event.shiftKey ? -1 : 1)]
      if (!next) return
      event.preventDefault()
      open(next)
    } else if (key === 'Enter' && !event.shiftKey && !event.repeat) {
      if (blank(line) && shown().length > 1) {
        event.preventDefault()
        event.stopPropagation()
        $('[data-add]').focus()
      } else if (refuse(cell)) {
        event.preventDefault()
        event.stopPropagation()
      }
    }
  }, { signal, capture: true })
  // After the editable has had the key: Escape has put the saved value back, and Enter has saved the field and closed it.
  root.addEventListener('keydown', ({ target, key }) => {
    if (!target.matches('.editable-field[hidden]')) return
    const cell = target.parentElement
    if (key === 'Escape') {
      warn(lineOf(cell))
      draw()
    }
    if (key !== 'Enter') return
    const all = shown()
    const under = all[all.indexOf(lineOf(cell)) + 1]
    if (!under) return open(cellOf(add(), 'name'))
    const same = cellOf(under, cell.dataset.cell)
    ;(same.checkVisibility() ? same : cellOf(under, 'name')).querySelector('.editable-preview').focus()
  }, { signal })

  root.addEventListener('input', (event) => {
    if (event.target.matches('.editable-field')) warn(lineOf(event.target))
    draw()
  }, { signal })
  root.addEventListener('change', (event) => {
    const line = event.target.closest('[data-line]')
    if (!line) return
    const cell = event.target.closest('[data-cell]')
    if (cell) {
      const api = lines.get(line)[cell.dataset.cell]
      api.value = VALUES[cell.dataset.cell].write(VALUES[cell.dataset.cell].read(api.value))
      if (!lines.get(line).quantity.value) lines.get(line).quantity.value = '1'
      label(line)
    }
    const total = draw()
    say(`${nameOf(line)}, ${line.querySelector('[data-amount]').textContent}. Total ${total}.`)
  }, { signal })

  /** Show the discount of a line, or take it off. */
  function offer(line, on) {
    line.querySelector('[data-discount]').hidden = !on
    line.querySelector('[data-do="discount"]').textContent = on ? 'Take off the discount' : 'Add a discount'
    if (!on) lines.get(line).discount.value = ''
  }

  root.addEventListener('click', (event) => {
    const button = event.target.closest('button')
    if (!button) return
    if (button.matches('[data-add]')) return open(cellOf(add(), 'name'))
    if (button.matches('[data-undo]')) return restore()
    if (button.matches('[data-suggest]')) {
      const { name, quantity, price } = button.dataset
      // The price is what it was the last time. How many is what changes, so that is what opens.
      return open(cellOf(add({ name, quantity, price }), 'quantity'))
    }
    const line = lineOf(button)
    if (button.dataset.do === 'remove') {
      button.closest('[popover]').hidePopover()
      remove(line)
    } else if (button.dataset.do === 'discount') {
      button.closest('[popover]').hidePopover()
      const on = line.querySelector('[data-discount]').hidden
      offer(line, on)
      const total = draw()
      if (on) return open(cellOf(line, 'discount'))
      line.querySelector('[popovertarget]').focus()
      say(`${nameOf(line)} has no discount. Total ${total}.`)
    }
  }, { signal })

  for (const line of list.querySelectorAll('[data-line]')) wire(line)
  const unsort = sortable(list)
  draw()

  return () => {
    controller.abort()
    unsort()
    for (const cells of lines.values()) Object.values(cells).forEach((detach) => detach())
    list.replaceChildren(...before)
    totals.innerHTML = sumsBefore
    lines.clear()
    say('')
  }
}
