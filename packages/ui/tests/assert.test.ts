import { test } from 'node:test'
import strict from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import assert from './assert.ts'
import { dom } from './behaviors/dom.ts'

/** What an assertion throws, or undefined when it holds. */
const failure = (run: () => void) => {
  try { run() } catch (error) { return error as { code: string, message: string, actual: unknown, expected: unknown } }
}

test('assert: a node is compared by identity and a failure names it', () => {
  const { one } = dom('<input id="a" class="input input-sm"><input id="b">')
  assert.equal(one('#a'), one('#a'))
  assert.notEqual(one('#a'), one('#b'))
  const error = failure(() => assert.equal(one('#a'), one('#b')))
  strict.equal(error?.code, 'ERR_ASSERTION')
  strict.match(String(error?.actual), /^<input#a\.input\.input-sm> \(node \d+\)$/)
  strict.match(String(error?.expected), /^<input#b> \(node \d+\)$/)
  strict.ok(error!.message.length < 1000)
  strict.equal(failure(() => assert.equal(one('#a'), null))?.expected, null)
  strict.match(failure(() => assert.equal(one('#a'), one('#b'), 'the first has focus'))!.message, /^the first has focus/)
  strict.ok(failure(() => assert.notEqual(one('#a'), one('#a'))))
})

test('assert: nodes in arrays and objects are compared by identity too', () => {
  const { all, document, window } = dom('<i></i><i></i>')
  const [first, second] = all('i')
  assert.deepEqual([first, { node: second }], [first, { node: second }])
  assert.notDeepEqual([first], [second])
  strict.ok(failure(() => assert.deepEqual([first], [second])), 'two alike are not one')
  strict.ok(failure(() => assert.deepEqual([first], [first, second])))
  strict.ok(failure(() => assert.deepEqual({ at: document }, { at: window })))
})

test('assert: values that hold no node are left to Node', () => {
  assert(true)
  assert.deepEqual({ a: [1, new Map([[1, 2]])] }, { a: [1, new Map([[1, 2]])] })
  strict.ok(failure(() => assert.equal(1, '1')))
  strict.ok(failure(() => assert.deepEqual([1], ['1'])))
  strict.ok(failure(() => assert.ok(0)))
})

test('assert: every test that holds DOM nodes uses it', () => {
  const files = ['behaviors', 'frameworks'].flatMap((directory) => readdirSync(new URL(`${directory}/`, import.meta.url)).filter((file) => file.endsWith('.ts')).map((file) => `${directory}/${file}`))
  const direct = files.filter((file) => {
    const source = readFileSync(new URL(file, import.meta.url), 'utf8')
    return /from '[^']*\/dom\.ts'/.test(source) && /from 'node:assert/.test(source)
  })
  strict.deepEqual(direct, [], 'import assert from tests/assert.ts: a failure of Node\'s own never ends on a node')
})
