/**
 * Barcode: writes a value as a Code 128 barcode, one path in one SVG.
 *
 * The value is the root's `data-value`: a parcel's number, a member's card, an asset's tag. The script encodes it as
 * a Code 128 symbol (ISO/IEC 15417) and writes it into the `barcode-code` svg the page holds: the `viewBox`, and one
 * path of every bar. The drawing is in modules, the width of the narrowest bar, with the ten of quiet zone a
 * scanner needs on either side included, so the stylesheet sizes it and nothing is measured. Change `data-value`
 * and the code is written again.
 *
 * Code 128 holds the 128 characters of ASCII in three sets: A has the capitals and the control characters, B the
 * capitals and the small letters, and C two digits to a symbol. The encoder starts in the set, changes set and
 * shifts for one character where that makes the shortest symbol there is, and adds the check symbol. A character
 * outside ASCII is not in any of them and throws a `RangeError` that names it.
 *
 * `barcodeLayout()` returns the same drawing as data, for a server, a template or a framework to write: it reads
 * no element.
 *
 * The function the behavior returns has a `value`: what the code holds. Set it to write another; that dispatches
 * nothing, and it does not write `data-value`. A value that cannot be written throws there too, and the drawing
 * keeps the code it had. Read from the attribute, such a value is reported as an uncaught error is and the drawing
 * is left as it was, so one code that cannot be written does not keep `attach()` from the rest of the page.
 */

/**
 * @typedef {object} BarcodeLayout What the drawing of one code holds.
 * @property {number[]} codes The value of every symbol: the start, the characters and the changes of set, the check and the stop.
 * @property {number} check The check symbol's value, from 0 to 102.
 * @property {number} size How many modules the code is across, without its quiet zones.
 * @property {boolean[]} modules The code from its start to its end: true is a dark module.
 * @property {string} viewBox The drawing's box: the code and ten modules of quiet zone on either side, forty modules tall.
 * @property {string} d Every bar, as the `d` of one path to fill.
 */

/** The light margin a scanner needs before and after a code, in modules. The standard asks for ten. */
const QUIET = 10
/** How tall the drawing is, in modules: the stylesheet makes it forty of its own modules tall, so a module is square. */
const TALL = 40

/**
 * The 107 symbols of the standard, by value: the widths in modules of a bar, a space, a bar and so on. Each is eleven
 * modules across; the last, the stop, is thirteen and ends with a bar.
 */
const SYMBOLS = (
  '212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 ' +
  '221312 231212 112232 122132 122231 113222 123122 123221 223211 221132 ' +
  '221231 213212 223112 312131 311222 321122 321221 312212 322112 322211 ' +
  '212123 212321 232121 111323 131123 131321 112313 132113 132311 211313 ' +
  '231113 231311 112133 112331 132131 113123 113321 133121 313121 211331 ' +
  '231131 213113 213311 213131 311123 311321 331121 312113 312311 332111 ' +
  '314111 221411 431111 111224 111422 121124 121421 141122 141221 112214 ' +
  '112412 122114 122411 142112 142211 241211 221114 413111 241112 134111 ' +
  '111242 121142 121241 114212 124112 124211 411212 421112 421211 212141 ' +
  '214121 412121 111143 111341 131141 114113 114311 411113 411311 113141 ' +
  '114131 311141 411131 211412 211214 211232 2331112'
).split(' ')

const STOP = 106
/** One character from the other of sets A and B, without changing set. */
const SHIFT = 98

/** @typedef {'A' | 'B' | 'C'} CodeSet */
/** @type {Record<CodeSet, number>} The symbol a code opens with, by the set it opens in. */
const START = { A: 103, B: 104, C: 105 }
/** @type {Record<CodeSet, number>} The symbol that changes to a set, in either of the others. */
const CHANGE = { A: 101, B: 100, C: 99 }
/** In the order a tie is settled: B first, as most encoders write, so a code compares with theirs. */
const SETS = /** @type {CodeSet[]} */ (['B', 'A', 'C'])

/**
 * A character's symbol in set A or B, or -1 when the set does not have it. The two share the 64 characters from the
 * space to the underscore; the 32 after them are the control characters in A, and the small letters in B.
 * @param {number} character
 * @param {CodeSet} set
 */
function symbolOf(character, set) {
  if (character >= 32 && character < 96) return character - 32
  if (set === 'A') return character < 32 ? character + 64 : -1
  return character >= 96 && character < 128 ? character - 32 : -1
}

/**
 * The shortest run of symbols that says the characters. It is worked out from the end: at each place, and for each
 * set the code could be in there, the fewest symbols that say the rest.
 * @param {number[]} characters
 * @returns {number[]} The start symbol, then the characters with the changes of set among them.
 */
function symbolsOf(characters) {
  /** @typedef {{ length: number, write: number[], next: number, set: CodeSet } | null} Step The best step from here, and where it leads. */
  /** @type {Record<CodeSet, Step>[]} */
  const steps = []
  const end = characters.length
  /** @param {number} at @param {CodeSet} set */
  const length = (at, set) => at === end ? 0 : steps[at][set]?.length ?? Infinity
  /** @param {number} at */
  const digit = (at) => characters[at] >= 48 && characters[at] <= 57
  for (let at = end - 1; at >= 0; at--) {
    /** @type {Record<CodeSet, Step>} */
    const here = steps[at] = { A: null, B: null, C: null }
    for (const set of SETS) {
      /** @param {number[]} write @param {number} next */
      const offer = (write, next) => {
        const total = write.length + length(next, set)
        if (total < (here[set]?.length ?? Infinity)) here[set] = { length: total, write, next, set }
      }
      if (set === 'C') {
        if (digit(at) && at + 1 < end && digit(at + 1)) offer([(characters[at] - 48) * 10 + characters[at + 1] - 48], at + 2)
        continue
      }
      const own = symbolOf(characters[at], set)
      if (own >= 0) offer([own], at + 1)
      const other = symbolOf(characters[at], set === 'A' ? 'B' : 'A')
      if (other >= 0) offer([SHIFT, other], at + 1)
    }
    // A change of set stays where it is, so it is weighed once every set knows its own best step.
    const own = { ...here }
    for (const set of SETS) {
      for (const to of SETS) {
        const step = own[to]
        if (to !== set && step && step.length + 1 < (here[set]?.length ?? Infinity)) here[set] = { ...step, length: step.length + 1, write: [CHANGE[to], ...step.write] }
      }
    }
  }
  if (!end) return [START.B]
  const first = SETS.reduce((best, set) => length(0, set) < length(0, best) ? set : best)
  const written = [START[first]]
  for (let at = 0, set = first; at < end;) {
    const step = /** @type {NonNullable<Step>} */ (steps[at][set])
    written.push(...step.write)
    at = step.next
    set = step.set
  }
  return written
}

/**
 * The drawing of a value as a Code 128 barcode.
 * @param {string} value What the code holds: characters of ASCII. Anything else throws a RangeError.
 * @returns {BarcodeLayout}
 */
export function barcodeLayout(value) {
  const characters = [...String(value ?? '')].map((character) => {
    const code = /** @type {number} */ (character.codePointAt(0))
    if (code > 127) throw new RangeError(`A Code 128 barcode cannot hold “${character}”: it has the characters of ASCII. Write another value, or a QR code.`)
    return code
  })
  const codes = symbolsOf(characters)
  // The start counts once and every symbol after it as often as its place, modulo 103.
  const check = codes.reduce((sum, code, place) => sum + code * Math.max(1, place), 0) % 103
  codes.push(check, STOP)

  /** @type {boolean[]} */
  const modules = []
  let d = ''
  for (const code of codes) {
    [...SYMBOLS[code]].forEach((width, index) => {
      if (index % 2 === 0) d += `M${QUIET + modules.length} 0h${width}v${TALL}h-${width}z`
      for (let module = Number(width); module > 0; module--) modules.push(index % 2 === 0)
    })
  }
  return { codes, check, size: modules.length, modules, viewBox: `0 0 ${modules.length + QUIET * 2} ${TALL}`, d }
}

const NS = 'http://www.w3.org/2000/svg'

/**
 * Say an error where the page's uncaught errors are read, without stopping what called.
 * @param {unknown} error
 */
function report(error) {
  if (typeof reportError === 'function') reportError(error)
  else setTimeout(() => { throw error })
}

/** @type {WeakMap<Element, AbortController>} */
const attached = new WeakMap()

/**
 * @param {HTMLElement} root The element with the `barcode` class. It holds the `barcode-code` svg the code is written into.
 * @param {{ value?: string }} [options] What the code holds, in place of the root's `data-value`.
 * @returns {(() => void) & { value: string }} Stops following the root's attribute; the drawing stays. Its `value`
 *   is what the code holds.
 */
export function barcode(root, options = {}) {
  attached.get(root)?.abort()
  const controller = new AbortController()
  const { signal } = controller
  attached.set(root, controller)

  /** What the code holds when the root's own attribute is not what says it: the option, or a value set from outside. */
  let given = options.value === undefined ? null : String(options.value)
  const held = () => given ?? root.getAttribute('data-value')

  /** Write the code into the drawing, leaving what is already right, so a code a server drew stays as it is. */
  const draw = () => {
    const svg = root.querySelector('.barcode-code')
    const value = held()
    // Without a value there is nothing to write, and a drawing the page holds is left alone.
    if (!svg || value === null) return
    const layout = barcodeLayout(value)
    if (svg.getAttribute('viewBox') !== layout.viewBox) svg.setAttribute('viewBox', layout.viewBox)
    // In a room too narrow for the code its modules narrow and its bars keep their height.
    if (svg.getAttribute('preserveAspectRatio') !== 'none') svg.setAttribute('preserveAspectRatio', 'none')
    let path = svg.querySelector('path')
    if (!path) {
      path = svg.ownerDocument.createElementNS(NS, 'path')
      svg.append(path)
    }
    if (path.getAttribute('d') !== layout.d) path.setAttribute('d', layout.d)
  }

  /** Write what the attribute says. A value no code holds is the page's to hear of, and stops nothing else. */
  const follow = () => {
    try { draw() } catch (error) { report(error) }
  }

  if (typeof MutationObserver === 'function') {
    // The attribute is the value's home: a page that writes another there has said what the code holds.
    const observer = new MutationObserver((records) => {
      if (records.some((record) => record.attributeName === 'data-value')) given = null
      follow()
    })
    // A drawing the page puts in place of the one before is empty, and is a child of the root. What this writes is
    // inside the drawing, and is not heard.
    observer.observe(root, { attributes: true, attributeFilter: ['data-value'], childList: true })
    signal.addEventListener('abort', () => observer.disconnect())
  }
  signal.addEventListener('abort', () => { if (attached.get(root) === controller) attached.delete(root) })

  follow()

  /** @type {(() => void) & { value: string }} */
  const detach = /** @type {any} */ (() => controller.abort())
  Object.defineProperty(detach, 'value', {
    enumerable: true,
    get: () => held() ?? '',
    set: (/** @type {string} */ next) => {
      const value = String(next ?? '')
      if (value === held()) return
      const before = given
      given = value
      // A value the code cannot hold is refused whole: the drawing keeps the one it had.
      try { draw() } catch (error) {
        given = before
        throw error
      }
    },
  })
  return detach
}
