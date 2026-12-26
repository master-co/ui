/**
 * Whether a selector of the library's stylesheets can match an element of markup that is read and not run.
 *
 * What the markup says is known: its classes, where it stands, what it holds. What a reader or a script changes is
 * not (`:user-invalid`, `[aria-pressed="true"]`, `[open]`), and may come to be. So an answer has three values.
 *
 * @typedef {import('./index.js').Element} Element
 */

const no = 0
const maybe = 1
const yes = 2

/** Attributes a script or a reader turns on and off while the page is open. Any other is as it is written. */
const changing = /^(?:aria-(?!hidden$|label|describedby$|controls$|owns$|orientation$|roledescription$)[a-z]+|data-[\w-]+|open|disabled|readonly|controls|checked|selected|hidden|value)$/

/** A text cut at each character that stands outside brackets and quotes, the characters kept between the parts. */
function parted(/** @type {string} */ text, /** @type {(char: string) => boolean} */ at) {
  /** @type {string[]} */
  const parts = []
  let depth = 0
  let start = 0
  for (let index = 0; index < text.length; index++) {
    const char = text[index]
    if (char === '\\') index++
    else if (char === '"' || char === '\'') {
      for (index++; index < text.length && text[index] !== char; index++) if (text[index] === '\\') index++
    } else if (char === '(' || char === '[') depth++
    else if (char === ')' || char === ']') depth--
    else if (depth === 0 && at(char)) {
      parts.push(text.slice(start, index), char)
      start = index + 1
    }
  }
  return [...parts, text.slice(start)]
}

const list = (/** @type {string} */ selector) => parted(selector, char => char === ',').filter((_, index) => index % 2 === 0).map(part => part.trim()).filter(Boolean)

/**
 * A selector as its compounds and what stands between them, from the left: `.a > .b` is `['.a', '>', '.b']`. One
 * that begins with a combinator, as in `:has(+ .b)`, has an empty compound before it.
 */
function complex(/** @type {string} */ selector) {
  /** @type {string[]} */
  const steps = []
  for (const [index, part] of parted(selector.trim(), char => /[\s>+~]/.test(char)).entries()) {
    if (index % 2 === 0) {
      if (part || !steps.length) steps.push(part)
    } else if (/[>+~]/.test(part)) {
      if (steps.length % 2 === 0) steps[steps.length - 1] = part
      else steps.push(part)
    } else if (steps.length % 2 === 1 && steps.at(-1)) steps.push(' ')
  }
  return steps
}

/** One simple selector: a tag, a class, an id, an attribute, or a pseudo-class with what it takes. */
const simple = /\*|\.((?:[\w-]|\\.)+)|#([\w-]+)|\[\s*([\w-]+)\s*(?:([~|^$*]?=)\s*(?:"([^"]*)"|'([^']*)'|([^\s\]]+))\s*(?:[is]\s*)?)?\]|::?([\w-]+)(\()?|([a-zA-Z][\w-]*)/y

/** @param {Element[]} elements All of the file, in the order they are written. */
export function matcher(elements) {
  /** @type {Map<Element | null, Element[]>} */
  const held = new Map()
  for (const element of elements) {
    const beside = held.get(element.parent)
    if (beside) beside.push(element)
    else held.set(element.parent, [element])
  }
  const within = (/** @type {Element} */ element) => {
    /** @type {Element[]} */
    const found = []
    for (const pending = [...held.get(element) ?? []]; pending.length;) {
      const each = /** @type {Element} */ (pending.pop())
      found.push(each)
      pending.push(...held.get(each) ?? [])
    }
    return found
  }
  /** The elements a combinator leads to, from the one on its right to those on its left, or the other way. */
  const beside = (/** @type {Element} */ element, /** @type {string} */ sign, forward = false) => {
    if (sign === '+' || sign === '~') {
      const all = held.get(element.parent) ?? []
      const at = all.indexOf(element)
      const some = forward ? all.slice(at + 1) : all.slice(0, at).reverse()
      return sign === '+' ? some.slice(0, 1) : some
    }
    if (forward) return sign === '>' ? held.get(element) ?? [] : within(element)
    const above = []
    for (let parent = element.parent; parent; parent = parent.parent) above.push(parent)
    return sign === '>' ? above.slice(0, 1) : above
  }
  /** @type {Element | undefined} The element that is asked about, whatever a rule asks of those around it. */
  let subject
  /** Whether `:has()` may ask the subject itself for `hidden`: what it finds is then no answer for another element. */
  const asksSubject = (/** @type {string} */ argument) => argument.includes('[hidden') && subject?.classes.some(name => argument.includes(`.${name}`))
  /** @type {Map<Element, Map<string, number>>} What `:has()` found before: every part of a field asks the same of it. */
  const asked = new Map()
  const any = (/** @type {Element[]} */ some, /** @type {(element: Element) => number} */ ask) => some.reduce((/** @type {number} */ best, element) => best === yes ? best : Math.max(best, ask(element)), no)

  /** @returns {number} */
  function compound(/** @type {Element} */ element, /** @type {string} */ text) {
    /** @type {number} */
    let answer = yes
    simple.lastIndex = 0
    while (simple.lastIndex < text.length && answer !== no) {
      const match = simple.exec(text)
      // What is not understood is not claimed.
      if (!match) return no
      const [, className, id, attribute, sign, quoted, single, bare, pseudo, open, tag] = match
      if (className) answer = Math.min(answer, element.fixed?.includes(className) ? yes : element.classes.includes(className) ? maybe : no)
      else if (id) answer = Math.min(answer, element.attributes.get('id') === id ? yes : no)
      else if (attribute) answer = Math.min(answer, has(element, attribute, sign, quoted ?? single ?? bare))
      else if (tag) answer = Math.min(answer, element.tag === tag ? yes : no)
      else if (pseudo) {
        let argument = ''
        if (open) {
          const from = simple.lastIndex
          let depth = 1
          let at = from
          for (; at < text.length; at++) {
            if (text[at] === '(') depth++
            else if (text[at] === ')' && --depth === 0) break
          }
          argument = text.slice(from, at)
          simple.lastIndex = at + 1
        }
        const next = simple.lastIndex
        if (pseudo === 'is' || pseudo === 'where') answer = Math.min(answer, matches(element, argument))
        else if (pseudo === 'not') answer = Math.min(answer, yes - matches(element, argument))
        else if (pseudo === 'has') {
          const found = () => Math.max(no, ...list(argument).map(each => holds(element, complex(each))))
          const answers = asked.get(element) ?? new Map()
          asked.set(element, answers)
          if (!asksSubject(argument) && !answers.has(argument)) answers.set(argument, found())
          answer = Math.min(answer, asksSubject(argument) ? found() : answers.get(argument))
        }
        // A progress with a value is never indeterminate.
        else if (pseudo === 'indeterminate' && element.tag === 'progress' && typeof element.attributes.get('value') === 'string') answer = no
        else if (pseudo === 'root') answer = no
        else answer = Math.min(answer, maybe)
        simple.lastIndex = next
      }
    }
    return answer
  }

  function has(/** @type {Element} */ element, /** @type {string} */ name, /** @type {string | undefined} */ sign, /** @type {string} */ wanted) {
    // A rule that takes an element off the page for its own `hidden` adds nothing to that attribute, also when it is
    // asked from around it: `.progress-label:has(.progress-marker[hidden]) .progress-marker`. The attribute is asked
    // about by itself, so this holds whether the element has it or not.
    if (name === 'hidden' && element === subject) return no
    if (changing.test(name)) return maybe
    const value = element.attributes.get(name)
    if (value === undefined) return no
    if (value === null) return maybe
    if (!sign) return yes
    const text = value === true ? '' : value
    return (sign === '=' ? text === wanted : sign === '~=' ? text.split(/\s+/).includes(wanted) : sign === '^=' ? text.startsWith(wanted) : sign === '$=' ? text.endsWith(wanted) : text.includes(wanted)) ? yes : no
  }

  /** Whether something the element holds, or that follows it, matches: `:has()`, from the left. */
  function holds(/** @type {Element} */ element, /** @type {string[]} */ steps) {
    const [first, ...rest] = steps[0] ? [' ', ...steps] : steps.slice(1)
    const walk = (/** @type {Element} */ from, /** @type {string} */ sign, /** @type {string[]} */ [text, next, ...others]) =>
      any(beside(from, sign, true), (/** @type {Element} */ each) => {
        const here = compound(each, text)
        return here && next ? Math.min(here, walk(each, next, others)) : here
      })
    return walk(element, first, rest)
  }

  /** @returns {number} */
  function chain(/** @type {Element} */ element, /** @type {string[]} */ steps) {
    const here = compound(element, /** @type {string} */ (steps.at(-1)))
    if (here === no || steps.length === 1) return here
    return Math.min(here, any(beside(element, /** @type {string} */ (steps.at(-2))), each => chain(each, steps.slice(0, -2))))
  }

  /** @returns {number} */
  function matches(/** @type {Element} */ element, /** @type {string} */ selector) {
    return Math.max(no, ...list(selector).map(each => chain(element, complex(each))))
  }

  /** Whether the element is or may come to be one the selector picks. */
  return (/** @type {Element} */ element, /** @type {string} */ selector) => {
    subject = element
    return matches(element, selector) !== no
  }
}
