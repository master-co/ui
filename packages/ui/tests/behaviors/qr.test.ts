import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { dom } from './dom.ts'
import { qr, qrLayout } from '../../behaviors/qr.js'
import { attach } from '../../behaviors/index.js'

/**
 * The QR behavior is an encoder, and an encoder that is nearly right draws codes that look right and do not
 * scan. So it is held three ways. A reader written here from the reading side of the standard takes every code
 * apart again: the format information, the mask, the zigzag, the blocks, the Reed–Solomon check and the segments,
 * back to the value. It shares no code with the encoder and keeps tables of its own, copied from the standard:
 * the codewords of each version, the alignment centers, the format and version words. Fixed codes are compared
 * module by module with ones drawn by an independent encoder (uqr 0.1.3, Project Nayuki's algorithm), as are the
 * digests of a code at the last byte of every version and level. And the mask is scored again here, from the
 * standard's four rules.
 */
type Level = 'L' | 'M' | 'Q' | 'H'
const LEVELS: Level[] = ['L', 'M', 'Q', 'H']

/** Table 1: the codewords a version holds, data and error correction together. */
const TOTAL = [26, 44, 70, 100, 134, 172, 196, 242, 292, 346, 404, 466, 532, 581, 655, 733, 815, 901, 991, 1085, 1156, 1258, 1364, 1474, 1588, 1706, 1828, 1921, 2051, 2185, 2323, 2465, 2611, 2761, 2876, 3034, 3196, 3362, 3532, 3706]

/** Table 7: the data codewords of each version at each level. */
const DATA: Record<Level, number[]> = {
  L: [19, 34, 55, 80, 108, 136, 156, 194, 232, 274, 324, 370, 428, 461, 523, 589, 647, 721, 795, 861, 932, 1006, 1094, 1174, 1276, 1370, 1468, 1531, 1631, 1735, 1843, 1955, 2071, 2191, 2306, 2434, 2566, 2702, 2812, 2956],
  M: [16, 28, 44, 64, 86, 108, 124, 154, 182, 216, 254, 290, 334, 365, 415, 453, 507, 563, 627, 669, 714, 782, 860, 914, 1000, 1062, 1128, 1193, 1267, 1373, 1455, 1541, 1631, 1725, 1812, 1914, 1992, 2102, 2216, 2334],
  Q: [13, 22, 34, 48, 62, 76, 88, 110, 132, 154, 180, 206, 244, 261, 295, 325, 367, 397, 445, 485, 512, 568, 614, 664, 718, 754, 808, 871, 911, 985, 1033, 1115, 1171, 1231, 1286, 1354, 1426, 1502, 1582, 1666],
  H: [9, 16, 26, 36, 46, 60, 66, 86, 100, 122, 140, 158, 180, 197, 223, 253, 283, 313, 341, 385, 406, 442, 464, 514, 538, 596, 628, 661, 701, 745, 793, 845, 901, 961, 986, 1054, 1096, 1142, 1222, 1276],
}

/** Table 9: how many blocks the codewords are shared among. The error correction codewords of a block follow from the two tables above. */
const BLOCKS: Record<Level, number[]> = {
  L: [1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12, 12, 12, 13, 14, 15, 16, 17, 18, 19, 19, 20, 21, 22, 24, 25],
  M: [1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49],
  Q: [1, 1, 2, 2, 4, 4, 6, 6, 8, 8, 8, 10, 12, 16, 12, 17, 16, 18, 21, 20, 23, 23, 25, 27, 29, 34, 34, 35, 38, 40, 43, 45, 48, 51, 53, 56, 59, 62, 65, 68],
  H: [1, 1, 2, 4, 4, 4, 5, 6, 8, 8, 11, 11, 16, 16, 18, 16, 19, 21, 25, 25, 25, 34, 30, 32, 35, 37, 40, 42, 45, 48, 51, 54, 57, 60, 63, 66, 70, 74, 77, 81],
}

/** Annex E: where the alignment patterns are centered, from version 2. */
const ALIGNMENT = [[], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50], [6, 30, 54], [6, 32, 58], [6, 34, 62], [6, 26, 46, 66], [6, 26, 48, 70], [6, 26, 50, 74], [6, 30, 54, 78], [6, 30, 56, 82], [6, 30, 58, 86], [6, 34, 62, 90], [6, 28, 50, 72, 94], [6, 26, 50, 74, 98], [6, 30, 54, 78, 102], [6, 28, 54, 80, 106], [6, 32, 58, 84, 110], [6, 30, 58, 86, 114], [6, 34, 62, 90, 118], [6, 26, 50, 74, 98, 122], [6, 30, 54, 78, 102, 126], [6, 26, 52, 78, 104, 130], [6, 30, 56, 82, 108, 134], [6, 34, 60, 86, 112, 138], [6, 30, 58, 86, 114, 142], [6, 34, 62, 90, 118, 146], [6, 30, 54, 78, 102, 126, 150], [6, 24, 50, 76, 102, 128, 154], [6, 28, 54, 80, 106, 132, 158], [6, 32, 58, 84, 110, 136, 162], [6, 26, 54, 82, 110, 138, 166], [6, 30, 58, 86, 114, 142, 170]]

/** Annex C: the fifteen bits of format information for each level and mask, masked, by the five bits they say. */
const FORMAT_WORDS = [0x5412, 0x5125, 0x5E7C, 0x5B4B, 0x45F9, 0x40CE, 0x4F97, 0x4AA0, 0x77C4, 0x72F3, 0x7DAA, 0x789D, 0x662F, 0x6318, 0x6C41, 0x6976, 0x1689, 0x13BE, 0x1CE7, 0x19D0, 0x0762, 0x0255, 0x0D0C, 0x083B, 0x355F, 0x3068, 0x3F31, 0x3A06, 0x24B4, 0x2183, 0x2EDA, 0x2BED]
/** The two bits of a level in those five. */
const LEVEL_BITS: Level[] = ['M', 'L', 'H', 'Q']

/** Annex D: the eighteen bits of version information, from version 7 to 40. */
const VERSION_WORDS = [0x07C94, 0x085BC, 0x09A99, 0x0A4D3, 0x0BBF6, 0x0C762, 0x0D847, 0x0E60D, 0x0F928, 0x10B78, 0x1145D, 0x12A17, 0x13532, 0x149A6, 0x15683, 0x168C9, 0x177EC, 0x18EC4, 0x191E1, 0x1AFAB, 0x1B08E, 0x1CC1A, 0x1D33F, 0x1ED75, 0x1F250, 0x209D5, 0x216F0, 0x228BA, 0x2379F, 0x24B0B, 0x2542E, 0x26A64, 0x27541, 0x28C69]

/** Table 10: whether a mask turns the module in row i and column j. */
const MASKS: ((i: number, j: number) => boolean)[] = [
  (i, j) => (i + j) % 2 === 0,
  i => i % 2 === 0,
  (_, j) => j % 3 === 0,
  (i, j) => (i + j) % 3 === 0,
  (i, j) => (Math.floor(i / 2) + Math.floor(j / 3)) % 2 === 0,
  (i, j) => (i * j) % 2 + (i * j) % 3 === 0,
  (i, j) => ((i * j) % 2 + (i * j) % 3) % 2 === 0,
  (i, j) => ((i * j) % 3 + (i + j) % 2) % 2 === 0,
]

const ALPHANUMERIC = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:'

/** The field of the codewords, as tables of powers and logarithms of α. */
const POWER: number[] = []
const LOG: number[] = []
for (let power = 0, value = 1; power < 255; power++) {
  POWER[power] = value
  LOG[value] = power
  value <<= 1
  if (value & 0x100) value ^= 0x11D
}
const times = (a: number, b: number) => a && b ? POWER[(LOG[a] + LOG[b]) % 255] : 0
const over = (a: number, b: number) => a ? POWER[(LOG[a] + 255 - LOG[b]) % 255] : 0
/** A polynomial whose first term is its highest, at a point. */
const at = (polynomial: number[], point: number) => polynomial.reduce((sum, term) => times(sum, point) ^ term, 0)

/** The syndromes of a block: its codewords as a polynomial at 1, α, α², … All are zero when the block is whole. */
const syndromes = (block: number[], ecc: number) => Array.from({ length: ecc }, (_, power) => at(block, POWER[power]))

/**
 * Restore a block that was read with errors: the Berlekamp–Massey locator, its roots, and Forney's magnitudes.
 * Returns how many codewords were wrong, or throws when they are more than the block can restore.
 */
function restore(block: number[], ecc: number) {
  const found = syndromes(block, ecc)
  if (found.every(each => each === 0)) return 0
  // Polynomials from here on have their lowest term first.
  let locator = [1]
  let before = [1]
  let errors = 0
  let gap = 1
  let last = 1
  for (let step = 0; step < ecc; step++) {
    let discrepancy = found[step]
    for (let index = 1; index <= errors; index++) discrepancy ^= times(locator[index] ?? 0, found[step - index])
    if (discrepancy === 0) {
      gap++
      continue
    }
    const kept = [...locator]
    const scale = over(discrepancy, last)
    before.forEach((term, index) => { locator[index + gap] = (locator[index + gap] ?? 0) ^ times(term, scale) })
    for (let index = 0; index < locator.length; index++) locator[index] ??= 0
    if (2 * errors <= step) {
      errors = step + 1 - errors
      before = kept
      last = discrepancy
      gap = 1
    } else gap++
  }
  const low = (polynomial: number[], point: number) => polynomial.reduceRight((sum, term) => times(sum, point) ^ term, 0)
  const places: number[] = []
  for (let power = 0; power < block.length; power++) if (low(locator, POWER[(255 - power) % 255]) === 0) places.push(power)
  assert.equal(places.length, errors, `a block of ${block.length} with ${ecc} for error correction has more errors than it restores`)
  const evaluator = Array.from({ length: ecc }, (_, degree) => locator.reduce((sum, term, index) => index <= degree ? sum ^ times(term, found[degree - index]) : sum, 0))
  for (const power of places) {
    const inverse = POWER[(255 - power) % 255]
    let slope = 0
    for (let index = 1; index < locator.length; index += 2) slope ^= times(locator[index], index === 1 ? 1 : POWER[(LOG[inverse] * (index - 1)) % 255])
    block[block.length - 1 - power] ^= times(POWER[power % 255], over(low(evaluator, inverse), slope))
  }
  assert.ok(syndromes(block, ecc).every(each => each === 0), 'the restored block is whole')
  return places.length
}

/** The modules of a version that hold no data: the finders with their separators and the format information, the timing lines, the alignment patterns and the version information. */
function patterns(version: number) {
  const size = version * 4 + 17
  const taken = Array.from({ length: size }, () => new Array<boolean>(size).fill(false))
  const take = (row: number, column: number, rows: number, columns: number) => {
    for (let i = row; i < row + rows; i++) for (let j = column; j < column + columns; j++) taken[i][j] = true
  }
  take(0, 0, 9, 9)
  take(0, size - 8, 9, 8)
  take(size - 8, 0, 8, 9)
  const centers = ALIGNMENT[version - 1]
  // An alignment pattern stands wherever its center is not a finder's corner.
  for (const row of centers) for (const column of centers) if (!taken[row][column]) take(row - 2, column - 2, 5, 5)
  for (let index = 0; index < size; index++) taken[6][index] = taken[index][6] = true
  if (version >= 7) {
    take(0, size - 11, 6, 3)
    take(size - 11, 0, 3, 6)
  }
  return taken
}

/** Where the fifteen bits of format information stand, both times, the least bit first: [row, column]. */
function formatPlaces(size: number) {
  const first: [number, number][] = []
  for (let row = 0; row <= 5; row++) first.push([row, 8])
  first.push([7, 8], [8, 8], [8, 7])
  for (let column = 5; column >= 0; column--) first.push([8, column])
  const second: [number, number][] = []
  for (let column = size - 1; column >= size - 8; column--) second.push([8, column])
  for (let row = size - 7; row < size; row++) second.push([row, 8])
  return [first, second]
}

/** The modules that hold codewords, in the order the codewords are laid: up and down columns two wide, from the right. */
function zigzag(version: number) {
  const size = version * 4 + 17
  const taken = patterns(version)
  const path: [number, number][] = []
  let up = true
  for (let column = size - 1; column > 0; column -= 2) {
    if (column === 6) column--
    for (let step = 0; step < size; step++) {
      const row = up ? size - 1 - step : step
      for (const j of [column, column - 1]) if (!taken[row][j]) path.push([row, j])
    }
    up = !up
  }
  return path
}

/**
 * Read a code as a camera's software does, from its modules alone. With `repair`, blocks that were read with
 * errors are restored; without it, an error fails the test.
 */
function decode(modules: boolean[][], { repair = false } = {}) {
  const size = modules.length
  assert.ok(modules.every(row => row.length === size), 'the code is square')
  const version = (size - 17) / 4
  assert.ok(Number.isInteger(version) && version >= 1 && version <= 40, `${size} modules is no version`)

  // The format information, twice, and the module beside it that is always dark.
  const [first, second] = formatPlaces(size).map(places => places.reduce((word, [row, column], bit) => word | Number(modules[row][column]) << bit, 0))
  assert.equal(first, second, 'the format information is written the same twice')
  const said = FORMAT_WORDS.indexOf(first)
  assert.notEqual(said, -1, `0x${first.toString(16)} is no format word`)
  const level = LEVEL_BITS[said >> 3]
  const mask = said & 7
  assert.equal(modules[size - 8][8], true, 'the module beside the format information is dark')

  if (version >= 7) {
    let upper = 0
    let lower = 0
    for (let bit = 0; bit < 18; bit++) {
      upper |= Number(modules[Math.floor(bit / 3)][size - 11 + bit % 3]) << bit
      lower |= Number(modules[size - 11 + bit % 3][Math.floor(bit / 3)]) << bit
    }
    assert.equal(upper, VERSION_WORDS[version - 7], 'the version information beside the upper finder')
    assert.equal(lower, VERSION_WORDS[version - 7], 'the version information beside the lower finder')
  }

  // The codewords: the mask taken off, eight modules to each, the most significant bit first.
  const path = zigzag(version)
  const total = TOTAL[version - 1]
  assert.equal(path.length >> 3, total, 'the modules left for codewords are the version\'s')
  const read: number[] = []
  for (let index = 0; index < total; index++) {
    let codeword = 0
    for (let bit = 0; bit < 8; bit++) {
      const [row, column] = path[index * 8 + bit]
      codeword = codeword << 1 | Number(modules[row][column] !== MASKS[mask](row, column))
    }
    read.push(codeword)
  }
  // The few modules past the last codeword hold nothing: light, before the mask.
  if (!repair) for (const [row, column] of path.slice(total * 8)) assert.equal(modules[row][column], MASKS[mask](row, column), 'a remainder module holds nothing')

  // The blocks: the data a codeword at a time from each, the longer blocks last, then the error correction.
  const count = BLOCKS[level][version - 1]
  const data = DATA[level][version - 1]
  const ecc = (total - data) / count
  assert.ok(Number.isInteger(ecc), 'the error correction is shared evenly')
  const short = Math.floor(data / count)
  const long = data % count
  const blocks: number[][] = Array.from({ length: count }, () => [])
  let next = 0
  for (let index = 0; index <= short; index++) {
    for (let block = 0; block < count; block++) if (index < short || block >= count - long) blocks[block].push(read[next++])
  }
  for (let index = 0; index < ecc; index++) for (let block = 0; block < count; block++) blocks[block].push(read[next++])
  assert.equal(next, total)

  const wrong = blocks.map((block) => {
    if (repair) return restore(block, ecc)
    assert.ok(syndromes(block, ecc).every(each => each === 0), 'every block divides by its generator: the Reed–Solomon codewords are right')
    return 0
  })

  // The segments: a mode, a count as wide as the version's range asks, and the characters.
  const bits = blocks.flatMap((block, index) => block.slice(0, short + (index >= count - long ? 1 : 0))).flatMap(codeword => Array.from({ length: 8 }, (_, bit) => codeword >> (7 - bit) & 1))
  let place = 0
  const take = (length: number) => {
    let value = 0
    for (let bit = 0; bit < length; bit++) value = value * 2 + bits[place++]
    return value
  }
  const range = version < 10 ? 0 : version < 27 ? 1 : 2
  const bytes: number[] = []
  const modes: string[] = []
  while (bits.length - place >= 4) {
    const mode = take(4)
    if (mode === 0) break
    if (mode === 1) {
      modes.push('numeric')
      let left = take([10, 12, 14][range])
      for (; left >= 3; left -= 3) bytes.push(...Buffer.from(String(take(10)).padStart(3, '0')))
      if (left === 2) bytes.push(...Buffer.from(String(take(7)).padStart(2, '0')))
      if (left === 1) bytes.push(...Buffer.from(String(take(4))))
    } else if (mode === 2) {
      modes.push('alphanumeric')
      let left = take([9, 11, 13][range])
      for (; left >= 2; left -= 2) {
        const pair = take(11)
        bytes.push(ALPHANUMERIC.charCodeAt(Math.floor(pair / 45)), ALPHANUMERIC.charCodeAt(pair % 45))
      }
      if (left) bytes.push(ALPHANUMERIC.charCodeAt(take(6)))
    } else if (mode === 4) {
      modes.push('byte')
      for (let left = take([8, 16, 16][range]); left > 0; left--) bytes.push(take(8))
    } else assert.fail(`mode ${mode.toString(2).padStart(4, '0')} is none of the three`)
  }
  // What follows the terminator: zeros to the end of the codeword, then the two pad codewords in turn.
  assert.ok(bits.slice(place, Math.ceil(place / 8) * 8).every(bit => bit === 0), 'zeros fill the last codeword')
  const padding = []
  for (place = Math.ceil(place / 8) * 8; place < bits.length;) padding.push(take(8))
  assert.deepEqual(padding, padding.map((_, index) => index % 2 ? 0x11 : 0xEC), 'the padding is 0xEC and 0x11 in turn')

  return { version, level, mask, modes, text: new TextDecoder('utf-8', { fatal: true }).decode(new Uint8Array(bytes)), codewords: read, wrong, ecc }
}

/**
 * Section 7.8.3: what the standard holds against a masked code, scored here from each line's runs of one color.
 */
function penalty(modules: boolean[][]) {
  const size = modules.length
  let points = 0
  for (const line of [...modules, ...modules.map((_, column) => modules.map(row => row[column]))]) {
    const runs: { dark: boolean, length: number }[] = []
    for (const dark of line) {
      const run = runs.at(-1)
      if (run?.dark === dark) run.length++
      else runs.push({ dark, length: 1 })
    }
    // N1: five of one color in a row are three points, and each one more is a point.
    for (const { length } of runs) if (length >= 5) points += length - 2
    // N3: a dark run, a light, a dark three times as long, a light and a dark, 1:1:3:1:1, could be taken for a
    // finder when light four times the unit stands on one side of it and a unit on the other: forty for each
    // side that does. The light around the code is its margin, as wide as the code on both ends of a line.
    if (runs[0].dark) runs.unshift({ dark: false, length: 0 })
    if (runs.at(-1)!.dark) runs.push({ dark: false, length: 0 })
    runs[0].length += size
    runs.at(-1)!.length += size
    for (let first = 1; first + 5 < runs.length; first += 2) {
      const [before, a, b, c, d, e, after] = runs.slice(first - 1, first + 6).map(run => run.length)
      if (b !== a || c !== a * 3 || d !== a || e !== a) continue
      if (before >= a * 4 && after >= a) points += 40
      if (after >= a * 4 && before >= a) points += 40
    }
  }
  // N2: three for every two by two of one color.
  for (let row = 0; row < size - 1; row++) {
    for (let column = 0; column < size - 1; column++) {
      const dark = modules[row][column]
      if (dark === modules[row][column + 1] && dark === modules[row + 1][column] && dark === modules[row + 1][column + 1]) points += 3
    }
  }
  // N4: ten for every whole five percent the share of dark modules is away from half. A code has an odd number
  // of modules, so the share is never exactly a multiple of five away.
  const dark = modules.flat().filter(Boolean).length
  return points + Math.floor(Math.abs(dark * 20 - size * size * 10) / (size * size)) * 10
}

/** The same code under another mask, with the format information that says so. */
function remasked(modules: boolean[][], level: Level, from: number, to: number) {
  const size = modules.length
  const version = (size - 17) / 4
  const taken = patterns(version)
  const copy = modules.map((row, i) => row.map((dark, j) => taken[i][j] ? dark : dark !== MASKS[from](i, j) !== MASKS[to](i, j)))
  const word = FORMAT_WORDS[LEVEL_BITS.indexOf(level) << 3 | to]
  for (const places of formatPlaces(size)) places.forEach(([row, column], bit) => { copy[row][column] = (word >> bit & 1) === 1 })
  return copy
}

const art = (modules: boolean[][]) => modules.map(row => row.map(dark => dark ? '#' : '.').join('')).join('\n')

/** A string of a length that is the same on every run: an `a`, so it is written as bytes, then printable ASCII. */
function filler(length: number, seed: number) {
  let state = seed
  let text = 'a'
  while (text.length < length) {
    state = (state * 1103515245 + 12345) & 0x7fffffff
    text += String.fromCharCode(33 + (state >>> 8) % 94)
  }
  return text.slice(0, length)
}

/** How many bytes a version holds at a level: its data codewords, less the mode and the count. */
const capacity = (version: number, level: Level) => DATA[level][version - 1] - (version < 10 ? 2 : 3)

test('qr: the tables of the reader agree with each other', () => {
  for (const level of LEVELS) {
    for (let version = 1; version <= 40; version++) {
      const ecc = (TOTAL[version - 1] - DATA[level][version - 1]) / BLOCKS[level][version - 1]
      assert.ok(Number.isInteger(ecc) && ecc >= 7 && ecc <= 30, `${version}-${level}`)
      assert.equal(zigzag(version).length >> 3, TOTAL[version - 1], `version ${version}`)
    }
  }
})

test('qr: the standard\'s own example, 01234567 at 1-M, has the codewords the standard prints', () => {
  const layout = qrLayout('01234567', { level: 'M' })
  assert.deepEqual([layout.version, layout.level, layout.mode], [1, 'M', 'numeric'])
  const read = decode(layout.modules)
  // Annex I: sixteen codewords of data, the eight digits and the padding, and ten of error correction.
  assert.deepEqual(read.codewords, [0x10, 0x20, 0x0C, 0x56, 0x61, 0x80, 0xEC, 0x11, 0xEC, 0x11, 0xEC, 0x11, 0xEC, 0x11, 0xEC, 0x11, 0xA5, 0x24, 0xD4, 0xC1, 0xED, 0x36, 0xC7, 0x87, 0x2C, 0x55])
  assert.equal(read.text, '01234567')
})

test('qr: HELLO WORLD at 1-Q and 1-M has the codewords of the worked example every tutorial repeats', () => {
  const q = decode(qrLayout('HELLO WORLD', { level: 'Q' }).modules)
  assert.deepEqual(q.codewords, [32, 91, 11, 120, 209, 114, 220, 77, 67, 64, 236, 17, 236, 168, 72, 22, 82, 217, 54, 156, 0, 46, 15, 180, 122, 16])
  const m = decode(qrLayout('HELLO WORLD', { level: 'M' }).modules)
  assert.deepEqual(m.codewords, [32, 91, 11, 120, 209, 114, 220, 77, 67, 64, 236, 17, 236, 17, 236, 17, 196, 35, 39, 119, 235, 215, 231, 226, 93, 23])
  assert.deepEqual([q.text, q.modes, m.text], ['HELLO WORLD', ['alphanumeric'], 'HELLO WORLD'])
})

/** Codes drawn module by module, each the same as the independent encoder draws for the value, the level and the mask. */
const drawn: [value: string, level: Level, version: number, mask: number, art: string][] = [
  ['01234567', 'M', 1, 0, `
#######...###.#######
#.....#.###...#.....#
#.###.#..##...#.###.#
#.###.#..#.##.#.###.#
#.###.#.##.##.#.###.#
#.....#....#..#.....#
#######.#.#.#.#######
.....................
#.#.#.#...#.#...#..#.
##.#....#.##.#.#...#.
...##.###.##.###.###.
##..##.#.#.###.##..#.
..#..###.###.###....#
........#.#...#....#.
#######.....#...#...#
#.....#...#...#..#.##
#.###.#.###.#.#.###.#
#.###.#..#.#.#.#.###.
#.###.#.##.#.###..#.#
#.....#....###.###...
#######.#..#.###..#.#`],
  ['HELLO WORLD', 'Q', 1, 0, `
#######.##....#######
#.....#.#..#..#.....#
#.###.#.#..##.#.###.#
#.###.#.#.....#.###.#
#.###.#.#.#...#.###.#
#.....#...#...#.....#
#######.#.#.#.#######
........#............
.##.#.##....#.#.#####
.#......####....#...#
..##.###.##...#.##...
.##.##.#..##.#.#.###.
#...#.#.#.###.###.#.#
........##.#..#...#.#
#######.#.#....#.##..
#.....#..#.##.##.#...
#.###.#.#.#...#######
#.###.#..#.#.#.#...#.
#.###.#.#..#.###.#..#
#.....#.#.####...#.##
#######....#.###....#`],
  ['https://ui.master.co', 'H', 3, 2, `
#######.###.##.####.#.#######
#.....#.#..#..##.#.#..#.....#
#.###.#.#....#.##.###.#.###.#
#.###.#...###..###.#..#.###.#
#.###.#......###..##..#.###.#
#.....#.#####.##..#.#.#.....#
#######.#.#.#.#.#.#.#.#######
........#####.##.............
..###.#.#.#..#..#.######..###
.#.#.#..###...###....####...#
##...#####.##.......###..##..
#..###...##..#.####..###.#.#.
#.#####..##..#.###...#.#.####
...#.#.#######....#####.##..#
.#....#..#..##.##...##.#.....
.####...###.##.##.#.#.#.##...
...######...#.#.#.#......###.
##..#..#.#.#...#.#..###.##.##
#..##.##.#.##...#..#..#......
#.###..#...##.....###.#.##.#.
#.#.#.#.######...########.#..
........#..#..#######...##.##
#######..#####.##.###.#.#....
#.....#......#.#.####...##...
#.###.#.#...####....#######.#
#.###.#.#..##..#..####.#.#...
#.###.#.#.####.#.#.#######.#.
#.....#...##.##.###...#.##.#.
#######.......###.#...#.###..`],
  ['', 'L', 1, 7, `
#######..#.##.#######
#.....#.##.#..#.....#
#.###.#.##..#.#.###.#
#.###.#..#.#..#.###.#
#.###.#.#...#.#.###.#
#.....#.#..##.#.....#
#######.#.#.#.#######
........#####........
##.#..##.##...###.##.
.####..#.#....#...#..
#######.##..##.....##
..##...##.##.....##.#
......#.##..#.#.#.#.#
........#..#...###...
#######.#.#..#.#..###
#.....#..#.###.###.##
#.###.#...##..#####..
#.###.#.####.....####
#.###.#..##.#...#...#
#.....#.#.#..##.#.#..
#######.#####...###..`],
]

for (const [value, level, version, mask, expected] of drawn) {
  test(`qr: ${JSON.stringify(value)} at ${level} is the code an independent encoder draws, module for module`, () => {
    const layout = qrLayout(value, { level })
    assert.deepEqual([layout.version, layout.mask], [version, mask])
    assert.equal(art(layout.modules), expected.trim())
    assert.equal(decode(layout.modules).text, value)
  })
}

/** The digests of forty codes at each level, one at the last byte of every version, as the independent encoder draws them. */
const digests: Record<Level, string> = { L: '30c89f7010fcc51e', M: '005acbbf6b25aedd', Q: '461068f2627557b6', H: 'cc3736d43c0a5054' }

for (const level of LEVELS) {
  test(`qr: level ${level}: every version holds exactly its bytes, reads back, and one byte more is the next version`, () => {
    const hash = createHash('sha256')
    for (let version = 1; version <= 40; version++) {
      const value = filler(capacity(version, level), version * 4 + LEVELS.indexOf(level))
      const layout = qrLayout(value, { level })
      assert.equal(layout.version, version, `${capacity(version, level)} bytes are a version ${version} at ${level}`)
      assert.equal(layout.size, version * 4 + 17)
      const read = decode(layout.modules)
      assert.deepEqual([read.version, read.level, read.mask, read.text], [version, level, layout.mask, value])
      hash.update(art(layout.modules))
      if (version < 40) assert.equal(qrLayout(`${value}b`, { level }).version, version + 1, 'one byte more')
      else assert.throws(() => qrLayout(`${value}b`, { level }), RangeError, 'one byte more than the largest code holds')
    }
    assert.equal(hash.digest('hex').slice(0, 16), digests[level])
  })
}

test('qr: digits and the alphanumeric set are written in their own modes, up to the standard\'s capacities', () => {
  // Table 7: what versions 1 and 40 hold at L and H, in digits, in alphanumeric characters and in bytes.
  const holds: [Level, number, number, number, number][] = [['L', 1, 41, 25, 17], ['H', 1, 17, 10, 7], ['L', 40, 7089, 4296, 2953], ['H', 40, 3057, 1852, 1273]]
  for (const [level, version, digits, characters, bytes] of holds) {
    const numeric = filler(digits, 7).replace(/./g, each => String(each.charCodeAt(0) % 10))
    const alphanumeric = filler(characters, 9).replace(/./g, each => ALPHANUMERIC[each.charCodeAt(0) % 45])
    const byte = filler(bytes, 11)
    for (const [value, mode, one] of [[numeric, 'numeric', '1'], [alphanumeric, 'alphanumeric', 'A'], [byte, 'byte', 'b']] as const) {
      const layout = qrLayout(value, { level })
      assert.deepEqual([layout.version, layout.mode], [version, mode], `${value.length} in ${mode} at ${version}-${level}`)
      const read = decode(layout.modules)
      assert.deepEqual([read.text, read.modes], [value, [mode]])
      if (version === 40) assert.throws(() => qrLayout(value + one, { level }), RangeError)
      else assert.equal(qrLayout(value + one, { level }).version, 2)
    }
  }
  // The count of characters is written wider from versions 10 and 27: the last value of 9 and of 26, and the next.
  for (const level of LEVELS) {
    for (const version of [9, 10, 26, 27]) {
      const digits = '7'.repeat(Math.floor((DATA[level][version - 1] * 8 - 4 - [10, 12, 14][version < 10 ? 0 : version < 27 ? 1 : 2]) / 10) * 3)
      const layout = qrLayout(digits, { level })
      assert.equal(layout.version, version, `${digits.length} digits at ${level}`)
      assert.equal(decode(layout.modules).text, digits)
    }
  }
})

test('qr: what it is made for reads back: an address, an otpauth URI, text in any script, and nothing', () => {
  const values = [
    'https://ui.master.co/components/qr',
    'otpauth://totp/Atlas:mina%40atlas.dev?secret=JBSWY3DPEHPK3PXP4QZTCMRUGY3DQOJQ&issuer=Atlas&algorithm=SHA1&digits=6&period=30',
    'WIFI:T:WPA;S:Atlas Guest;P:moonstone-obsidian;;',
    'Grüße aus Köln, 東京から, 서울에서, из Киева, من القاهرة 🙂👩🏽‍💻',
    '掃描以開啟票券：臺北 → 高雄，12 月 17 日',
    'A',
    '0',
    ' ',
    'a\nb\tc\u0000d',
    '',
  ]
  for (const value of values) {
    for (const level of LEVELS) {
      const layout = qrLayout(value, { level })
      const read = decode(layout.modules)
      assert.deepEqual([read.text, read.level, read.version, read.mask], [value, level, layout.version, layout.mask], JSON.stringify(value))
    }
  }
  assert.equal(qrLayout('').version, 1, 'an empty value is the smallest code')
  assert.deepEqual(decode(qrLayout('').modules).modes, [], 'with no segment in it')
})

test('qr: a thousand values of every length and kind read back at every level', () => {
  let state = 20261217
  const random = (below: number) => {
    state = (state * 1103515245 + 12345) & 0x7fffffff
    return (state >>> 8) % below
  }
  const sets = ['0123456789', ALPHANUMERIC, Array.from({ length: 95 }, (_, index) => String.fromCharCode(32 + index)).join(''), 'aé漢字🙂ñ日本語한국어×÷ —'].map(set => Array.from(set))
  const masks = new Set<number>()
  const versions = new Set<number>()
  for (let index = 0; index < 1000; index++) {
    const set = sets[index % sets.length]
    const length = index % 10 === 0 ? random(1200) : random(120)
    const value = Array.from({ length }, () => set[random(set.length)]).join('')
    const level = LEVELS[random(4)]
    const layout = qrLayout(value, { level })
    const read = decode(layout.modules)
    assert.deepEqual([read.text, read.level], [value, level], `${JSON.stringify(value.slice(0, 40))} (${value.length}) at ${level}`)
    masks.add(read.mask)
    versions.add(read.version)
  }
  assert.deepEqual([...masks].sort(), [0, 1, 2, 3, 4, 5, 6, 7], 'every mask was chosen for some value')
  assert.ok(versions.size >= 25, `${versions.size} versions`)
})

test('qr: the mask kept is the one the four penalties score lowest, the first of them when two tie', () => {
  for (const [value, level] of [['01234567', 'M'], ['HELLO WORLD', 'Q'], ['https://ui.master.co/components/qr', 'M'], ['', 'L'], [filler(60, 3), 'H'], [filler(200, 5), 'L'], [filler(700, 8), 'Q']] as [string, Level][]) {
    const layout = qrLayout(value, { level })
    const scores = MASKS.map((_, mask) => penalty(remasked(layout.modules, level, layout.mask, mask)))
    assert.equal(layout.mask, scores.indexOf(Math.min(...scores)), `${JSON.stringify(value.slice(0, 20))} at ${level}: ${scores.join(' ')}`)
    // Every one of the eight is a code that reads: the choice is only about how well a camera finds it.
    for (let mask = 0; mask < 8; mask++) assert.equal(decode(remasked(layout.modules, level, layout.mask, mask)).text, value)
  }
})

test('qr: the function patterns stand where a camera looks for them', () => {
  for (const version of [1, 2, 6, 7, 14, 21, 32, 40]) {
    const { modules, size } = qrLayout(filler(capacity(version, 'L'), version), { level: 'L' })
    assert.equal(size, version * 4 + 17)
    const finder = ['#######', '#.....#', '#.###.#', '#.###.#', '#.###.#', '#.....#', '#######']
    for (const [row, column] of [[0, 0], [0, size - 7], [size - 7, 0]]) {
      assert.deepEqual(finder.map((_, i) => finder[i].split('').map((_, j) => modules[row + i][column + j] ? '#' : '.').join('')), finder, `the finder at ${row}, ${column}`)
    }
    // A light separator a module wide closes each finder off from the code.
    for (let index = 0; index < 8; index++) {
      for (const [row, column] of [[7, index], [index, 7], [7, size - 1 - index], [index, size - 8], [size - 8, index], [size - 1 - index, 7]]) assert.equal(modules[row][column], false, `the separator at ${row}, ${column}`)
    }
    for (let index = 8; index < size - 8; index++) {
      assert.equal(modules[6][index], index % 2 === 0, 'the timing line across')
      assert.equal(modules[index][6], index % 2 === 0, 'the timing line down')
    }
    const centers = ALIGNMENT[version - 1]
    const last = centers.length - 1
    centers.forEach((row, i) => centers.forEach((column, j) => {
      if ((i === 0 && j === 0) || (i === 0 && j === last) || (i === last && j === 0)) return
      for (let di = -2; di <= 2; di++) for (let dj = -2; dj <= 2; dj++) assert.equal(modules[row + di][column + dj], Math.max(Math.abs(di), Math.abs(dj)) !== 1, `the alignment pattern at ${row}, ${column}`)
    }))
  }
})

test('qr: the drawing is one path of rectangles in a box of modules, four of quiet zone on every side', () => {
  const layout = qrLayout('https://ui.master.co', { level: 'H' })
  assert.equal(layout.viewBox, '0 0 37 37', '29 modules and 4 on each side')
  assert.equal(layout.mark, null)
  // Paint the path back into a grid: every rectangle is a run of one row.
  const painted = Array.from({ length: 37 }, () => new Array<boolean>(37).fill(false))
  const runs = [...layout.d.matchAll(/M(\d+) (\d+)h(\d+)v1h-(\d+)z/g)]
  assert.equal(runs.map(run => run[0]).join(''), layout.d, 'nothing but rectangles a module tall')
  for (const [, x, y, width, back] of runs) {
    assert.equal(width, back)
    for (let column = Number(x); column < Number(x) + Number(width); column++) {
      assert.equal(painted[Number(y)][column], false, 'no module is painted twice')
      painted[Number(y)][column] = true
    }
  }
  const inner = painted.slice(4, -4).map(row => row.slice(4, -4))
  assert.equal(art(inner), art(layout.modules), 'the path draws the modules, moved in by the quiet zone')
  assert.equal(painted.flat().filter(Boolean).length, layout.modules.flat().filter(Boolean).length, 'and nothing in the quiet zone')
})

test('qr: the level is M unless given, in either case, and a level that is none is M', () => {
  assert.equal(qrLayout('atlas').level, 'M')
  assert.equal(qrLayout('atlas', { level: 'h' as Level }).level, 'H')
  assert.equal(qrLayout('atlas', { level: 'X' as Level }).level, 'M')
  assert.equal(decode(qrLayout('atlas', { level: 'Q' }).modules).level, 'Q')
})

test('qr: a value too long for the largest code is a RangeError that says so', () => {
  assert.throws(() => qrLayout('x'.repeat(2954), { level: 'L' }), { name: 'RangeError', message: /level L cannot hold this value of 2954 bytes/ })
  assert.throws(() => qrLayout('x'.repeat(1274), { level: 'H' }), RangeError)
  assert.equal(qrLayout('x'.repeat(2953), { level: 'L' }).version, 40)
})

test('qr: a mark is written at H unless Q is asked for, never lower, and its square is clear and centered', () => {
  const value = 'https://atlas.dev/t/8F2K-QX41'
  assert.equal(qrLayout(value, { mark: true }).level, 'H')
  assert.equal(qrLayout(value, { mark: true, level: 'Q' }).level, 'Q')
  assert.equal(qrLayout(value, { mark: true, level: 'M' }).level, 'Q', 'M cannot afford a mark')
  assert.equal(qrLayout(value, { mark: true, level: 'L' }).level, 'Q')

  for (const level of ['Q', 'H'] as Level[]) {
    for (const text of ['', value, filler(90, 2), filler(400, 4), filler(capacity(40, level), 6)]) {
      const layout = qrLayout(text, { level, mark: true })
      const mark = layout.mark!
      const side = layout.size + 8
      assert.equal(mark.size % 2, 1, 'an odd number of modules, as the code is')
      assert.equal(mark.x, mark.y)
      assert.equal(mark.x * 2 + mark.size, side, 'centered in the drawing')
      assert.ok(mark.size >= side * .2 + 1 && mark.size < side * .2 + 3, `a fifth of the drawing and half a module of air around it, in whole modules: ${mark.size} of ${side}`)
      for (let row = 0; row < layout.size; row++) {
        for (let column = 0; column < layout.size; column++) {
          const inside = row >= mark.y - 4 && row < mark.y - 4 + mark.size && column >= mark.x - 4 && column < mark.x - 4 + mark.size
          if (inside) assert.equal(layout.modules[row][column], false, 'no module under the mark')
        }
      }
      assert.ok(layout.version >= qrLayout(text, { level }).version, 'never a smaller code than without the mark')
    }
  }
  assert.equal(qrLayout(value, { level: 'H' }).version, 4)
  assert.equal(qrLayout(value, { level: 'H', mark: true }).version, 6, 'a small code moves up until it can afford its middle')
})

test('qr: a code with a mark reads back whatever stands on it, with half of its error correction to spare', () => {
  let state = 4321
  const random = () => {
    state = (state * 1103515245 + 12345) & 0x7fffffff
    return (state >>> 8) % 2 === 0
  }
  for (const level of ['Q', 'H'] as Level[]) {
    for (const value of ['', 'https://atlas.dev/t/8F2K-QX41', 'otpauth://totp/Atlas:mina%40atlas.dev?secret=JBSWY3DPEHPK3PXP4QZTCMRUGY3DQOJQ&issuer=Atlas', filler(260, 12), filler(900, 13)]) {
      const layout = qrLayout(value, { level, mark: true })
      const mark = layout.mark!
      // What a camera may see in the square: the plate, a mark that is dark all over, or anything.
      const covers: ((row: number, column: number) => boolean)[] = [() => false, () => true, random, (row, column) => (row + column) % 2 === 0]
      for (const cover of covers) {
        const seen = layout.modules.map((row, i) => row.map((dark, j) => i >= mark.y - 4 && i < mark.y - 4 + mark.size && j >= mark.x - 4 && j < mark.x - 4 + mark.size ? cover(i, j) : dark))
        const read = decode(seen, { repair: true })
        assert.equal(read.text, value)
        assert.equal(read.level, level)
        const restores = Math.floor(read.ecc / 2)
        for (const wrong of read.wrong) assert.ok(wrong <= Math.floor(restores / 2), `${wrong} codewords of a block lost to the mark, of the ${restores} it restores (version ${read.version}-${level})`)
      }
    }
  }
})

test('qr: the reader here does restore what is lost, so the test above proves something', () => {
  const layout = qrLayout('https://ui.master.co/components/qr', { level: 'H' })
  const spoiled = layout.modules.map(row => [...row])
  // Turn a stripe of data modules: more than a codeword or two, well within what H restores.
  for (let column = 12; column < 20; column++) spoiled[14][column] = !spoiled[14][column]
  assert.throws(() => decode(spoiled), /Reed–Solomon/)
  const read = decode(spoiled, { repair: true })
  assert.equal(read.text, 'https://ui.master.co/components/qr')
  assert.ok(read.wrong.reduce((sum, each) => sum + each, 0) >= 1)
})

const markup = (attributes = 'data-value="https://ui.master.co"', inside = '') => `<div class="qr" ${attributes}>
  <svg class="qr-code" role="img" aria-label="QR code that opens ui.master.co on a phone"></svg>${inside}
</div>`

const tick = () => new Promise(resolve => setTimeout(resolve, 0))

test('qr: the behavior writes the viewBox and one path of the root\'s data-value into the svg, and nothing else', () => {
  const page = dom(markup())
  const root = page.one<HTMLElement>('.qr')
  const before = root.outerHTML
  const handle = qr(root)
  const svg = page.one('.qr-code')
  const expected = qrLayout('https://ui.master.co')
  assert.equal(svg.getAttribute('viewBox'), expected.viewBox)
  assert.equal(page.all('.qr-code > *').length, 1, 'one path')
  const path = page.one('.qr-modules')
  assert.equal(path.tagName.toLowerCase(), 'path')
  assert.equal(path.namespaceURI, 'http://www.w3.org/2000/svg')
  assert.equal(path.getAttribute('d'), expected.d)
  assert.equal(handle.value, 'https://ui.master.co')
  // Take the drawing out again and the page's own markup is untouched: no style, no class, no other attribute.
  path.remove()
  svg.removeAttribute('viewBox')
  assert.equal(root.outerHTML, before)
  assert.deepEqual(page.errors, [])
})

test('qr: data-level sets the level, and the options take the place of both attributes', () => {
  const page = dom(markup('data-value="atlas" data-level="H"'))
  const root = page.one<HTMLElement>('.qr')
  qr(root)
  assert.equal(page.one('.qr-modules').getAttribute('d'), qrLayout('atlas', { level: 'H' }).d)
  const handle = qr(root, { value: 'https://atlas.dev', level: 'L' })
  assert.equal(page.one('.qr-modules').getAttribute('d'), qrLayout('https://atlas.dev', { level: 'L' }).d)
  assert.equal(handle.value, 'https://atlas.dev')
  assert.equal(root.getAttribute('data-value'), 'atlas', 'the attribute is the page\'s')
  assert.equal(page.all('.qr-modules').length, 1, 'attaching again writes into the same path')
})

test('qr: a code a server drew is left as it is', () => {
  const layout = qrLayout('https://ui.master.co')
  const page = dom(`<div class="qr" data-value="https://ui.master.co">
  <svg class="qr-code" role="img" aria-label="QR code that opens ui.master.co on a phone" viewBox="${layout.viewBox}"><path class="qr-modules" d="${layout.d}"/></svg>
</div>`)
  const path = page.one<Element>('.qr-modules')
  const written: string[] = []
  for (const element of [path, page.one<Element>('.qr-code')]) {
    const set = element.setAttribute.bind(element)
    element.setAttribute = (name: string, value: string) => { written.push(name); set(name, value) }
  }
  qr(page.one('.qr'))
  assert.equal(page.one('.qr-modules'), path, 'the same path')
  assert.deepEqual(written, [], 'and not an attribute written')
})

test('qr: a root without a value, or without the svg, is left alone', () => {
  const page = dom(`${markup('')}<div class="qr" id="bare" data-value="atlas"></div>`)
  const handle = qr(page.one('.qr'))
  assert.equal(page.all('.qr-modules').length, 0, 'nothing to write')
  assert.equal(handle.value, '')
  qr(page.one('#bare'))
  assert.equal(page.one('#bare').innerHTML, '', 'the image and its name are the page\'s to write')
  assert.deepEqual(page.errors, [])
})

test('qr: an empty data-value is a value: the code of nothing', () => {
  const page = dom(markup('data-value=""'))
  qr(page.one('.qr'))
  assert.equal(page.one('.qr-modules').getAttribute('d'), qrLayout('').d)
})

test('qr: the code follows data-value and data-level when the page changes them', async () => {
  const page = dom(markup())
  const root = page.one<HTMLElement>('.qr')
  const handle = qr(root)
  const path = page.one('.qr-modules')
  root.setAttribute('data-value', 'https://atlas.dev/signin/9f2c1a7e04')
  await tick()
  assert.equal(page.one('.qr-modules'), path, 'the same path, written again')
  assert.equal(path.getAttribute('d'), qrLayout('https://atlas.dev/signin/9f2c1a7e04').d)
  assert.equal(handle.value, 'https://atlas.dev/signin/9f2c1a7e04')
  root.setAttribute('data-level', 'Q')
  await tick()
  assert.equal(path.getAttribute('d'), qrLayout('https://atlas.dev/signin/9f2c1a7e04', { level: 'Q' }).d)
  assert.equal(page.one('.qr-code').getAttribute('viewBox'), qrLayout('https://atlas.dev/signin/9f2c1a7e04', { level: 'Q' }).viewBox)
})

test('qr: setting the value writes another code, dispatches nothing and leaves the attribute; the attribute still has the last word', async () => {
  const page = dom(markup())
  const root = page.one<HTMLElement>('.qr')
  const heard: string[] = []
  for (const type of ['input', 'change']) page.document.body.addEventListener(type, () => heard.push(type))
  const handle = qr(root)
  handle.value = 'https://atlas.dev/t/8F2K-QX41'
  assert.equal(handle.value, 'https://atlas.dev/t/8F2K-QX41')
  assert.equal(page.one('.qr-modules').getAttribute('d'), qrLayout('https://atlas.dev/t/8F2K-QX41').d)
  assert.equal(root.getAttribute('data-value'), 'https://ui.master.co')
  assert.deepEqual(heard, [])
  root.setAttribute('data-value', 'https://atlas.dev')
  await tick()
  assert.equal(handle.value, 'https://atlas.dev')
  assert.equal(page.one('.qr-modules').getAttribute('d'), qrLayout('https://atlas.dev').d)
})

test('qr: a value the code cannot hold is refused whole, and the drawing keeps the one it had', () => {
  const page = dom(markup())
  const handle = qr(page.one('.qr'))
  const before = page.one('.qr-modules').getAttribute('d')
  assert.throws(() => { handle.value = 'x'.repeat(3000) }, RangeError)
  assert.equal(handle.value, 'https://ui.master.co')
  assert.equal(page.one('.qr-modules').getAttribute('d'), before)
})

test('qr: a value too long in the attribute is reported, not thrown: the drawing stays and the rest of the page attaches', async () => {
  const page = dom(`${markup(`data-value="${'x'.repeat(3000)}"`)}${markup('data-value="atlas"')}`)
  const reported: unknown[] = []
  const global = globalThis as { reportError?: (error: unknown) => void }
  const before = global.reportError
  global.reportError = error => { reported.push(error) }
  try {
    const detach = attach(page.document as unknown as Document)
    assert.equal(reported.length, 1)
    assert.ok(reported[0] instanceof RangeError)
    assert.deepEqual(page.all('.qr-modules').map(path => path.getAttribute('d')), [qrLayout('atlas').d], 'the second code is written')
    // The same when a page writes such a value later: the code it had stays.
    const second = page.all<HTMLElement>('.qr')[1]
    second.setAttribute('data-value', 'y'.repeat(3000))
    await tick()
    assert.equal(reported.length, 2)
    assert.equal(page.one('.qr-modules').getAttribute('d'), qrLayout('atlas').d)
    detach()
  } finally {
    global.reportError = before
  }
})

test('qr: with a qr-mark in the root the code is written for a mark', () => {
  const page = dom(markup('data-value="https://atlas.dev/t/8F2K-QX41"', '\n  <img class="qr-mark" src="/demo/mark.svg" alt="">'))
  qr(page.one('.qr'))
  const expected = qrLayout('https://atlas.dev/t/8F2K-QX41', { mark: true })
  assert.equal(expected.level, 'H')
  assert.equal(page.one('.qr-modules').getAttribute('d'), expected.d)
  assert.equal(page.one('.qr-code').getAttribute('viewBox'), expected.viewBox)
  assert.equal(page.all('.qr-mark').length, 1, 'the mark is the page\'s and stays')
})

test('qr: detach stops following the attributes and leaves the drawing; attaching twice keeps one follower', async () => {
  const page = dom(markup())
  const root = page.one<HTMLElement>('.qr')
  const first = qr(root)
  const detach = qr(root)
  const drawn = page.one('.qr-modules').getAttribute('d')
  first()
  root.setAttribute('data-value', 'https://atlas.dev')
  await tick()
  assert.equal(page.one('.qr-modules').getAttribute('d'), qrLayout('https://atlas.dev').d, 'detaching the first, already replaced, leaves the second')
  detach()
  root.setAttribute('data-value', 'https://ui.master.co/components/qr')
  await tick()
  assert.equal(page.one('.qr-modules').getAttribute('d'), qrLayout('https://atlas.dev').d)
  assert.notEqual(drawn, qrLayout('https://atlas.dev').d)
  assert.equal(page.all('.qr-modules').length, 1)
})

test('qr: attach finds every qr', () => {
  const page = dom(`${markup('data-value="one"')}${markup('data-value="two" data-level="Q"')}`)
  const detach = attach(page.document as unknown as Document)
  assert.deepEqual(page.all('.qr-modules').map(path => path.getAttribute('d')), [qrLayout('one').d, qrLayout('two', { level: 'Q' }).d])
  detach()
})

test('qr: a mark laid over the code later, or taken away, writes the code for it', async () => {
  const value = 'https://atlas.dev/t/8F2K-QX41'
  const page = dom(markup(`data-value="${value}"`))
  const root = page.one<HTMLElement>('.qr')
  qr(root)
  assert.equal(page.one('.qr-modules').getAttribute('d'), qrLayout(value).d)
  const mark = page.document.createElement('span')
  mark.className = 'qr-mark'
  root.append(mark)
  await tick()
  assert.equal(page.one('.qr-modules').getAttribute('d'), qrLayout(value, { mark: true }).d)
  mark.remove()
  await tick()
  assert.equal(page.one('.qr-modules').getAttribute('d'), qrLayout(value).d)
})
