import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { createRequire } from 'node:module'
import releases from '../../../site/utils/release-figures.json' with { type: 'json' }
import { filmMarkdown, filmOf } from '../../../site/utils/films.ts'

/**
 * The numbers in the blog's drawings come from a file or from a package, but the words around them are typed. Each is
 * held to its source here, in every language, so a caption cannot say what its drawing does not show.
 */
const site = new URL('../../../site/', import.meta.url)
const locales = ['en', 'tw', 'ja', 'ko', 'cn']
const post = (version: string, locale: string) => readFileSync(new URL(`content/blog/master-ui-v${version}/content${locale === 'en' ? '' : `.${locale}`}.mdx`, site), 'utf8')
const release = (version: string) => releases.find(entry => entry.version === version)!
const figure = (source: string, name: string) => new RegExp(`<GuideFigure name="${name}"[\\s\\S]*?</GuideFigure>`).exec(source)![0]

test('every contract of a release says what script it needs', () => {
  assert.ok(releases.length)
  for (const { tag, components, script } of releases) assert.equal(script.none + script.optional + script.required, components, tag)
})

test('the chart of blocks draws the counts of the release figures', () => {
  for (const locale of locales) {
    const chart = /<ComponentPreview name="growth"[\s\S]*?`\} \/>/.exec(post('2-6', locale))![0]
    const labels = [...chart.match(/labels: \[(.*?)\]/)![1].matchAll(/'([\d.]+)'/g)].map(match => match[1])
    const values = JSON.parse(chart.match(/values: (\[.*?\])/)![1])
    const drawn = releases.slice(0, releases.findIndex(entry => entry.version === '2.6') + 1)
    assert.deepEqual([labels, values], [drawn.map(entry => entry.version), drawn.map(entry => entry.blocks)], locale)
  }
})

test('what 2.0 says of its scripts is what its contracts say', () => {
  const { components, script } = release('2.0')
  for (const locale of locales) {
    const text = figure(post('2', locale), 'release-scripts')
    assert.ok(text.includes(String(components)) && text.includes(String(script.none + script.optional)), locale)
  }
  // The rest are written as words in some languages; the English ones stand for them.
  assert.deepEqual([script.none, script.optional, script.required], [80, 30, 19])
})

test('the gaps the icon drawing names are those of the icons', () => {
  const require = createRequire(new URL('package.json', site))
  const gap = (size: number) => {
    const svg = readFileSync(require.resolve(`@master/icons/svg/${size}/soft/keyboard.svg`), 'utf8')
    const keys = Math.max(...[...svg.matchAll(/cy="([\d.]+)" r="([\d.]+)"/g)].map(([, y, r]) => Number(y) + Number(r)))
    const bar = Number(/<path d="M[\d.]+ ([\d.]+)L/.exec(svg)![1]) - Number(/stroke-width="([\d.]+)"/.exec(svg)![1]) / 2
    return ((bar - keys) * 16 / size).toFixed(1)
  }
  for (const locale of locales) {
    const text = figure(post('2-1', locale), 'icon-sizes')
    assert.ok(text.includes(gap(24)) && text.includes(gap(16)), `${locale}: ${gap(24)} and ${gap(16)}`)
  }
})

test('the sizes the blueprint drawings write are those of the stylesheet', () => {
  const css = (path: string) => readFileSync(new URL(`../../../packages/ui/${path}`, import.meta.url), 'utf8')
  const pixels = (value: string) => value.endsWith('rem') ? parseFloat(value) * 16 : parseFloat(value)
  const theme = css('theme.css')
  const token = (name: string) => pixels(new RegExp(`--${name}: ([\\d.]+(?:rem|px));`).exec(theme)![1])
  const art = (name: string) => readFileSync(new URL(`components/guide-art/${name}.astro`, site), 'utf8')

  // A small button and the box around it that answers a finger.
  assert.match(css('components/button.css'), /&\.btn-xs \{\s*--btn-height: var\(--height-control-xs\);/)
  const drawn = token('height-control-xs')
  const answers = pixels(/@mixin --touch-target \{[\s\S]*?\(100% - ([\d.]+rem)\) \/ 2/.exec(theme)![1])
  for (const size of [drawn, answers]) {
    assert.ok(art('touch-target').includes(`value="${size} px"`) && art('touch-target').includes(`calc(${size}px * var(--scale))`), `${size} px`)
  }

  // A card's picture, inside a corner of 8px that it follows or does not.
  const card = css('components/card.css')
  const inset = pixels(/--card-media-inset: ([\d.]+px);/.exec(card)![1])
  assert.match(card, /--card-radius: var\(--radius-surface\);/)
  const outer = Number(/outer = (\d+)/.exec(art('card-corners'))![1])
  const bend = (inner: number) => +((inset + inner) * Math.SQRT2 - inner - outer * (Math.SQRT2 - 1)).toFixed(1)
  const kept = bend(token('radius-surface') - inset), followed = bend(outer - inset)
  assert.equal(followed, inset)
  for (const locale of locales) {
    const text = figure(post('2-6', locale), 'card-corners')
    assert.ok(text.includes(String(kept)) && text.includes(String(followed)), `${locale}: ${kept} and ${followed}`)
  }
})

test('each film an article shows is served, small enough to press play on, and exported as a link', () => {
  const served = new Set<string>()
  for (const version of ['2', '2-1', '2-2', '2-3', '2-4', '2-5', '2-6']) for (const locale of locales) {
    const source = post(version, locale)
    for (const [, name] of source.matchAll(/^<Film name="([\w-]+)"/gm)) {
      const film = filmOf(name, locale)
      for (const path of [film.src, film.poster]) {
        const file = new URL(`public${path}`, site)
        assert.ok(existsSync(file), path)
        served.add(path.slice('/film/'.length))
      }
      assert.ok(statSync(new URL(`public${film.src}`, site)).size <= 5_000_000, `${film.src} is over 5 MB`)
      assert.ok(statSync(new URL(`public${film.poster}`, site)).size <= 100_000, `${film.poster} is over 100 kB`)
      assert.ok(filmMarkdown(source, 'https://ui.master.co', locale).includes(`](https://ui.master.co${film.src})**`))
    }
  }
  assert.deepEqual(readdirSync(new URL('public/film/', site)).filter(file => !file.startsWith('.')).sort(), [...served].sort())
  assert.throws(() => filmMarkdown('<Film name="eight-details" />', '', 'en'), /standalone tags/)
})
