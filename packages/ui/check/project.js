/**
 * The contract checker over a project: everything `master-ui check` reports, for whoever runs it.
 *
 * `check()` in index.js reads one source and knows nothing but the contracts. A project has more to say: how it
 * loads the library, what its own rules redraw, which components it owns, a material of its own. This module reads
 * that from the project's files, so the command line, the Master CSS MCP server and a script of yours report the
 * same findings for the same project. package.json names it in `masterCSS.check`.
 *
 * It has no dependency, writes nothing and does not run a browser.
 *
 * @typedef {import('./index.js').Contract & { source?: string }} ProjectContract source: the file it was read from.
 * @typedef {import('./index.js').Diagnostic} Diagnostic
 * @typedef {{ version: string | null, files: Record<string, string> }} Taken What was copied, and a hash of each file as it was.
 * @typedef {{ stylesheets?: string[], samples?: string[], adopted?: string[] }} Material A material of the project's own:
 *   the stylesheets that give components its face, the samples that show each one, and the components adopted.
 * @typedef {{ directory: string, entry: string, contracts?: string[], framework?: string, material?: Material, owned: Record<string, Taken>, components: Record<string, Taken & { framework: string }> }} Settings
 */
import { existsSync, globSync, readFileSync, realpathSync, statSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { matcher } from './selector.js'
import { answering, beside, check, checkImports, checkMaterial, checkStyles, createIndex, declared, iconHolders, imports as importsOf, isLoose, leaving, nesting, overlaps, parse, scopeMakes, scopeReads, styles as stylesOf } from './index.js'
import { hasRealStates, outside, suggest } from './utilities.js'

export { check } from './index.js'

const pkgRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const read = (/** @type {string} */ file) => readFileSync(file, 'utf8')
/** A folder may be named like a file, and a link may lead nowhere. */
const isFile = (/** @type {string} */ path) => statSync(path, { throwIfNoEntry: false })?.isFile() === true
const posix = (/** @type {string} */ path) => path.replaceAll('\\', '/')

const markupExtensions = 'html,htm,astro,svelte,vue,jsx,tsx,mdx,erb,php,njk,liquid,hbs'
/** What a project's check reads: markup against the contracts, stylesheets and modules for how they use the library. */
export const patterns = [`**/*.{${markupExtensions},css,scss,sass,less,pcss,postcss,js,mjs,cjs,ts,mts,cts}`]
const isMarkup = (/** @type {string} */ file) => !/\.(?:css|scss|sass|less|pcss|postcss|[cm]?[jt]s)$/i.test(file)
const isStyled = (/** @type {string} */ file) => /\.(?:css|scss|less|pcss|postcss|html?|astro|svelte|vue)$/i.test(file)

/** @internal The stylesheets of the library in the order master.css imports them. */
export const stylesheets = [...read(join(pkgRoot, 'master.css')).matchAll(/@import\s+['"]\.\/([^'"]+)['"]/g)].map(match => match[1])

/** @internal Build output, dependencies and what tools keep for themselves: nobody writes there. */
export const isGenerated = (/** @type {string} */ file) => /(^|[\\/])(node_modules|dist|out|build|\.git|\.astro|\.next|\.svelte-kit)([\\/]|$)/.test(file)

/** The files a glob or a list of globs names, relative to the project. */
const matching = (/** @type {string} */ root, /** @type {string[] | string | undefined} */ globs) => [...new Set([globs ?? []].flat().filter(pattern => typeof pattern === 'string').flatMap(pattern => globSync(pattern, { cwd: root })))].filter(path => isFile(join(root, path))).map(posix).sort()

/** @internal An absolute path with its links followed as far as it exists: macOS spells one folder /var and /private/var. */
export function physical(/** @type {string} */ path) {
  if (existsSync(path)) return realpathSync(path)
  const parent = dirname(path)
  return parent === path ? path : join(physical(parent), path.slice(parent.length))
}
/** @internal A path as the project names it, from its root: `./src/ui/` and an absolute path come to `src/ui`, as a file found by a glob is written. */
export const inside = (/** @type {string} */ root, /** @type {string} */ path) => posix(relative(physical(root), physical(resolve(root, path)))) || '.'

/**
 * What master-ui.json says, over the defaults of a project that has none. It throws when the file is no JSON.
 * @param {string} root
 * @returns {Settings}
 */
export function readSettings(root) {
  const defaults = { directory: 'ui', owned: {}, components: {} }
  const file = join(root, 'master-ui.json')
  if (!existsSync(file)) return { ...defaults, entry: 'ui/index.css' }
  /** @type {Settings} */
  let settings
  try { settings = { ...defaults, ...JSON.parse(read(file)) } } catch (error) { throw new Error(`master-ui.json cannot be read as JSON: ${/** @type {Error} */ (error).message}`) }
  return { ...settings, directory: inside(root, settings.directory), entry: inside(root, settings.entry ?? `${settings.directory}/index.css`) }
}

/**
 * Every contract that applies to a project: the library's, then the project's own. A project contract with the
 * name of a library contract replaces it, which is what owning a component means.
 * @param {string} root
 * @returns {ProjectContract[]}
 */
export function readContracts(root) {
  /** @type {Map<string, ProjectContract>} */
  const found = new Map()
  for (const file of stylesheets.filter(file => file !== 'theme.css')) {
    const beside = join(pkgRoot, file.replace(/\.css$/, '.json'))
    // A stylesheet that is still being written has no contract yet: every other one is read all the same.
    if (!existsSync(beside)) continue
    const contract = JSON.parse(read(beside))
    found.set(contract.name, { ...contract, source: `@master/ui/${file.replace(/\.css$/, '.json')}` })
  }
  const settings = readSettings(root)
  for (const file of [`${settings.directory}/*.json`, ...[settings.contracts ?? []].flat()].filter(pattern => typeof pattern === 'string').flatMap(pattern => globSync(pattern, { cwd: root }))) {
    try {
      const contract = JSON.parse(read(join(root, file)))
      if (contract?.name && Array.isArray(contract.classes)) found.set(contract.name, { ...contract, source: posix(file) })
    } catch { /* not a contract */ }
  }
  return [...found.values()]
}

/** What the library's own stylesheets draw and keep to themselves, read once a process. */
const library = (() => {
  /** @type {{ theme: import('./index.js').Styles, drawn: Map<string, Set<string>>, leaves: ReturnType<typeof leaving>, answers: ReturnType<typeof answering>, corners: ReturnType<typeof nesting>, icons: Set<string>, tokens: Set<string>, used: Set<string> } | undefined} */
  let found
  return () => {
    if (found) return found
    const strip = (/** @type {string} */ text) => text.replace(/\/\*[\s\S]*?\*\//g, '')
    const themeSource = read(join(pkgRoot, 'theme.css'))
    const theme = stylesOf(themeSource, 'theme.css')
    const sheets = stylesheets.filter(file => file !== 'theme.css').map(file => stylesOf(read(join(pkgRoot, file)), file))
    const drawn = declared(sheets, theme.mixins)
    found = {
      theme,
      drawn,
      leaves: leaving(sheets),
      answers: answering(sheets, theme.mixins),
      corners: nesting(sheets, stylesheets.filter(file => file !== 'theme.css').map(file => JSON.parse(read(join(pkgRoot, file.replace(/\.css$/, '.json')))))),
      icons: iconHolders(drawn),
      tokens: new Set([...strip(themeSource).matchAll(/(--[a-z][\w-]*)\s*:/g)].map(match => match[1])),
      used: new Set(stylesheets.flatMap(file => [...strip(read(join(pkgRoot, file))).matchAll(/--[a-z][\w-]*/g)].map(match => match[0]))),
    }
    return found
  }
})()

/**
 * The custom properties the library keeps to itself: every one its stylesheets declare or read that is neither a
 * token of the theme nor a property a contract lists. A project rule that sets one restyles by an internal name.
 */
function internals(/** @type {any[]} */ contracts) {
  const { tokens, used } = library()
  const listed = new Set(contracts.flatMap(contract => (contract.properties ?? []).map((/** @type {{ name: string }} */ property) => property.name)))
  return new Set([...used].filter(name => !tokens.has(name) && !listed.has(name)))
}

/**
 * MDX with its code blanked, every line and column in place: a fenced example, or a tag named in a sentence, is
 * text of the page and not markup in it. A template literal in an expression has no tag in it and stays.
 */
function prose(/** @type {string} */ source) {
  const blank = (/** @type {string} */ text) => text.replace(/[^\n]/g, ' ')
  return source
    .replace(/^([ \t>]*)(`{3,}|~{3,})[^\n]*\n[\s\S]*?(?:^[ \t>]*\2[`~]*[ \t]*$|(?![\s\S]))/gm, blank)
    .replace(/(?<!`)(`+)(?!`)([^`\n]*<[^`\n]*)\1(?!`)/g, blank)
}

/** Markup files a sample imports, and theirs: a sample shows what the components it renders render. */
function reach(/** @type {string} */ root, /** @type {string[]} */ files) {
  const markup = ['.astro', '.svelte', '.vue', '.jsx', '.tsx', '.html']
  const seen = new Set(files)
  const pending = [...files]
  while (pending.length) {
    const file = /** @type {string} */ (pending.pop())
    const source = read(join(root, file)).replace(/\/\*[\s\S]*?\*\//g, '')
    for (const match of source.matchAll(/\b(?:import|from)\s*(?:[^'"\n;]*?\bfrom\s*)?['"](\.{1,2}\/[^'"?]+)['"]/g)) {
      const base = join(dirname(join(root, file)), match[1])
      const found = [base, ...markup.map(extension => `${base}${extension}`)].find(candidate => markup.some(extension => candidate.endsWith(extension)) && existsSync(candidate))
      if (!found) continue
      const path = posix(relative(root, found))
      if (path.startsWith('..') || seen.has(path)) continue
      seen.add(path)
      pending.push(path)
    }
  }
  return [...seen]
}

/** Where a module is from one place, or nothing when it is not installed there. */
function resolveFrom(/** @type {NodeJS.Require} */ require, /** @type {string} */ id) {
  try { return require.resolve(id) } catch { return undefined }
}

/**
 * What the project's Master CSS knows.
 * @param {string} root
 * @returns {Promise<{ knows?: (className: string) => boolean, sets?: (className: string) => [string, string][], complete: boolean, hides?: boolean, reason?: string } | undefined>} Nothing
 *   when the project has no Master CSS. complete: the project's own stylesheets were compiled, so its tokens, utilities
 *   and native classes are all in it; without them only the preset's utilities are. reason: why they were not, in a
 *   project that uses Master CSS: it is installed beside this library in one that does not. sets: the declarations a
 *   utility writes, each a property and its value, and none for a class that is no utility. hides: the `hidden`
 *   attribute wins over a display utility in the project, as it does from Master CSS 2.3.2.
 */
export async function readUtilities(root) {
  const require = createRequire(join(root, 'package.json'))
  const engineFile = resolveFrom(require, '@master/css/node')
  if (!engineFile) return undefined
  try {
    const { createRenderSessionSync } = await import(pathToFileURL(engineFile).href)
    // An isolated install (bun, pnpm) links the preset and the compiler only where their users find them, so
    // each is asked for from Master CSS itself and from the integration the project installed as well.
    const integrations = ['@master/css-vite', '@master/css-next', '@master/css-nuxt', '@master/css-astro', '@master/css-svelte', '@master/css-webpack', '@master/css-cli', '@master/css-postcss']
    const places = [require, createRequire(engineFile), ...integrations.flatMap(id => resolveFrom(require, id) ?? []).map(file => createRequire(file))]
    const find = (/** @type {string} */ id) => places.map(place => resolveFrom(place, id)).find(Boolean)

    const { project, reason } = await readProject(root, find('@master/css-compiler/project'))
    const manifest = project?.manifest ?? JSON.parse(readFileSync(/** @type {string} */ (find('@master/css-preset/default-manifest.json')), 'utf8'))
    // A session keeps every class it was asked and goes over them all again for the next, so a long list of them is
    // asked of several.
    let engine = createRenderSessionSync({ manifest })
    let asked = 0
    const rendered = (/** @type {string} */ name) => {
      if (++asked % 100 === 0) {
        engine.dispose?.()
        engine = createRenderSessionSync({ manifest })
      }
      return engine.ensureClassRules([name])
    }
    const draws = (/** @type {string} */ name) => !rendered(name).invalidClassNames.includes(name)
    const native = new Set(project?.nativeClassNames ?? [])
    /** @type {Map<string, boolean>} */
    const cache = new Map()
    const knows = (/** @type {string} */ name) => {
      const found = cache.get(name)
      if (found !== undefined) return found
      const known = native.has(name) || (hasRealStates(name) && draws(name))
      cache.set(name, known)
      return known
    }
    /** @type {Map<string, [string, string][]>} */
    const written = new Map()
    const sets = (/** @type {string} */ name) => {
      const found = written.get(name)
      if (found) return found
      const rules = knows(name) && !native.has(name) ? rendered(name).classRules?.[name] ?? [] : []
      const declarations = rules.flatMap((/** @type {{ text: string }} */ { text }) => stylesOf(text, 'utility.css').rules.flatMap(rule => rule.declarations)).map((/** @type {import('./index.js').Declaration} */ { property, value }) => /** @type {[string, string]} */ ([property, value]))
      written.set(name, declarations)
      return declarations
    }
    return { knows, sets, complete: Boolean(project), hides: project?.dependencies.some(hidesOverUtilities) ?? false, ...reason && { reason } }
  } catch (error) { return { complete: false, reason: `Master CSS could not be read: ${told(error)}` } }
}

/**
 * The project's stylesheets, compiled: its tokens and utilities, and the classes its native rules select by. One
 * that does not compile leaves nothing to go by, and says why.
 * @returns {Promise<{ project?: { manifest: any, nativeClassNames: string[], dependencies: string[] }, reason?: string }>}
 */
async function readProject(/** @type {string} */ root, /** @type {string | undefined} */ compiler) {
  if (!compiler) return usesMasterCSS(root) ? { reason: '@master/css-compiler is not installed.' } : {}
  try {
    const { discoverManifestEntries, loadProjectManifest } = await import(pathToFileURL(compiler).href)
    const entries = await discoverManifestEntries({ root })
    if (!entries.length) return usesMasterCSS(root) ? { reason: 'No .css file has the line the compiler looks for, @import \'@master/css\'.' } : {}
    const { version, languageVersion } = JSON.parse(readFileSync(createRequire(compiler).resolve('@master/css-preset/default-manifest.json'), 'utf8'))
    const { manifest, nativeClassNames, dependencies = [] } = await loadProjectManifest({ root, entries, baseManifest: { version, languageVersion } })
    return { project: { manifest, nativeClassNames, dependencies } }
  } catch (error) { return { reason: told(error) } }
}

/**
 * Whether a stylesheet makes the `hidden` attribute win over display utilities, as the base of Master CSS does from
 * 2.3.2: there the display of the utilities steps back on a hidden element. It is asked of the stylesheets the project
 * loads and not of a version: they are what its pages get.
 */
const hidesOverUtilities = (/** @type {string} */ file) => {
  const content = isFile(file) ? read(file) : ''
  return content.includes('revert-layer') && stylesOf(content, file).rules.some(({ selectors, declarations }) => selectors.some(selector => selector.startsWith('[hidden]'))
    && declarations.some(({ property, value }) => property === 'display' && value === 'revert-layer'))
}

const told = (/** @type {unknown} */ error) => (error instanceof Error ? error.message : String(error)).trim()

/** Whether a file of the project imports Master CSS or one of its integrations. */
const usesMasterCSS = (/** @type {string} */ root) => globSync(patterns, { cwd: root, exclude: isGenerated }).some(path => isFile(join(root, path))
  && /(?:\bimport\s*\(?|\bfrom|\brequire\(|@(?:import|use|reference))\s*(?:url\()?['"]@master\/css\b/.test(read(join(root, path))))

/**
 * The classes of the stylesheets a project's modules import from a package (`import 'swiper/css'`). One that a
 * stylesheet imports is already in what Master CSS compiled.
 */
function importedClasses(/** @type {string} */ root, /** @type {{ path: string, content: string }[]} */ files) {
  const place = createRequire(join(root, 'package.json'))
  const found = new Set()
  const specifiers = new Set(files.filter(({ path }) => !/\.(?:css|scss|sass|less|pcss|postcss|html?)$/i.test(path)).flatMap(({ content }) =>
    [...content.matchAll(/\bimport\s*\(?\s*(?:[^'"\n;]*?\bfrom\s*)?['"]([^'".][^'"?]*)['"]/g)].map(match => match[1])))
  for (const specifier of specifiers) {
    if (!/css/i.test(specifier) || specifier.startsWith('@master/ui')) continue
    try {
      const file = place.resolve(specifier)
      if (/\.css$/i.test(file)) for (const [, name] of read(file).matchAll(classSelector)) found.add(unescaped(name))
    } catch { /* an alias, or a package that names its styles for bundlers only */ }
  }
  return found
}

/** Classes tools outside the project look for, a highlighter's `language-js` among them: they are there to be read, not to draw. */
const hooks = /^(?:js-.+|no-js|lang(?:uage)?-.+|notranslate|skiptranslate|grecaptcha|g-recaptcha|h-captcha|cf-turnstile)$/
/** What a script does with a class it looks up or sets: it is a hook of the project's, not a missing style. */
const scripted = [/(?:querySelector(?:All)?|closest|matches|locator)(?:<[^>()]*>)?\(\s*(['"`])(.*?)\1/g, /(?:classList\.\w+|getElementsByClassName)\(([^)]*)\)/g]

/**
 * Classes that nothing defines: no contract, no utility and no stylesheet of the project. Such a class draws
 * nothing and no build says so. A name is reported once a file, with how many more elements have it.
 * @param {{ file: string, elements: import('./index.js').Element[] }[]} documents
 * @param {ReturnType<typeof createIndex>} index
 * @param {{ knows: (className: string) => boolean, defined: { has: (className: string) => boolean }, strict: boolean }} options
 *   defined: the classes the project's own rules select by and its scripts look up.
 */
function checkClasses(documents, index, { knows, defined, strict }) {
  // A string that may be no class is one all the same when it is a misspelled utility: `merge("flex:col")`.
  const passed = (/** @type {import('./index.js').Element} */ element, /** @type {string} */ name) => isLoose(element, name) && !(/[:([@]/.test(name) && suggest(name, knows))
  return documents.map(({ file, elements }) => {
    /** @type {Map<string, { element: import('./index.js').Element, more: number }>} */
    const found = new Map()
    for (const element of elements) {
      for (const name of new Set([...element.classes, ...element.others ?? []])) {
        const seen = found.get(name)
        if (seen) seen.more++
        else if (!index.classes.has(name) && !defined.has(name) && !hooks.test(name) && !knows(name) && !passed(element, name)) found.set(name, { element, more: 0 })
      }
    }
    /** @type {Diagnostic[]} */
    const diagnostics = []
    for (const [className, { element, more }] of found) {
      const instead = suggest(className, knows)
      const component = instead ? undefined : index.classes.get(className.replace(/[:@].*$/, ''))
      const written = /[:()@[\]{}|]/.test(className)
      // A name in the shape of a component's that is nothing else is `unknown-class`, which lists the family.
      if (!written && !instead && index.roots.some(root => className.startsWith(`${root}-`))) continue
      const why = component ? `Only a utility takes a state or a condition, and "${component.entry.name}" is a class of ${component.contract.name}: change it with a property the contract lists, or by which element is shown.`
        : instead ? `Write "${instead}".`
          : !hasRealStates(className) ? 'What follows its colon is no state CSS has.'
            : written ? 'Write a declaration in parentheses, as in "(property:value)", or a utility with the value it takes.'
              : 'Use a class a contract or a utility gives, write its rule, or make a hook for a script a data attribute.'
      diagnostics.push({
        code: 'undefined-class',
        severity: strict && (written || instead) ? 'error' : 'warning',
        className,
        ...component && { contract: component.contract.name },
        message: `"${className}" draws nothing: no contract, utility or stylesheet of the project defines it${more ? ` (and ${more} more in this file)` : ''}. ${why}`,
        line: element.line,
        column: element.column,
      })
    }
    return { file, diagnostics }
  })
}

/**
 * Utilities that give an element a box, under no state and no condition: each wins over what would take it off the
 * page. A grid's columns and rows and a count of lines bring the display they need.
 */
const boxed = /^(?:(?:inline-)?(?:flex|grid|block)|inline|contents|flow-root|list-item|table(?:-[a-z]+)*|(?:grid-cols|grid-rows|clamp-lines)\([^()]*\))$/

/** A class name as a stylesheet writes it: with escapes (`.w-1\\/2`), and with what a preprocessor fills in (`.col-#{$n}`). */
const classSelector = /\.((?:[\w-]|[^\0-\x7f]|\\[\da-f]{1,6}\s?|\\.|[#@]\{[^{}]*\})+)/gi
const unescaped = (/** @type {string} */ name) => name.replace(/\\(?:([\da-f]{1,6})\s?|(.))/gi, (_, code, char) => char ?? String.fromCodePoint(Math.min(Number.parseInt(code, 16) || 0xfffd, 0x10ffff)))

/**
 * The classes a project's stylesheets and `<style>` elements select by, from their text: a rule inside `@include`,
 * `@if` or `@each` defines a class as any other does, and so does Sass written without braces. A name a preprocessor
 * puts together (`.col-#{$n}`, `&-wide`) is known by the part that is written, and is a plain name: it never stands
 * for a misspelled utility such as `flex:col`.
 * @param {{ path: string, content: string }[]} files
 */
function classesOf(files) {
  /** @type {Set<string>} */
  const names = new Set()
  /** @type {Set<string>} */
  const shapes = new Set()
  /** @type {Set<string>} */
  const ends = new Set()
  for (const { path, content } of files) {
    const texts = /\.(?:css|scss|sass|less|pcss|postcss)$/i.test(path) ? [content] : [...content.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)].map(match => match[1])
    for (const text of texts) {
      const bare = text.replace(/\/\*[\s\S]*?\*\//g, ' ')
      for (const [, name] of bare.matchAll(classSelector)) {
        if (/[#@]\{/.test(name)) shapes.add(name.split(/[#@]\{[^{}]*\}/).map(part => part.replace(/[^\w-]/g, '\\$&')).join('[\\w-]+'))
        else names.add(unescaped(name))
      }
      for (const [, end] of bare.matchAll(/&([_-][\w-]*\w)/g)) ends.add(end)
    }
  }
  const shaped = shapes.size ? new RegExp(`^(?:${[...shapes].join('|')})$`) : undefined
  const has = (/** @type {string} */ name) => names.has(name) || (name.length < 80 && /^[\w-]+$/.test(name) && (shaped?.test(name)
    || [...ends].some(end => name.endsWith(end) && name !== end && has(name.slice(0, -end.length))))) || false
  return { names, has }
}

/**
 * Elements that never leave the page. A utility wins over a component's class and over the browser's own rules, so
 * `flex` shows a popover that is closed and a sidebar its shell takes away on a phone, and an element that is
 * `hidden` unless Master CSS keeps it so.
 * @param {{ file: string, elements: import('./index.js').Element[] }[]} documents
 * @param {ReturnType<typeof createIndex>} index
 * @param {{ knows: (className: string) => boolean, leaves: ReturnType<typeof leaving>, hides: boolean }} options
 *   leaves: what the library's stylesheets take off the page at times, as `leaving()` reads it.
 *   hides: the `hidden` attribute wins over utilities, by the base of Master CSS or by a rule of the project's own.
 */
function checkHiding(documents, index, { knows, leaves, hides }) {
  return documents.map(({ file, elements }) => {
    const matches = matcher(elements)
    return { file, diagnostics: elements.flatMap(element => {
      // One an expression or a template gives at times is the right way to write it, so only what is always there counts.
      const className = element.fixed?.find(name => boxed.test(name) && !index.classes.has(name) && knows(name))
      if (!className) return []
      const { attributes } = element
      // `hidden` beside it says when it leaves, by a condition of its own (`hidden[hidden]`) or by the expression
      // that gives it. It wins over any of these but a table's, which come after it unless the attribute is there too.
      const overTable = hides && attributes.has('hidden')
      if ([...element.classes, ...element.others ?? []].some(name => /^hidden[[:@]/.test(name) || (name === 'hidden' && (overTable || !className.startsWith('table'))))) return []
      const component = leaves.find(({ names, selector }) => names.some(name => element.classes.includes(name)) && matches(element, selector))
      const [what, instead] = attributes.has('hidden') && attributes.get('hidden') !== 'until-found' && !hides ? ['an element that is hidden', 'add "hidden[hidden]" beside it']
        : attributes.has('popover') ? ['a popover that is closed', `write "${className}:popover-open"`]
          : element.tag === 'dialog' && !attributes.has('open') ? ['a dialog that is closed', `write "${className}:open"`]
            : component ? [`"${component.names[0]}" where its stylesheet takes it off the page`]
              : []
      if (!what) return []
      return [/** @type {Diagnostic} */ ({
        code: 'never-hidden',
        severity: 'error',
        className,
        ...component && { contract: index.classes.get(component.names[0])?.contract.name },
        message: `"${className}" shows ${what}: a utility wins over it. Put "${className}" on an element inside it${instead ? `, or ${instead}` : ''}.`,
        line: element.line,
        column: element.column,
      })]
    }) }
  })
}

/** Elements a reader operates. A row, a region or a field's frame that answers the pointer is not one. */
const operated = new Set(['a', 'button', 'input', 'label', 'select', 'summary', 'textarea'])
/** What a control is drawn with: its ink, its face, its edge and its depth. */
const face = /^(?:background(?:-color|-image)?|box-shadow)$/
const ink = /^(?:color|border-color|background(?:-color|-image)?|box-shadow)$/
/** States in the order a message names them. */
const order = [':hover', ':active', '[aria-pressed', '[aria-current', '[aria-selected', ':checked', '[aria-checked', '[aria-expanded', ':focus', '[aria-invalid', ':user-invalid', '']
/** The room between a tray and the sheet it holds, which its corner is measured by, in each way a utility writes it. */
const trayInset = /^(?:4px|0?\.25rem|calc\(4 \* 1px\)|var\(--spacing-3xs\))$/
/** Words as a sentence lists them. */
const listed = (/** @type {string[]} */ words, joint = 'and') => words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} ${joint} ${words.at(-1)}`

/**
 * Utilities that undo something a component does. A utility comes after every rule of the library, so it also wins
 * where the component would change: only the cases that are wrong whatever the page is are reported, and only for a
 * utility that is always there and names no state and no condition.
 *
 * - `lost-state`: a color, a face, an edge or a shadow on a control whose stylesheet changes the same one in a state
 *   (hover, pressed, on, disabled). The utility holds through all of them. One that takes a face off (`none`,
 *   `transparent`) is a choice, and so is one beside a utility that writes the state itself.
 * - `lost-corner`: a whole `border-radius` on a component whose parts or holder measure their corners from a property.
 * - `lost-inset`: padding on a tray that holds a sheet: the tray's corner is the sheet's plus its inset.
 * @param {{ file: string, elements: import('./index.js').Element[] }[]} documents
 * @param {ReturnType<typeof createIndex>} index
 * @param {{ sets: (className: string) => [string, string][], knows: (className: string) => boolean, answers: ReturnType<typeof answering>, corners: ReturnType<typeof nesting>, drawn: Map<string, Set<string>>, own: Set<string> }} options
 *   answers, corners, drawn: what the library's stylesheets say, as `answering()`, `nesting()` and `declared()` read them.
 *   own: the contracts of the project itself, whose stylesheets are not the library's.
 */
function checkUndone(documents, index, { sets, knows, answers, corners, drawn, own }) {
  const known = (/** @type {string} */ name) => {
    const found = index.classes.get(name)
    return found && !own.has(found.contract.name) ? found : undefined
  }
  return documents.map(({ file, elements }) => {
    const matches = matcher(elements)
    return { file, diagnostics: elements.flatMap(element => {
      const theirs = element.fixed?.filter(name => known(name)) ?? []
      if (!theirs.length) return []
      const { line, column } = element
      /** @type {Diagnostic[]} */
      const diagnostics = []
      const utilities = [...new Set(element.fixed)].filter(name => !index.classes.has(name))
      const plain = utilities.filter(name => !/[:@]/.test(outside(name))).map(name => ({ name, declarations: sets(name) })).filter(({ declarations }) => declarations.length)
      // One written with a state of its own says how the element answers: the author has taken the states over.
      const handled = [...element.classes, ...element.others ?? []].filter(name => /:/.test(outside(name))).flatMap(name => sets(name).map(([property]) => property))
      const { tag } = element
      for (const { name, declarations } of plain) {
        const inks = declarations.filter(([property, value]) => ink.test(property) && !/^(?:none|transparent|0|inherit|currentcolor)$/i.test(value) && !handled.some(other => overlaps(other, property))).map(([property]) => property)
        const operable = operated.has(tag) || (/[A-Z.-]/.test(tag) && theirs.some(each => known(each)?.entry.elements?.every(allowed => operated.has(allowed))))
        if (inks.length && operable) {
          const rules = answers.filter(rule => rule.names.some(each => theirs.includes(each)) && matches(element, rule.selector))
          const undone = rules.filter(rule => inks.some(property => [...rule.properties].some(other => overlaps(other, property))))
          // A control whose states draw no face says them another way, as a link does with its line.
          if (undone.length && rules.some(rule => [...rule.properties].some(property => face.test(property)))) {
            const className = /** @type {string} */ (theirs.findLast(each => undone.some(rule => rule.names.includes(each))))
            const { contract } = /** @type {NonNullable<ReturnType<typeof known>>} */ (known(className))
            const instead = contract.classes.filter(entry => entry.kind === 'modifier' && !element.classes.includes(entry.name) && inks.some(property => [...drawn.get(entry.name) ?? []].some(other => overlaps(other, property))) && [entry.of ?? []].flat().some(base => theirs.includes(base))).map(entry => entry.name)
            // A disabled control is written two ways and named once, after what a reader does with one that is not.
            const states = [...new Set(undone.flatMap(rule => rule.states))].filter((state, _, all) => state !== '[aria-disabled="true"]' || !all.includes(':disabled')).sort((one, other) => order.findIndex(each => one.startsWith(each)) - order.findIndex(each => other.startsWith(each)))
            diagnostics.push({
              code: 'lost-state', severity: 'warning', className: name, contract: contract.name, line, column,
              message: `"${name}" wins over the states of "${className}" too: its ${listed([...new Set(inks)])} no longer changes with ${listed(states.slice(0, 4), 'or')}. Leave it out, ${instead.length ? `write the modifier that has the look and its states (${instead.join(', ')}), ` : ''}or set the theme token it is drawn from on the element.`,
            })
          }
        }
        const radius = declarations.find(([property]) => property === 'border-radius')?.[1]
        const rounded = radius === undefined ? undefined : theirs.find(each => corners.has(each))
        if (radius !== undefined && rounded) {
          const { property, alone } = /** @type {{ property: string, alone: boolean }} */ (corners.get(rounded))
          const { contract } = /** @type {NonNullable<ReturnType<typeof known>>} */ (known(rounded))
          const pill = /infinity/.test(radius) && contract.classes.find(entry => entry.name === `${rounded}-pill`)
          const value = radius.replace(/^calc\((-?[\d.]+) \* 1px\)$/, '$1px').replace(/^calc\(infinity \* 1px\)$/, '999px')
          const instead = `(${property}:${value.replace(/\s+/g, '_')})`
          diagnostics.push({
            code: 'lost-corner', severity: 'warning', className: name, contract: contract.name, line, column,
            message: `"${name}" rounds "${rounded}" by itself. The corners around and inside it are measured from ${property}, so they no longer nest. ${pill ? `Write "${pill.name}".` : alone && knows(instead) ? `Write "${instead}".` : `Set ${property} on the element instead.`}`,
          })
        }
        if (theirs.includes('tray') && declarations.some(([property, value]) => /^padding(?:-|$)/.test(property) && !trayInset.test(value))) {
          const held = elements.find(each => each.parent === element && each.classes.some(other => other === 'sheet' || other === 'card'))
          const sheet = held?.classes.find(other => other === 'sheet' || other === 'card')
          if (sheet) diagnostics.push({
            code: 'lost-inset', severity: 'warning', className: name, contract: known('tray')?.contract.name, line, column,
            message: `"${name}" changes the inset between "tray" and the "${sheet}" it holds. The tray's corner is the ${sheet}'s plus its own 4px, so the gap no longer keeps one width around the bend. Put the room inside the ${sheet}, or on an element around the tray.`,
          })
        }
      }
      return diagnostics
    }) }
  })
}

/** A stylesheet the package builds (`standalone.css`, a theme), copied into the project under any name: its first line says so. */
const isBuilt = (/** @type {string} */ content) => /^\s*(?:@charset[^;]*;\s*)?\/\*! @master\/ui\b/.test(content.slice(0, 200))

/**
 * A project that writes the library's classes and loads its stylesheets nowhere, as when the line that imports them
 * is lost: the build passes and nothing is drawn. It is said once, and as a warning, since a layout of another
 * package may load them.
 * @param {{ path: string, content: string }[]} files
 * @param {{ path: string, content: string }[]} markup
 * @param {ReturnType<typeof createIndex>} index
 */
function checkLoaded(files, markup, index) {
  // A link, a CDN, a bundler's settings or a stylesheet copied from the package: any mention of it is one.
  if (files.some(({ content }) => /@master\/ui(?!\/(?:behaviors|check)\b)|\bstandalone\.css\b/.test(content))) return []
  for (const { path, content } of markup) {
    for (const element of parse(content)) {
      const className = element.classes.find(name => index.classes.get(name)?.contract.source?.toString().startsWith('@master/ui/'))
      if (className) return [{ file: path, diagnostics: [/** @type {Diagnostic} */ ({ code: 'not-loaded', severity: 'warning', className, message: `No file of the project loads Master UI, so "${className}" and every other class of the library draws nothing. Write "@import '@master/ui';" after "@import '@master/css';" in the project's stylesheet, and import that stylesheet. A project whose styles another package loads can leave this.`, line: element.line, column: element.column })] }]
    }
  }
  return []
}

/**
 * Check the files of a project.
 * @param {{ path: string, content: string }[]} files Their paths, relative to the project, and what they hold: markup,
 *   stylesheets and modules, as `patterns` finds them.
 * @param {ProjectContract[]} contracts The contracts that apply: the library's, as the project replaced them, and its own.
 * @param {{ root: string, knows?: (className: string) => boolean, sets?: (className: string) => [string, string][], complete?: boolean, hides?: boolean, strict?: boolean, partial?: boolean, sources?: Record<string, { kind: string, file?: string }> }} options
 *   root: the project's directory, where master-ui.json is.
 *   knows: whether a class that is in no contract is something else the project defines, such as a utility.
 *   sets: the declarations a utility writes, as `readUtilities()` gives them. Without it, utilities that undo what a
 *   component does are not looked for.
 *   complete: `knows` answers for all the project defines, its own tokens and utilities among it, so a class it does
 *   not know draws nothing and is reported. It is taken to be, as `readUtilities()` says when it is not.
 *   hides: an element with the `hidden` attribute stays hidden under a display utility, as `readUtilities()` says.
 *   Without it the utility is taken to win, and is reported.
 *   strict: a class that only looks like one of the library's, a utility that is none and a redrawn component are errors.
 *   partial: `files` are some of the project's: a buffer being written, the files of one screen. How the project
 *   loads the library and which classes it defines are then read from its other files, and only the files given are reported.
 *   sources: where each contract is from, by name, for a caller whose contracts do not carry their `source`.
 * @returns {{ file: string, diagnostics: Diagnostic[] }[]} The files that have a finding.
 */
export function checkProject(files, contracts, options) {
  const { root, knows, sets, complete = Boolean(knows), hides = false, strict = false, partial = false, sources = {} } = options
  const settings = readSettings(root)
  const index = createIndex(contracts)
  const { theme, drawn, leaves, answers, corners, icons } = library()
  /** @type {Map<string, Diagnostic[]>} */
  const byFile = new Map()
  const add = (/** @type {{ file: string, diagnostics: Diagnostic[] }[]} */ results) => {
    for (const { file, diagnostics } of results) byFile.set(file, [...byFile.get(file) ?? [], ...diagnostics])
  }

  const markup = files.filter(file => isMarkup(file.path)).map(({ path, content }) => ({ path, content: /\.mdx$/i.test(path) ? prose(content) : content }))
  add(markup.map(({ path, content }) => ({ file: path, diagnostics: check(content, index, { knows, strict, icons }) })))
  const given = new Set(files.map(file => file.path))
  // One a caller names in its own way, `./src/app.css`, is the same file.
  const named = new Set(partial ? files.map(file => inside(root, file.path)) : [])
  // A module import is one route or a second one by what the rest of the project imports.
  const others = partial
    ? globSync(patterns, { cwd: root, exclude: isGenerated }).map(posix).filter(path => !named.has(path) && isFile(join(root, path))).map(path => ({ path, content: read(join(root, path)) }))
    : []
  const loaded = [...files, ...others].map(({ path, content }) => ({ file: path, imports: importsOf(content, path) })).filter(item => item.imports.length)
  add(checkImports(loaded, { entry: settings.entry }).filter(({ file }) => given.has(file)))
  if (!partial && !loaded.length) add(checkLoaded(files, markup, index))

  // What the project's own rules redraw. A component's own stylesheet, the project's copy of one or one it
  // wrote beside its contract, is where that component is drawn, so it is not read, nor the bases kept to merge.
  const shipped = new Set(stylesheets.map(file => file.replace(/^.*\//, '').replace(/\.css$/, '')))
  const own = contracts.filter(contract => !shipped.has(contract.name)).map(contract => contract.name)
  const ownFile = (/** @type {ProjectContract} */ contract) => sources[contract.name]?.file ?? (contract.source && !contract.source.startsWith('@master/ui/') ? contract.source : undefined)
  const ownFiles = contracts.flatMap(contract => ownFile(contract) ?? [])
  const ownSheets = new Set(ownFiles.map(file => file.replace(/\.json$/, '.css')))
  const documents = new Map(markup.map(({ path, content }) => [path, parse(content)]))
  const styled = files.filter(({ path, content }) => isStyled(path) && !isBuilt(content) && !ownSheets.has(path) && !path.startsWith(`${settings.directory}/.base/`))
    .map(({ path, content }) => {
      // Svelte and Astro scope a component's <style> to its own markup, and Vue does with `scoped`.
      const scoped = /\.(?:svelte|astro)$/i.test(path) ? !/<style\b[^>]*\bis:global\b/i.test(content) : /\.vue$/i.test(path) && /<style\b[^>]*\bscoped\b/i.test(content)
      return { file: path, styles: stylesOf(content, path), beside: scoped ? beside([documents.get(path) ?? []], index, knows) : undefined }
    })
    .filter(item => item.styles.rules.length || item.styles.mixins.size)
  const scope = theme.mixins.get('--scope') ?? []
  add(checkStyles(styled, index, { beside: beside([...documents.values()], index, knows), declared: drawn, internal: internals(contracts), mixins: theme.mixins.keys(), own, scope: scopeReads(scope), scopeMakes: scopeMakes(scope), strict }))

  if (knows && complete) {
    const all = [...files, ...others]
    const defined = classesOf(all)
    for (const name of importedClasses(root, all)) defined.names.add(name)
    for (const { path, content } of all) {
      if (/\.(?:css|scss|sass|less|pcss|postcss)$/i.test(path)) continue
      for (const pattern of scripted) for (const match of content.matchAll(pattern)) for (const [name] of (match[2] ?? match[1]).matchAll(/-?[_a-zA-Z][\w-]*/g)) defined.names.add(name)
    }
    const forced = all.filter(({ path, content }) => isStyled(path) && content.includes('[hidden')).flatMap(({ path, content }) => stylesOf(content, path).rules).some(rule => rule.selectors.some(selector => /\[hidden\b/.test(selector)) && rule.declarations.some(({ property, value }) => property === 'display' && /^none\s*!important$/.test(value)))
    add(checkHiding([...documents].map(([file, elements]) => ({ file, elements })), index, { knows, leaves, hides: hides || forced }))
    if (sets) add(checkUndone([...documents].map(([file, elements]) => ({ file, elements })), index, { sets, knows, answers, corners, drawn, own: new Set([...own, ...contracts.filter(ownFile).map(contract => contract.name)]) }))
    const undefinedClasses = checkClasses([...documents].map(([file, elements]) => ({ file, elements })), index, { knows, defined, strict })
    // What is no class at all is said once, with the way to write it, and not as a missing class of a component.
    for (const { file, diagnostics } of undefinedClasses) {
      const said = new Set(diagnostics.map(diagnostic => diagnostic.className))
      byFile.set(file, (byFile.get(file) ?? []).filter(({ code, className }) => code !== 'unknown-class' || !said.has(className)))
    }
    add(undefinedClasses)
  }

  // A material of the project's own: each component is adopted once, and shown, before a page uses it.
  if (settings.material) {
    const samples = matching(root, settings.material.samples)
    const shown = reach(root, samples).map(file => ({ file, elements: documents.get(file) ?? parse(read(join(root, file))) }))
    const found = checkMaterial(markup.filter(file => !samples.includes(file.path)).map(({ path }) => ({ file: path, elements: /** @type {any} */ (documents.get(path)) })), index, {
      adopted: settings.material.adopted ?? [],
      own,
      samples: shown,
      stylesheets: [settings.material.stylesheets ?? []].flat(),
      config: { file: 'master-ui.json', source: read(join(root, 'master-ui.json')) },
    })
    // What master-ui.json itself says is the project's, not one file's.
    add(partial ? found.filter(({ file }) => documents.has(file)) : found)
  }

  return [...byFile]
    .map(([file, diagnostics]) => ({ file, diagnostics: diagnostics.sort((a, b) => a.line - b.line || a.column - b.column) }))
    .filter(result => result.diagnostics.length)
}
