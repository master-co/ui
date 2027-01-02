import { test } from 'node:test'
import assert from 'node:assert/strict'
import { code, compile, components, imports, layouts, read, utilities } from './support.ts'

const pkg = JSON.parse(read('package.json'))

test('master.css imports the theme first, then every component and every layout', () => {
  assert.equal(imports[0], 'theme.css')
  assert.deepEqual(imports.slice(1).sort(), [...components, ...layouts].sort())
  // A layout may be tuned by nothing and tunes nothing; it follows the components so its few rules read last.
  assert.ok(imports.findIndex(file => file.startsWith('layouts/')) > imports.findLastIndex(file => file.startsWith('components/')))
})

test('every imported file is published', () => {
  assert.ok(pkg.files.includes('master.css'))
  assert.ok(pkg.files.includes('theme.css'))
  assert.ok(pkg.files.includes('components/*.css'))
  assert.ok(pkg.files.includes('layouts/*.css'))
  assert.equal(pkg.exports['./layouts/*.css'], './layouts/*.css')
  assert.equal(pkg.exports['.'].style, './master.css')
})

test('the complete library compiles against the Master CSS preset', () => {
  // Which classes each stylesheet must define is its contract's business: see contracts.test.ts.
  assert.ok(compile(imports).nativeClassNames.length > 0)
})

/**
 * Every rule of the library is in `components.ui`, a layer inside `components`. A rule a project writes in
 * `@layer components` is outside that inner layer, so it wins over a component whatever its specificity and
 * wherever a bundle puts it. One rule left in `components` itself would beat the project's rules of equal
 * specificity only when it happened to come later, and every other component always.
 */
test('every component and layout rule is in the components.ui layer', () => {
  for (const file of [...components, ...layouts]) {
    const source = code(file)
    const outside: string[] = []
    let depth = 0
    let start = 0
    for (let at = 0; at < source.length; at++) {
      if (source[at] === '{' && depth++ === 0) outside.push(source.slice(start, at).trim().replace(/\s+/g, ' '))
      else if (source[at] === '}' && --depth === 0) start = at + 1
      else if (source[at] === ';' && depth === 0) { outside.push(source.slice(start, at + 1).trim()); start = at + 1 }
    }
    assert.ok(outside.includes('@layer components.ui'), `${file} has no @layer components.ui block`)
    // Beside the layer a stylesheet may only define names: they draw nothing until a rule in the layer uses them.
    for (const prelude of outside) assert.match(prelude, /^@layer components\.ui$|^@(?:keyframes|property|position-try|counter-style) [\w-]+$/, `${file}: "${prelude}" is outside @layer components.ui`)
    assert.doesNotMatch(source.replace(/@layer components\.ui \{/g, ''), /@layer\b/, `${file} names another layer`)
  }
})

test('the compiled library keeps its rules in components.ui and puts none in components itself', () => {
  const { css } = compile(imports)
  assert.match(css, /@layer components\.ui\s*\{/)
  assert.doesNotMatch(css, /@layer components\s*\{/)
})

/**
 * A pseudo-element inside :is(), :where(), :not() or :has() is invalid, and a browser drops the whole rule without a
 * word while every other test passes. Before Master CSS 2.1.9 the compiler wrote a mixin applied to a selector list as
 * one rule on :is(<the list>), which lost the vote's touch target and the sortable's sheet that way; a selector written
 * by hand can still do it.
 */
test('no compiled selector puts a pseudo-element inside :is(), :where(), :not() or :has()', () => {
  const { css } = compile(imports)
  // A name ends where a letter or a hyphen does not follow: :placeholder-shown is a pseudo-class.
  const pseudoElement = /::?(?:before|after|marker|placeholder|backdrop|selection|first-line|first-letter|file-selector-button)(?![\w-])|::[\w-]+/
  const dropped = new Set<string>()
  for (const match of css.matchAll(/:(?:is|where|not|has)\(/g)) {
    let at = match.index + match[0].length
    for (let depth = 1; at < css.length && depth; at++) {
      if (css[at] === '(') depth++
      else if (css[at] === ')') depth--
    }
    if (pseudoElement.test(css.slice(match.index + match[0].length, at - 1))) {
      dropped.add(css.slice(css.lastIndexOf('}', match.index) + 1, css.indexOf('{', at)).trim())
    }
  }
  assert.deepEqual([...dropped], [], 'these rules are invalid in every browser')
})

/**
 * A component class that is also a preset utility is painted twice, and the utility wins. `list-item` would
 * turn a flex row into `display: list-item`. The table parts are the exception on purpose: their utilities
 * set the display those parts have, so the same classes lay out a table built from roles.
 */
test('component classes do not collide with preset utilities', () => {
  const { nativeClassNames } = compile(imports)
  const preset = utilities()
  try {
    assert.deepEqual(nativeClassNames.filter(name => preset.has(name)).sort(), ['table', 'table-cell', 'table-row'])
  } finally { preset.dispose() }
})

for (const file of [...components, ...layouts]) {
  test(`${file} compiles on its own with theme.css`, () => {
    const { nativeClassNames } = compile(['theme.css', file])
    assert.ok(nativeClassNames.length > 0)
  })
}

/**
 * Selectors of component rules: every line that opens a block, except at-rules and keyframe steps.
 * `::picker(select)` is the customizable select's list, a pseudo-element whose argument is not an element selector.
 */
function selectors(file: string) {
  return code(file).split('\n')
    .map(line => line.trim())
    .filter(line => line.endsWith('{') && !line.startsWith('@') && !/^(from|to|\d+%)/.test(line))
    .map(line => line.slice(0, -1).trim().replaceAll('::picker(select)', '::picker()'))
}

const elementTypes = /(^|[\s,(>+~&])(a|button|input|label|select|textarea|svg|img|span|div|p|ul|ol|li|nav)(?=$|[\s,:.)[>+~])/

/** `prose` draws markup that has no class to reach it by; the test under this one says what it has to keep to instead. */
const byElement = 'components/prose.css'

for (const file of [...components, ...layouts].filter(file => file !== byElement)) {
  test(`${file} reaches parts by class, never by element type or child combinator`, () => {
    for (const selector of selectors(file)) {
      assert.ok(!selector.includes('>'), `${file}: child combinator in "${selector}"`)
      assert.ok(!elementTypes.test(selector), `${file}: element type in "${selector}"`)
    }
  })
}

/**
 * The one stylesheet that selects elements may do it only where it cannot reach a component: from a prose down to the
 * first element with a class, and with no weight, so that any rule of a project's wins. The names it lets through are
 * the ones a Markdown renderer writes, and none of them may become a class of the library.
 */
test(`${byElement} selects elements only down to the first class, and with no weight`, () => {
  const [outside, inside, more] = code(byElement).split(/^ {2}@scope .*$/m)
  assert.equal(more, undefined, 'one scope')
  const scope = /^ {2}@scope \(\.prose\) to \(\[class\]:not\((.*)\)\) \{$/m.exec(code(byElement))
  assert.ok(scope, 'the scope ends at the first element with a class')
  const passed = [...scope[1].matchAll(/\[class[~*]="([^"]+)"\]/g)].map(match => match[1])
  const { nativeClassNames } = compile(imports)
  for (const name of passed) assert.ok(!nativeClassNames.some(own => own === name || own.startsWith(name)), `${name} is a class of the library`)

  const read = (source: string) => source.split('\n').map(line => line.trim())
    .filter(line => line.endsWith('{') && !line.startsWith('@')).map(line => line.slice(0, -1).trim())
  // What is not drawn here still stands in the rhythm: the one child the block itself asks for, by its having a class.
  const own = read(outside).filter(selector => selector !== '> [class]:not(:first-child, [popover], .dialog)')
  for (const selector of own) {
    assert.ok(!selector.includes('>') && !elementTypes.test(selector), `outside the scope: "${selector}"`)
  }
  for (const selector of read(inside)) assert.match(selector, /^(:where\(.*\)|&.*)$/, `it has weight: "${selector}"`)
})

/**
 * A layout places regions and decides what scrolls. It owns no material: a face, an edge, a shadow or a corner
 * comes from a component standing in the region, so a layout never has to be matched to the material ladder.
 */
for (const file of layouts) {
  test(`${file} draws no material`, () => {
    const source = code(file)
    for (const property of ['background', 'background-color', 'background-image', 'box-shadow', 'border-radius', 'corner-shape', 'backdrop-filter', 'filter']) {
      assert.ok(!new RegExp(`(^|[\\s;{])${property}\\s*:`).test(source), `${file}: a layout declares ${property}`)
    }
  })
}

/**
 * A color is a decision of the theme. A component names a token or mixes from one (`color-mix`, `currentColor`,
 * `transparent`, a system color in forced colors); it never writes a color of its own, so one theme file can
 * retune every face, edge and shadow. The stroke of an icon inside a data URL is the one place a token cannot reach.
 */
const literal = /(oklch|oklab|lch|lab|rgba?|hsla?|hwb|color)\(|#[0-9a-f]{3,8}\b/i

for (const file of [...components, ...layouts]) {
  test(`${file} writes no color of its own`, () => {
    const source = code(file).replace(/url\((?:"[^"]*"|'[^']*'|[^)]*)\)/g, 'url()')
    for (const [at, line] of source.split('\n').entries()) {
      assert.ok(!literal.test(line), `${file}:${at + 1}: a color literal in "${line.trim()}"; name a token in theme.css`)
    }
  })
}

/**
 * A well asks the surface it stands on for its tone (`@apply --well-face`): the inset tone itself is as light as a tray,
 * so a track or a disabled button filled with it there had no edge to be found by. These stand only on a surface that
 * publishes its own color (a menu, a window's bar, a player) or behind a picture.
 */
const onOwnSurface = ['cascader', 'command', 'device', 'emoji', 'input', 'lightbox', 'menu', 'player', 'table', 'window'].map(name => `components/${name}.css`)

for (const file of components.filter(file => !onOwnSurface.includes(file))) {
  test(`${file} fills a well by what it stands on`, () => {
    for (const [at, line] of code(file).split('\n').entries()) {
      assert.ok(!/(^|\s)background(-color)?:\s*var\(--color-surface-inset(-hover)?\);/.test(line), `${file}:${at + 1}: "${line.trim()}"; use @apply --well-face or --well-face-hover`)
    }
  })
}

/**
 * A control is drawn the same at every pointer: on touch only its target grows. Its type is part of the drawing, so no
 * stylesheet raises it on a coarse pointer, not even to the 16px below which iOS zooms the page onto a focused field:
 * the page stops that zoom with its viewport (`/guide/installation#set-the-viewport`), once for every field.
 */
for (const file of [...components, ...layouts]) {
  test(`${file} keeps its type at every pointer`, () => {
    const source = code(file)
    for (const match of source.matchAll(/@media[^{]*pointer:\s*coarse[^{]*\{/g)) {
      const start = match.index + match[0].length
      let depth = 1
      let at = start
      for (; depth && at < source.length; at++) {
        if (source[at] === '{') depth++
        else if (source[at] === '}') depth--
      }
      const body = source.slice(start, at - 1)
      assert.ok(!/(^|[\s;{])font(-size)?\s*:/.test(body), `${file}:${source.slice(0, match.index).split('\n').length}: a coarse pointer changes the type`)
    }
  })
}

test('npm shows the README of the repository, and its links work there', () => {
  const readme = read('README.md')
  assert.equal(readme, read('../../README.md'), 'packages/ui/README.md is a copy of README.md: edit both')
  // npm serves the text away from the repository, so an address without a host opens nothing.
  const addresses = [...readme.matchAll(/\]\(([^)]+)\)|(?:href|src|srcset)="([^"]+)"/g)].map(match => match[1] ?? match[2])
  assert.deepEqual(addresses.filter(address => !address.startsWith('https://')), [])
})

/**
 * A theme is tokens and mixins. It compiles after the library, and it never selects a component: a rule such
 * as `.btn { … }` in a theme is a component override that no contract knows about.
 */
for (const file of (await import('./support.ts')).themes) {
  test(`${file} compiles after the library and selects no component`, () => {
    compile([...imports, file])
    assert.deepEqual(code(file).split('\n').map(line => line.trim()).filter(line => line.endsWith('{') && /(^|[\s,])\.[a-z]/.test(line)), [])
  })
}
