import { test } from 'node:test'
import assert from 'node:assert/strict'
import { block, scope, themes, tokens } from '../scripts/scope.ts'
import { code, compile, imports, read } from './support.ts'

/**
 * A token made of other tokens is worked out where it is declared. The scope class declares those tokens again
 * on a region, from each theme's `--scope` mixin, which `scripts/scope.ts` writes from the theme's own tokens.
 */
for (const file of themes()) {
  test(`${file} holds the scope block scripts/scope.ts writes`, () => {
    assert.ok(read(file).includes(block(file)), 'run "node --import tsx scripts/scope.ts --write" in packages/ui')
  })
}

test('the scope declares every token made of the theme\'s own tokens, and none that reads the preset alone', () => {
  const declared = tokens(read('theme.css'))
  const found = scope('theme.css')
  for (const name of ['--shadow-flat', '--shadow-raised', '--shadow-overlay', '--shadow-ink', '--color-line-control', '--color-surface-tip']) assert.ok(found.has(name), name)
  // A project sets its brand at the root; a scope that declared the default again would take it back.
  for (const name of ['--color-brand', '--color-brand-text', '--color-surface-base', '--contour-width', '--radius-control']) assert.equal(found.has(name), false, name)
  for (const [name, value] of found) assert.equal(value, declared.get(name), name)
})

test('another theme\'s scope holds every token the default one does, with its own values', () => {
  const base = scope('theme.css')
  for (const file of themes().filter(each => each !== 'theme.css')) {
    const own = tokens(read(file))
    const found = scope(file)
    for (const name of base.keys()) assert.ok(found.has(name), `${file}: ${name}`)
    for (const [name, value] of found) assert.equal(value, own.get(name) ?? base.get(name), `${file}: ${name}`)
    // What is made of other tokens only in this theme: a raised face with no fall follows the face a region sets.
    if (file === 'themes/paper.css') assert.equal(found.get('--color-surface-raised-low'), 'var(--color-surface-raised)')
  }
})

test('scope.css applies the mixin and declares nothing of its own', () => {
  const source = code('components/scope.css')
  assert.match(source, /\.scope\s*\{\s*@apply --scope;\s*\}/)
  const css = compile(imports).css as string
  const rule = /\.scope\{([^}]*)\}/.exec(css)?.[1] ?? ''
  for (const name of scope('theme.css').keys()) assert.ok(rule.includes(`${name}:`), `${name} is declared on .scope`)
  assert.equal(/(?:^|;)(?!--)[a-z-]+:/.test(rule), false, 'only custom properties')
})
