/**
 * The classes a project has besides the library's: Master CSS utilities, in the syntax they are written in.
 *
 * A class nothing defines draws nothing, and nothing says so: the build passes, the type check passes, and the
 * page falls apart. The checker asks what the project knows, and `suggest()` says what a class that is no utility
 * was probably meant to be, tried against that same knowledge.
 */

/**
 * The pseudo-classes and pseudo-elements of CSS. A utility takes any word after a colon as one, so `flex:col`
 * compiles to `.flex\:col:col { display: flex }`, which a browser drops: the word has to be a real one. Those of a
 * printed page (`:first`, `:left`) are none of an element's.
 */
const pseudos = new Set(`active active-view-transition active-view-transition-type any-link autofill buffering checked closed
  current default defined dir disabled empty enabled first-child first-of-type focus focus-visible focus-within fullscreen
  future has has-slotted heading host host-context hover in-range indeterminate interest-source interest-target invalid is lang
  last-child last-of-type link local-link modal muted not nth-child nth-col nth-last-child nth-last-col nth-last-of-type
  nth-of-type only-child only-of-type open optional out-of-range past paused picture-in-picture placeholder-shown playing
  popover-open read-only read-write required root scope seeking stalled state target target-after target-before
  target-current target-within user-invalid user-valid valid visited volume-locked where xr-overlay
  after backdrop before checkmark column cue cue-region details-content file-selector-button first-letter first-line
  grammar-error highlight interest-button marker part picker picker-icon placeholder scroll-button scroll-marker
  scroll-marker-group search-text selection slotted spelling-error target-text view-transition view-transition-group
  view-transition-group-children view-transition-image-pair view-transition-new view-transition-old`.split(/\s+/))

/** States another dialect shortens. */
const states = { first: 'first-child', last: 'last-child', only: 'only-child', odd: 'nth-child(odd)', even: 'nth-child(even)' }

/** What stands outside parentheses in a class: its utility, then its states and conditions. */
export function outside(/** @type {string} */ name) {
  let depth = 0
  let text = ''
  for (const char of name) {
    if (char === '(' || char === '[' || char === '{') depth++
    if (depth === 0) text += char
    if (char === ')' || char === ']' || char === '}') depth--
  }
  return text
}

/** A size named inside a condition without its dashes, `@container(sm)`: a feature CSS has not, so it is never met. */
const unnamed = /@(container|media)\(((?:max-)?\d?(?:xs|sm|md|lg|xl))\)/

/** Whether every state a class names is one CSS has, and no condition asks for a size by a bare name. */
export const hasRealStates = (/** @type {string} */ name) =>
  !unnamed.test(name) && [...outside(name).matchAll(/::?([a-z][a-z-]*)/g)].every(([, state]) => pseudos.has(state))

/** The properties a page is laid out and drawn with: what may be written as a declaration, `(property:value)`. */
const declarable = new Set(`align-content align-items align-self animation appearance aspect-ratio backdrop-filter background background-color
  background-image background-position background-repeat background-size block-size border border-block border-bottom border-collapse border-color
  border-inline border-left border-radius border-right border-style border-top border-width bottom box-shadow box-sizing break-inside caret-color
  clip-path color color-scheme column-count column-gap columns container-name container-type content cursor direction display fill filter flex flex-basis
  flex-direction flex-flow flex-grow flex-shrink flex-wrap float font font-family font-feature-settings font-size font-style font-variant-numeric
  font-weight gap grid grid-area grid-auto-columns grid-auto-flow grid-auto-rows grid-column grid-row grid-template grid-template-areas
  grid-template-columns grid-template-rows height hyphens inline-size inset inset-block inset-inline isolation justify-content justify-items justify-self left
  letter-spacing line-height list-style list-style-type margin margin-block margin-block-end margin-block-start margin-bottom margin-inline
  margin-inline-end margin-inline-start margin-left margin-right margin-top mask max-block-size max-height max-inline-size max-width min-block-size
  min-height min-inline-size min-width mix-blend-mode object-fit object-position opacity order outline outline-offset overflow overflow-wrap overflow-x
  overflow-y overscroll-behavior padding padding-block padding-block-end padding-block-start padding-bottom padding-inline padding-inline-end
  padding-inline-start padding-left padding-right padding-top place-content place-items place-self pointer-events position resize right rotate row-gap
  scale scroll-behavior scroll-margin scroll-margin-top scroll-padding scroll-snap-align scroll-snap-type scrollbar-gutter scrollbar-width stroke
  tab-size table-layout text-align text-decoration text-indent text-overflow text-transform text-wrap top touch-action transform transform-origin
  transition translate user-select vertical-align view-transition-name visibility white-space width will-change word-break writing-mode z-index`.split(/\s+/))

/** The property a short name stands for, where the declaration is the way to write the value. */
const properties = {
  w: 'width', h: 'height', 'min-w': 'min-width', 'min-h': 'min-height', 'max-w': 'max-width', 'max-h': 'max-height',
  p: 'padding', px: 'padding-inline', py: 'padding-block', pt: 'padding-top', pb: 'padding-bottom', pl: 'padding-left', pr: 'padding-right',
  m: 'margin', mx: 'margin-inline', my: 'margin-block', mt: 'margin-top', mb: 'margin-bottom', ml: 'margin-left', mr: 'margin-right',
  fg: 'color', text: 'font-size', font: 'font-weight', bg: 'background', d: 'display', z: 'z-index', aspect: 'aspect-ratio', ratio: 'aspect-ratio',
  ai: 'align-items', ac: 'align-content', as: 'align-self', jc: 'justify-content', ji: 'justify-items', js: 'justify-self',
  pi: 'place-items', pc: 'place-content', ps: 'place-self', basis: 'flex-basis', grow: 'flex-grow', shrink: 'flex-shrink',
  r: 'border-radius', rounded: 'border-radius', leading: 'line-height', tracking: 'letter-spacing',
  'grid-cols': 'grid-template-columns', 'grid-rows': 'grid-template-rows', 'inset-x': 'inset-inline', 'inset-y': 'inset-block',
}
/** The color of what a short name or a shorthand draws, which is what a color after it sets. */
const colors = { text: 'color', b: 'border-color', border: 'border-color', outline: 'outline-color', 'border-t': 'border-top-color', 'border-b': 'border-bottom-color', 'border-l': 'border-left-color', 'border-r': 'border-right-color' }
/**
 * The words a property takes. The compiler writes whatever stands in the parentheses and a browser drops what it
 * does not know, so a declaration is offered with a word only where the property has that word.
 */
const keywords = Object.fromEntries([
  ['align-content align-items align-self justify-content justify-items justify-self place-content place-items place-self', 'start end center flex-start flex-end stretch baseline normal space-between space-around space-evenly left right auto'],
  ['appearance float clear', 'none auto left right both inline-start inline-end'],
  ['border-style border-top-style border-bottom-style outline-style', 'none solid dashed dotted double hidden'],
  ['border-collapse', 'collapse separate'], ['box-sizing', 'border-box content-box'], ['break-inside', 'auto avoid avoid-page avoid-column'],
  ['cursor', 'auto default none pointer progress wait help text vertical-text move grab grabbing not-allowed no-drop copy alias crosshair cell context-menu col-resize row-resize ew-resize ns-resize nesw-resize nwse-resize zoom-in zoom-out all-scroll'],
  ['direction', 'ltr rtl'], ['display', 'none block inline inline-block flex inline-flex grid inline-grid contents flow-root list-item table table-row table-cell'],
  ['flex-direction', 'row column row-reverse column-reverse'], ['flex-wrap', 'wrap nowrap wrap-reverse'], ['flex', 'none auto'],
  ['font-style', 'normal italic oblique'], ['font-variant-numeric', 'normal tabular-nums proportional-nums lining-nums oldstyle-nums slashed-zero ordinal'], ['font-weight', 'normal bold bolder lighter'],
  ['grid-auto-flow', 'row column dense'], ['hyphens', 'none manual auto'], ['isolation', 'isolate auto'], ['list-style list-style-type', 'none disc circle square decimal'],
  ['mix-blend-mode', 'normal multiply screen overlay darken lighten difference exclusion luminosity'],
  ['object-fit', 'contain cover fill none scale-down'], ['object-position background-position transform-origin', 'center top bottom left right'],
  ['background-repeat', 'repeat no-repeat repeat-x repeat-y round space'], ['background-size', 'auto cover contain'],
  ['overflow overflow-x overflow-y', 'visible hidden clip scroll auto'], ['overflow-wrap', 'normal break-word anywhere'], ['overscroll-behavior', 'auto contain none'],
  ['pointer-events', 'none auto all'], ['position', 'static relative absolute fixed sticky'], ['resize', 'none both horizontal vertical'],
  ['scroll-behavior', 'auto smooth'], ['scroll-snap-align', 'none start end center'], ['scrollbar-width', 'auto thin none'], ['table-layout', 'auto fixed'],
  ['text-align', 'start end left right center justify'], ['text-decoration', 'none underline overline line-through'], ['text-overflow', 'clip ellipsis'],
  ['text-transform', 'none uppercase lowercase capitalize'], ['text-wrap', 'wrap nowrap balance pretty stable'], ['touch-action', 'auto none manipulation pan-x pan-y'],
  ['user-select', 'none auto text all'], ['vertical-align', 'baseline top middle bottom text-top text-bottom sub super'], ['visibility', 'visible hidden collapse'],
  ['white-space', 'normal nowrap pre pre-wrap pre-line break-spaces'], ['word-break', 'normal break-all keep-all break-word auto-phrase'],
  ['width height min-width min-height inline-size block-size flex-basis', 'auto min-content max-content fit-content'], ['max-width max-height max-inline-size max-block-size', 'none min-content max-content fit-content'],
  ['margin margin-inline margin-block margin-top margin-right margin-bottom margin-left inset inset-inline inset-block top right bottom left z-index aspect-ratio', 'auto'],
  ['transition animation transform filter backdrop-filter box-shadow outline border background background-image', 'none'],
].flatMap(([names, words]) => names.split(' ').map(name => [name, new Set(words.split(' '))])))
/** The properties whose value is a number by itself. Any other takes one only when it is 0. */
const counted = new Set(['aspect-ratio', 'column-count', 'columns', 'flex', 'flex-grow', 'flex-shrink', 'font-weight', 'grid-column', 'grid-row', 'line-height', 'opacity', 'order', 'scale', 'tab-size', 'z-index'])

/**
 * The value as the property would read it, or nothing when it would not: another dialect's scale (`opacity-50`,
 * `leading-6`) and its names (`border-gray-200`) are no CSS, and a declaration of them draws nothing or worse.
 * named: it was written as a value and not after a dash, so a name the page gives (`grid-area:main`) is one.
 */
function valued(/** @type {string} */ property, /** @type {string} */ value, named = false) {
  if (/^-?\d*\.?\d+$/.test(value)) {
    const count = Number(value)
    // Written as a value, a number is meant as CSS has it. After a dash it is a step of the other dialect's scale.
    if (property === 'opacity') return count > 1 ? String(count / 100) : value
    if (property === 'scale') return named || value.includes('.') ? value : String(count / 100)
    if (property === 'line-height') return named ? count > 4 ? `${count}px` : value : count > 2.5 ? `${count * 4}px` : value
    return count === 0 || counted.has(property) ? value : undefined
  }
  const fraction = /^(\d+)\/(\d+)$/.exec(value)
  if (fraction) return property === 'aspect-ratio' ? value : /^(?:(?:min-|max-)?(?:width|height)|flex-basis|top|right|bottom|left|inset.*)$/.test(property) ? `${Number((Number(fraction[1]) / Number(fraction[2]) * 100).toFixed(4))}%` : undefined
  // A color is one only where a color is read, and by itself in a shorthand it puts back every other part.
  if (/^(?:#[\da-f]{3,8}|(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color|color-mix|light-dark)\(.*\))$/i.test(value)) return /color$|^(?:background|fill|stroke)$/.test(property) ? value : undefined
  if (/^border(?:-(?:top|right|bottom|left|inline|block))?$/.test(property) && !/[_\s]/.test(value)) return value === 'none' ? value : undefined
  // A length, a function, a color, a string or several words: written as CSS already.
  if (/^[-+.\d]*\d(?:%|[a-z]{1,5})(?:[_,/\s]|$)|[(#_,"']/.test(value)) return value
  return keywords[property]?.has(value) || /^(?:inherit|initial|unset|revert)$/.test(value) || (named && /^(?:grid-area|container-name|view-transition-name|will-change|transition|animation|color|background|background-color|border-color|caret-color|fill|stroke)$/.test(property) && !/-\d+$/.test(value)) ? value : undefined
}

/** The utility a property or a foreign prefix is written as. */
const prefixes = {
  ai: 'items', 'align-items': 'items', jc: 'justify', 'justify-content': 'justify', as: 'self', 'align-self': 'self', ac: 'content', 'align-content': 'content',
  rounded: 'r', 'border-radius': 'r', color: 'fg', text: 'fg', background: 'bg', 'background-color': 'bg', width: 'w', height: 'h', padding: 'p', margin: 'm', ms: 'mxs', me: 'mxe', ps: 'pxs', pe: 'pxe',
  'max-width': 'max-w', 'min-width': 'min-w', 'max-height': 'max-h', 'min-height': 'min-h', 'white-space': 'whitespace', 'user-select': 'select',
  'text-align': 'text', 'flex-direction': 'flex', 'object-fit': 'object', 'font-size': 'text', 'font-weight': 'font', 'line-height': 'leading',
  'letter-spacing': 'tracking', 'col-span': 'grid-col-span', 'row-span': 'grid-row-span', 'line-clamp': 'clamp-lines', lines: 'clamp-lines',
  border: 'b', 'border-t': 'bt', 'border-b': 'bb', 'border-l': 'bl', 'border-r': 'br', 'gap-x': 'col-gap', 'gap-y': 'row-gap',
}
/** Whole classes of another dialect, and what they are here. */
const names = {
  'flex-1': '(flex:1)', 'flex-auto': '(flex:auto)', 'flex-none': '(flex:none)', 'flex-grow': 'grow(1)', 'flex-shrink': 'shrink(1)', grow: 'grow(1)', shrink: 'shrink(1)',
  'flex-grow-0': 'grow(0)', 'flex-shrink-0': 'shrink(0)', 'tabular-nums': '(font-variant-numeric:tabular-nums)', 'aspect-video': '(aspect-ratio:16/9)',
  'aspect-square': '(aspect-ratio:1)', border: 'b(1)', 'border-t': 'bt(1)', 'border-b': 'bb(1)', 'border-l': 'bl(1)', 'border-r': 'br(1)',
  'rounded-full': 'pill', 'visually-hidden': 'sr-only', 'text-ellipsis': 'ellipsis', nowrap: 'whitespace-nowrap', 'text-nowrap': 'whitespace-nowrap',
  'break-words': 'wrap-break-word', 'pointer-events-none': 'pointer-none', 'text-balance': '(text-wrap:balance)', 'text-pretty': '(text-wrap:pretty)',
  'text-base': 'text-md', 'font-normal': 'font-regular', 'h-screen': '(height:100dvh)', 'min-h-screen': '(min-height:100dvh)', 'w-screen': '(width:100vw)', 'list-none': '(list-style:none)', 'cursor-pointer': '(cursor:pointer)',
}
/** Values another dialect writes out or shortens. */
const values = {
  'space-between': 'between', 'space-around': 'around', 'space-evenly': 'evenly', 'flex-start': 'start', 'flex-end': 'end',
  column: 'col', 'column-reverse': 'col-reverse', '100%': 'full', 'fit-content': 'fit', 'max-content': 'max', 'min-content': 'min',
}
/** Utilities whose number is a length. Another dialect counts it in quarters of a rem: `gap-4` is 16 pixels. */
const lengths = /^(?:(?:min|max)-[wh]|[wh]|size-[xy]|[pm](?:[trblxy]|x[se])?|scroll-[pm][trblxy]?|(?:(?:row|col)-)?gap|top|right|bottom|left|inset|basis)$/

/** Utilities whose number is a count, or a width in pixels as another dialect has it too. */
const counts = /^(?:order|grow|shrink|grid-cols|grid-rows|grid-(?:col|row)-span|clamp-lines|b[trblxy]?|outline)$/

const own = (/** @type {Record<string, string>} */ table, /** @type {string} */ key) => Object.hasOwn(table, key) ? table[key] : undefined
/** A length as the number of pixels a functional utility takes. */
const pixels = (/** @type {string} */ value) => {
  const match = /^(-?\d*\.?\d+)(px|rem)$/.exec(value)
  return match ? String(Number((Number(match[1]) * (match[2] === 'rem' ? 16 : 1)).toFixed(3))) : value
}

/**
 * Conditions as they are written here: a comparison names what it compares and its unit, `@container(>=720)` and
 * `@>=720` are `@container(width>=720px)` and `@media(width>=720px)`, and a container's size is a name with dashes.
 */
const compared = (/** @type {string} */ conditions) => conditions
  .replace(/@(?:(container|media)\()?\s*(>=|<=|>|<)\s*(\d*\.?\d+)(px|rem|em)?\)?/g, (_, kind = 'media', sign, size, unit = 'px') => `@${kind}(width${sign}${size}${unit})`)
  .replace(new RegExp(unnamed, 'g'), (_, kind, size) => kind === 'media' ? `@${size}` : `@container(--${size})`)

/** A class as its utility with its states, and the conditions that follow: `h(7rem)` and `@lg`. */
function split(/** @type {string} */ name) {
  let depth = 0
  for (let at = 0; at < name.length; at++) {
    if (name[at] === '(') depth++
    else if (name[at] === ')') depth--
    else if (name[at] === '@' && depth === 0 && at > 0) return [name.slice(0, at), name.slice(at)]
  }
  return [name, '']
}

/** Other ways to write one utility, the likeliest first. */
function* spellings(/** @type {string} */ utility) {
  if (utility.startsWith('text-')) yield `fg-${utility}`
  const whole = own(names, utility)
  if (whole) yield whole
  const bracketed = /^\[([a-z-]+):(.+)\]$/.exec(utility)
  const bracketedValue = bracketed && (bracketed[1].startsWith('--') ? bracketed[2] : valued(bracketed[1], bracketed[2], true))
  if (bracketedValue) yield `(${bracketed[1]}:${bracketedValue})`

  // Written with a value of its own (`w(full)`, `gap:md`, `w-[7rem]`), or as words, where any dash may be the one before the value.
  const written = /^([a-z][a-z-]*?)(?:\((.*)\)|:(?!\[[^\][]*\]$)(.+)|[-:]?\[(.+)\])$/.exec(utility)
  const pairs = written
    ? [[written[1], written[2] ?? written[3] ?? written[4]]]
    : [...utility.matchAll(/-/g)].map(({ index }) => [utility.slice(0, index), utility.slice(index + 1)]).reverse()
  for (const [key, value] of pairs) {
    if (!key || !value) continue
    const short = own(values, value) ?? value
    for (const start of new Set([key, own(prefixes, key) ?? key])) {
      yield `${start}-${short}`
      yield `${start}-${value}`
      // A bare number after a dash is a step of a scale, and only where the two are known to agree is it said again.
      const step = !written && /^[\d./]+$/.test(value)
      if (!step || counts.test(start)) yield `${start}(${pixels(value)})`
      else if (lengths.test(start) && /^[\d.]+$/.test(value)) yield `${start}(${Number(value) * 4})`
    }
    // As a declaration, of a property written out or by its short name, when the value is one the property reads.
    // `font` is a shorthand, and one word of it (`font:normal`) would put back every other part.
    const colored = /^#|^[a-z-]+\(/i.test(value) && own(colors, key)
    const property = colored && valued(colored, value) && !/^(?:var|calc|min|max|clamp)\(/.test(value) ? colored : declarable.has(key) && (key !== 'font' || value.includes('_')) ? key : own(properties, key)
    // `text-[var(--x)]` may be a size or a color: nothing says which.
    const css = property && !(key === 'text' && value.startsWith('var(')) && valued(property, value, Boolean(written))
    if (key.startsWith('--')) yield `(${key}:${value})`
    else if (css) yield `(${property}:${css})`
  }
}

/**
 * What a class that nothing defines was probably meant to be.
 * @param {string} name
 * @param {(className: string) => boolean} knows Whether the project defines a class: only one it does is suggested.
 * @returns {string | undefined}
 */
export function suggest(name, knows) {
  // No class anyone writes is as long, and every dash of one is a place to try.
  if (name.length > 200) return undefined
  const real = name.replace(/(?<=[a-z\d)]):(first|last|only|odd|even)(?![\w(-])/g, (_, state) => `:${own(states, state)}`)
  if (real !== name && knows(real)) return real
  const [utility, conditions] = split(name)
  const found = [...new Set([conditions, compared(conditions)])].flatMap(tail => [utility, ...spellings(utility)].map(spelling => spelling + tail)).find(candidate => candidate !== name && knows(candidate))
  if (found) return found
  // One size for both sides is two utilities here.
  if (/^size[-:([]/.test(utility)) {
    const sides = ['w', 'h'].map(side => `${side}${name.slice(4)}`).map(side => knows(side) ? side : suggest(side, knows))
    if (sides.every(Boolean)) return sides.join(' ')
  }
  // Another dialect puts a state and a condition first: `md:hover:flex` is `flex:hover@md` here.
  const leading = /^((?:[a-z][a-z0-9-]*:)+)(.+)$/.exec(name)
  if (!leading) return undefined
  const before = leading[1].slice(0, -1).split(':')
  const state = (/** @type {string} */ word) => own(states, word) ?? (pseudos.has(word) ? word : undefined)
  const tail = [...before.flatMap(word => state(word) ?? []).map(word => `:${word}`), ...before.filter(word => !state(word)).map(word => `@${word}`)].join('')
  return [leading[2], ...spellings(leading[2])].map(spelling => spelling + tail).find(knows)
}
