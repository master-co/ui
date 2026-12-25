import { test } from 'node:test'
import assert from '../assert.ts'
import { dom } from './dom.ts'
import { barcode, barcodeLayout } from '../../behaviors/barcode.js'
import { attach } from '../../behaviors/index.js'

/**
 * The barcode behavior is an encoder, and one that is nearly right draws codes that look right and do not scan. So
 * a reader written here takes every code apart again, from its modules back to its value. It shares no code with the
 * encoder, and its table is not the encoder's: the patterns of the hundred data symbols were read off codes drawn by
 * another encoder (Core Image's CICode128BarcodeGenerator). Three whole codes of that encoder are compared module by module.
 */
const PATTERNS = (
  '6cc 66c 666 498 48c 44c 4c8 4c4 464 648 644 624 59c 4dc 4ce 5cc 4ec 4e6 672 65c 64e 6e4 674 76e 74c 72c 726 764 734 732 ' +
  '6d8 6c6 636 518 458 446 588 468 462 688 628 622 5b8 58e 46e 5d8 5c6 476 776 68e 62e 6e8 6e2 6ee 758 746 716 768 762 71a ' +
  '77a 642 78a 530 50c 4b0 486 42c 426 590 584 4d0 4c2 434 432 612 650 7ba 614 47a 53c 4bc 49e 5e4 4f4 4f2 7a4 794 792 6de ' +
  '6f6 7b6 578 51e 45e 5e8 5e2 7a8 7a2 5de 5ee 75e 7ae 684 690 69c'
).split(' ').map(word => Number.parseInt(word, 16).toString(2).padStart(11, '0'))
const STOP = '1100011101011'

const modules = (value: string) => barcodeLayout(value).modules.map(Number).join('')

/** From the modules back to the value: the symbols, the check, and the sets A, B and C with their changes. */
function read(bits: string) {
  assert.equal(bits.slice(-13), STOP, 'it ends with the stop')
  assert.equal((bits.length - 13) % 11, 0, 'its symbols are eleven modules each')
  const codes = (bits.slice(0, -13).match(/.{11}/g) ?? []).map(symbol => PATTERNS.indexOf(symbol))
  assert.ok(codes.every(code => code >= 0), 'every symbol is one of the standard')
  const check = codes.pop()!
  assert.equal(codes.reduce((sum, code, at) => sum + code * Math.max(1, at), 0) % 103, check, 'its check symbol agrees')
  const sets = { 103: 'A', 104: 'B', 105: 'C' } as Record<number, string>
  let set = sets[codes[0]], shifted = false, text = ''
  assert.ok(set, 'it begins with a start')
  for (const code of codes.slice(1)) {
    const now = shifted ? (set === 'A' ? 'B' : 'A') : set
    shifted = false
    if (set === 'C' && code < 100) text += String(code).padStart(2, '0')
    else if (code === 98 && set !== 'C') shifted = true
    else if (code === 99 && set !== 'C') set = 'C'
    else if (code === 100 && set !== 'B') set = 'B'
    else if (code === 101 && set !== 'A') set = 'A'
    else {
      assert.ok(code < 96, `a character of set ${now}, not symbol ${code}`)
      text += String.fromCharCode(now === 'A' && code >= 64 ? code - 64 : code + 32)
    }
  }
  return { text, codes, check }
}

test('barcode: the reader\'s table is a table of Code 128', () => {
  assert.equal(PATTERNS.length, 106)
  assert.equal(new Set(PATTERNS).size, 106)
  for (const pattern of PATTERNS) {
    assert.match(pattern, /^1+0+1+0+1+0+$/, 'three bars and three spaces')
    assert.equal(pattern.replaceAll('0', '').length % 2, 0, 'an even number of dark modules')
  }
})

test('barcode: known codes have the symbols the worked examples print', () => {
  // The example of the encyclopedia, whose check symbol is 88, and three with their changes of set.
  assert.deepEqual(barcodeLayout('Wikipedia').codes, [104, 55, 73, 75, 73, 80, 69, 68, 73, 65, 88, 106])
  assert.equal(barcodeLayout('Wikipedia').check, 88)
  assert.deepEqual(barcodeLayout('1234567890').codes, [105, 12, 34, 56, 78, 90, 85, 106], 'figures in pairs')
  assert.deepEqual(barcodeLayout('HI345678').codes, [104, 40, 41, 99, 34, 56, 78, 68, 106], 'letters, then figures in pairs')
  assert.deepEqual(barcodeLayout('').codes, [104, 1, 106], 'the code of nothing')
})

test('barcode: codes are those another encoder draws, module by module', () => {
  assert.equal(modules('A1'), '110100100001010001100010011100110100001001101100011101011')
  assert.equal(modules('PJJ123C'), '1101001000011101110110101101110001011011100010011100110110011100101100101110010001000110111010001101100011101011')
  assert.equal(modules('HI345678'), '11010010000110001010001100010001010111011110100010110001110001011011000010100100001001101100011101011')
})

test('barcode: what it is made for reads back', () => {
  for (const value of ['ATL-2048-7719', 'LIB 0042 1187', '204877190042', 'DESK-07', 'x1234y', '12345', '1', '12', 'a', '~{|}', 'Tab\there', 'A\u0000B\u001fC', 'ab\u0001cd', '\u0001a\u0002b']) {
    assert.equal(read(modules(value)).text, value, JSON.stringify(value))
  }
  const ascii = String.fromCharCode(...Array.from({ length: 128 }, (_, code) => code))
  assert.equal(read(modules(ascii)).text, ascii, 'every character of ASCII')
  assert.equal(read(modules([...ascii].reverse().join(''))).text, [...ascii].reverse().join(''))
})

test('barcode: two thousand values of every kind read back, and none is longer than set B alone', () => {
  let seed = 41
  const random = (below: number) => (seed = (seed * 1103515245 + 12345) % 2147483648) % below
  const kinds = ['0123456789', 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-', 'abcdefghijklmnopqrstuvwxyz0123456789 ', '0123456789a\u0001', '\u0001\u0002aA0']
  for (let index = 0; index < 2000; index += 1) {
    const kind = kinds[index % kinds.length]
    const value = Array.from({ length: 1 + random(24) }, () => kind[random(kind.length)]).join('')
    const { text, codes } = read(modules(value))
    assert.equal(text, value)
    // A start and a symbol to a character is what a code without a change of set takes.
    if (/^[ -~]*$/.test(value)) assert.ok(codes.length <= value.length + 1, `${value} is written in ${codes.length} symbols`)
    if (/^(\d\d)+$/.test(value)) assert.equal(codes.length, value.length / 2 + 1, 'an even number of figures is two to a symbol')
  }
})

test('barcode: the drawing is one path of bars in a box of modules, ten of quiet zone at either end', () => {
  const layout = barcodeLayout('ATL-2048-7719')
  assert.equal(layout.size, layout.modules.length)
  assert.equal(layout.viewBox, `0 0 ${layout.size + 20} 40`)
  const drawn = Array.from({ length: layout.size + 20 }, () => false)
  assert.match(layout.d, /^(M\d+ 0h\d+v40h-\d+z)+$/, 'every bar is as tall as the drawing')
  for (const [, x, width, back] of layout.d.matchAll(/M(\d+) 0h(\d+)v40h-(\d+)z/g)) {
    assert.equal(width, back)
    for (let at = 0; at < Number(width); at += 1) drawn[Number(x) + at] = true
  }
  assert.deepEqual(drawn, [...Array(10).fill(false), ...layout.modules, ...Array(10).fill(false)])
})

test('barcode: a character outside ASCII is a RangeError that names it', () => {
  assert.throws(() => barcodeLayout('café'), (error: Error) => error instanceof RangeError && /é/.test(error.message))
  assert.throws(() => barcodeLayout('台北'), RangeError)
  assert.throws(() => barcodeLayout('\u0080'), RangeError)
})

const markup = (attributes = 'data-value="ATL-2048-7719"', more = '') => `
<div class="barcode" ${attributes}>
  <svg class="barcode-code" role="img" aria-label="Barcode of the parcel"></svg>${more}
</div>`
const settled = () => new Promise(done => setTimeout(done))

test('barcode: the behavior writes the viewBox and one path of the root\'s data-value into the svg, and nothing else', () => {
  const page = dom(markup(undefined, '\n  <span>ATL-2048-7719</span>'))
  barcode(page.one('.barcode'))
  const layout = barcodeLayout('ATL-2048-7719')
  assert.equal(page.one('.barcode-code').getAttribute('viewBox'), layout.viewBox)
  assert.equal(page.one('.barcode-code').getAttribute('preserveAspectRatio'), 'none', 'its bars keep their height in a narrow room')
  assert.equal(page.all('.barcode-code > *').length, 1)
  assert.equal(page.one('.barcode-code > path').getAttribute('d'), layout.d)
  assert.equal(page.one('.barcode > span').textContent, 'ATL-2048-7719', 'the characters are the page\'s')
  assert.deepEqual(page.errors, [])
})

test('barcode: a code a server drew is left as it is', async () => {
  const { viewBox, d } = barcodeLayout('DESK-07')
  const page = dom(`<div class="barcode" data-value="DESK-07"><svg class="barcode-code" viewBox="${viewBox}" preserveAspectRatio="none"><path d="${d}"></path></svg></div>`)
  const path = page.one('path'), before = page.one('.barcode').innerHTML
  barcode(page.one('.barcode'))
  await settled()
  assert.equal(page.one('path'), path)
  assert.equal(page.one('.barcode').innerHTML, before)
})

test('barcode: a root without a value, or without the svg, is left alone', () => {
  const page = dom(`${markup('')}<div class="barcode" data-value="DESK-07"></div>`)
  for (const root of page.all('.barcode')) barcode(root)
  assert.equal(page.all('path').length, 0)
  assert.deepEqual(page.errors, [])
})

test('barcode: the code follows data-value, and a drawing put in place of the one before is written', async () => {
  const page = dom(markup())
  const root = page.one('.barcode')
  barcode(root)
  root.setAttribute('data-value', 'DESK-07')
  await settled()
  assert.equal(page.one('path').getAttribute('d'), barcodeLayout('DESK-07').d)
  root.innerHTML = '<svg class="barcode-code"></svg>'
  await settled()
  assert.equal(page.one('path').getAttribute('d'), barcodeLayout('DESK-07').d)
})

test('barcode: setting the value writes another code and leaves the attribute, which still has the last word', async () => {
  const page = dom(markup())
  const root = page.one('.barcode')
  const code = barcode(root)
  assert.equal(code.value, 'ATL-2048-7719')
  code.value = 'DESK-07'
  assert.equal(code.value, 'DESK-07')
  assert.equal(page.one('path').getAttribute('d'), barcodeLayout('DESK-07').d)
  assert.equal(root.getAttribute('data-value'), 'ATL-2048-7719')
  root.setAttribute('data-value', 'DESK-08')
  await settled()
  assert.equal(code.value, 'DESK-08')
  assert.equal(barcode(root, { value: 'DESK-09' }).value, 'DESK-09', 'the option takes the place of the attribute')
  assert.equal(page.one('path').getAttribute('d'), barcodeLayout('DESK-09').d)
})

test('barcode: a value the code cannot hold is refused whole, and the drawing keeps the one it had', () => {
  const page = dom(markup())
  const code = barcode(page.one('.barcode'))
  assert.throws(() => { code.value = 'café' }, RangeError)
  assert.equal(code.value, 'ATL-2048-7719')
  assert.equal(page.one('path').getAttribute('d'), barcodeLayout('ATL-2048-7719').d)
})

test('barcode: such a value in the attribute is reported, not thrown, and the rest of the page attaches', () => {
  const page = dom(`${markup('data-value="café"')}${markup('data-value="DESK-07"')}`)
  const reported: unknown[] = [], before = globalThis.reportError
  globalThis.reportError = error => { reported.push(error) }
  try {
    const detach = attach(page.document as unknown as Document)
    assert.equal(reported.length, 1)
    assert.ok(reported[0] instanceof RangeError)
    assert.equal(page.all('path').length, 1)
    assert.equal(page.one('path').getAttribute('d'), barcodeLayout('DESK-07').d)
    detach()
  } finally { globalThis.reportError = before }
})

test('barcode: detach stops following the attribute and leaves the drawing', async () => {
  const page = dom(markup())
  const root = page.one('.barcode')
  barcode(root)
  const detach = barcode(root)
  detach()
  root.setAttribute('data-value', 'DESK-07')
  await settled()
  assert.equal(page.one('path').getAttribute('d'), barcodeLayout('ATL-2048-7719').d)
})
