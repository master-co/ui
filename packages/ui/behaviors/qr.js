/**
 * QR: writes a value as a QR code, one path in one SVG.
 *
 * The value is the root's `data-value`: an address, an `otpauth://` URI, the id of a ticket. The script encodes it
 * as a QR Code Model 2 symbol (ISO/IEC 18004) and writes it into the `qr-code` svg the page holds: the `viewBox`,
 * and one `qr-modules` path of every dark module. The drawing is in modules, four of quiet zone on every side
 * included, so the stylesheet sizes it and nothing is measured or written again when the size changes. Change
 * `data-value` or `data-level` and the code is written again.
 *
 * The encoder takes the smallest of the forty versions that holds the value at its level of error correction
 * (`data-level`: L, M, Q or H; M unless set), in the densest of three modes the whole value allows: digits alone,
 * the forty-five characters of the alphanumeric set (capitals, digits and ` $%*+-./:`), or the bytes of its UTF-8.
 * It adds the Reed–Solomon codewords, lays the eight masks and keeps the one the standard's four penalties score
 * lowest, then writes the format and version information.
 *
 * A `qr-mark` in the root is a picture over the middle of the code. Every module under it is lost to a camera,
 * so with one the code is written at H unless Q is asked for, never lower; the modules under it are left out of
 * the drawing; and the encoder moves up a version until every block of the code has spent at most half of what
 * its error correction can restore on the mark, which leaves the other half for the camera.
 *
 * `qrLayout()` returns the same drawing as data, for a server, a template or a framework to write: it reads no
 * element. A value too long for the largest code at its level throws a `RangeError`.
 *
 * The function the behavior returns has a `value`: what the code holds. Set it to write another; that dispatches
 * nothing, and it does not write `data-value`. A value too long throws there too, and the drawing keeps the code
 * it had. Read from the attribute, such a value is reported as an uncaught error is and the drawing is left as
 * it was, so one code that cannot be written does not keep `attach()` from the rest of the page.
 */

/** @typedef {'L' | 'M' | 'Q' | 'H'} QrLevel How much of a code may be lost and still be read: about 7, 15, 25 and 30 percent. */

/**
 * @typedef {object} QrOptions
 * @property {QrLevel} [level] The level of error correction. `M` by default; with a mark `H`, and never under `Q`.
 * @property {boolean} [mark] A picture stands over the middle of the code: its modules are left out, and the code is as large as that needs.
 */

/**
 * @typedef {object} QrLayout What the drawing of one code holds.
 * @property {number} version The size of the code, from 1 to 40: a version is 17 modules and four more for each step.
 * @property {QrLevel} level The level it was written at.
 * @property {number} mask Which of the eight masks was laid over the data, from 0 to 7.
 * @property {'numeric' | 'alphanumeric' | 'byte'} mode How the value was written: as digits, in the alphanumeric set or as the bytes of its UTF-8.
 * @property {number} size How many modules the code is across, without its quiet zone.
 * @property {boolean[][]} modules The code, row by row: true is a dark module. Under a mark every module is light.
 * @property {string} viewBox The drawing's box: the code and four modules of quiet zone on every side.
 * @property {string} d Every dark module, as the `d` of one path to fill.
 * @property {{ x: number, y: number, size: number } | null} mark The square left clear for a mark, in the units of the viewBox.
 */

/** The light margin a camera needs around a code, in modules. The standard asks for four. */
const QUIET = 4
/** How much of the drawing's side a mark covers: the stylesheet draws `qr-mark` a fifth of the code across. */
const MARK = .2

/** The Reed–Solomon codewords in each block, by level and version, from table 9 of the standard. */
const ECC = {
  L: [7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30, 30, 26, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
  M: [10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28],
  Q: [13, 22, 18, 26, 18, 24, 18, 22, 20, 24, 28, 26, 24, 20, 30, 24, 28, 28, 26, 30, 28, 30, 30, 30, 30, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
  H: [17, 28, 22, 16, 22, 28, 26, 26, 24, 28, 24, 28, 22, 24, 24, 30, 28, 28, 26, 28, 30, 24, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
}

/** The blocks the codewords are shared among, by level and version, from the same table. */
const BLOCKS = {
  L: [1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12, 12, 12, 13, 14, 15, 16, 17, 18, 19, 19, 20, 21, 22, 24, 25],
  M: [1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49],
  Q: [1, 1, 2, 2, 4, 4, 6, 6, 8, 8, 8, 10, 12, 16, 12, 17, 16, 18, 21, 20, 23, 23, 25, 27, 29, 34, 34, 35, 38, 40, 43, 45, 48, 51, 53, 56, 59, 62, 65, 68],
  H: [1, 1, 2, 4, 4, 4, 5, 6, 8, 8, 11, 11, 16, 16, 18, 16, 19, 21, 25, 25, 25, 34, 30, 32, 35, 37, 40, 42, 45, 48, 51, 54, 57, 60, 63, 66, 70, 74, 77, 81],
}

/** The two bits that name a level in the format information. */
const FORMAT = { L: 1, M: 0, Q: 3, H: 2 }

/** The alphanumeric set, each character at its value. */
const ALPHANUMERIC = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:'

/**
 * The three modes: the four bits that open a segment, and how many bits count its characters in versions 1 to 9,
 * 10 to 26 and 27 to 40.
 */
const MODES = /** @type {const} */ ({
  numeric: { indicator: 1, counts: [10, 12, 14] },
  alphanumeric: { indicator: 2, counts: [9, 11, 13] },
  byte: { indicator: 4, counts: [8, 16, 16] },
})

/** The eight masks: whether the module in column x of row y is turned. */
const MASKS = [
  (/** @type {number} */ x, /** @type {number} */ y) => (x + y) % 2 === 0,
  (/** @type {number} */ x, /** @type {number} */ y) => y % 2 === 0,
  (/** @type {number} */ x) => x % 3 === 0,
  (/** @type {number} */ x, /** @type {number} */ y) => (x + y) % 3 === 0,
  (/** @type {number} */ x, /** @type {number} */ y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
  (/** @type {number} */ x, /** @type {number} */ y) => x * y % 2 + x * y % 3 === 0,
  (/** @type {number} */ x, /** @type {number} */ y) => (x * y % 2 + x * y % 3) % 2 === 0,
  (/** @type {number} */ x, /** @type {number} */ y) => ((x + y) % 2 + x * y % 3) % 2 === 0,
]

/**
 * How many modules of a version hold codewords: its square, less the finders, the timing lines, the alignment
 * patterns and the format and version information.
 * @param {number} version
 */
function room(version) {
  let modules = (16 * version + 128) * version + 64
  if (version >= 2) {
    const patterns = Math.floor(version / 7) + 2
    modules -= (25 * patterns - 10) * patterns - 55
    if (version >= 7) modules -= 36
  }
  return modules
}

/**
 * Where the alignment patterns of a version are centered, along either axis.
 * @param {number} version
 * @returns {number[]}
 */
function alignments(version) {
  if (version === 1) return []
  const size = version * 4 + 17
  const count = Math.floor(version / 7) + 2
  const step = version === 32 ? 26 : Math.ceil((size - 13) / (count * 2 - 2)) * 2
  const places = [6]
  for (let place = size - 7; places.length < count; place -= step) places.splice(1, 0, place)
  return places
}

/**
 * Multiply two elements of the field the codewords are in: GF(256), reduced by x⁸ + x⁴ + x³ + x² + 1.
 * @param {number} a
 * @param {number} b
 */
function multiply(a, b) {
  let product = 0
  for (let bit = 7; bit >= 0; bit--) {
    product = (product << 1) ^ ((product >>> 7) * 0x11D)
    product ^= ((b >>> bit) & 1) * a
  }
  return product
}

/**
 * The Reed–Solomon codewords of one block: the remainder of its data divided by the generator polynomial of
 * that many roots, 1, α, α², …
 * @param {number[]} data
 * @param {number} count
 * @returns {number[]}
 */
function correction(data, count) {
  /** @type {number[]} */
  const generator = new Array(count).fill(0)
  generator[count - 1] = 1
  let root = 1
  for (let degree = 0; degree < count; degree++) {
    for (let index = 0; index < count; index++) {
      generator[index] = multiply(generator[index], root)
      if (index + 1 < count) generator[index] ^= generator[index + 1]
    }
    root = multiply(root, 2)
  }
  /** @type {number[]} */
  const remainder = new Array(count).fill(0)
  for (const codeword of data) {
    const factor = codeword ^ /** @type {number} */ (remainder.shift())
    remainder.push(0)
    for (let index = 0; index < count; index++) remainder[index] ^= multiply(generator[index], factor)
  }
  return remainder
}

/**
 * The value as the bits of one segment, in the densest mode all of it allows. An empty value is no segment.
 * @param {string} value
 * @returns {{ mode: keyof typeof MODES, count: number, bits: number[] }}
 */
function segment(value) {
  /** @type {number[]} */
  const bits = []
  /** @param {number} number @param {number} length */
  const write = (number, length) => { for (let bit = length - 1; bit >= 0; bit--) bits.push((number >>> bit) & 1) }
  if (/^\d+$/.test(value)) {
    // Three digits to ten bits; the two or the one left over to seven or four.
    for (let index = 0; index < value.length; index += 3) {
      const digits = value.slice(index, index + 3)
      write(Number(digits), digits.length * 3 + 1)
    }
    return { mode: 'numeric', count: value.length, bits }
  }
  if (value && [...value].every((character) => ALPHANUMERIC.includes(character))) {
    // Two characters to eleven bits; the one left over to six.
    for (let index = 0; index + 1 < value.length; index += 2) write(ALPHANUMERIC.indexOf(value[index]) * 45 + ALPHANUMERIC.indexOf(value[index + 1]), 11)
    if (value.length % 2) write(ALPHANUMERIC.indexOf(value[value.length - 1]), 6)
    return { mode: 'alphanumeric', count: value.length, bits }
  }
  const bytes = new TextEncoder().encode(value)
  for (const byte of bytes) write(byte, 8)
  return { mode: 'byte', count: bytes.length, bits }
}

/**
 * The data codewords of a version: the segment under its mode and its count, the terminator, and the padding
 * that fills what is left. Nothing when the version cannot hold the value.
 * @param {ReturnType<typeof segment>} written
 * @param {number} version
 * @param {QrLevel} level
 * @returns {number[] | null}
 */
function codewords(written, version, level) {
  const capacity = ((room(version) >> 3) - ECC[level][version - 1] * BLOCKS[level][version - 1]) * 8
  const { indicator, counts } = MODES[written.mode]
  const width = counts[version < 10 ? 0 : version < 27 ? 1 : 2]
  const bits = /** @type {number[]} */ ([])
  if (written.count) {
    if (written.count >= 2 ** width || 4 + width + written.bits.length > capacity) return null
    for (let bit = 3; bit >= 0; bit--) bits.push((indicator >>> bit) & 1)
    for (let bit = width - 1; bit >= 0; bit--) bits.push((written.count >>> bit) & 1)
    for (const bit of written.bits) bits.push(bit)
  }
  // The terminator, as far as there is room for it; zeros to the end of the codeword; then the two pad codewords in turn.
  for (let zeros = Math.min(4, capacity - bits.length); zeros > 0; zeros--) bits.push(0)
  while (bits.length % 8) bits.push(0)
  /** @type {number[]} */
  const data = []
  for (let index = 0; index < bits.length; index += 8) data.push(bits.slice(index, index + 8).reduce((byte, bit) => byte << 1 | bit, 0))
  for (let pad = 0xEC; data.length < capacity / 8; pad ^= 0xEC ^ 0x11) data.push(pad)
  return data
}

/**
 * The codewords in the order they are laid: the data shared among the blocks, each block followed by its
 * Reed–Solomon codewords, then the blocks taken a codeword at a time. `blocks` says which block each belongs to.
 * @param {number[]} data
 * @param {number} version
 * @param {QrLevel} level
 */
function interleave(data, version, level) {
  const count = BLOCKS[level][version - 1]
  const ecc = ECC[level][version - 1]
  const total = room(version) >> 3
  const short = count - total % count
  const length = Math.floor(total / count)
  /** @type {number[][]} */
  const blocks = []
  for (let block = 0, from = 0; block < count; block++) {
    const own = data.slice(from, from + length - ecc + (block < short ? 0 : 1))
    from += own.length
    const check = correction(own, ecc)
    // A short block is a codeword of data shorter: an empty place keeps its Reed–Solomon codewords in step.
    if (block < short) own.push(-1)
    blocks.push([...own, ...check])
  }
  /** @type {number[]} */
  const laid = []
  /** @type {number[]} */
  const owners = []
  for (let index = 0; index <= length; index++) {
    blocks.forEach((block, owner) => {
      if (block[index] < 0) return
      laid.push(block[index])
      owners.push(owner)
    })
  }
  return { laid, owners, ecc, count }
}

/**
 * One version of a code for the data: the function patterns, the codewords along their zigzag, the mask that
 * scores lowest, and the format and version information.
 * @param {number[]} data The data codewords.
 * @param {number} version
 * @param {QrLevel} level
 */
function symbol(data, version, level) {
  const size = version * 4 + 17
  const dark = new Uint8Array(size * size)
  /** The modules of the function patterns, which hold no data and take no mask. */
  const fixed = new Uint8Array(size * size)
  /** @param {number} x @param {number} y @param {boolean | number} on */
  const set = (x, y, on) => {
    dark[y * size + x] = on ? 1 : 0
    fixed[y * size + x] = 1
  }

  // The timing lines, then the three finders with their separators over them, the alignment patterns, and the
  // places of the format and version information.
  for (let index = 0; index < size; index++) {
    set(6, index, index % 2 === 0)
    set(index, 6, index % 2 === 0)
  }
  for (const [cx, cy] of [[3, 3], [size - 4, 3], [3, size - 4]]) {
    for (let dy = -4; dy <= 4; dy++) {
      for (let dx = -4; dx <= 4; dx++) {
        const ring = Math.max(Math.abs(dx), Math.abs(dy))
        const x = cx + dx
        const y = cy + dy
        if (x >= 0 && x < size && y >= 0 && y < size) set(x, y, ring !== 2 && ring !== 4)
      }
    }
  }
  const places = alignments(version)
  places.forEach((cy, row) => places.forEach((cx, column) => {
    // Three of the corners are the finders'.
    const last = places.length - 1
    if ((row === 0 && column === 0) || (row === 0 && column === last) || (row === last && column === 0)) return
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1)
  }))

  /** The format information: the level and the mask in five bits, ten of BCH after them, under a fixed mask. @param {number} mask */
  const format = (mask) => {
    const information = FORMAT[level] << 3 | mask
    let remainder = information
    for (let step = 0; step < 10; step++) remainder = (remainder << 1) ^ ((remainder >>> 9) * 0x537)
    const bits = (information << 10 | remainder) ^ 0x5412
    /** @param {number} index */
    const bit = (index) => (bits >>> index) & 1
    // Once around the first finder,
    for (let index = 0; index <= 5; index++) set(8, index, bit(index))
    set(8, 7, bit(6))
    set(8, 8, bit(7))
    set(7, 8, bit(8))
    for (let index = 9; index < 15; index++) set(14 - index, 8, bit(index))
    // and once more, shared between the other two, beside the module that is always dark.
    for (let index = 0; index < 8; index++) set(size - 1 - index, 8, bit(index))
    for (let index = 8; index < 15; index++) set(8, size - 15 + index, bit(index))
    set(8, size - 8, 1)
  }
  format(0)

  // From version 7 a code says its version twice, in six bits with twelve of BCH after them.
  if (version >= 7) {
    let remainder = version
    for (let step = 0; step < 12; step++) remainder = (remainder << 1) ^ ((remainder >>> 11) * 0x1F25)
    const bits = version << 12 | remainder
    for (let index = 0; index < 18; index++) {
      const a = size - 11 + index % 3
      const b = Math.floor(index / 3)
      set(a, b, (bits >>> index) & 1)
      set(b, a, (bits >>> index) & 1)
    }
  }

  // The codewords, bit by bit, up and down columns two modules wide from the right edge, past the timing line.
  const { laid, owners, ecc, count } = interleave(data, version, level)
  /** Which codeword the module at each place holds a bit of, or -1. */
  const holds = new Int32Array(size * size).fill(-1)
  let bit = 0
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5
    for (let step = 0; step < size; step++) {
      for (let side = 0; side < 2; side++) {
        const x = right - side
        const y = (right + 1) & 2 ? step : size - 1 - step
        if (fixed[y * size + x] || bit >= laid.length * 8) continue
        dark[y * size + x] = (laid[bit >>> 3] >>> (7 - (bit & 7))) & 1
        holds[y * size + x] = bit >>> 3
        bit++
      }
    }
  }

  /** Turn the modules a mask turns. Laying it twice takes it off. @param {number} mask */
  const lay = (mask) => {
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (!fixed[y * size + x] && MASKS[mask](x, y)) dark[y * size + x] ^= 1
  }

  /**
   * What the standard holds against a masked code: runs of one color of five and more, blocks of two by two,
   * anything that could be taken for a finder (dark, light, three dark, light, dark, with four light modules on
   * either side), and a share of dark modules away from half. The light around the code counts as its margin.
   */
  const penalty = () => {
    let points = 0
    for (const across of [true, false]) {
      for (let line = 0; line < size; line++) {
        /** The last seven runs, the newest first; the first run of a line is the margin and the light after it. */
        const runs = [0, 0, 0, 0, 0, 0, 0]
        /** @param {number} length */
        const push = (length) => {
          if (!runs[0]) length += size
          runs.pop()
          runs.unshift(length)
        }
        const finders = () => {
          const unit = runs[1]
          const core = unit > 0 && runs[2] === unit && runs[3] === unit * 3 && runs[4] === unit && runs[5] === unit
          return (core && runs[0] >= unit * 4 && runs[6] >= unit ? 1 : 0) + (core && runs[6] >= unit * 4 && runs[0] >= unit ? 1 : 0)
        }
        let color = 0
        let run = 0
        for (let index = 0; index < size; index++) {
          const module = across ? dark[line * size + index] : dark[index * size + line]
          if (module === color) {
            run++
            if (run === 5) points += 3
            else if (run > 5) points++
          } else {
            push(run)
            if (!color) points += finders() * 40
            color = module
            run = 1
          }
        }
        // The line ends in the margin: a dark run is closed, and the light after it is as long as the code.
        if (color) {
          push(run)
          run = 0
        }
        push(run + size)
        points += finders() * 40
      }
    }
    for (let y = 0; y < size - 1; y++) {
      for (let x = 0; x < size - 1; x++) {
        const module = dark[y * size + x]
        if (module === dark[y * size + x + 1] && module === dark[(y + 1) * size + x] && module === dark[(y + 1) * size + x + 1]) points += 3
      }
    }
    const total = size * size
    const filled = dark.reduce((sum, module) => sum + module, 0)
    return points + (Math.ceil(Math.abs(filled * 20 - total * 10) / total) - 1) * 10
  }

  let mask = 0
  let least = Infinity
  for (let candidate = 0; candidate < 8; candidate++) {
    lay(candidate)
    format(candidate)
    const points = penalty()
    if (points < least) {
      mask = candidate
      least = points
    }
    lay(candidate)
  }
  lay(mask)
  format(mask)
  return { size, dark, holds, owners, ecc, count, mask }
}

/**
 * The square in the middle of a code that a mark needs clear: a fifth of the drawing's side and half a module of
 * air around it, widened to whole modules, an odd number of them since a code is.
 * @param {number} size
 * @returns {{ from: number, to: number }} The first module of the square and the one after its last, on either axis.
 */
function clearing(size) {
  let side = Math.ceil((size + QUIET * 2) * MARK + 1)
  if (side % 2 === 0) side++
  const from = (size - side) / 2
  return { from, to: from + side }
}

/**
 * Whether a code can give its middle to a mark. Whatever stands there, a camera may read any module under it
 * wrong, so every codeword with a module in the square counts as lost. Each block restores half as many codewords
 * as it has for error correction; the mark may spend half of that in each block, and the rest is the camera's.
 * @param {ReturnType<typeof symbol>} code
 */
function affords({ size, holds, owners, ecc, count }) {
  const { from, to } = clearing(size)
  /** @type {Set<number>} */
  const lost = new Set()
  for (let y = from; y < to; y++) for (let x = from; x < to; x++) if (holds[y * size + x] >= 0) lost.add(holds[y * size + x])
  const spent = new Array(count).fill(0)
  for (const codeword of lost) spent[owners[codeword]]++
  const budget = Math.floor(Math.floor(ecc / 2) / 2)
  return spent.every((codewords) => codewords <= budget)
}

/**
 * A value as the drawing of a QR code, as data: its modules, and the box and the one path that draw them. It
 * reads no element and measures nothing, so a server, a framework and the behavior write the same code.
 * @param {string} value What the code holds.
 * @param {QrOptions} [options]
 * @returns {QrLayout}
 * @throws {RangeError} When the value is longer than the largest code holds at its level.
 */
export function qrLayout(value, { level, mark = false } = {}) {
  const text = String(value ?? '')
  const asked = /** @type {QrLevel | undefined} */ (['L', 'M', 'Q', 'H'].find((each) => each === String(level ?? '').toUpperCase()))
  // A mark costs codewords: the code is written at H unless Q is asked for, and never lower.
  const kept = mark ? (asked === 'Q' ? 'Q' : asked === 'H' || !asked ? 'H' : 'Q') : asked ?? 'M'
  const written = segment(text)
  for (let version = 1; version <= 40; version++) {
    const data = codewords(written, version, kept)
    if (!data) continue
    const code = symbol(data, version, kept)
    if (mark && !affords(code)) continue
    const { size, dark, mask } = code
    const clear = mark ? clearing(size) : null
    /** @type {boolean[][]} */
    const modules = []
    let d = ''
    for (let y = 0; y < size; y++) {
      /** @type {boolean[]} */
      const row = []
      for (let x = 0; x < size; x++) row.push(dark[y * size + x] === 1 && !(clear && x >= clear.from && x < clear.to && y >= clear.from && y < clear.to))
      modules.push(row)
      // A run of dark modules is one rectangle of the path.
      for (let x = 0; x < size; x++) {
        if (!row[x]) continue
        let end = x + 1
        while (end < size && row[end]) end++
        d += `M${x + QUIET} ${y + QUIET}h${end - x}v1h${x - end}z`
        x = end
      }
    }
    const side = size + QUIET * 2
    return {
      version,
      level: kept,
      mask,
      mode: written.mode,
      size,
      modules,
      viewBox: `0 0 ${side} ${side}`,
      d,
      mark: clear ? { x: clear.from + QUIET, y: clear.from + QUIET, size: clear.to - clear.from } : null,
    }
  }
  const bytes = new TextEncoder().encode(text).length
  throw new RangeError(`A QR code at level ${kept}${mark ? ' with a mark' : ''} cannot hold this value of ${bytes} bytes. Shorten it, or lower the level.`)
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
 * @param {HTMLElement} root The element with the `qr` class. It holds the `qr-code` svg the code is written into.
 * @param {{ value?: string, level?: QrLevel }} [options] What the code holds and its level of error correction,
 *   in place of the root's `data-value` and `data-level`.
 * @returns {(() => void) & { value: string }} Stops following the root's attributes; the drawing stays. Its
 *   `value` is what the code holds.
 */
export function qr(root, options = {}) {
  attached.get(root)?.abort()
  const controller = new AbortController()
  const { signal } = controller
  attached.set(root, controller)

  /** What the code holds when the root's own attribute is not what says it: the option, or a value set from outside. */
  let given = options.value === undefined ? null : String(options.value)
  const held = () => given ?? root.getAttribute('data-value')

  /** Write the code into the drawing, leaving what is already right, so a code a server drew stays as it is. */
  const draw = () => {
    const svg = root.querySelector('.qr-code')
    const value = held()
    // Without a value there is nothing to write, and a drawing the page holds is left alone.
    if (!svg || value === null) return
    const layout = qrLayout(value, { level: options.level ?? /** @type {QrLevel | null} */ (root.getAttribute('data-level')) ?? undefined, mark: !!root.querySelector('.qr-mark') })
    if (svg.getAttribute('viewBox') !== layout.viewBox) svg.setAttribute('viewBox', layout.viewBox)
    let path = svg.querySelector('.qr-modules')
    if (!path) {
      path = svg.ownerDocument.createElementNS(NS, 'path')
      path.setAttribute('class', 'qr-modules')
      svg.append(path)
    }
    if (path.getAttribute('d') !== layout.d) path.setAttribute('d', layout.d)
  }

  /** Write what the attributes say. A value no code holds is the page's to hear of, and stops nothing else. */
  const follow = () => {
    try { draw() } catch (error) { report(error) }
  }

  if (typeof MutationObserver === 'function') {
    // The attribute is the value's home: a page that writes another there has said what the code holds.
    const observer = new MutationObserver((records) => {
      if (records.some((record) => record.attributeName === 'data-value')) given = null
      follow()
    })
    // A mark laid over the code later covers modules the code has to leave out, and a drawing the page puts in place of
    // the one before is empty: both are children of the root. What this writes is inside the drawing, and is not heard.
    observer.observe(root, { attributes: true, attributeFilter: ['data-value', 'data-level'], childList: true })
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
