import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRenderSessionSync } from '@master/css/node'
import { scope, tokens } from '../scripts/scope.ts'
import { code, compile, imports, read, themes } from './support.ts'

/**
 * A value under a condition. Master CSS writes the theme's tokens as `:root,:host` rules of their own. From 2.2.1
 * they are in `theme.tokens`, a layer the theme layer's own rules outrank, so a rule in the theme layer that sets
 * one of those tokens on the root under `@media`, `@supports` or `@container` beats, under its condition, every
 * project that sets the token for itself in `@theme`. Before 2.2.1, where a documentation preview or a project is
 * compiled, they come after the stylesheet's own rules, so the same rule loses to the token's ordinary value
 * whatever its condition says, and one made heavier to win beats every project's value as well. Either way the
 * rule costs a value, its own or a project's. So a theme sets no token under a condition: the token reads a property of its own
 * first, as `--color-line-contour: var(--color-line-contour-more-contrast, …ordinary…)`, and the condition sets
 * that property, which is no token, so the engine leaves it where it is written. A project's own value for the
 * token then holds in both modes. tests/frameworks/browser.test.ts holds the result in a browser, compiled each way.
 */

type Rule = { conditions: string[], selectors: string[], properties: string[] }

/** The style rules of a stylesheet, each with the conditional at-rules around it. Mixins and the theme block are not rules. */
function rules(css: string, conditions: string[] = [], found: Rule[] = []) {
  let at = 0
  let prelude = ''
  while (at < css.length) {
    const char = css[at]
    if (char === ';') { prelude = ''; at++; continue }
    if (char !== '{') { prelude += char; at++; continue }
    let depth = 1
    let end = at + 1
    for (; end < css.length && depth; end++) depth += css[end] === '{' ? 1 : css[end] === '}' ? -1 : 0
    const body = css.slice(at + 1, end - 1)
    const head = prelude.trim().replace(/\s+/g, ' ')
    if (/^@(media|supports|container)\b/.test(head)) rules(body, [...conditions, head], found)
    else if (head.startsWith('@layer')) rules(body, conditions, found)
    else if (!head.startsWith('@')) {
      const own = body.replace(/\{[^{}]*\}/g, '')
      found.push({ conditions, selectors: head.split(',').map(selector => selector.trim()), properties: [...own.matchAll(/(?:^|;)\s*(--[\w-]+)\s*:/g)].map(match => match[1]) })
    }
    prelude = ''
    at = end
  }
  return found
}

const suffix = '-more-contrast'
const onRoot = (rule: Rule) => rule.selectors.every(selector => /^:(root|host)\b/.test(selector))
const contrast = (file: string) => rules(code(file)).filter(rule => onRoot(rule) && rule.conditions.includes('@media (prefers-contrast: more)'))

/** The tokens the engine writes for the library and a theme file after it, with the value it writes for each. */
function written(file: string) {
  const compiled = compile(file === 'theme.css' ? imports : [...imports, file])
  const session = createRenderSessionSync({ manifest: compiled.manifest as never })
  try {
    const snapshot = session.ensureStylesheetResources(compiled.css).snapshot().cssText
    const values = new Map<string, string>()
    for (const block of snapshot.matchAll(/:root,:host\{([^{}]*)\}/g)) {
      for (const declaration of block[1].split(/;(?![^(]*\))/)) {
        const colon = declaration.indexOf(':')
        if (colon > 0) values.set(declaration.slice(0, colon).trim(), declaration.slice(colon + 1).trim())
      }
    }
    return values
  } finally { session.dispose() }
}

/** The tokens the default theme gives a value for more contrast: each one a property of the contrast block names. */
const answered = contrast('theme.css').flatMap(rule => rule.properties).filter(property => property.endsWith(suffix)).map(property => property.slice(0, -suffix.length))

test('theme.css answers a request for more contrast through properties its tokens read', () => {
  assert.ok(answered.length, 'the theme answers a request for more contrast')
  const own = tokens(read('theme.css'))
  for (const rule of contrast('theme.css')) for (const property of rule.properties) {
    assert.ok(property.endsWith(suffix) && own.has(property.slice(0, -suffix.length)), `theme.css: the block for more contrast sets ${property}; it sets only a token's ${suffix} property`)
  }
  for (const token of answered) {
    assert.ok(!own.has(`${token}${suffix}`), `${token}${suffix} is in @theme; a token is written where the engine puts it, and makes utilities`)
    assert.match(own.get(token)!, new RegExp(`^var\\(${token}${suffix}, `), `${token} does not read ${token}${suffix} first, with its ordinary value as the fallback`)
  }
})

for (const file of ['theme.css', ...themes]) {
  test(`${file}: sets no token under a condition, and every token it answers more contrast for reads its own property`, () => {
    const values = written(file)
    assert.ok(values.has('--color-line-contour'), 'the premise: Master CSS writes the tokens as a :root,:host rule')
    for (const rule of rules(code(file)).filter(rule => rule.conditions.length && onRoot(rule))) {
      for (const property of rule.properties.filter(property => values.has(property))) {
        assert.fail(`${file}: ${rule.conditions.join(' ')} { ${rule.selectors.join(', ')} } sets ${property}, a token: it loses to the token's own rule wherever the engine writes it later, or, made heavier, beats the project's value; let the token read a property of its own, as --color-line-contour reads --color-line-contour${suffix}`)
      }
    }
    const own = tokens(read(file))
    const set = new Set(contrast(file).flatMap(rule => rule.properties))
    for (const token of answered) {
      assert.match(values.get(token)!, new RegExp(`^var\\(${token}${suffix},`), `${file}: the engine writes ${token} without ${token}${suffix}, so more contrast cannot reach it`)
      if (file !== 'theme.css' && own.has(token)) assert.ok(set.has(`${token}${suffix}`), `${file}: sets ${token} but not ${token}${suffix} for more contrast, so a reader who asks gets the default theme's value`)
    }
    // The scope mixin declares a token again on a region; one of these declared there would take back the project's value.
    for (const token of answered) assert.ok(!scope(file).has(token), `${file}: the scope declares ${token} again`)
  })
}
