import strict from 'node:assert/strict'

/**
 * `node:assert/strict` for tests that hold DOM nodes. When an assertion fails, Node's own writes out both
 * values in full, and from one happy-dom node every other object of its window is in reach: the message never
 * ends and takes hundreds of gigabytes. Here a node is compared by identity and named by its tag, id and
 * classes, so a failure says what it found at once. Values that hold no node go to Node's assertions as they are.
 */

/** Numbers each node named, so that two alike are told apart. */
const numbers = new WeakMap<object, number>()
let count = 0

const isObject = (value: unknown): value is Record<string, any> => typeof value === 'object' && value !== null
/** A node, or the window, which has every node in reach. */
const isNode = (value: unknown): value is Record<string, any> => isObject(value) && (typeof value.nodeType === 'number' || value.window === value)
/** An array or a plain object: what a test puts nodes in. */
const isHolder = (value: unknown): value is Record<string, any> => {
  if (Array.isArray(value)) return true
  if (!isObject(value) || isNode(value)) return false
  const prototype = Object.getPrototypeOf(value)
  return prototype === null || prototype === Object.prototype
}

function name(node: Record<string, any>) {
  if (!numbers.has(node)) numbers.set(node, ++count)
  const id = node.getAttribute?.('id')
  const classes = node.getAttribute?.('class')?.trim().split(/\s+/).filter(Boolean) ?? []
  const label = node.localName ? [node.localName, id && `#${id}`, ...classes.map((item: string) => `.${item}`)].filter(Boolean).join('') : node.nodeName ?? 'window'
  return `<${label}> (node ${numbers.get(node)})`
}

function holdsNode(value: unknown, seen = new Set<unknown>()): boolean {
  if (isNode(value)) return true
  if (!isHolder(value) || seen.has(value)) return false
  seen.add(value)
  return Object.values(value).some((item) => holdsNode(item, seen))
}

/** The value with every node in it replaced by its name. */
function named(value: unknown, seen = new Map<unknown, unknown>()): unknown {
  if (isNode(value)) return name(value)
  if (!isHolder(value)) return value
  if (seen.has(value)) return seen.get(value)
  const copy: any = Array.isArray(value) ? [] : Object.create(Object.getPrototypeOf(value))
  seen.set(value, copy)
  if (Array.isArray(value)) copy.length = value.length
  for (const [key, item] of Object.entries(value)) copy[key] = named(item, seen)
  return copy
}

// The message is passed on only when there is one: Node refuses one that is undefined.
type Compare = (actual: unknown, expected: unknown, ...message: any[]) => void

const byIdentity = (compare: Compare): Compare => function assertion(actual, expected, ...message) {
  if (isNode(actual) || isNode(expected)) compare(named(actual), named(expected), ...message)
  else compare(actual, expected, ...message)
}
const byContent = (compare: Compare): Compare => function assertion(actual, expected, ...message) {
  if (holdsNode(actual) || holdsNode(expected)) compare(named(actual), named(expected), ...message)
  else compare(actual, expected, ...message)
}

const equal = byIdentity(strict.equal)
const notEqual = byIdentity(strict.notEqual)
const deepEqual = byContent(strict.deepEqual)
const notDeepEqual = byContent(strict.notDeepEqual)

// Declared with its type, which TypeScript asks of an assertion function.
const assert: typeof strict = Object.assign(((...args: Parameters<typeof strict>) => strict(...args)) as typeof strict, strict, {
  equal,
  strictEqual: equal,
  notEqual,
  notStrictEqual: notEqual,
  deepEqual,
  deepStrictEqual: deepEqual,
  notDeepEqual,
  notDeepStrictEqual: notDeepEqual
})

export default assert
