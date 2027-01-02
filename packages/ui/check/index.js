/**
 * The contract checker: reads markup and reports where it breaks a Master UI contract.
 *
 * It has no dependency and does not run a browser. It reads tags, classes and attributes from HTML and from
 * templates that look like HTML (JSX, Svelte, Vue, Astro), so it is deliberately cautious: whatever it cannot
 * know, such as a class that comes from an expression or a part whose root lives in another file, it leaves alone.
 *
 * @typedef {{ name: string, kind: 'root' | 'part' | 'modifier', of?: string | string[], description: string, elements?: string[], attributes?: Record<string, true | string | string[]>, label?: true, exclusive?: string, anywhere?: true }} ContractClass
 * @typedef {{ name: string, title: string, tier: string, classes: ContractClass[], [key: string]: unknown }} Contract
 * @typedef {{ code: string, severity: 'error' | 'warning' | 'info', message: string, line: number, column: number, className?: string, contract?: string }} Diagnostic
 * @typedef {{ tag: string, attributes: Map<string, string | true | null>, classes: string[], fixed?: string[], loose?: string[], others?: string[], apart?: [string[], string[]][], dynamic: boolean, spread: boolean, line: number, column: number, parent: Element | null, text: boolean, filled?: boolean, opaque: boolean }} Element
 *   fixed: the classes it has whatever happens: written out, and under no condition of an expression or a template.
 *   loose: strings of an expression that may be no class of it at all: what a function is asked, an option of a call.
 *   filled: an svg with something between its tags that is no element, such as an expression that brings its drawing.
 *   others: the words of a class attribute that are no class name as a contract or a utility is written, such as `[--x:1px]`.
 *   opaque: the element starts a piece of markup whose place is not known: one a script holds in an expression,
 *   or a template block that is rendered somewhere else.
 * @typedef {{ knows?: (className: string) => boolean, strict?: boolean, icons?: Set<string> }} CheckOptions
 *   icons: the classes whose stylesheet tunes the icon they hold (`--icon-size`, `--icon-color`), as `iconHolders()` reads them.
 *   knows: whether a class that is in no contract is something else the project defines, such as a utility.
 *   strict: report a class that only looks like a Master UI class as an error; use it when `knows` is complete.
 * @typedef {{ specifier: string, scope: 'library' | 'stylesheet', from: 'css' | 'script', line: number, column: number }} LibraryImport
 *   scope: `library` is all of Master UI (`@master/ui`, `@master/ui/master.css`); `stylesheet` is one component
 *   or layout stylesheet. from: a CSS `@import`, which includes the file again wherever it is written, or a
 *   module import, which a bundler loads once.
 */

const voidElements = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr'])
const rawText = new Set(['script', 'style'])
/** Attributes that fill an element with content this file cannot see: Vue, Alpine, Astro, React and the DOM's own. */
const filling = new Set(['v-text', 'v-html', 'x-text', 'x-html', 'set:text', 'set:html', 'dangerouslysetinnerhtml', 'children', 'innerhtml', 'textcontent', 'bind:innerhtml', 'bind:textcontent'])
/** Elements a word may run straight into, as in `Save<kbd>`. Any other `word<name` is read as a generic or a comparison. */
const inlineElements = new Set(['a', 'abbr', 'b', 'bdi', 'bdo', 'br', 'button', 'cite', 'code', 'data', 'del', 'dfn', 'em', 'i', 'img', 'input', 'ins', 'kbd', 'label', 'mark', 'q', 's', 'samp', 'small', 'span', 'strong', 'sub', 'sup', 'svg', 'time', 'u', 'var', 'wbr', 'div', 'p', 'ul', 'ol', 'li', 'select', 'textarea'])
/** Attributes whose value is a list of tokens, so a required value is one of them. */
/** What follows the name of a component that a word runs straight into: an attribute with a value, or the end of an empty tag. */
const componentAfter = /\s+[A-Za-z_:@][\w:.-]*=["'{]|\s*\/>/y
const tokenLists = new Set(['rel'])
/** A comment between tags: JSX's, and outside every element a script's, on a line or in a block. */
const jsxComment = /\{\s*\/\*(?:(?!\*\/)[\s\S])*\*\/\s*\}/g
const comment = /\{\s*\/\*(?:(?!\*\/)[\s\S])*\*\/\s*\}|(?<![^\s;,{}()])\/(?:\*[\s\S]*?\*\/|\/[^\n]*)/g
const tagName = /[A-Za-z][\w.:-]*/y
const attributeName = /[^\s=/>{}"']+/y

/** An HTML element name: lower case, no dash, no dot. Anything else is a component or a custom element. */
const isNative = (/** @type {string} */ tag) => /^[a-z][a-z0-9]*$/.test(tag)

/** What a part or a modifier belongs to, always as a list. */
export const owners = (/** @type {ContractClass} */ entry) => entry.of === undefined ? [] : Array.isArray(entry.of) ? entry.of : [entry.of]

/**
 * Index contracts by class.
 * @param {Contract[]} contracts
 */
export function createIndex(contracts) {
  /** @type {Map<string, { entry: ContractClass, contract: Contract }>} */
  const classes = new Map()
  for (const contract of contracts) {
    for (const entry of contract.classes) classes.set(entry.name, { entry, contract })
  }
  const roots = [...classes.values()].filter(({ entry }) => entry.kind === 'root').map(({ entry }) => entry.name)
  return { classes, roots }
}

/** Stands where an expression was, so that a word it is part of (`toast-${status}`) is known to be computed. */
const computed = '\u0000'

/** The closing quote of the string that opens at `at`: on its own line, or it was an apostrophe and `at` comes back. */
function quoted(/** @type {string} */ text, /** @type {number} */ at) {
  const quote = text[at]
  if (quote !== '`' && /\w/.test(text[at - 1] ?? '')) return at
  for (let to = at + 1; to < text.length; to++) {
    if (text[to] === '\\') to++
    else if (text[to] === quote) return to
    else if (quote !== '`' && text[to] === '\n') return at
    else if (quote === '`' && text[to] === '$' && text[to + 1] === '{') to = braced(text, to + 1) - 1
  }
  return quote === '`' ? text.length : at
}

/** Where the comment that starts at `at` ends, or `at` when none does. A `//` after a colon is an address. */
function commented(/** @type {string} */ text, /** @type {number} */ at) {
  if (text[at] !== '/') return at
  if (text[at + 1] === '*') {
    const end = text.indexOf('*/', at + 2)
    return end === -1 ? at : end + 2
  }
  if (text[at + 1] !== '/' || !/[\s;,{}()]/.test(text[at - 1] ?? ' ')) return at
  const end = text.indexOf('\n', at)
  return end === -1 ? text.length : end
}

/** The end of a braced expression that starts at `from`, strings, comments and nested braces skipped. */
function braced(/** @type {string} */ text, /** @type {number} */ from) {
  let depth = 0
  for (let at = from; at < text.length; at++) {
    const char = text[at]
    if (char === '"' || char === '\'' || char === '`') at = quoted(text, at)
    else if (char === '/') at = Math.max(at, commented(text, at) - 1)
    else if (char === '{') depth++
    else if (char === '}' && --depth === 0) return at + 1
  }
  return text.length
}

/**
 * The expressions in a value that mixes words and `${…}` or `{…}`, and the value with a mark in the place of each.
 * One that is part of a word (`toast-${status}`) is not among them: what it holds is a piece of a name.
 */
function mixed(/** @type {string} */ value, /** @type {RegExp} */ opening) {
  const inner = []
  let text = ''
  let from = 0
  opening.lastIndex = 0
  for (let match = opening.exec(value); match; match = opening.exec(value)) {
    const open = match.index + match[0].length - 1
    const end = braced(value, open)
    if (!/\S/.test(value[match.index - 1] ?? ' ') && !/\S/.test(value[end] ?? ' ')) inner.push(value.slice(open + 1, end - 1))
    text += value.slice(from, match.index) + computed
    from = opening.lastIndex = end
  }
  return { inner, text: text + value.slice(from) }
}

/**
 * What a string of an expression writes, with a mark where a plus joins it to the rest of a name: in
 * `'cover-' + kind` the string is a piece of a class, as `cover-` is in `cover-${kind}`. Only a hyphen or an
 * underscore at that end says so, since `'btn' + (open ? ' btn-primary' : '')` joins whole ones.
 */
function joined(/** @type {string} */ text, /** @type {string} */ before, /** @type {string} */ after) {
  return (before.endsWith('+') && /^[-_]/.test(text) ? computed : '') + text + (after.startsWith('+') && /[-_]$/.test(text) ? computed : '')
}

/**
 * String literals inside an expression: the classes it can produce. A string that is compared (`tab === 'nav-home'`)
 * or that names a member (`styles['card-wrap']`, a CSS module) is no class of the element.
 * @param {string} expression
 * @returns {string}
 */
function literals(expression) {
  /** @type {string[]} */
  const found = []
  for (let at = 0; at < expression.length; at++) {
    const char = expression[at]
    if (char === '/') { at = Math.max(at, commented(expression, at) - 1); continue }
    if (char !== '"' && char !== '\'' && char !== '`') continue
    const end = quoted(expression, at)
    if (end === at) continue
    const before = expression.slice(0, at).trimEnd()
    const after = expression.slice(end + 1).trimStart()
    if (!/[!=]=$|\bcase$/.test(before) && !/^[!=]==?/.test(after) && !(/[\w$)\]]\s*(?:\?\.)?\s*\[$/.test(before) && after.startsWith(']'))) {
      if (char === '`') {
        const { inner, text } = mixed(expression.slice(at + 1, end), /\$\{/g)
        found.push(joined(text, before, after), ...inner.map(literals))
      } else found.push(joined(expression.slice(at + 1, end), before, after))
    }
    at = end
  }
  return found.join(' ')
}

/**
 * Whether a word of an element's class is only ever a string that may be no class of it, as `loose` says.
 * @param {Element} element
 * @param {string} name
 */
export function isLoose(element, name) {
  const count = (/** @type {string[]} */ words) => words.filter(word => word === name).length
  return Boolean(element.loose?.includes(name)) && count(element.classes) <= count(/** @type {string[]} */ (element.loose))
}

/** The bracket that closes the one at `from`, or the end. */
function closed(/** @type {string} */ text, /** @type {number} */ from) {
  let depth = 0
  for (let at = from; at < text.length; at++) {
    const char = text[at]
    if (char === '"' || char === '\'' || char === '`') at = quoted(text, at)
    else if (char === '(' || char === '[' || char === '{') depth++
    else if ((char === ')' || char === ']' || char === '}') && --depth === 0) return at
  }
  return text.length
}

/** The functions that put classes together, each of which keeps every string it is given. What any other is asked may be anything: `can("posts:edit")`. */
const merging = /(?:^|[^\w$])(?:cn|cx|cls|clsx|classes|classnames|classNames|tw|twMerge|twJoin|concat|merge)$/

/**
 * How sure the strings of an expression are to be classes of the element. One is fixed when it is a whole argument
 * or item under no condition (`cn("flex gap-md", open && "p-md")` has the first two always). It is loose when it may
 * be no class at all: what a function is asked (`tabs.has("active")`), an option of a call (`button({ size: "sm" })`),
 * a name that is looked for (`"side" in slots`).
 * @param {string} expression
 */
function standing(expression) {
  /** @type {string[]} */
  const fixed = []
  /** @type {string[]} */
  const loose = []
  // For each open bracket: under a condition all through (`base`) and at this item, asked of a method, an object
  // of options (`options`), and past the colon of one of them (`valued`).
  const stack = [{ base: false, maybe: false, asked: false, call: false, options: false, valued: false }]
  for (let at = 0; at < expression.length; at++) {
    const here = /** @type {typeof stack[number]} */ (stack.at(-1))
    const char = expression[at]
    if (char === '/') { at = Math.max(at, commented(expression, at) - 1); continue }
    const asked = here.asked || (here.options && here.valued)
    if (char === '"' || char === '\'' || char === '`') {
      const end = quoted(expression, at)
      if (end === at) continue
      const before = expression.slice(0, at).trimEnd()
      const after = expression.slice(end + 1).trimStart()
      const { inner, text: written } = char === '`' ? mixed(expression.slice(at + 1, end), /\$\{/g) : { inner: [], text: expression.slice(at + 1, end) }
      const text = joined(written, before, after)
      const each = inner.map(standing)
      loose.push(...each.flatMap(item => item.loose))
      if (asked || /^in\b/.test(after)) loose.push(...words(text), ...each.flatMap(item => item.fixed))
      else if (!here.maybe && !before.endsWith('=') && (!after || /^[,)\]}]/.test(after))) fixed.push(...words(text), ...each.flatMap(item => item.fixed))
      at = end
    } else if (char === '(' || char === '[' || char === '{') {
      const before = expression.slice(0, at).trimEnd()
      // `{ sm: "btn-sm" }[size]` and `["flex", "grid"].at(1)` hold classes one of which is taken.
      const taken = char !== '(' && !/^\s*(?:$|[,)\]}]|\.\s*(?:join|concat|flat|filter\(Boolean\)))/.test(expression.slice(closed(expression, at) + 1))
      const call = char === '(' && /[\w$]$/.test(before)
      // What another function does with what it is given is its own: `when(open, "flex")`.
      const base = here.maybe || taken || char === '{' || (call && !merging.test(before))
      stack.push({
        base, maybe: base, valued: false,
        asked: asked || (call && !merging.test(before)),
        call,
        options: char === '{' && here.call && !taken,
      })
    } else if (char === ')' || char === ']' || char === '}') {
      if (stack.length > 1) stack.pop()
    } else if (char === ',') {
      here.maybe = here.base
      here.valued = false
    } else if (char === ':') here.valued = !/(?:^|[{,\s])(["']?)class(?:Name)?\1$/.test(expression.slice(0, at).trimEnd())
    else if ((char === '?' && !(expression[at + 1] === '.' && !/\d/.test(expression[at + 2] ?? ''))) || (char === '&' && expression[at + 1] === '&') || (char === '|' && expression[at + 1] === '|') || (char === '=' && expression[at + 1] === '>')) here.maybe = true
  }
  return { fixed, loose }
}

/**
 * The directives of Blade in a class: `flex @if ($open) p-md @endif`, its own and those an app adds, which take
 * something in brackets or end with a word of their own. Any other word after an `@` is a condition of a utility.
 */
const directive = /@(?:else[a-zA-Z]*|end[a-zA-Z]+|if|unless|isset|empty|auth|guest|default|break|production|once|php|(?!(?:container|media|supports|layer)\b)[a-zA-Z]+(?=\s*\())(?![\w:/@-])/y

/** Where the directive that begins at `at` ends, with what stands in brackets after it, or `at` when none does. */
function directed(/** @type {string} */ text, /** @type {number} */ at) {
  directive.lastIndex = at
  if (text[at] !== '@' || !directive.test(text)) return at
  const after = directive.lastIndex
  const open = after + (/^\s*(?=\()/.exec(text.slice(after, after + 20))?.[0].length ?? 0)
  return text[open] === '(' ? Math.min(text.length, closed(text, open) + 1) : after
}

/** Stands where a server's template chooses what follows: `{% if open %}`, `{{#if open}}`, `<% } %>`, `@if ($open)`. */
const choice = '\u0001'
const choices = /\{%[-+]?\s*(?:if|el[a-z]+|end[a-z]*|unless|for|case|when|with|switch)\b[^]*?%\}|\{\{~?\s*(?:[#/^]|else\b)[^]*?\}\}|<%-?\s*(?:\}|(?:if|else|elsif|end|unless|for|case|when)\b)[^]*?%>|<\?(?:php)?\s*(?:\}|(?:if|else[a-z]*|end[a-z]+|for|foreach|while|switch|case)\b)[^]*?\?>/g

/**
 * A value with a mark in the place of each tag of a server's template. A tag that chooses stands between words, also
 * where nothing keeps it apart from one (`{% if open %}hidden{% endif %}`), unless it chooses a piece of a word.
 */
function untagged(/** @type {string} */ value) {
  let text = value.replace(choices, choice).replace(/<%[^]*?%>|<\?[^]*?\?>|\{%[^]*?%\}/g, computed)
  if (text.includes('@')) {
    let rest = ''
    for (let at = 0; at < text.length; at++) {
      const end = /[\w-]/.test(text[at - 1] ?? '') ? at : directed(text, at)
      rest += end > at ? choice : text[at]
      if (end > at) at = end - 1
    }
    text = rest
  }
  return text.replace(/\S*\u0001\S*/g, word => {
    const parts = word.split(choice).filter(Boolean)
    return parts.length < 2 || (word.startsWith(choice) && word.endsWith(choice)) ? ` ${parts.join(' ')} ` : computed
  })
}

/** The part of a value a server's template has not begun to choose in. */
const certain = (/** @type {string} */ value) => {
  const tag = value.search(/<[%?]|\{%|\{\{[#^]/)
  const text = tag === -1 ? value : value.slice(0, tag)
  for (let at = 0; at < text.length; at++) if (text[at] === '@' && !/[\w-]/.test(text[at - 1] ?? '') && directed(text, at) > at) return text.slice(0, at)
  return text
}

/** The class names in a value. A word with a computed part is left out: only the framework knows what it is. */
const words = (/** @type {string} */ value) => value.split(/\s+/).filter(word => /^[\w@:()./%#,!*-]+$/.test(word))
/** The rest of them: what is written as a class and in no way a contract or a utility is, such as `[--x:1px]` or `flex@>=720`. */
const oddWords = (/** @type {string} */ value) => value.split(/\s+/).filter(word => /^[\w([{:-][^%$\u0000]*$/.test(word) && !words(word).length)
/** Those of an expression, where a string may be anything: only one in the shape of a utility with a value, a state or a condition. */
const oddLiterals = (/** @type {string} */ value) => oddWords(value).filter(word => /^(?:[([]-{0,2}[a-z][\w-]*:|[a-z][a-z-]*(?:[@([]|:not\())[^"'`]+$/.test(word))

/**
 * The two sides of each conditional in an expression: `open ? "a b" : "c d"`. The classes of one side are never
 * on the element with the classes of the other. A side is whatever expression stands there, so the classes a
 * call or a list names on it are read too (`open ? "day day-open" : cn("schedule-event", tone)`), and a
 * conditional on a side is one more pair of its own (`a ? "x" : b ? "y" : "z"`).
 * @param {string} expression
 * @returns {[string[], string[]][]}
 */
function branches(expression) {
  /** @type {[string[], string[]][]} */
  const found = []
  const length = expression.length
  /** Whether the `?` at `at` chooses between two sides: not `??`, and not the `?.` of an optional member. */
  const chooses = (/** @type {number} */ at) => expression[at + 1] !== '?' && expression[at - 1] !== '?' && !(expression[at + 1] === '.' && !/\d/.test(expression[at + 2] ?? ''))
  for (let at = 0; at < length; at++) {
    const char = expression[at]
    if (char === '"' || char === '\'' || char === '`') {
      const end = quoted(expression, at)
      // A template chooses inside its own expressions: `day ${open ? "day-open" : "day-shut"}`.
      if (char === '`') for (const inner of mixed(expression.slice(at + 1, end), /\$\{/g).inner) found.push(...branches(inner))
      at = end
      continue
    }
    if (char !== '?' || !chooses(at)) continue
    // Its colon is the first one at its own depth that no conditional inside its first side takes; its second
    // side runs to a comma or a bracket that closes what the conditional stands in, or to the end.
    let depth = 0
    let inner = 0
    let colon = -1
    let end = length
    for (let to = at + 1; to < length; to++) {
      const next = expression[to]
      if (next === '"' || next === '\'' || next === '`') to = quoted(expression, to)
      else if (next === '(' || next === '[' || next === '{') depth++
      else if (next === ')' || next === ']' || next === '}') {
        if (depth === 0) { end = to; break }
        depth--
      } else if (depth === 0 && colon === -1 && next === '?' && chooses(to)) inner++
      else if (depth === 0 && colon === -1 && next === ':') {
        if (inner === 0) colon = to
        else inner--
      } else if (depth === 0 && colon !== -1 && next === ',') { end = to; break }
    }
    if (colon === -1) continue
    const one = words(literals(expression.slice(at + 1, colon)))
    const other = words(literals(expression.slice(colon + 1, end)))
    if (one.length && other.length) found.push([one, other])
  }
  return found
}

/** Whether two classes of an element can be on it at once: not when each is on another side of one conditional. */
export const together = (/** @type {Element} */ element, /** @type {string} */ a, /** @type {string} */ b) =>
  !(element.apart ?? []).some(([one, other]) => (one.includes(a) && other.includes(b) && !one.includes(b) && !other.includes(a)) || (one.includes(b) && other.includes(a) && !one.includes(a) && !other.includes(b)))

/**
 * Read the elements of a document or a template, in source order.
 * @param {string} source
 * @returns {Element[]}
 */
export function parse(source) {
  /** @type {Element[]} */
  const elements = []
  /** @type {Element[]} */
  const stack = []
  const length = source.length
  let index = 0
  let line = 1
  let lineStart = 0
  /** How deep the stack was where each open `{#snippet}` began: what it holds is rendered somewhere else. */
  const snippets = []

  const advance = (/** @type {number} */ to) => {
    for (let at = source.indexOf('\n', index); at !== -1 && at < to; at = source.indexOf('\n', at + 1)) {
      line++
      lineStart = at + 1
    }
    index = to
  }
  const hides = (/** @type {Element} */ element) => element.attributes.get('aria-hidden') === 'true' || element.attributes.get('aria-hidden') === true
  /** Words name what is around them, unless they are hidden from a screen reader or drawn; an svg's title is read. */
  const mark = (named = false) => {
    if (stack.some(hides)) return
    if (!named && stack.some(open => open.tag === 'svg') && stack.at(-1)?.tag !== 'title') return
    for (const open of stack) open.text = true
  }

  const braces = (/** @type {number} */ from) => braced(source, from)

  /** The end of a server template's tag that starts at `at` (`<%= … %>`, `<? … ?>`, `{{ … }}`, `{% … %}`), or `at`. */
  const templated = (/** @type {number} */ at) => {
    const pair = { '<%': '%>', '<?': '?>', '{{': '}}', '{%': '%}' }[source.slice(at, at + 2)]
    const end = pair ? source.indexOf(pair, at + 2) : -1
    return end === -1 ? at : end + 2
  }

  /** The quote that closes a value: one inside a template's tag, or inside an expression in a class, does not. */
  const closing = (/** @type {number} */ from, /** @type {string} */ quote, /** @type {boolean} */ expressions) => {
    for (let at = from; at < length; at++) {
      if (source[at] === quote) return at
      const end = templated(at)
      if (end > at) at = end - 1
      else if (expressions && source[at] === '@' && (at === from || /\s/.test(source[at - 1]))) {
        // Blade reads what a directive takes before anything is HTML: `@if ($size == "lg") p-lg @endif`.
        const to = directed(source, at)
        if (to < length) at = Math.max(at, to - 1)
      } else if (expressions && source[at] === '{') {
        const to = braces(at)
        if (to < length) at = to - 1
      }
    }
    return -1
  }

  while (index < length) {
    let open = source.indexOf('<', index)
    // A comment of a script or of JSX (`{/* … */}`) holds no markup, and says no word of the element it is in.
    const note = stack.length ? jsxComment : comment
    note.lastIndex = index
    const noted = note.exec(source)
    const skip = noted && (open === -1 || noted.index < open) ? noted : null
    if (skip) open = skip.index
    const text = source.slice(index, open === -1 ? length : open)
    for (const [block] of text.matchAll(/\{#snippet\b|\{\/snippet\}/g)) {
      if (block === '{/snippet}') snippets.pop()
      else snippets.push(stack.length)
    }
    if (stack.length && /[^\s{}()[\];,]/.test(text)) mark()
    const around = stack.at(-1)
    if (around?.tag === 'svg' && /\S/.test(text)) around.filled = true
    if (open === -1) break
    advance(open + (skip ? skip[0].length : 0))
    if (skip) continue

    if (source.startsWith('<!--', index)) {
      const end = source.indexOf('-->', index + 4)
      advance(end === -1 ? length : end + 3)
      continue
    }

    if (source[index + 1] === '/') {
      tagName.lastIndex = index + 2
      const closing = tagName.exec(source)?.[0]
      const end = source.indexOf('>', index)
      if (closing) {
        const at = stack.findLastIndex(element => element.tag === closing)
        if (at !== -1) stack.length = at
      }
      advance(end === -1 ? length : end + 1)
      continue
    }

    tagName.lastIndex = index + 1
    const tag = tagName.exec(source)?.[0]
    // A `<` that opens no tag: a comparison or an arrow. A generic such as `Map<string, number>` is told apart
    // by the word character right before it and a name that is no inline element. Inside an element, a name that
    // goes on as a tag does (an attribute with a value, or `/>`) is one: a component a word runs into, as in
    // `Next<ArrowRightIcon className="icon" />`. The parameter of a generic arrow (`<T,>`, `<T extends Row>`) is none.
    componentAfter.lastIndex = index + 1 + (tag?.length ?? 0)
    if (!tag || /^(?:\s*,|\s+extends\s)/.test(source.slice(index + 1 + tag.length, index + 24 + tag.length)) || (/[\w)\]]/.test(source[index - 1] ?? '') && !inlineElements.has(tag) && !(stack.length && componentAfter.test(source)))) {
      advance(index + 1)
      continue
    }

    // Markup with no element around it that follows an operator, a bracket, `return` or the end of a template
    // block (`{/if}`, `{#snippet row()}`) is a value: a script or a template puts it where this file cannot see.
    // So does what a `<template id>` holds, which a script clones by that id.
    const before = stack.length ? '' : source.slice(Math.max(0, index - 12), index).trimEnd()
    const opaque = /[(?:&|=,[}]$|=>$|\breturn$/.test(before) || snippets.at(-1) === stack.length || (tag === 'template' && /^\s(?:[^>]*\s)?id\s*=/.test(source.slice(index + 1 + tag.length)))
    /** @type {Element} */
    const element = { tag, attributes: new Map(), classes: [], dynamic: false, spread: false, line, column: index - lineStart + 1, parent: stack.at(-1) ?? null, text: false, opaque }
    let at = index + 1 + tag.length
    let closed = false
    let selfClosing = false
    while (at < length) {
      while (at < length && /\s/.test(source[at])) at++
      if (source[at] === '>') { at++; closed = true; break }
      if (source[at] === '/' && source[at + 1] === '>') { at += 2; closed = true; selfClosing = true; break }
      const tagged = templated(at)
      if (tagged > at) {
        element.spread = true
        at = tagged
        continue
      }
      if (source[at] === '{') {
        // `{disabled}` is one attribute with a value nobody can read here, an attachment or a comment is none, and
        // anything else (`{...props}`) may bring every attribute.
        const end = braces(at)
        const inside = source.slice(at + 1, end - 1).trim()
        if (/^[A-Za-z_$][\w$]*$/.test(inside)) element.attributes.set(inside.toLowerCase(), null)
        else if (!inside.startsWith('@attach') && !/^\/\*[^]*\*\/$/.test(inside)) element.spread = true
        at = end
        continue
      }
      attributeName.lastIndex = at
      const name = attributeName.exec(source)?.[0]
      if (!name) { at++; continue }
      at += name.length
      /** @type {string | true | null} */
      let value = true
      // HTML and JSX both allow room around the sign.
      const sign = /\s*=\s*/y
      sign.lastIndex = at
      if (sign.test(source)) {
        at = sign.lastIndex
        const quote = source[at]
        if (quote === '"' || quote === '\'') {
          const end = closing(at + 1, quote, name === 'class' || name === 'className')
          value = source.slice(at + 1, end === -1 ? length : end)
          at = end === -1 ? length : end + 1
        } else if (quote === '{') {
          const end = braces(at)
          value = null
          const expression = source.slice(at, end)
          // Astro's `class:list={[…]}` and Svelte's `class={[…]}` name their classes in an expression too.
          if (name === 'class' || name === 'className' || name === 'class:list') {
            element.dynamic = true
            const strings = literals(expression)
            element.classes.push(...words(strings))
            const { fixed, loose } = standing(expression.slice(1, -1))
            element.fixed = [...element.fixed ?? [], ...fixed]
            element.loose = [...element.loose ?? [], ...loose]
            const others = oddLiterals(strings)
            if (others.length) element.others = others
            const sides = branches(expression)
            if (sides.length) element.apart = [...element.apart ?? [], ...sides]
          }
          at = end
        } else {
          const end = /[\s>]/.exec(source.slice(at))
          const stop = end ? at + end.index : length
          value = source.slice(at, stop)
          at = stop
        }
      }
      if (name === 'class' || name === 'className') {
        if (typeof value === 'string') {
          const known = certain(value)
          if (/\{|<[%?]/.test(value) || known !== value) {
            element.dynamic = true
            const { inner, text } = mixed(untagged(value), /\$?\{/g)
            element.classes.push(...words(text), ...inner.flatMap(expression => words(literals(expression))))
            element.fixed = words(mixed(known, /\$?\{/g).text)
            element.loose = inner.flatMap(expression => standing(expression).loose)
            const sides = inner.flatMap(branches)
            if (sides.length) element.apart = [...element.apart ?? [], ...sides]
          } else {
            element.classes.push(...words(value))
            element.fixed = words(value)
            const others = oddWords(value)
            if (others.length) element.others = others
          }
        }
      } else if (name === ':class' || name === 'v-bind:class' || name === 'x-bind:class' || name === 'class:list' || name === '[ngClass]' || name === '[class]') {
        element.dynamic = true
        if (typeof value === 'string') {
          element.classes.push(...words(literals(value)))
          element.loose = [...element.loose ?? [], ...standing(value).loose]
          const sides = branches(value)
          if (sides.length) element.apart = [...element.apart ?? [], ...sides]
        }
      } else if (name.startsWith('class:') || /^\[class\.[^\]]+\]$/.test(name)) {
        element.dynamic = true
        element.classes.push(name.startsWith('[') ? name.slice(7, -1) : name.slice(6))
      } else if (name === 'v-bind' || name === 'x-bind') {
        // `v-bind="$attrs"` is Vue's spread, and Alpine's: any attribute may arrive through it.
        element.spread = true
      } else {
        // A bound attribute (`:tabindex`, `v-bind:tabindex`) is there, with a value only the framework knows.
        // Names are compared in lower case, which is how HTML reads them and what JSX's `tabIndex` stands for.
        // So is one with a template's expression in its value (`tabindex="{index}"`, `role="<%= role %>"`).
        const bound = /^(?:(?::|v-bind:|x-bind:)(.+)|\[(?:attr\.)?([\w-]+)\])$/.exec(name)
        const plain = bound ? bound[1] ?? bound[2] : name
        const known = !bound && !(typeof value === 'string' && /\{[^]*\}|<[%?]/.test(value))
        element.attributes.set(plain === 'htmlFor' ? 'for' : plain.toLowerCase(), known ? value : null)
      }
    }
    if (!closed) {
      advance(index + 1)
      continue
    }
    advance(at)
    elements.push(element)

    // What names an element from inside: an image's alt and any aria-label, known or bound, and a slot, whose
    // content is written where the component is used.
    const says = (/** @type {string} */ name) => element.attributes.has(name) && element.attributes.get(name) !== true && element.attributes.get(name) !== ''
    if (!hides(element) && ((tag === 'img' && says('alt')) || says('aria-label') || tag === 'slot')) mark(true)
    stack.push(element)
    if ([...element.attributes.keys()].some(name => filling.has(name))) mark()
    if (selfClosing || voidElements.has(tag)) stack.pop()
    else if (rawText.has(tag) || ((tag === 'textarea' || tag === 'title') && !stack.some(open => open.tag === 'svg'))) {
      // What a script, a style, a textarea or the page's title holds is text, whatever it looks like.
      const end = new RegExp(`</${tag}`, 'gi')
      end.lastIndex = index
      const at = end.exec(source)?.index
      // A script never closed runs to the end; a <textarea> that prose names, never closed, is a word of it.
      if (at !== undefined || rawText.has(tag)) {
        stack.pop()
        advance(at ?? length)
      }
    }
  }
  return elements
}

/**
 * Check markup against contracts.
 * @param {string} source
 * @param {Contract[] | ReturnType<typeof createIndex>} contracts
 * @param {CheckOptions} [options]
 * @returns {Diagnostic[]}
 */
export function check(source, contracts, options = {}) {
  const index = Array.isArray(contracts) ? createIndex(contracts) : contracts
  const elements = parse(source)
  /** @type {Diagnostic[]} */
  const diagnostics = []
  const present = new Set(elements.flatMap(element => element.classes))
  // A <label for> names its control only when it has words of its own.
  const labelled = new Set(elements.filter(element => element.tag === 'label' && element.text).map(element => element.attributes.get('for')).filter(value => typeof value === 'string'))

  const report = (/** @type {Element} */ element, /** @type {Omit<Diagnostic, 'line' | 'column'>} */ diagnostic) => {
    diagnostics.push({ ...diagnostic, line: element.line, column: element.column })
  }

  // The contracts that draw aria-busy themselves: a button, an editable, a bar of a gantt.
  const busies = new Set([...index.classes.values()].filter(({ contract }) => /** @type {any[]} */ (contract.states ?? []).some(state => String(state.mark).includes('aria-busy'))).map(({ contract }) => contract.name))
  /** Whether an element holds a part that shows a wait by itself: a spinner, a skeleton, a shimmer or a progress, a file's own among them. */
  const waits = (/** @type {Element} */ region) => elements.some((each) => {
    if (!each.classes.some(name => /^(?:spinner|skeleton|shimmer|progress)(?:-|$)|-progress$/.test(name)) && each.tag !== 'progress') return false
    for (let ancestor = each.parent; ancestor; ancestor = ancestor.parent) if (ancestor === region) return true
    return false
  })

  for (const element of elements) {
    const native = isNative(element.tag)
    /** @type {Map<string, string>} */
    const groups = new Map()

    // aria-busy on a component that draws nothing for it: the attribute is said and nothing is seen.
    if (element.attributes.get('aria-busy') === 'true' && !element.classes.includes('busy') && !element.spread) {
      const held = element.classes.filter(name => index.classes.has(name))
      if (held.length && !held.some(name => busies.has(/** @type {Contract} */ (index.classes.get(name)?.contract).name)) && !waits(element)) {
        report(element, { code: 'busy-undrawn', severity: 'warning', className: held[0], contract: 'busy', message: `aria-busy="true" on ${held[0]} draws nothing: ${held[0]} does not read it. Add the busy class to the element for a veil and a spinner over what is there, or show a skeleton or a spinner inside it.` })
      }
    }

    // An icon as `master-ui example` names it, copied as it was printed: a name draws nothing.
    if (element.tag === 'svg' && !element.text && !element.filled && !element.spread && !elements.some(each => each.parent === element)) {
      const name = /^(\d+)\/([\w-]+)$/.exec(String(element.attributes.get('data-icon')))
      if (name && ![...filling].some(attribute => element.attributes.has(attribute))) {
        report(element, { code: 'undrawn-icon', severity: 'error', className: 'icon', contract: 'icon', message: `data-icon="${name[0]}" names an icon and draws nothing. Put the drawing in its place: import "${name[2]}" from the icon package at size ${name[1]} (@master/icons-react/native/${name[1]}/soft/${name[2]}), or paste the <svg> of node_modules/@master/icons/icons/${name[1]}/soft/${name[2]}.svg.` })
      }
    }

    // An icon without the icon class inside a part that tunes its icon: it takes neither the size nor the ink.
    if (element.tag === 'svg' && options.icons && element.parent && !element.dynamic && !element.spread && !element.classes.includes('icon') && !element.classes.some(name => index.classes.has(name))) {
      const holder = element.parent.classes.find(name => options.icons?.has(name))
      if (holder) report(element, { code: 'bare-icon', severity: 'warning', className: holder, contract: index.classes.get(holder)?.contract.name, message: `The <svg> in "${holder}" has no icon class, so it takes neither the size nor the ink ${holder} sets for its icon. Write class="icon" on it.` })
    }

    for (const className of element.classes) {
      if (isLoose(element, className)) continue
      const known = index.classes.get(className)
      if (!known) {
        const root = index.roots.filter(name => className.startsWith(`${name}-`)).sort((a, b) => b.length - a.length)[0]
        if (root && !options.knows?.(className)) {
          const family = [...index.classes.values()].filter(({ entry }) => entry.name === root || owners(entry).includes(root) || entry.name.startsWith(`${root}-`)).map(({ entry }) => entry.name)
          report(element, {
            code: 'unknown-class',
            severity: options.strict ? 'error' : 'warning',
            className,
            contract: index.classes.get(root)?.contract.name,
            message: `"${className}" is not a class of ${root}. It has: ${family.join(', ')}.`,
          })
        }
        continue
      }
      const { entry, contract } = known

      const bases = owners(entry)

      // A component tag (<Button className="btn-square">) may add the base itself, so only an HTML element is judged.
      if (entry.kind === 'modifier' && bases.length && native && !element.dynamic && !element.spread && !bases.some(base => element.classes.includes(base))) {
        report(element, { code: 'missing-base', severity: 'error', className, contract: contract.name, message: `"${className}" modifies ${bases.map(base => `"${base}"`).join(' or ')}: write class="${bases[0]} ${className}".` })
      }

      if (entry.kind === 'part' && bases.length && !entry.anywhere && bases.some(base => present.has(base))) {
        let inside = bases.some(base => element.classes.includes(base))
        let unknown = element.opaque
        for (let ancestor = element.parent; ancestor && !inside; ancestor = ancestor.parent) {
          if (bases.some(base => ancestor.classes.includes(base))) inside = true
          if (!isNative(ancestor.tag) || ancestor.dynamic || ancestor.spread || ancestor.opaque) unknown = true
        }
        if (!inside && !unknown) {
          report(element, { code: 'outside-root', severity: 'error', className, contract: contract.name, message: `"${className}" is a part of ${bases.map(base => `"${base}"`).join(' or ')} and must be inside an element with that class.` })
        }
      }

      // Classes named in an expression may be alternatives: `{ 'toast-info': a, 'toast-danger': b }`.
      if (entry.exclusive && !element.dynamic) {
        const key = `${contract.name}/${entry.exclusive}`
        const other = groups.get(key)
        if (other && other !== className) report(element, { code: 'exclusive', severity: 'error', className, contract: contract.name, message: `"${other}" and "${className}" are both in the "${entry.exclusive}" group of ${contract.name}: keep one.` })
        else groups.set(key, className)
      }

      if (entry.elements && native && !entry.elements.includes(element.tag)) {
        report(element, { code: 'element', severity: 'error', className, contract: contract.name, message: `"${className}" goes on ${entry.elements.map(tag => `<${tag}>`).join(' or ')}, not <${element.tag}>.` })
      }

      if (entry.attributes && native && !element.spread) {
        for (const [name, expected] of Object.entries(entry.attributes)) {
          const actual = element.attributes.get(name)
          if (actual === null) continue
          const allowed = expected === true ? null : Array.isArray(expected) ? expected : [expected]
          // `rel` is a list of tokens: rel="next nofollow" is a rel="next".
          const values = typeof actual === 'string' && tokenLists.has(name) ? actual.trim().split(/\s+/) : [actual === true ? '' : actual]
          if (actual === undefined || (allowed && !values.some(value => allowed.includes(value)))) {
            const wanted = allowed ? `${name}="${allowed.join('" or "')}"` : name
            report(element, { code: 'attribute', severity: 'error', className, contract: contract.name, message: `"${className}" needs ${wanted} on its element.` })
          }
        }
      }

      if (entry.label && native && !element.spread) {
        const named = ['aria-label', 'aria-labelledby', 'title'].some(name => {
          const value = element.attributes.get(name)
          return value === null || (typeof value === 'string' && value.trim() !== '')
        })
        const id = element.attributes.get('id')
        // A drawing hidden from assistive technology asks for no name, nor does what it holds.
        const unheard = (/** @type {Element} */ each) => each.attributes.get('aria-hidden') === 'true'
        let wrapped = element.opaque || unheard(element)
        for (let ancestor = element.parent; ancestor; ancestor = ancestor.parent) {
          if (unheard(ancestor)) wrapped = true
          if (ancestor.tag === 'label' && ancestor.text) wrapped = true
          if (!isNative(ancestor.tag) || ancestor.opaque) wrapped = true
        }
        if (!named && !element.text && !wrapped && id !== null && !(typeof id === 'string' && labelled.has(id))) {
          report(element, { code: 'label', severity: 'error', className, contract: contract.name, message: `"${className}" needs an accessible name: text of its own, aria-label, aria-labelledby, title, or a <label> that wraps or points at it.` })
        }
      }
    }
  }
  return diagnostics
}

/**
 * One line per diagnostic, as a compiler prints them.
 * @param {Diagnostic[]} diagnostics
 * @param {string} [file]
 */
export function format(diagnostics, file = '') {
  return diagnostics.map(({ line, column, severity, code, message }) => `${file}${file ? ':' : ''}${line}:${column} ${severity} ${code} ${message}`).join('\n')
}

const stylesheetFile = /\.(?:css|scss|sass|less|pcss|postcss)$/i
const scriptFile = /\.(?:[cm]?[jt]sx?|astro|svelte|vue)$/i
const styleBlockFile = /\.(?:html?|astro|svelte|vue)$/i
/** Comments become spaces, so a line and a column stay where they were. */
const blank = (/** @type {string} */ text) => text.replace(/[^\n]/g, ' ')
const cssImport = /@(?:import|use|forward)\s+(?:url\(\s*)?(['"]?)(@master\/ui(?:\/[\w./-]+)?)\1/g
const scriptImport = /^[ \t]*(?:import|export)\s+(?:[^'"\n;]*?\bfrom\s*)?(['"])(@master\/ui(?:\/[\w./-]+)?)\1|\b(?:import|require)\s*\(\s*(['"])(@master\/ui(?:\/[\w./-]+)?)\3\s*\)/gm

/**
 * Read where a stylesheet or a module imports Master UI's styles: all of the library, or one stylesheet of it.
 * A comment is not an import, `@import '…' layer(…)` is one, and a specifier with a query (`?raw`, `?inline`)
 * is left alone because it delivers no stylesheet to the page. Markdown is not read: its imports are examples.
 * @param {string} source
 * @param {string} file Its name: the extension says whether it is a stylesheet, a module, or markup with both.
 * @returns {LibraryImport[]}
 */
export function imports(source, file) {
  /** @type {LibraryImport[]} */
  const found = []
  const add = (/** @type {string} */ specifier, /** @type {'css' | 'script'} */ from, /** @type {number} */ at) => {
    const scope = /^@master\/ui(?:\/master\.css)?$/.test(specifier) ? 'library' : /^@master\/ui\/(?:components|layouts)\/[\w-]+\.css$/.test(specifier) ? 'stylesheet' : null
    if (!scope) return
    const lineStart = source.lastIndexOf('\n', at - 1) + 1
    found.push({ specifier, scope, from, line: source.slice(0, at).split('\n').length, column: at - lineStart + 1 })
  }
  const css = (/** @type {string} */ text) => {
    for (const match of text.replace(/\/\*[\s\S]*?\*\//g, blank).replace(/(^|\s)\/\/.*$/gm, blank).matchAll(cssImport)) {
      // What follows the specifier decides whether it is one: `?raw` or a longer path is something else.
      if (/[\w?./-]/.test(text[match.index + match[0].length] ?? '') && !match[1]) continue
      add(match[2], 'css', match.index)
    }
  }
  if (stylesheetFile.test(file)) css(source)
  else if (styleBlockFile.test(file)) {
    // Only the text of a <style> element is CSS; everything else keeps its place and is not read as one.
    css(source.replace(/(<style\b[^>]*>)([\s\S]*?)(<\/style>)|[^\n]/gi, (whole, open, body) => body === undefined ? ' ' : `${blank(open)}${body}${blank('</style>')}`))
  }
  if (scriptFile.test(file)) {
    const script = source.replace(/\/\*[\s\S]*?\*\//g, blank).replace(/(^|\s)\/\/.*$/gm, blank)
    for (const match of script.matchAll(scriptImport)) add(match[2] ?? match[4], 'script', match.index + match[0].search(/\S/))
  }
  return found.sort((a, b) => a.line - b.line || a.column - b.column)
}

/**
 * Check how a project loads the library's stylesheets. There are two routes and a project takes one: all of
 * `@master/ui` from one stylesheet, or one module import per stylesheet. A CSS `@import` is an include, so a
 * stylesheet imported by two files, or by the whole library and again on its own, is delivered twice, and which
 * copy comes last differs from page to page. A bundler loads a module import once.
 * @param {{ file: string, imports: LibraryImport[] }[]} files Every file of the project that imports the library.
 * @param {{ entry?: string }} [options]
 *   entry: the project's own entry, written by `master-ui init`. It stands for the whole library and is the one
 *   stylesheet that imports the others.
 * @returns {{ file: string, diagnostics: Diagnostic[] }[]}
 */
export function checkImports(files, options = {}) {
  /** @type {Map<string, Diagnostic[]>} */
  const reported = new Map()
  const report = (/** @type {string} */ file, /** @type {LibraryImport} */ { line, column }, /** @type {Omit<Diagnostic, 'line' | 'column'>} */ diagnostic) => {
    reported.set(file, [...reported.get(file) ?? [], { ...diagnostic, line, column }])
  }
  const isEntry = (/** @type {string} */ file) => options.entry !== undefined && file.replaceAll('\\', '/') === options.entry.replaceAll('\\', '/').replace(/^\.\//, '')
  // The project's entry is the whole library when it imports the library's stylesheets.
  const whole = files.flatMap(({ file, imports: found }) => isEntry(file)
    ? found.filter(item => item.scope === 'stylesheet' && item.from === 'css').slice(0, 1).map(item => ({ file, item }))
    : found.filter(item => item.scope === 'library').map(item => ({ file, item })))

  for (const { file, imports: found } of files) {
    if (isEntry(file)) continue
    const single = found.filter(item => item.scope === 'stylesheet')
    for (const item of single.filter(item => item.from === 'css')) {
      report(file, item, { code: 'stylesheet-import', severity: 'error', message: `"${item.specifier}" is imported with a CSS @import in ${file}. A CSS @import includes the file again in every stylesheet that names it. Import it from the module that renders the component: import '${item.specifier}'.` })
    }
    const modules = single.filter(item => item.from === 'script')
    if (whole.length && modules.length) {
      const more = modules.length > 1 ? ` (and ${modules.length - 1} more in this file)` : ''
      report(file, modules[0], { code: 'mixed-imports', severity: 'error', message: `"${modules[0].specifier}" is imported on its own${more}, and ${whole[0].file} imports all of Master UI, so the stylesheet is delivered twice. Take one route: all of '@master/ui' from one stylesheet, or one module import per stylesheet.` })
    }
  }
  if (whole.length > 1) {
    for (const { file, item } of whole) {
      const others = [...new Set(whole.filter(other => other.item !== item).map(other => other.file))]
      report(file, item, { code: 'repeated-import', severity: 'warning', message: `All of Master UI is imported here and in ${others.join(', ')}. Two imports that reach the same page deliver it twice: import it from one stylesheet.` })
    }
  }
  return [...reported].map(([file, diagnostics]) => ({ file, diagnostics: diagnostics.sort((a, b) => a.line - b.line || a.column - b.column) }))
}

/**
 * @typedef {{ property: string, value: string, line: number, column: number }} Declaration
 * @typedef {{ selectors: string[], declarations: Declaration[], applies: { name: string, line: number, column: number }[], conditions: string[], line: number, column: number }} StyleRule
 *   selectors: the selector list with nesting resolved, `&` replaced by the rule it is nested in.
 *   applies: the mixins the rule brings in with `@apply`.
 *   conditions: the at-rules it stands in, the outermost first, such as `@media print`.
 * @typedef {{ rules: StyleRule[], mixins: Map<string, Declaration[]> }} Styles
 */

/** At-rules whose block holds rules or declarations of the rule around it. Every other block is not read. */
const transparentAt = new Set(['media', 'supports', 'container', 'layer', 'scope', 'starting-style', 'document'])
/** Wrappers a framework puts around a selector: what is inside them is the selector. */
const wrappers = /:(?:global|local|deep)\(|::v-deep\(/g

/** Split at commas that are not inside parentheses, brackets or strings. */
function list(/** @type {string} */ text) {
  const parts = []
  let depth = 0
  let start = 0
  for (let at = 0; at < text.length; at++) {
    const char = text[at]
    if (char === '"' || char === '\'') {
      for (at++; at < text.length && text[at] !== char; at++) if (text[at] === '\\') at++
    } else if (char === '(' || char === '[') depth++
    else if (char === ')' || char === ']') depth--
    else if (char === ',' && depth === 0) {
      parts.push(text.slice(start, at))
      start = at + 1
    }
  }
  parts.push(text.slice(start))
  return parts.map(part => part.trim().replace(/\s+/g, ' ')).filter(Boolean)
}

/** A nested selector list with `&` replaced by the rule around it, and a bare one read as its descendant. */
function nest(/** @type {string[]} */ parents, /** @type {string} */ prelude) {
  const children = list(prelude)
  if (!parents.length) return children.map(child => child.replaceAll('&', ':root'))
  return children.flatMap(child => parents.map(parent => child.includes('&') ? child.replaceAll('&', parent) : `${parent} ${child}`)).slice(0, 64)
}

/** The last compound of a selector: the element a rule styles, with what it is inside of left out. */
export function subject(/** @type {string} */ selector) {
  const text = selector.trim()
  let depth = 0
  let start = 0
  for (let at = 0; at < text.length; at++) {
    const char = text[at]
    if (char === '"' || char === '\'') {
      for (at++; at < text.length && text[at] !== char; at++) if (text[at] === '\\') at++
    } else if (char === '(' || char === '[') depth++
    else if (char === ')' || char === ']') depth--
    else if (depth === 0 && (char === '>' || char === '+' || char === '~' || /\s/.test(char))) start = at + 1
  }
  return text.slice(start).trim()
}

/**
 * The classes a compound selects by: those inside `:not()`, `:has()` and an attribute selector are conditions
 * on the element, not what it is, so they are left out. `:is()`, `:where()` and a framework's `:global()` stay.
 */
export function compoundClasses(/** @type {string} */ compound) {
  let text = compound.replace(wrappers, '(')
  const drop = (/** @type {RegExp} */ opening) => {
    for (let match = opening.exec(text); match; match = opening.exec(text)) {
      let depth = 0
      let at = match.index + match[0].length - 1
      for (; at < text.length; at++) {
        if (text[at] === '(' || text[at] === '[') depth++
        else if ((text[at] === ')' || text[at] === ']') && --depth === 0) break
      }
      text = `${text.slice(0, match.index)}${text.slice(at + 1)}`
      opening.lastIndex = 0
    }
  }
  drop(/\[/g)
  drop(/:(?:not|has)\(/g)
  return [...text.matchAll(/\.(-?[_a-zA-Z][\w-]*)/g)].map(match => match[1])
}

/**
 * Read the rules of a stylesheet, or of the `<style>` elements of a template, with their nesting resolved,
 * and the mixins it defines. Comments are skipped, `@media`, `@supports`, `@container`, `@layer` and the like
 * are read through, and blocks that hold no rules of the page (`@keyframes`, `@font-face`, `@theme`) are not read.
 * @param {string} source
 * @param {string} file Its name: the extension says whether it is a stylesheet or markup with `<style>` in it.
 * @returns {Styles}
 */
export function styles(source, file) {
  /** @type {Styles} */
  const result = { rules: [], mixins: new Map() }
  let text = stylesheetFile.test(file) ? source : styleBlockFile.test(file)
    ? source.replace(/(<style\b[^>]*>)([\s\S]*?)(<\/style>)|[^\n]/gi, (whole, open, body) => body === undefined ? ' ' : `${blank(open)}${body}${blank('</style>')}`)
    : ''
  if (!text.trim()) return result
  text = text.replace(/\/\*[\s\S]*?\*\//g, blank)
  if (!/\.css$/i.test(file)) text = text.replace(/(^|\s)\/\/.*$/gm, (whole, before) => `${before}${blank(whole.slice(before.length))}`)
  const starts = [0]
  for (let at = text.indexOf('\n'); at !== -1; at = text.indexOf('\n', at + 1)) starts.push(at + 1)
  const position = (/** @type {number} */ at) => {
    let low = 0
    let high = starts.length - 1
    while (low < high) {
      const middle = (low + high + 1) >> 1
      if (starts[middle] <= at) low = middle
      else high = middle - 1
    }
    return { line: low + 1, column: at - starts[low] + 1 }
  }

  /** @typedef {{ kind: 'rule' | 'at' | 'mixin' | 'skip', selectors: string[], rule?: StyleRule, mixin?: Declaration[], condition?: string, at: number }} Block */
  /** @type {Block[]} */
  const stack = []
  const selectors = () => stack.at(-1)?.selectors ?? []
  /** The rule a declaration belongs to: the one open, or one made for the block of an at-rule inside it. */
  const owner = () => {
    const open = stack.at(-1)
    if (!open || open.kind === 'skip') return undefined
    if (open.kind === 'mixin') return open
    if (!open.selectors.length) return undefined
    if (!open.rule) open.rule = { selectors: open.selectors, declarations: [], applies: [], conditions: stack.flatMap(block => block.condition ?? []), ...position(open.at) }
    if (!result.rules.includes(open.rule)) result.rules.push(open.rule)
    return open
  }
  const statement = (/** @type {number} */ from, /** @type {number} */ to) => {
    const raw = text.slice(from, to)
    const offset = from + raw.search(/\S|$/)
    const body = raw.trim()
    if (!body) return
    if (body.startsWith('@apply')) {
      const open = owner()
      if (open?.rule) for (const name of body.slice(6).trim().split(/\s+/).filter(word => word.startsWith('--'))) open.rule.applies.push({ name, ...position(offset) })
      return
    }
    if (body.startsWith('@')) return
    const colon = body.indexOf(':')
    if (colon <= 0) return
    const property = body.slice(0, colon).trim()
    if (!/^(?:--|-?[a-zA-Z])[\w-]*$/.test(property)) return
    const open = owner()
    if (!open) return
    /** @type {Declaration} */
    const declaration = { property: property.startsWith('--') ? property : property.toLowerCase(), value: body.slice(colon + 1).trim(), ...position(offset) }
    if (open.mixin) open.mixin.push(declaration)
    else open.rule?.declarations.push(declaration)
  }

  let from = 0
  let parens = 0
  for (let at = 0; at < text.length; at++) {
    const char = text[at]
    if (char === '"' || char === '\'') {
      for (at++; at < text.length && text[at] !== char && text[at] !== '\n'; at++) if (text[at] === '\\') at++
    } else if (char === '(') parens++
    else if (char === ')') parens = Math.max(0, parens - 1)
    else if (parens) continue
    else if (char === ';') {
      statement(from, at)
      from = at + 1
    } else if (char === '{') {
      const prelude = text.slice(from, at).trim()
      const start = from + text.slice(from, at).search(/\S|$/)
      const outer = stack.at(-1)
      if (outer?.kind === 'skip' || outer?.kind === 'mixin') stack.push({ kind: 'skip', selectors: [], at: start })
      else if (prelude.startsWith('@')) {
        const name = /^@([\w-]+)/.exec(prelude)?.[1] ?? ''
        if (name === 'mixin') {
          const declarations = /** @type {Declaration[]} */ ([])
          const mixin = /^@mixin\s+(--[\w-]+)/.exec(prelude)?.[1]
          if (mixin) result.mixins.set(mixin, declarations)
          stack.push({ kind: 'mixin', selectors: [], mixin: declarations, at: start })
        } else if (transparentAt.has(name)) stack.push({ kind: 'at', selectors: selectors(), condition: prelude, at: start })
        else stack.push({ kind: 'skip', selectors: [], at: start })
      } else stack.push({ kind: 'rule', selectors: nest(selectors(), prelude), at: start })
      from = at + 1
    } else if (char === '}') {
      statement(from, at)
      stack.pop()
      from = at + 1
    }
  }
  return result
}

/**
 * For each class of the project's own, the classes of components it shares an element with in markup:
 * `class="btn action-outline"` makes a rule for `.action-outline` a rule for the button.
 * A class on one side of a conditional is not beside a component named on the other side
 * (`open ? "day day-open" : "schedule-event"`), and a utility is no class of the project's: a rule the project
 * writes for one (`.font-mono { … }`) is a rule for the utility, wherever it is used.
 * @param {Element[][]} documents The elements of each markup file.
 * @param {ReturnType<typeof createIndex>} index
 * @param {(className: string) => boolean} [utility] Whether a class is a utility, as `check` is told with `knows`.
 */
export function beside(documents, index, utility) {
  /** @type {Map<string, Set<string>>} */
  const found = new Map()
  for (const elements of documents) {
    for (const element of elements) {
      const library = element.classes.filter(name => {
        const contract = index.classes.get(name)?.contract
        return contract && contract.tier !== 'layout'
      })
      if (!library.length) continue
      for (const name of element.classes) {
        if (index.classes.has(name) || utility?.(name)) continue
        const near = library.filter(known => together(element, name, known))
        if (!near.length) continue
        const set = found.get(name) ?? new Set()
        for (const known of near) set.add(known)
        found.set(name, set)
      }
    }
  }
  return found
}

/** The pseudo-element a compound selects, such as `before` in `.segmented::before`, or an empty string. */
export function pseudoElement(/** @type {string} */ compound) {
  let depth = 0
  for (let at = 0; at < compound.length; at++) {
    const char = compound[at]
    if (char === '(' || char === '[') depth++
    else if (char === ')' || char === ']') depth--
    else if (depth === 0 && char === ':') {
      const legacy = /^:(before|after|first-line|first-letter)\b/.exec(compound.slice(at))
      if (compound[at + 1] === ':') return /^::([\w-]+)/.exec(compound.slice(at))?.[1] ?? ''
      if (legacy) return legacy[1]
    }
  }
  return ''
}

/** A property in logical terms, so `padding-left` and `padding-inline-start` are one. */
const logical = (/** @type {string} */ property) => property
  .replace(/^border-(top|bottom)-(left|right)-radius$/, (whole, block, inline) => `border-${block === 'top' ? 'start' : 'end'}-${inline === 'left' ? 'start' : 'end'}-radius`)
  .replace(/^(padding|margin|inset|border)-(top|bottom|left|right)(?=$|-)/, (whole, box, side) => `${box}-${{ top: 'block-start', bottom: 'block-end', left: 'inline-start', right: 'inline-end' }[/** @type {'top'} */ (side)]}`)
  .replace(/^(top|bottom|left|right)$/, side => `inset-${{ top: 'block-start', bottom: 'block-end', left: 'inline-start', right: 'inline-end' }[/** @type {'top'} */ (side)]}`)

/** Whether one property sets what another does: they are one, or one is the shorthand of the other. */
export function overlaps(/** @type {string} */ a, /** @type {string} */ b) {
  if (a === 'all' || b === 'all') return true
  const covers = (/** @type {string} */ wide, /** @type {string} */ narrow) => {
    if (wide === narrow) return true
    if (wide === 'border-radius') return /^border-[a-z-]*radius$/.test(narrow)
    if (/radius$/.test(wide) !== /radius$/.test(narrow)) return false
    if (narrow.startsWith(`${wide}-`)) return true
    if (wide === 'font') return narrow === 'line-height'
    // border-color covers the color of every side, and the same for style and width.
    const part = /^border-(color|style|width)$/.exec(wide)?.[1]
    return Boolean(part && narrow.startsWith('border-') && narrow.endsWith(`-${part}`))
  }
  const [x, y] = [logical(a), logical(b)]
  return covers(x, y) || covers(y, x)
}

/**
 * What the library's stylesheets declare on each class: the properties of every rule whose element has the
 * class, under any state, with what its mixins bring in. A pseudo-element is its own entry, `segmented::before`.
 * @param {Styles[]} stylesheets The library's stylesheets, read by `styles()`.
 * @param {Map<string, Declaration[]>} [mixins] The theme's mixins.
 */
export function declared(stylesheets, mixins = new Map()) {
  /** @type {Map<string, Set<string>>} */
  const found = new Map()
  for (const { rules } of stylesheets) {
    for (const rule of rules) {
      // A property the component hands to its context (`font: inherit`) is not one it draws.
      const properties = [...rule.declarations, ...rule.applies.flatMap(apply => mixins.get(apply.name) ?? [])].filter(declaration => !/^(?:inherit|unset|revert|revert-layer)$/i.test(declaration.value)).map(declaration => declaration.property)
      if (!properties.length) continue
      for (const selector of rule.selectors) {
        const compound = subject(selector)
        const pseudo = pseudoElement(compound)
        for (const name of compoundClasses(compound)) {
          const key = pseudo ? `${name}::${pseudo}` : name
          const set = found.get(key) ?? new Set()
          for (const property of properties) set.add(property)
          found.set(key, set)
        }
      }
    }
  }
  return found
}

/**
 * What the library's stylesheets take off the page at times: the selectors of their rules that say `display: none`,
 * for a width, a state or what is around, each with the classes of the element it picks. One that asks for `hidden`
 * is left out, and one for a page without scripts or on paper.
 * @param {Styles[]} stylesheets The library's stylesheets, read by `styles()`.
 */
export function leaving(stylesheets) {
  /** @type {Map<string, { names: string[], selector: string }>} */
  const found = new Map()
  for (const { rules } of stylesheets) {
    for (const rule of rules) {
      if (!rule.declarations.some(declaration => declaration.property === 'display' && declaration.value === 'none')) continue
      if (rule.conditions.some(condition => /\bscripting\s*:\s*none\b|\bprint\b/.test(condition))) continue
      for (const selector of rule.selectors) {
        const compound = subject(selector)
        const names = compoundClasses(compound)
        if (names.length && !pseudoElement(compound) && !compound.includes('[hidden')) found.set(selector, { names, selector })
      }
    }
  }
  return [...found.values()]
}

/** What a reader or a script changes about an element, where a selector asks for it. What `:not()` holds is left out before. */
const answered = /:(?:hover|active|focus(?:-visible|-within)?|checked|indeterminate|disabled|user-invalid|open|popover-open)(?![\w-])|\[\s*(?:aria-(?:busy|checked|current|disabled|expanded|invalid|pressed|selected)|open)\b[^\]]*\]/g

/** A compound without what it asks not to be there: the text of each `:not()`, brackets inside it included. */
function unnegated(/** @type {string} */ compound) {
  let text = compound
  for (let at = text.indexOf(':not('); at !== -1; at = text.indexOf(':not(')) text = text.slice(0, at) + text.slice(closed(text, at + 4) + 1)
  return text
}

/**
 * What the library's components change about themselves as they are used: each rule for a state of an element, with
 * the states it asks for and the properties it sets there, those of its mixins included.
 * @param {Styles[]} stylesheets The library's stylesheets, read by `styles()`.
 * @param {Map<string, Declaration[]>} [mixins] The theme's mixins.
 */
export function answering(stylesheets, mixins = new Map()) {
  /** @type {{ selector: string, names: string[], states: string[], properties: Set<string> }[]} */
  const found = []
  for (const { rules } of stylesheets) {
    for (const rule of rules) {
      // A system's own palette, a printed page and a page without scripts are none of a component's states.
      if (rule.conditions.some(condition => /\bforced-colors\s*:\s*active\b|\bscripting\s*:\s*none\b|\bprint\b/.test(condition))) continue
      const properties = new Set([...rule.declarations, ...rule.applies.flatMap(apply => mixins.get(apply.name) ?? [])].map(declaration => declaration.property))
      if (!properties.size) continue
      for (const selector of rule.selectors) {
        const compound = subject(selector)
        const names = compoundClasses(compound)
        const states = [...new Set(unnegated(compound).match(answered) ?? [])]
        if (names.length && states.length && !pseudoElement(compound)) found.push({ selector, names, states, properties })
      }
    }
  }
  return found
}

/**
 * The classes whose corner other corners are measured from, each with the custom property its corner is made of: a
 * part's (`card-media` is as round as the card less its inset), or its own, which a holder sets to nest it (`btn` in
 * an `alert`). A corner nothing else goes by is left out.
 * @param {Styles[]} stylesheets The library's stylesheets, read by `styles()`.
 * @param {Contract[]} contracts The library's contracts: a property is named only where the component publishes it.
 */
export function nesting(stylesheets, contracts) {
  const published = new Map(contracts.flatMap(contract => contract.classes.map(entry => [entry.name, new Set(/** @type {any[]} */ (contract.properties ?? []).map(property => property.name))])))
  /** @type {Map<string, { property: string, alone: boolean }>} */
  const made = new Map()
  /** @type {{ names: string[], held: boolean, pseudo: boolean, reads: Set<string>, sets: Set<string> }[]} */
  const uses = []
  for (const { rules } of stylesheets) {
    for (const rule of rules) {
      const corner = rule.declarations.find(declaration => declaration.property === 'border-radius')
      const property = /var\(\s*(--[\w-]*radius[\w-]*)/.exec(corner?.value ?? '')?.[1]
      const reads = new Set(rule.declarations.flatMap(({ value }) => [...value.matchAll(/var\(\s*(--[\w-]+)/g)].map(match => match[1])))
      const sets = new Set(rule.declarations.map(declaration => declaration.property))
      for (const selector of rule.selectors) {
        const compound = subject(selector)
        const names = compoundClasses(compound)
        const pseudo = Boolean(pseudoElement(compound))
        uses.push({ names, held: compound !== selector.trim(), pseudo, reads, sets })
        if (!property || pseudo) continue
        // A surface's corner is the theme's, which a tray adds its inset to.
        for (const name of names) if (!made.has(name) && (property === '--radius-surface' || published.get(name)?.has(property))) made.set(name, { property, alone: /^(?:calc\(\s*)?var\(\s*--[\w-]+\s*\)(?:\s*\*\s*var\(\s*--corner-scale\s*\)\s*\))?$/.test(corner?.value ?? '') })
      }
    }
  }
  return new Map([...made].filter(([name, { property }]) => uses.some(use => (use.reads.has(property) && (use.pseudo || !use.names.includes(name))) || (use.sets.has(property) && use.held && use.names.includes(name)))))
}

/**
 * The classes whose stylesheet tunes the icon they hold: the ones that declare `--icon-size` or `--icon-color`.
 * @param {Map<string, Set<string>>} found What `declared()` read in the library's stylesheets.
 */
export function iconHolders(found) {
  return new Set([...found].filter(([name, properties]) => !name.includes('::') && name !== 'icon' && (properties.has('--icon-size') || properties.has('--icon-color'))).map(([name]) => name))
}

/**
 * What a component draws: its face, its edge, its shadow, its corners, its type and its padding. Where it stands
 * and how much room it takes (margin, position, size, the grid and flex it sits in, display) are the page's.
 */
const drawn = /^(?:color|background(?:-.+)?|border(?:-(?!collapse$|spacing$).+)?|outline(?:-.+)?|box-shadow|text-shadow|opacity|filter|backdrop-filter|mix-blend-mode|fill|stroke(?:-.+)?|accent-color|corner-(?:[a-z-]+-)?shape|font(?:-.+)?|letter-spacing|line-height|text-transform|text-decoration(?:-.+)?|-webkit-text-stroke(?:-.+)?|padding(?:-.+)?|content|all|appearance|-webkit-appearance|mask(?:-.+)?|-webkit-mask(?:-.+)?)$/
const edge = /^(?:border(?:-(?!collapse$|spacing$).+)?|outline(?:-.+)?|box-shadow)$/
/** Library mixins that draw a surface; a rule of the project's own that applies one makes a surface by hand. */
const surfaceMixin = /^--surface-/
/** The faces the default theme draws from more than one token: the first is the one a project reaches for. */
const faces = [
  ['--color-surface-raised', '--color-surface-raised-low'],
  ['--color-surface-inverse', '--color-surface-inverse-high', '--color-surface-inverse-low'],
  ['--color-ink-high', '--color-ink-low'],
  ['--color-ink-high-hover', '--color-ink-low-hover'],
  ['--color-thumb-high', '--color-thumb-low'],
  ['--color-thumb-on-high', '--color-thumb-on-low'],
]

/**
 * The tokens a theme's `--scope` mixin reads and does not declare: what a region sets for a scope to work out again.
 * @param {Declaration[]} mixin The declarations of the theme's `--scope` mixin, as `styles()` read them.
 */
export function scopeReads(mixin) {
  const made = new Set(mixin.map(declaration => declaration.property))
  return new Set(mixin.flatMap(declaration => [...declaration.value.matchAll(/var\(\s*(--[\w-]+)/g)].map(match => match[1])).filter(name => !made.has(name)))
}

/**
 * The tokens the theme's `--scope` mixin declares: its shadows and aliases. A rule that declares every one of
 * them itself is a theme of its own, such as a header shared by apps on different themes, and needs no scope.
 *
 * @param {{ property: string, value: string }[]} mixin The declarations of the theme's `--scope` mixin.
 */
export function scopeMakes(mixin) {
  return new Set(mixin.map(declaration => declaration.property))
}

/**
 * Check the project's own stylesheets, and the `<style>` of its templates, against the components they style.
 *
 * - `material-override`: a rule whose element is a component (one of its classes, or a class of the project's
 *   own that shares an element with one in markup) and that redeclares what the component's stylesheet draws
 *   there (its face, edge, shadow, corners, type or padding), applies a mixin of the library to it, or sets a
 *   custom property the library keeps internal. A project rule may set tokens, public custom properties and
 *   where a component stands; anything else is an untracked fork. With `strict` it is an error.
 * - `hand-made-material`: a rule for no component that paints a box with the theme's surface tokens or mixins
 *   and gives it an edge or a corner of its own: a sheet, a tray or a well made by hand. Always a warning.
 * - `unscoped-token`: a rule for a region (a class of the project's own that stands on no component) that sets a
 *   token the theme's shadows and aliases are made of, on an element that is no `scope`. Those tokens were worked
 *   out at the root, so the region's value never reaches a contour drawn through a shadow. A rule that declares
 *   every token the scope would work out is a theme of its own and is not reported. Always a warning.
 * - `half-pair`: a rule that sets the first tone of a face the theme draws from two or three (a raised face from
 *   its high end to its low end) and leaves the others at the theme's, which draws a fall nobody chose. Always a warning.
 * - `unread-contrast`: a rule for a class below the root that sets a token's `-more-contrast` property
 *   (`--color-line-contour-more-contrast`) and not the token. The theme's token reads the property where the theme
 *   declares it, on `:root` and `:host`, so a value set below changes nothing a reader sees. Always a warning.
 *
 * @param {{ file: string, styles: Styles, beside?: Map<string, Set<string>> }[]} files
 *   beside: for a template whose `<style>` is scoped to it (Svelte, Astro, Vue's `scoped`), what `beside()` found
 *   in its own markup; a selector inside `:global()` still reads the project's.
 * @param {ReturnType<typeof createIndex>} index
 * @param {{ beside?: Map<string, Set<string>>, declared?: Map<string, Set<string>>, internal?: Set<string>, mixins?: Iterable<string>, own?: Iterable<string>, scope?: Iterable<string>, scopeMakes?: Iterable<string>, strict?: boolean }} [options]
 *   beside: what `beside()` found in the project's markup.
 *   own: the project's own components, written with a contract of its own: a rule may draw them anywhere.
 *   declared: what `declared()` found in the library's stylesheets. Without it, every property of a material is
 *   taken to redraw the component.
 *   internal: custom properties the library's stylesheets use that are neither a theme token nor listed in a contract.
 *   mixins: the names of the library's mixins; a project mixin of the same name is a theme's recipe.
 *   scope: the tokens the theme's `--scope` mixin reads: what a region sets for a `scope` to work out again.
 *   strict: report a material override as an error.
 * @returns {{ file: string, diagnostics: Diagnostic[] }[]}
 */
export function checkStyles(files, index, options = {}) {
  const mixins = new Map(files.flatMap(({ styles: found }) => [...found.mixins]))
  const library = new Set(options.mixins ?? [])
  const own = new Set(options.own ?? [])
  const reads = new Set(options.scope ?? [])
  const makes = [...options.scopeMakes ?? []]
  /** @type {{ file: string, diagnostics: Diagnostic[] }[]} */
  const results = []
  for (const { file, styles: found, beside: local } of files) {
    /** @type {Diagnostic[]} */
    const diagnostics = []
    for (const rule of found.rules) {
      // A project mixin is judged as if its declarations were written in the rule; one of the library's draws.
      const declarations = [...rule.declarations, ...rule.applies.flatMap(apply => (mixins.get(apply.name) ?? []).map(declaration => ({ ...declaration, line: apply.line, column: apply.column })))]
      const theirs = rule.applies.filter(apply => !mixins.has(apply.name) && (!library.size || library.has(apply.name)))
      const set = new Set(rule.declarations.map(declaration => declaration.property))
      for (const [first, ...others] of faces) {
        const missing = others.filter(name => !set.has(name))
        const at = rule.declarations.find(declaration => declaration.property === first)
        if (!at || !missing.length) continue
        diagnostics.push({
          code: 'half-pair',
          severity: 'warning',
          line: at.line,
          column: at.column,
          message: `"${rule.selectors[0]}" sets ${first} and not ${missing.join(' or ')}. The theme draws that face from one to the other, so it falls from the tone set here to the theme's own. Set ${[first, ...others].join(', ')} together; where the theme makes one of the other, as a flat theme does, a scope on the element works it out and this is nothing to change.`,
        })
      }
      const retuned = reads.size ? rule.declarations.filter(declaration => reads.has(declaration.property)) : []
      // A rule that writes the whole recipe is the theme of its region: nothing is left at the root's value.
      const whole = makes.length > 0 && makes.every(name => declarations.some(declaration => declaration.property === name))
      if (retuned.length && !whole) {
        const region = rule.selectors.find(selector => {
          const names = compoundClasses(subject(selector))
          if (!names.length || names.some(name => index.classes.has(name))) return false
          const near = local && !/:global\b/.test(selector) ? local : options.beside
          // Beside a component the rule tunes that component; beside scope the region is one already.
          return !names.some(name => near?.get(name)?.size)
        })
        if (region) {
          const names = [...new Set(retuned.map(declaration => declaration.property))]
          diagnostics.push({
            code: 'unscoped-token',
            severity: 'warning',
            line: retuned[0].line,
            column: retuned[0].column,
            message: `"${region}" sets ${names.join(', ')} for a region, but the theme's shadows and aliases made of ${names.length > 1 ? 'them' : 'it'} were worked out at the root and keep the root's value inside it: a contour drawn through a shadow does not change. Add the scope class to the element that has this class ("master-ui contract scope").`,
          })
        }
      }
      // A token reads its value for more contrast where the theme declares the token: at the root, unless the rule
      // declares the token here too. A class is the region's; `:root`, `:host` and `html` are the root.
      const unread = rule.declarations.filter(declaration => {
        const token = /^(--[\w-]+)-more-contrast$/.exec(declaration.property)?.[1]
        return token && !set.has(token)
      })
      const below = unread.length ? rule.selectors.find(selector => {
        const compound = subject(selector)
        return compoundClasses(compound).length > 0 && !/(?:^|[^\w-])(?::root|:host|html)(?![\w-])/.test(compound)
      }) : undefined
      if (below) {
        const names = [...new Set(unread.map(declaration => declaration.property))]
        const tokens = names.map(name => name.slice(0, -'-more-contrast'.length))
        diagnostics.push({
          code: 'unread-contrast',
          severity: 'warning',
          line: unread[0].line,
          column: unread[0].column,
          message: `"${below}" sets ${names.join(', ')} below the root, where nothing reads ${names.length > 1 ? 'them' : 'it'}: ${tokens.join(', ')} ${tokens.length > 1 ? 'read their' : 'reads its'} value for more contrast where the theme declares ${tokens.length > 1 ? 'them' : 'it'}, on :root and :host, so a reader who asks for more contrast sees no change here. Set ${names.length > 1 ? 'them' : 'it'} on :root, :host under @media (prefers-contrast: more), or declare ${tokens.join(', ')} in this rule as well, reading the property as the theme does.`,
        })
      }
      /** @type {{ component: string, selector: string, drawn?: Set<string> }[]} */
      const targets = []
      let pseudo = true
      let theirOwn = false
      for (const selector of rule.selectors) {
        const compound = subject(selector)
        const element = pseudoElement(compound)
        if (!element) pseudo = false
        const near = local && !/:global\b/.test(selector) ? local : options.beside
        for (const name of compoundClasses(compound)) {
          for (const known of index.classes.has(name) ? [name] : [...near?.get(name) ?? []]) {
            const contract = index.classes.get(known)?.contract
            if (contract && own.has(contract.name)) theirOwn = true
            if (!contract || contract.tier === 'layout' || own.has(contract.name)) continue
            targets.push({ component: contract.name, selector, drawn: options.declared?.get(element ? `${known}::${element}` : known) })
          }
        }
      }
      /** What a contract publishes, to name beside an internal property a rule set instead. */
      const publicOf = (/** @type {string} */ name) => {
        const contract = [...index.classes.values()].find(each => each.contract.name === name)?.contract
        const published = /** @type {any[]} */ (contract?.properties ?? []).map(property => property.name)
        return published.length ? `${name} publishes ${published.join(', ')}` : `${name} publishes no property`
      }
      if (targets.length) {
        const redraws = (/** @type {Declaration} */ declaration) => drawn.test(declaration.property) && targets.some(target => !options.declared || [...target.drawn ?? []].some(property => overlaps(property, declaration.property)))
        const redeclared = declarations.filter(redraws)
        const internal = declarations.filter(declaration => options.internal?.has(declaration.property))
        const first = [...redeclared, ...internal, ...theirs].sort((a, b) => a.line - b.line || a.column - b.column)[0]
        if (!first) continue
        const components = [...new Set(targets.map(target => target.component))]
        const hit = targets.find(target => redeclared.some(declaration => !options.declared || [...target.drawn ?? []].some(property => overlaps(property, declaration.property)))) ?? targets[0]
        const what = [
          redeclared.length ? `redeclares ${[...new Set(redeclared.map(declaration => declaration.property))].join(', ')}` : '',
          internal.length ? `sets the internal ${[...new Set(internal.map(declaration => declaration.property))].join(', ')} (${publicOf(hit.component)})` : '',
          theirs.length ? `applies ${theirs.map(apply => apply.name).join(', ')}` : '',
        ].filter(Boolean).join(', ')
        const more = components.length > 1 ? ` (and ${components.filter(name => name !== hit.component).join(', ')})` : ''
        diagnostics.push({
          code: 'material-override',
          severity: options.strict ? 'error' : 'warning',
          contract: hit.component,
          line: first.line,
          column: first.column,
          message: `"${hit.selector}" ${what}, which ${hit.component}${more} draws itself. A project rule sets a component's tokens, its public custom properties and where it stands, not what it draws: give it the project's material with a token or a public property ("master-ui contract ${hit.component}"), a utility on the one element, or own it ("master-ui own ${hit.component}").`,
        })
        continue
      }
      if (pseudo || theirOwn) continue
      const surface = declarations.find(declaration => /^background(?:-color)?$/.test(declaration.property) && /var\(\s*--color-surface-/.test(declaration.value)) ?? rule.applies.find(apply => surfaceMixin.test(apply.name) && !mixins.has(apply.name))
      const shaped = declarations.some(declaration => edge.test(declaration.property) || /^border(?:-[a-z]+)*-radius$/.test(declaration.property))
      if (surface && shaped) {
        diagnostics.push({
          code: 'hand-made-material',
          severity: 'warning',
          line: surface.line,
          column: surface.column,
          message: `"${rule.selectors[0]}" paints a surface by hand: a face of the theme's surfaces with an edge or a corner of its own. Use the component that has that material (sheet, tray, well, card, or the overlay the box is) with the project's tokens and public properties, or write a component with a contract.`,
        })
      }
    }
    if (diagnostics.length) results.push({ file, diagnostics: diagnostics.sort((a, b) => a.line - b.line || a.column - b.column) })
  }
  return results
}

/**
 * A project with a material of its own adopts each component once: it gives the component the project's face
 * through tokens and public properties, shows it on the project's samples, and lists it in `material.adopted`.
 *
 * - `first-use`: markup uses a component the project has not adopted. An error: design it first.
 * - `unsampled`: an adopted name is no contract, or none of the samples shows a class of it.
 *
 * Layouts own no material and are left out; a component the project wrote itself is its material already.
 * @param {{ file: string, elements: Element[] }[]} files The markup to check; the samples are not among them.
 * @param {ReturnType<typeof createIndex>} index
 * @param {{ adopted: Iterable<string>, own?: Iterable<string>, samples: { file: string, elements: Element[] }[], stylesheets?: string[], config?: { file: string, source: string } }} material
 *   own: the project's own components, adopted by being written.
 *   samples: the files that show the adopted components, with the markup they import.
 *   stylesheets: where the project gives components its face, named in the message.
 *   config: master-ui.json, so an adopted name is reported where it is written.
 * @returns {{ file: string, diagnostics: Diagnostic[] }[]}
 */
export function checkMaterial(files, index, material) {
  const adopted = new Set([...material.adopted, ...material.own ?? []])
  const contracts = new Map([...index.classes.values()].map(({ contract }) => [contract.name, contract]))
  /** @type {{ file: string, diagnostics: Diagnostic[] }[]} */
  const results = []
  for (const { file, elements } of files) {
    /** @type {Diagnostic[]} */
    const diagnostics = []
    const reported = new Set()
    for (const element of elements) {
      for (const name of element.classes) {
        const contract = index.classes.get(name)?.contract
        if (!contract || contract.tier === 'layout' || adopted.has(contract.name) || reported.has(contract.name)) continue
        reported.add(contract.name)
        diagnostics.push({
          code: 'first-use',
          severity: 'error',
          className: name,
          contract: contract.name,
          line: element.line,
          column: element.column,
          message: `${contract.name} is used here for the first time in this project's material. Design it once before using it: read "master-ui contract ${contract.name}", give it the project's face with tokens and its public properties${material.stylesheets?.length ? ` in ${material.stylesheets.join(' or ')}` : ''}, show it in the samples (${material.samples.length ? material.samples[0].file : 'material.samples'}) in each state its contract lists, then add "${contract.name}" to material.adopted in master-ui.json.`,
        })
      }
    }
    if (diagnostics.length) results.push({ file, diagnostics })
  }
  const shown = new Set(material.samples.flatMap(({ elements }) => elements.flatMap(element => element.classes)))
  /** @type {Diagnostic[]} */
  const config = []
  for (const name of material.adopted) {
    const at = material.config ? material.config.source.indexOf(`"${name}"`) : -1
    const place = at === -1 ? { line: 1, column: 1 } : { line: material.config?.source.slice(0, at).split('\n').length ?? 1, column: at - (material.config?.source.lastIndexOf('\n', at) ?? -1) }
    const contract = contracts.get(name)
    if (!contract) config.push({ code: 'unsampled', severity: 'error', contract: name, ...place, message: `"${name}" is in material.adopted but is no contract. Run "master-ui list".` })
    else if (!contract.classes.some(entry => shown.has(entry.name))) {
      config.push({ code: 'unsampled', severity: 'error', contract: name, ...place, message: `${name} is adopted, but no sample shows it. Show it in ${material.samples.length ? material.samples.map(sample => sample.file).slice(0, 2).join(' or ') : 'the files material.samples names'}, in each state its contract lists, so the project's face of it is seen in one place.` })
    }
  }
  if (config.length) results.push({ file: material.config?.file ?? 'master-ui.json', diagnostics: config })
  return results
}
