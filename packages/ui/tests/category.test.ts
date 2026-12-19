import { test } from 'node:test'
import assert from 'node:assert/strict'
import { contrast, over, parse, schemes, srgb } from '../scripts/oklch.ts'
import { block, categories } from '../scripts/category.ts'
import { code, read } from './support.ts'

/**
 * Category colors are data, not status, and they are read: their text must read on their own surface and on
 * every face a category part stands on, in both schemes of Moonstone, of Paper and of Porcelain, and a mark must be
 * found.
 */
const theme = code('theme.css')
const paper = code('themes/paper.css')
const porcelain = code('themes/porcelain.css')

function token(source: string, name: string) {
  return new RegExp(`--${name}:\\s*([^;]+);`).exec(source)?.[1].trim()
}

function faces(source: string) {
  return ['color-surface-base', 'color-surface-raised', 'color-surface-tray'].map(name => {
    const value = token(source, name) ?? token(theme, name)!
    return schemes(value).map(color => srgb(parse(color)))
  })
}

test('theme.css holds the category block scripts/category.ts writes', () => {
  assert.ok(read('theme.css').includes(block()), 'run "node --import tsx scripts/category.ts --write" in packages/ui')
})

test('category.css sets the four roles for every named palette', () => {
  const source = code('components/category.css')
  for (const name of categories) {
    for (const role of ['surface', 'text', 'line', 'mark']) {
      assert.ok(source.includes(`--category-${role}: var(--color-category-${name}-${role});`), `category-${name} sets no ${role}`)
    }
  }
})

for (const [label, source] of [['Moonstone / Obsidian', theme], ['Paper', paper], ['Porcelain', porcelain]] as const) {
  test(`every category reads on its surfaces in ${label}`, () => {
    const grounds = faces(source)
    for (const name of categories) {
      const [surface, text, line, mark] = ['surface', 'text', 'line', 'mark'].map(role => schemes(token(theme, `color-category-${name}-${role}`)!))
      for (const scheme of [0, 1]) {
        const own = srgb(parse(surface[scheme]))
        const words = srgb(parse(text[scheme]))
        const dot = srgb(parse(mark[scheme]))
        const where = `${name} (${scheme ? 'dark' : 'light'})`
        assert.ok(contrast(words, own) >= 4.5, `${where}: text on its surface is ${contrast(words, own).toFixed(2)}:1`)
        assert.ok(contrast(dot, own) >= 3, `${where}: the mark on its surface is ${contrast(dot, own).toFixed(2)}:1`)
        for (const face of grounds) {
          assert.ok(contrast(words, face[scheme]) >= 4.5, `${where}: text on a face is ${contrast(words, face[scheme]).toFixed(2)}:1`)
          assert.ok(contrast(dot, face[scheme]) >= 3, `${where}: the mark on a face is ${contrast(dot, face[scheme]).toFixed(2)}:1`)
        }
        // The line is decoration: it only has to be seen against the surface it outlines.
        assert.ok(contrast(over(parse(line[scheme]), own), own) > 1.1, `${where}: the line disappears`)
      }
    }
  })
}

for (const [label, source] of [['Moonstone / Obsidian', theme], ['Paper', paper], ['Porcelain', porcelain]] as const) {
  // checkbox-category fills with the mark and draws its check in the inverse ink: a graphic, held to 3 to 1.
  test(`the inverse ink is found on every category's mark in ${label}`, () => {
    const ink = schemes(token(source, 'color-text-inverse') ?? token(theme, 'color-text-inverse')!)
    for (const name of categories) {
      const mark = schemes(token(theme, `color-category-${name}-mark`)!)
      for (const scheme of [0, 1]) {
        const ratio = contrast(srgb(parse(ink[scheme])), srgb(parse(mark[scheme])))
        assert.ok(ratio >= 3, `${name} (${scheme ? 'dark' : 'light'}): the check on the mark is ${ratio.toFixed(2)}:1`)
      }
    }
  })
}

test('checkbox-category reads the mark, and falls back to the neutral checkbox', () => {
  const source = code('components/checkbox.css')
  assert.match(source, /\.checkbox-category:is\(:checked, :indeterminate\) \{\s*background: var\(--category-mark, var\(--color-surface-inverse\)\);/)
  assert.match(source, /\.checkbox-category:not\(:checked, :indeterminate\) \{[^}]*var\(--category-mark, var\(--color-line-strong\)\)/)
  // Its colors are the theme's, so forced colors must draw it as any checkbox: the rules stand outside them.
  const scoped = source.slice(source.indexOf('@media (forced-colors: none) {\n      &.checkbox-category'))
  assert.ok(scoped.startsWith('@media (forced-colors: none)'), 'the category rules are not kept out of forced colors')
})

test('red is a category and danger is a status, so they are different colors', () => {
  assert.notEqual(token(theme, 'color-category-red-text'), token(theme, 'color-danger'))
})
