/**
 * Addresses and ranges, IPv4 and IPv6, read from what somebody typed.
 *
 * `read` answers `{ wrong }`, a sentence that says what to put right, or a range as two whole numbers, `first` and
 * `last`. Then two ranges are compared without text: one is inside another when its ends are.
 */
const number = new Intl.NumberFormat('en')
const EXAMPLE = 'Write one address, such as 203.0.113.24, or a range, such as 203.0.113.0/24.'
/** Networks that exist only inside a building. A server on the internet never sees an address from them. */
const INSIDE = ['10.0.0.0/8', '172.16.0.0/12', '192.168.0.0/16', '127.0.0.0/8', 'fc00::/7', 'fe80::/10', '::1/128']

function read4(text) {
  const parts = text.split('.')
  if (parts.some((part) => !/^\d+$/.test(part))) return { wrong: EXAMPLE }
  if (parts.length !== 4) return { wrong: `An address has four numbers, and this has ${parts.length}.` }
  const high = parts.find((part) => Number(part) > 255)
  if (high) return { wrong: `${high} is too high. Each number goes from 0 to 255.` }
  const zero = parts.find((part) => /^0\d/.test(part))
  if (zero) return { wrong: `Write ${Number(zero)} and not ${zero}. Some systems read the zero in another way.` }
  return { value: parts.reduce((sum, part) => sum * 256n + BigInt(part), 0n) }
}

function read6(text) {
  const halves = text.split('::')
  const groups = halves.map((half) => half ? half.split(':') : [])
  const count = groups.flat().length
  if (halves.length > 2 || groups.flat().some((group) => !/^[\da-f]{1,4}$/i.test(group))) return { wrong: 'This is not an IPv6 address. Write it like 2001:db8:4a::10.' }
  if (halves.length === 1 ? count !== 8 : count > 7) return { wrong: `An IPv6 address has eight groups, and this has ${count}.` }
  const all = halves.length === 1 ? groups[0] : [...groups[0], ...Array(8 - count).fill('0'), ...groups[1]]
  return { value: all.reduce((sum, group) => sum * 65536n + BigInt(`0x${group}`), 0n) }
}

/** An address in its shortest usual form: the longest run of empty groups in an IPv6 address becomes `::`. */
export function write({ size }, value) {
  if (size === 32) return [24n, 16n, 8n, 0n].map((shift) => (value >> shift) & 255n).join('.')
  const groups = Array.from({ length: 8 }, (_, index) => ((value >> BigInt(112 - index * 16)) & 65535n).toString(16)).join(':')
  const run = [...groups.matchAll(/(?<![\da-f])0(?::0)+(?![\da-f])/g)].sort((a, b) => b[0].length - a[0].length)[0]
  if (!run) return groups
  return `${groups.slice(0, run.index).replace(/:$/, '')}::${groups.slice(run.index + run[0].length).replace(/^:/, '')}`
}

export function read(typed) {
  const [address, length, ...rest] = typed.trim().split('/').map((part) => part.trim())
  if (!address || rest.length) return { wrong: EXAMPLE }
  const size = address.includes(':') ? 128 : 32
  const { wrong, value } = size === 128 ? read6(address) : read4(address)
  if (wrong) return { wrong }
  if (length !== undefined && !(/^\d+$/.test(length) && Number(length) <= size)) return { wrong: `After the slash comes a number from 1 to ${size}.` }
  const bits = length === undefined ? size : Number(length)
  if (bits === 0) return { wrong: 'This is every address there is, which is the same as no list.' }
  const span = 1n << BigInt(size - bits)
  const first = value - value % span
  const range = { size, bits, first, last: first + span - 1n }
  range.text = write(range, first) + (bits === size ? '' : `/${bits}`)
  /** The address was typed with a range it is not the start of, so it may have been meant alone. */
  if (value !== first) range.meant = write(range, value)
  return range
}

export const inside = (inner, outer) => inner.size === outer.size && inner.first >= outer.first && inner.last <= outer.last
export const onlyInside = (range) => INSIDE.some((text) => inside(range, read(text)))

/** What a range covers, in a few words. */
export function brief({ size, bits }) {
  if (bits === size) return 'one address'
  return size === 32 ? `${number.format(2 ** (size - bits))} addresses` : 'IPv6 network'
}

/** What a range covers, from its first address to its last. */
export function cover(range) {
  const { size, bits, first, last } = range
  if (bits === size) return 'One address.'
  if (size === 32) return `${write(range, first)} to ${write(range, last)}, ${number.format(last - first + 1n)} addresses.`
  // A range that ends between two groups is read more easily as what every address in it begins with.
  if (bits % 16 === 0) return `Every address that begins with ${Array.from({ length: bits / 16 }, (_, index) => ((first >> BigInt(112 - index * 16)) & 65535n).toString(16)).join(':')}:`
  return `${write(range, first)} to ${write(range, last)}.`
}
