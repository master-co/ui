#!/usr/bin/env node
/**
 * master-ui: read the contracts, check markup against them, and take ownership of a component's source.
 *
 *   master-ui list [--json]             every contract, one line each
 *   master-ui contract <name…>          the same contracts as JSON, for a program
 *   master-ui check [paths…]            report markup that breaks a contract, a class that draws nothing, a
 *                                       stylesheet of the library that is loaded twice, and a project rule that redraws a component; with a
 *                                       material in master-ui.json, a component used before it was adopted;
 *                                       accepts files, directories and globs (--strict: a class that only looks
 *                                       like one, a misspelled utility and a redrawn component are errors, --json)
 *   master-ui init                      write ui/index.css, one @import per stylesheet (--directory=src/ui for
 *                                       another place than ui/, --force to write it again)
 *   master-ui own <name…>               copy a component's stylesheet, contract and behavior into the project
 *                                       (--force to replace a copy that is already there)
 *   master-ui add [name…]               copy a React, Svelte or Vue component into the project, or list them
 *                                       without a name (--framework=react, remembered; --directory=src/lib/ui
 *                                       for another place than ui/; --force)
 *   master-ui status [--json]           which owned or added components changed upstream since they were taken;
 *                                       exits with 2 when one did
 *   master-ui diff <name…>              what changed upstream in an owned or added component
 *   master-ui accept <name…>            record that upstream's current version has been merged
 *
 * `master-ui <command> --help` prints the lines above for one command.
 *
 * It has no dependency. Where the project keeps its copies, which components it owns or added, where its own
 * contracts are (`contracts`, globs beside ui/*.json) and its material (`material`: the stylesheets that give
 * components the project's face, the samples that show them and the components it adopted) are read from
 * master-ui.json.
 */
import { createHash } from 'node:crypto'
import { existsSync, globSync, mkdirSync, readFileSync, realpathSync, statSync, writeFileSync } from 'node:fs'
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createIndex, format } from '../check/index.js'
import { checkProject, inside, isGenerated, patterns as everything, physical, readContracts, readSettings, readUtilities, stylesheets as imports } from '../check/project.js'

const pkgRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const pkg = JSON.parse(readFileSync(join(pkgRoot, 'package.json'), 'utf8'))
const cwd = process.cwd()
const configFile = join(cwd, 'master-ui.json')
const [command, ...rest] = process.argv.slice(2)
const flags = new Set(rest.filter(argument => argument.startsWith('--')).map(argument => argument.split('=')[0]))
const option = (/** @type {string} */ name) => rest.find(argument => argument.startsWith(`--${name}=`))?.split('=').slice(1).join('=')
const names = rest.filter(argument => !argument.startsWith('--'))
const read = (/** @type {string} */ file) => readFileSync(file, 'utf8')
const hash = (/** @type {string} */ text) => createHash('sha256').update(text).digest('hex').slice(0, 16)
/** @returns {never} */
const fail = (/** @type {string} */ message) => { console.error(message); process.exit(1) }

/** @typedef {import('../check/project.js').Settings} Settings */
/** @returns {Settings} */
const config = () => {
  try { return readSettings(cwd) } catch (error) { return fail(/** @type {Error} */ (error).message) }
}
const contracts = () => { config(); return readContracts(cwd) }
/** The entry is written once there is one: a project that imports the whole library has none, and nothing to look for. */
const save = (/** @type {Settings} */ value) => writeFileSync(configFile, `${JSON.stringify(value, (key, item) => key === 'entry' && item === `${value.directory}/index.css` && !existsSync(join(cwd, item)) ? undefined : item, 2)}\n`)

/**
 * Take the place `--directory` names. A project keeps its copies in one place: what it already took stays where
 * it is, and status, diff and the bases to merge from would look for it in the new one.
 */
function move(/** @type {Settings} */ settings) {
  const named = option('directory')
  if (!named || inside(cwd, named) === settings.directory) return false
  const kept = [...Object.keys(settings.owned), ...Object.keys(settings.components)]
  if (kept.length) fail(`This project keeps ${kept.join(', ')} in ${settings.directory}/. Move that folder to ${inside(cwd, named)}/, .base with it, and set "directory" and "entry" in master-ui.json, then run this again.`)
  settings.directory = inside(cwd, named)
  return true
}

/**
 * Write what was taken into the project's directory, and return the hash of each file's base. A file the project
 * has is kept without `--force`, and so is the base it was copied from: the base says what the copy started as, so
 * a newer one beside an older copy would report nothing to merge.
 */
function take(/** @type {string} */ directory, /** @type {string} */ shown, /** @type {Record<string, string>} */ files) {
  mkdirSync(join(directory, '.base'), { recursive: true })
  return Object.fromEntries(Object.entries(files).map(([file, content]) => {
    const copy = join(directory, file)
    const base = join(directory, '.base', file)
    const kept = existsSync(copy) && !flags.has('--force') && read(copy) !== content
    if (kept) console.log(`  kept ${shown}/${file} (it exists; pass --force to replace it)`)
    else writeFileSync(copy, content)
    if (!kept || !existsSync(base)) writeFileSync(base, content)
    return [file, hash(read(base))]
  }))
}

const stylesheetOf = (/** @type {string} */ name) => imports.find(file => file.endsWith(`/${name}.css`))

/** A line diff by longest common subsequence: enough to show what changed in a stylesheet. */
function diff(/** @type {string} */ before, /** @type {string} */ after) {
  const a = before.split('\n')
  const b = after.split('\n')
  const table = Array.from({ length: a.length + 1 }, () => new Uint32Array(b.length + 1))
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) table[i][j] = a[i] === b[j] ? table[i + 1][j + 1] + 1 : Math.max(table[i + 1][j], table[i][j + 1])
  /** @type {string[]} */
  const lines = []
  let i = 0
  let j = 0
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) { lines.push(`  ${a[i]}`); i++; j++ } else if (j < b.length && (i === a.length || table[i][j + 1] >= table[i + 1][j])) lines.push(`+ ${b[j++]}`)
    else lines.push(`- ${a[i++]}`)
  }
  // Keep three lines of context around each change.
  const keep = lines.map((line, at) => lines.slice(Math.max(0, at - 3), at + 4).some(near => !near.startsWith('  ')))
  return lines.filter((_, at) => keep[at]).join('\n')
}

/** The files of a component as the installed package has them. */
function upstream(/** @type {string} */ name) {
  const stylesheet = stylesheetOf(name)
  if (!stylesheet) fail(`"${name}" is not a Master UI stylesheet. Run "master-ui list".`)
  const contract = JSON.parse(read(join(pkgRoot, /** @type {string} */ (stylesheet).replace(/\.css$/, '.json'))))
  /** @type {Record<string, string>} */
  const files = { [`${name}.css`]: read(join(pkgRoot, /** @type {string} */ (stylesheet))), [`${name}.json`]: `${JSON.stringify({ ...contract, $schema: 'https://ui.master.co/contract.schema.json' }, null, 2)}\n` }
  if (contract.behavior) {
    // A behavior may share a small module with others (`./internal.js`); the copy needs it beside it.
    const pending = [`${contract.behavior}.js`]
    while (pending.length) {
      const file = /** @type {string} */ (pending.pop())
      if (files[file]) continue
      files[file] = read(join(pkgRoot, 'behaviors', file))
      for (const match of files[file].matchAll(/from\s+['"]\.\/([\w-]+\.js)['"]/g)) pending.push(match[1])
    }
  }
  return { stylesheet: /** @type {string} */ (stylesheet), files }
}

/** The framework components the package has: what each renders and its file in each framework. */
const manifest = JSON.parse(read(join(pkgRoot, 'frameworks/manifest.json')))

/** The framework a project uses, when its package.json names exactly one. */
function detect() {
  try {
    const { dependencies = {}, devDependencies = {} } = JSON.parse(read(join(cwd, 'package.json')))
    const found = Object.keys(manifest.frameworks).filter(name => manifest.frameworks[name].package in dependencies || manifest.frameworks[name].package in devDependencies)
    return found.length === 1 ? found[0] : undefined
  } catch { return undefined }
}

/** Why a name has no component in a framework, and what to do instead. */
function without(/** @type {string} */ name, /** @type {string} */ framework) {
  return stylesheetOf(name)
    ? `"${name}" has no ${manifest.frameworks[framework].title} component: it is a class on a native element, so its markup is the same in every framework. Read it with "master-ui contract ${name}".`
    : `No component is named "${name}". "master-ui add" lists them.`
}

/**
 * The files of a framework component as the installed package has them: the component and what it imports
 * from beside it. A behavior the project owns is imported from the project's copy.
 */
function shell(/** @type {string} */ name, /** @type {string} */ framework, /** @type {string} */ directory) {
  const entry = manifest.components[name]?.[framework]
  if (!manifest.frameworks[framework]) fail(`"${framework}" is not a framework Master UI has components for. It has: ${Object.keys(manifest.frameworks).join(', ')}.`)
  if (!entry) fail(without(name, framework))
  const from = join(pkgRoot, 'frameworks', framework)
  /** @type {Record<string, string>} */
  const files = {}
  const pending = [entry]
  while (pending.length) {
    const file = /** @type {string} */ (pending.pop())
    if (files[file] !== undefined) continue
    // Owning a behavior may copy internal.js as its support file. Other components still use the package's copy.
    files[file] = read(join(from, file)).replace(/(['"])@master\/ui\/behaviors\/([\w-]+\.js)\1/g, (whole, quote, behavior) => behavior !== 'internal.js' && existsSync(join(directory, behavior)) ? `${quote}./${behavior}${quote}` : whole)
    for (const match of files[file].matchAll(/from\s+['"]\.\/([\w.-]+)['"]/g)) {
      // An import may name the file as it is, without its extension, or as the `.js` its `.ts` compiles to.
      const found = [match[1], `${match[1]}.ts`, `${match[1]}.tsx`, match[1].replace(/\.js$/, '.ts')].find(candidate => existsSync(join(from, candidate)))
      if (found) pending.push(found)
    }
  }
  return files
}

/** The line of the entry that imports the project's own copy of a stylesheet. */
const ownImport = (/** @type {Settings} */ settings, /** @type {string} */ name) => {
  const path = relative(dirname(join(cwd, settings.entry)), join(cwd, settings.directory, `${name}.css`)).replaceAll('\\', '/')
  return `@import '${path.startsWith('.') ? path : `./${path}`}';`
}

/** Everything the project took from the package: the components it owns and the framework components it added. */
function taken(/** @type {Settings} */ settings) {
  return [
    ...Object.entries(settings.owned).map(([name, record]) => ({ name, record, files: () => upstream(name).files })),
    ...Object.entries(settings.components).map(([name, record]) => ({ name, record, files: () => shell(name, record.framework, join(cwd, settings.directory)) })),
  ]
}

const commands = {
  list() {
    const all = contracts()
    if (flags.has('--json')) return console.log(JSON.stringify(all.map(({ name, title, tier, category, description, use, script }) => ({ name, title, tier, category, description, use, script })), null, 2))
    const width = Math.max(...all.map(contract => contract.name.length))
    for (const contract of all) console.log(`${contract.name.padEnd(width)}  ${contract.description}`)
  },

  contract() {
    if (!names.length) fail('Name a contract: master-ui contract button')
    const all = contracts()
    const index = createIndex(all)
    for (const name of names) {
      const contract = all.find(item => item.name === name) ?? index.classes.get(name)?.contract
      if (!contract) fail(`No contract is named "${name}" and no contract has a class "${name}". Run "master-ui list".`)
      console.log(JSON.stringify(contract, null, 2))
    }
  },

  async check() {
    const patterns = names.length ? names : everything
    /** A path or a glob that was named and found nothing: a typo, or several paths passed as one argument. */
    const missing = []
    const found = [...new Set(patterns.flatMap(pattern => {
      const path = resolve(cwd, pattern)
      const kind = statSync(path, { throwIfNoEntry: false })
      if (kind?.isFile()) return [path]
      const directory = kind?.isDirectory() ? path : cwd
      const globs = kind?.isDirectory() ? everything : [pattern]
      // Where the project itself stands is no reason to leave a file out: only the path inside it is read.
      const matches = globSync(globs, { cwd: directory, exclude: file => isGenerated(isAbsolute(file) ? relative(physical(directory), physical(file)) : file) })
        .map(file => resolve(directory, file)).filter(file => statSync(file, { throwIfNoEntry: false })?.isFile())
      if (names.length && !kind && !matches.length) missing.push(pattern)
      return matches
    }).map(file => {
      const path = relative(cwd, file)
      // macOS can spell the working directory as /var or /private/var. Keep one spelling for both.
      if (path.startsWith(`..${sep}`) || isAbsolute(path)) {
        const physical = relative(cwd, realpathSync(file))
        if (!physical.startsWith(`..${sep}`) && !isAbsolute(physical)) return physical.replaceAll('\\', '/')
      }
      return path.replaceAll('\\', '/')
    }))]
    // Checking nothing passes nothing: a CI step that names a path no longer there would report success.
    if (missing.length) fail(`${missing.map(pattern => JSON.stringify(pattern)).join(', ')} ${missing.length === 1 ? 'names' : 'name'} no file. Pass each path as its own argument.`)
    const utilities = await readUtilities(cwd)
    // What is named is part of the project: the rest of it still says how the library is loaded.
    const results = checkProject(found.map(path => ({ path, content: read(resolve(cwd, path)) })), contracts(), { root: cwd, ...utilities, strict: flags.has('--strict'), partial: names.length > 0 })
    const reported = results.flatMap(result => result.diagnostics)
    // A check that left something out says so: "0 errors" would be read as all of it.
    const skipped = utilities?.reason && `The project's stylesheets could not be compiled, so what they define is not known: classes that draw nothing and utilities that show what is hidden were not looked for. ${utilities.reason}`
    if (flags.has('--json')) console.log(JSON.stringify({ files: found.length, results, ...skipped && { skipped } }, null, 2))
    else {
      for (const { file, diagnostics } of results) console.log(format(diagnostics, file))
      const errors = reported.filter(diagnostic => diagnostic.severity === 'error').length
      console.log(`${results.length ? '\n' : ''}${found.length} files checked: ${errors} errors, ${reported.length - errors} warnings.`)
    }
    if (skipped) console.error(`\n${skipped}`)
    if (reported.some(diagnostic => diagnostic.severity === 'error')) process.exitCode = 1
  },

  init() {
    const settings = config()
    if (move(settings)) settings.entry = `${settings.directory}/index.css`
    const entry = join(cwd, settings.entry)
    if (existsSync(entry) && !flags.has('--force')) fail(`${settings.entry} exists. Pass --force to write it again.`)
    mkdirSync(dirname(entry), { recursive: true })
    writeFileSync(entry, [
      '/*',
      ' * Master UI, one import per stylesheet. Import this file after `@import \'@master/css\'`.',
      ' * Delete a line to leave a component out. `master-ui own <name>` points a line at your own copy.',
      ' * This file stands in place of `@import \'@master/ui\'` and is the one source of the library: no other',
      ' * stylesheet and no module imports one of these stylesheets again.',
      ' */',
      // Written again, the entry still imports the project's own copy of what it owns.
      ...imports.map(file => {
        const name = file.replace(/^.*\//, '').replace(/\.css$/, '')
        return Object.hasOwn(settings.owned, name) ? ownImport(settings, name) : `@import '@master/ui/${file}';`
      }),
      '',
    ].join('\n'))
    save(settings)
    console.log(`Wrote ${settings.entry} (${imports.length} imports) and master-ui.json.\nImport it after the preset:\n\n  @import '@master/css';\n  @import './${settings.entry}';`)
  },

  own() {
    if (!names.length) fail('Name what to own: master-ui own button')
    const settings = config()
    const directory = join(cwd, settings.directory)
    // Every name is known before the first file is written.
    for (const { name, stylesheet, files } of names.map(name => ({ name, ...upstream(name) }))) {
      settings.owned[name] = { version: pkg.version ?? null, files: take(directory, settings.directory, files) }
      const entry = join(cwd, settings.entry)
      const line = `@import '@master/ui/${stylesheet}';`
      const own = ownImport(settings, name)
      const written = Object.keys(files).map(file => `${settings.directory}/${file}`).join(', ')
      // A formatter may have turned the quotes.
      const source = existsSync(entry) ? read(entry) : ''
      const found = [line, line.replaceAll("'", '"')].find(each => source.includes(each))
      if (found) {
        writeFileSync(entry, source.replace(found, () => own))
        console.log(`Own ${name}: ${written}; ${settings.entry} now imports your copy.`)
      } else if ([own, own.replaceAll("'", '"')].some(each => source.includes(each))) {
        console.log(`Own ${name}: ${written}; ${settings.entry} imports your copy.`)
      } else {
        console.log(`Own ${name}: ${written}.\n  Replace the library's import of it with your copy:\n    - ${line}\n    + ${own}\n  If you import all of '@master/ui', run "master-ui init" first to get one import per stylesheet.\n  If modules import it (import '@master/ui/${stylesheet}'), point those imports at your copy instead.`)
      }
      save(settings)
    }
  },

  add() {
    const settings = config()
    const framework = option('framework') ?? settings.framework ?? detect()
    if (!framework) fail(`Say which framework: master-ui add combobox --framework=react. It is one of: ${Object.keys(manifest.frameworks).join(', ')}.`)
    if (!manifest.frameworks[framework]) fail(`"${framework}" is not a framework Master UI has components for. It has: ${Object.keys(manifest.frameworks).join(', ')}.`)
    // A framework may keep its source somewhere of its own: src/lib in SvelteKit, app in Nuxt.
    if (move(settings) && !existsSync(join(cwd, settings.entry))) settings.entry = `${settings.directory}/index.css`
    const directory = join(cwd, settings.directory)
    if (!names.length) {
      const width = Math.max(...Object.keys(manifest.components).map(name => name.length))
      console.log(`The ${manifest.frameworks[framework].title} components. Every other contract is a class on a native element: its markup is the same in every framework.\n`)
      for (const [name, entry] of Object.entries(manifest.components)) console.log(`${name.padEnd(width)}  ${entry[framework]}`)
      return
    }
    const created = !existsSync(configFile)
    // A contract without a component is markup, and does not keep the others from being added. Any other name is
    // a typo, and is known before the first file is written.
    const markup = names.filter(name => !manifest.components[name]?.[framework] && stylesheetOf(name))
    const wanted = names.filter(name => !markup.includes(name))
    for (const { name, files } of wanted.map(name => ({ name, files: shell(name, /** @type {string} */ (framework), directory) }))) {
      const taken = take(directory, settings.directory, files)
      settings.framework = framework
      settings.components[name] = { framework: /** @type {string} */ (framework), version: pkg.version ?? null, files: taken }
      console.log(`Add ${name}: ${Object.keys(files).map(file => `${settings.directory}/${file}`).join(', ')}.\n  It renders the markup of "master-ui contract ${manifest.components[name].contract}" and needs that stylesheet from @master/ui.`)
    }
    if (wanted.length) save(settings)
    if (wanted.length && created) console.log('Write master-ui.json: it records what this project added, for "status" and "diff". Commit it.')
    if (markup.length) fail(markup.map(name => without(name, /** @type {string} */ (framework))).join('\n'))
  },

  status() {
    const settings = config()
    const rows = taken(settings).map(({ name, record, files: read_ }) => {
      const files = read_()
      const changed = Object.entries(files).filter(([file, content]) => record.files[file] !== hash(content)).map(([file]) => file)
      const edited = Object.keys(files).filter(file => existsSync(join(cwd, settings.directory, file)) && hash(read(join(cwd, settings.directory, file))) !== record.files[file])
      return { name, taken: record.version, upstream: changed, edited }
    })
    if (rows.some(row => row.upstream.length)) process.exitCode = 2
    if (flags.has('--json')) return console.log(JSON.stringify(rows, null, 2))
    if (!rows.length) return console.log('This project neither owns nor added a component. Everything follows @master/ui.')
    for (const row of rows) console.log(`${row.name}  ${row.upstream.length ? `upstream changed: ${row.upstream.join(', ')} (master-ui diff ${row.name})` : 'upstream unchanged'}${row.edited.length ? `; edited here: ${row.edited.join(', ')}` : ''}`)
  },

  diff() {
    if (!names.length) fail('Name an owned or added component: master-ui diff button')
    const settings = config()
    for (const name of names) {
      const found = taken(settings).filter(item => item.name === name)
      if (!found.length) fail(`This project neither owns nor added "${name}".`)
      for (const [file, content] of found.flatMap(item => Object.entries(item.files()))) {
        const base = join(cwd, settings.directory, '.base', file)
        if (!existsSync(base)) { console.log(`# ${file}: no base copy; compare ${settings.directory}/${file} with the package by hand`); continue }
        const changes = diff(read(base), content)
        console.log(changes ? `# ${file}: taken (-) and upstream now (+)\n${changes}\n` : `# ${file}: unchanged upstream`)
      }
    }
  },

  accept() {
    if (!names.length) fail('Name an owned or added component: master-ui accept button')
    const settings = config()
    for (const name of names) {
      const found = taken(settings).filter(item => item.name === name)
      if (!found.length) fail(`This project neither owns nor added "${name}".`)
      mkdirSync(join(cwd, settings.directory, '.base'), { recursive: true })
      for (const { record, files: read_ } of found) {
        const files = read_()
        for (const [file, content] of Object.entries(files)) writeFileSync(join(cwd, settings.directory, '.base', file), content)
        record.version = pkg.version ?? null
        record.files = Object.fromEntries(Object.entries(files).map(([file, content]) => [file, hash(content)]))
      }
      console.log(`${name}: upstream's current version is now the base. Your copy in ${settings.directory}/ was not touched.`)
    }
    save(settings)
  },
}

/** The options each command reads. Any other is a typo, and a check that ignored `--stict` would pass what it should fail. */
const options = {
  find: ['--limit', '--json'], read: ['--full', '--icons'], example: ['--files', '--icons', '--json'],
  list: ['--json'], contract: ['--json'], check: ['--strict', '--json'], init: ['--directory', '--force'], own: ['--force'],
  add: ['--framework', '--directory', '--force'], status: ['--json'], diff: [], accept: [],
}

/** The usage of every command, or of one: the comment this file begins with. */
function usage(/** @type {string} */ only = '') {
  const source = read(fileURLToPath(import.meta.url)).split('\n')
  const lines = source.slice(2, source.indexOf(' */')).map(line => line.replace(/^ \* ?/, ''))
  if (!only) return lines.join('\n')
  const at = lines.findIndex(line => line.startsWith(`  master-ui ${only} `))
  const end = lines.findIndex((line, index) => index > at && (line.startsWith('  master-ui ') || !line.trim()))
  return lines.slice(at, end).map(line => line.slice(2)).join('\n')
}

// Help is asked for in any place: `master-ui init --help` writes nothing.
const help = !command || ['help', '--help', '-h'].includes(command) || flags.has('--help') || rest.includes('-h')
if (help || !Object.hasOwn(commands, command)) {
  if (!help) console.error(`"${command}" is not a command of master-ui.\n`)
  console.log(usage(help && command && Object.hasOwn(commands, command) ? command : ''))
  process.exit(help ? 0 : 1)
}
const allowed = /** @type {string[]} */ (options[/** @type {keyof typeof options} */ (command)])
for (const flag of flags) {
  if (!allowed.includes(flag)) fail(`${flag} is not an option of master-ui ${command}. ${allowed.length ? `It has: ${allowed.join(', ')}.` : 'It has none.'}`)
  const example = { '--directory': 'src/ui', '--framework': 'react', '--icons': 'names', '--limit': '12' }[flag]
  if (example && !option(flag.slice(2))) fail(`${flag} takes its value after an equals sign: ${flag}=${example}.`)
}
await commands[/** @type {keyof typeof commands} */ (command)]()
