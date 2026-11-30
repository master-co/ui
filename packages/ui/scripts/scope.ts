/**
 * Scope: the tokens a theme works out again inside a region.
 *
 * A custom property is substituted where it is declared. `--shadow-flat: 0 0 0 var(--contour-width)
 * var(--color-line-contour)` at the root holds the root's line for the whole page, so a region that sets
 * `--color-line-contour` for itself changes nothing a component draws with that shadow. The `scope` class
 * declares those tokens again, on the region, where they read the region's own values.
 *
 * Which tokens: every token of the theme whose value reads another token the theme declares (a shadow made of
 * lines and shades, an alias of a line, a tip made of the inverse surface). A token that reads only the
 * preset's palette, such as `--color-brand: var(--color-indigo-50)`, is left out: no scope retunes a palette
 * step, and declaring it again would take back the brand color a project set at the root.
 *
 * The declarations are written into each theme's `@mixin --scope`, between the markers, since a mixin is the one
 * thing a later theme file replaces for the whole build: `node --import tsx scripts/scope.ts --write`. Another
 * theme's mixin holds every token the default one does, with its own value where it declares one, and the
 * tokens that are made of others only there.
 */
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'

const root = new URL('../', import.meta.url)
const read = (file: string) => readFileSync(new URL(file, root), 'utf8')

/** The declarations of a stylesheet's `@theme` block, in order. */
export function tokens(source: string) {
  const code = source.replace(/\/\*[\s\S]*?\*\//g, '')
  const start = code.indexOf('@theme')
  if (start === -1) return new Map<string, string>()
  let depth = 0
  let end = start
  for (let at = code.indexOf('{', start); at < code.length; at++) {
    if (code[at] === '{') depth++
    if (code[at] === '}' && --depth === 0) { end = at; break }
  }
  const found = new Map<string, string>()
  for (const declaration of code.slice(code.indexOf('{', start) + 1, end).split(';')) {
    const colon = declaration.indexOf(':')
    if (colon === -1) continue
    const name = declaration.slice(0, colon).trim()
    if (name.startsWith('--')) found.set(name, declaration.slice(colon + 1).trim().replace(/\s*\n\s*/g, '\n    '))
  }
  return found
}

const reads = (value: string) => [...value.matchAll(/var\(\s*(--[\w-]+)/g)].map(match => match[1]!)

/**
 * What a theme's `--scope` mixin declares.
 * @param file `theme.css`, or another theme such as `themes/paper.css`.
 */
export function scope(file: string) {
  const base = tokens(read('theme.css'))
  const own = file === 'theme.css' ? base : tokens(read(file))
  const declared = new Set([...base.keys(), ...own.keys()])
  const made = (source: Map<string, string>) => [...source].filter(([, value]) => reads(value).some(name => declared.has(name))).map(([name]) => name)
  const names = new Set([...made(base), ...made(own)])
  return new Map([...names].map(name => [name, own.get(name) ?? base.get(name)!]))
}

export function block(file: string) {
  return [
    '  /* scope:start (written by scripts/scope.ts) */',
    ...[...scope(file)].map(([name, value]) => `  ${name}: ${value};`),
    '  /* scope:end */',
  ].join('\n')
}

/** The default theme and every other one. */
export const themes = () => ['theme.css', ...readdirSync(new URL('themes/', root)).filter(file => file.endsWith('.css')).map(file => `themes/${file}`)]

if (import.meta.main ?? process.argv[1]?.endsWith('scope.ts')) {
  for (const file of themes()) {
    const text = block(file)
    if (!process.argv.includes('--write')) { console.log(`/* ${file} */\n${text}\n`); continue }
    const source = read(file)
    const pattern = / {2}\/\* scope:start[\s\S]*?scope:end \*\//
    if (!pattern.test(source)) throw new Error(`${file} has no scope block to replace: write "@mixin --scope {" and the two markers first`)
    writeFileSync(new URL(file, root), source.replace(pattern, () => text))
  }
}
