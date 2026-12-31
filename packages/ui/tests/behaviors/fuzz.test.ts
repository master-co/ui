import { test } from 'node:test'
import * as fc from 'fast-check'
import assert from '../assert.ts'
import { dom } from './dom.ts'
import { chart, chartCsv, chartForms, chartMarkup, type ChartConfig } from '../../behaviors/chart.js'

/** Charts and transcripts draw words other people wrote, so none of them may become markup. */
const word = fc.array(fc.oneof(
  fc.constantFrom('<img src=x onerror=alert(1)>', '"', '\'', '>', '<', '&', '&lt;', '&quot;', '</text>', '</svg>', '</style>', '<!--', '-->', ' style="', ' onerror="alert(1)', '`', '=', '\n', '\0'),
  fc.string({ unit: 'binary', maxLength: 4 })
), { minLength: 1, maxLength: 5 }).map(parts => parts.join(''))

const amount = fc.integer({ min: 1, max: 100 })
const series = fc.record({
  name: word,
  category: word,
  values: fc.array(amount, { minLength: 3, maxLength: 3 }),
  ranges: fc.constant([[1, 4], [2, 6], [3, 9]] as [number, number][]),
  value: amount,
  target: amount,
  bands: fc.constant([30, 60, 100]),
  points: fc.array(fc.record({ x: amount, y: amount, size: amount, label: word }), { minLength: 1, maxLength: 3 }),
  children: fc.array(fc.record({ name: word, value: amount }), { minLength: 1, maxLength: 3 })
})
const config = fc.record({
  type: fc.constantFrom(...chartForms()),
  label: word,
  labels: fc.array(word, { minLength: 3, maxLength: 3 }),
  series: fc.array(series, { minLength: 1, maxLength: 3 }),
  references: fc.array(fc.record({ value: amount, label: word }), { maxLength: 1 }),
  center: fc.record({ value: word, label: word }),
  grades: fc.array(word, { minLength: 3, maxLength: 3 }),
  total: word,
  legendLabel: word,
  values: fc.boolean(),
  toggle: fc.boolean()
}) as fc.Arbitrary<ChartConfig>

/** A tag as the charts write it, whose attribute values are quoted. */
const TAG = /<(\/?)([a-z]+)((?: [a-zA-Z][a-zA-Z0-9-]*(?:="[^"<>]*")?)*)\/?>/g
const ELEMENTS = new Set(['div', 'svg', 'g', 'path', 'rect', 'circle', 'line', 'text', 'span', 'p', 'ul', 'li', 'label', 'input'])

test('fuzz: the words of a chart stay text and attribute values, in every form', async () => {
  await fc.assert(fc.property(config, given => {
    const words = chartMarkup(given).replace(TAG, (_, close: string, name: string, attributes: string) => {
      assert.ok(ELEMENTS.has(name), `writes no <${close}${name}>`)
      assert.doesNotMatch(attributes.replace(/="[^"]*"/g, ''), / on/, 'writes no event handler')
      return ''
    })
    assert.doesNotMatch(words, /[<>"]/)
  }), { numRuns: 1500 })
})

test('fuzz: a chart that writes itself keeps its words, and nothing in them is a style', async () => {
  await fc.assert(fc.property(word, name => {
    const page = dom('<figure class="chart"></figure>')
    const stop = chart(page.one('.chart'), { type: 'bar', labels: [name], series: [{ name, values: [1] }, { name: 'b', values: [2] }] })
    assert.equal(page.all('img').length, 0)
    assert.equal(page.all('[data-style], [onerror]').length, 0)
    if (!/[\0\r]/.test(name)) assert.equal(page.one('.chart-point').getAttribute('data-label'), name)
    stop()
  }), { numRuns: 100 })
})

test('fuzz: no cell of a chart\'s data is a formula, or breaks its row', async () => {
  await fc.assert(fc.property(word, name => {
    const csv = chartCsv({ type: 'bar', labels: [name, 'b'], series: [{ name: 'a', values: [1, 2] }] })
    const cells = [...csv.matchAll(/(?:"((?:[^"]|"")*)"|([^",\r\n]*))(,|\r\n)/g)].map(([, quoted, plain]) => quoted === undefined ? plain : quoted.replaceAll('""', '"'))
    assert.equal(cells.length, 6)
    assert.doesNotMatch(cells[2], /^[=+\-@\t\r]/)
    assert.equal(cells[2], /^[=+\-@\t\r]/.test(name) ? `'${name}` : name)
  }), { numRuns: 2000 })
})
