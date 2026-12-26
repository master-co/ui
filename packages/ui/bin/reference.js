/**
 * What `master-ui find`, `read` and `example` print: the library as a reader looks it up, by the job, by the
 * name and by the markup. A contract is data for a program; this is the same contract in the fewest words.
 *
 * @typedef {import('../check/project.js').ProjectContract & Record<string, any>} Contract
 * @typedef {{ name: string, title: string, html: string, files?: Record<string, string>, dependencies?: Record<string, string> }} Example
 * @typedef {{ kind: 'component' | 'chart' | 'block' | 'page', name: string, title: string, description: string, keywords?: string[], examples: Example[] }} ExamplePage
 * @typedef {{ call: string, writes: boolean, groups: [name: string, lines: string[]][] }} Script The call of a reference script, whether it draws its element from data, its options, and the types they name.
 * @typedef {{ icons: Record<string, string>, pages: ExamplePage[] }} Examples Every icon's drawing by its name, and the documentation's markup.
 */
import { owners } from '../check/index.js'

/** Where a class goes, in the words the contract's fields stand for. */
function place(/** @type {any} */ entry) {
  const of = owners(entry).join(' or ')
  const said = [
    entry.kind === 'modifier' && of && `with ${of}`,
    entry.kind === 'part' && (entry.anywhere ? `part of ${of}, anywhere` : `inside ${of}`),
    entry.elements && `on ${entry.elements.map((/** @type {string} */ tag) => `<${tag}>`).join(' or ')}`,
    entry.attributes && `needs ${Object.entries(entry.attributes).map(([name, value]) => value === true ? name : `${name}=${[value].flat().map(item => `"${item}"`).join('|')}`).join(' ')}`,
    entry.label && 'needs an accessible name',
    entry.exclusive && `one ${entry.exclusive} at a time`,
  ].filter(Boolean)
  return said.length ? ` (${said.join('; ')})` : ''
}

const titled = (/** @type {string} */ title, /** @type {string[] | undefined} */ lines) => lines?.length ? `${title}:\n${lines.map(line => `- ${line}`).join('\n')}` : ''

/** The first sentence of a description. One that goes on in brackets or after an abbreviation is kept whole. */
const first = (/** @type {string} */ text) => /^(?:[^.(]|\([^)]*\)|\.(?!\s))*\.(?=\s+[A-Z`"])/.exec(text)?.[0] ?? text

/**
 * The part of a contract one class belongs to: its root, with that root's parts and modifiers. A contract of one
 * root is one part.
 */
export function family(/** @type {Contract} */ contract, /** @type {string} */ name) {
  const entries = new Map(contract.classes.map(entry => [entry.name, entry]))
  const rootsOf = (/** @type {string} */ each, seen = new Set()) => {
    const entry = entries.get(each)
    if (!entry || seen.has(each)) return []
    seen.add(each)
    /** @type {string[]} */
    const above = owners(entry).flatMap(owner => rootsOf(owner, seen))
    return above.length ? above : [each]
  }
  const roots = new Set(rootsOf(name))
  const kept = new Set(contract.classes.filter(entry => rootsOf(entry.name).some(root => roots.has(root))).map(entry => entry.name))
  const others = contract.classes.filter(entry => entry.kind === 'root' && !kept.has(entry.name)).map(entry => entry.name)
  if (!others.length) return { contract, others }
  const on = (/** @type {{ on?: string }} */ item) => !item.on || kept.has(item.on)
  return { others, contract: { ...contract, classes: contract.classes.filter(entry => kept.has(entry.name)), states: contract.states?.filter(on), properties: contract.properties?.filter(on) } }
}

/** The lines of a JSDoc type: `- name?: type. What it is.` */
function typed(/** @type {string} */ source, /** @type {string} */ name) {
  const block = [...source.matchAll(/\/\*\*[\s\S]*?\*\//g)].map(match => match[0]).find(text => new RegExp(`@typedef \\{object\\} ${name}\\b`).test(text))
  if (!block) return []
  /** @type {string[]} */
  const lines = []
  for (const part of block.replace(/^\s*\/?\*+\/? ?/gm, '').replace(/\*\/$/, '').split(/(?=^@)/m).filter(text => text.startsWith('@property'))) {
    const text = part.replace(/^@property\s*/, '').replace(/\s+/g, ' ').trim()
    let depth = 0
    let end = 0
    for (; end < text.length; end++) {
      if (text[end] === '{') depth++
      else if (text[end] === '}' && --depth === 0) break
    }
    const [, bracketed, plain, about] = /^\s*(?:\[([^\]=]+)[^\]]*\]|(\S+))\s*(.*)$/.exec(text.slice(end + 1)) ?? []
    lines.push(`${bracketed ? `${bracketed}?` : plain}: ${text.slice(1, end)}${about ? `. ${about}` : ''}`)
  }
  return lines
}

/**
 * What a reference script takes: the call, and each of its options with those of the types they name.
 * @param {string} name The behavior, as its file is called.
 * @param {(file: string) => string | undefined} source What a file of `behaviors/` holds.
 * @param {string} [declared] What the framework's component takes: only the types it names are then said again.
 * @returns {Script | undefined}
 */
export function scriptOf(name, source, declared) {
  const own = source(`${name}.js`) ?? ''
  const call = name.replace(/-(\w)/g, (_, letter) => letter.toUpperCase())
  // `chart.js` is the core with every form.
  const text = /from '\.\/([\w-]+-core)\.js'/.test(own) ? source(`${name}-core.js`) ?? own : own
  const type = `${call[0].toUpperCase()}${call.slice(1)}`
  const lines = typed(text, `${type}Options`)
  const config = typed(text, `${type}Config`)
  const all = [...config, ...lines]
  if (!all.length) return undefined
  const more = [...new Set(all.join(' ').match(/\b[A-Z]\w+(?=\[\]|\b)/g) ?? [])].map(each => /** @type {const} */ ([each, typed(text, each)])).filter(([each, found]) => found.length && each.startsWith(type) && !/Options$|Config$/.test(each))
  let said = declared
  const groups = /** @type {[string, string[]][]} */ ([['options', all], ...more]).filter(([each, found]) => {
    if (said === undefined) return true
    if (!new RegExp(`\\b${each === 'options' ? `${type}(?:Config|Options)` : each}\\b`).test(said)) return false
    said += found.join('\n')
    return true
  })
  return groups.length ? { call: `${call}(element, options)`, writes: config.length > 0, groups } : undefined
}

/** What a component of a framework takes, as its source declares it: the exported types, models, props, events and slots. */
export function props(/** @type {string} */ source) {
  const script = /<script\b[^>]*\bmodule\b[^>]*>\n([\s\S]*?)<\/script>/.exec(source)?.[1].replace(/^ {2}/gm, '')
  const text = script ?? source.replace(/<\/?script[^>]*>/g, '')
  const lines = text.split('\n')
  /** @type {string[]} */
  const kept = []
  for (let at = 0; at < lines.length; at++) {
    if (!/^(?:export )?(?:interface|type) \w|\bdefine(?:Props|Model|Emits|Slots)</.test(lines[at]) || /^export type \{/.test(lines[at])) continue
    // A block goes on while it is indented or a line of an alternative, and ends with its closing bracket.
    let end = at
    while (end + 1 < lines.length && (/^(?:\s+\S|\|)/.test(lines[end + 1]) || /^\}/.test(lines[end + 1]))) {
      end++
      if (/^\}/.test(lines[end])) break
    }
    // What the page never sees: how the setup takes the props apart.
    kept.push(lines.slice(at, end + 1).join('\n').replace(/^export /, '').replace(/^const (?:\{[^}]*\}|\w+) = (?=defineProps)/, ''))
    at = end
  }
  return kept.join('\n')
}

/**
 * A contract as text: everything needed to write its markup, in the order it is needed. A long one says the first
 * sentence of each part, unless all of it is asked for.
 * @param {Contract} contract
 * @param {{ examples?: ExamplePage, markup?: string, others?: string[], components?: { add: string, title?: string, file?: string, props?: string }[], script?: Script, full?: boolean, room?: number }} [about]
 *   others: the roots of the contract that were left out. components: those of the project's framework, or their
 *   names alone. script: what the reference script takes. room: how many characters a contract told
 *   whole may take: all an agent is shown at once for one that is read by itself, and its share among several.
 */
export function readable(contract, { examples, markup = contract.example, others = [], components = [], script, full = false, room = Infinity } = {}) {
  const more = examples?.examples.filter(example => example.name !== 'default') ?? []
  // A script that draws its element from data writes the parts itself: what a page writes is the root and its modifiers.
  const outer = new Set(contract.classes.filter(entry => entry.kind === 'root').map(entry => entry.name))
  const written = script?.writes && !full ? contract.classes.filter(entry => !outer.has(entry.name) && !(entry.kind === 'modifier' && owners(entry).some(owner => outer.has(owner)))) : []
  const write = (/** @type {(text: string) => string} */ told) => [
    `# ${contract.name}${contract.description ? `: ${contract.description}` : ''}`,
    contract.use,
    others.length && `This is the part you named. The contract also has ${others.join(', ')}: "master-ui read ${contract.name}" prints all of it.`,
    titled('Something else when', contract.instead?.map((/** @type {any} */ item) => `${item.when} → ${item.use}`)),
    ...components.map(({ add, title, file, props }) => props ? `${title} component: "npx master-ui add ${add}" copies ${file} into the project. It writes the markup below and works it. It takes:\n${props}` : `React, Svelte and Vue component: "npx master-ui add ${add}" copies it into a project of that framework.`),
    titled('Classes', contract.classes.filter(entry => !written.includes(entry)).map(entry => `${entry.name}${place(entry)}${entry.description ? `: ${told(entry.description)}` : ''}`)),
    written.length && `The parts inside are written by the script or the component from its options, so they are not markup to write: ${written.slice(0, 3).map(entry => entry.name).join(', ')} and ${written.length - 3} more. "master-ui read ${contract.name} --full" lists them.`,
    titled('States, each marked by its attribute and never by a class', contract.states?.map((/** @type {any} */ state) => `${state.on} ${state.name}: ${state.mark}${state.description ? `. ${told(state.description)}` : ''}`)),
    titled('Custom properties', contract.properties?.map((/** @type {any} */ property) => `${property.name}${property.on ? ` on ${property.on}` : ''}${property.default ? `, ${property.default}` : ''}: ${told(property.description)}`)),
    titled('Keys', contract.keyboard?.map((/** @type {any} */ item) => `${item.keys}: ${told(item.action)}`)),
    `Script: ${(contract.script ?? 'none') === 'none' ? 'none' : `${contract.script}${contract.behavior ? `, @master/ui/behaviors/${contract.behavior}.js` : ''}`}`,
    ...(script?.groups ?? []).map(([name, lines]) => titled(name === 'options' ? `Its options, in ${script?.call}` : name, lines.map(line => line.replace(/^(.*?\. )(.+)$/, (_, head, tail) => `${head}${told(tail)}`)))),
    contract.composes?.length && `Used with: ${contract.composes.join(', ')}`,
    markup && `Example:\n${markup}`,
    more.length && `More markup, by \`master-ui example ${contract.name} <name>\`: ${more.map(example => `${example.name} (${example.title})`).join(', ')}`,
  ].filter(Boolean).join('\n\n')
  const whole = write(text => text)
  if (full || whole.length <= room) return whole
  return `${write(first)}\n\nTo fit, each line above is the first sentence of its description. "master-ui read ${contract.name} --full" prints them whole.`
}

/**
 * Markup with its icons drawn, or named: \`<svg class="icon" data-icon="16/plus">\` says which Master Icons
 * drawing a project that imports icons takes, in a tenth of the characters.
 */
export function drawIcons(/** @type {string} */ html, /** @type {Record<string, string>} */ icons) {
  return html.replace(/(<svg\b[^>]*?) ?data-icon="(\d+)\/([\w-]+)"([^>]*>)<\/svg>/g, (whole, before, size, name, after) => {
    const drawing = icons[`${size}/${name}`]
    return drawing === undefined ? whole : `${before} viewBox="0 0 ${size} ${size}" fill="none" stroke="currentColor" stroke-width="${Number(size) / 16}" stroke-linecap="round" stroke-linejoin="round"${after}${drawing}</svg>`
  })
}
/** The same the other way, for markup written with its drawings: a contract's own example. */
export function nameIcons(/** @type {string | undefined} */ html, /** @type {Record<string, string>} */ icons) {
  const names = new Map(Object.entries(icons).map(([name, drawing]) => [drawing, name]))
  return html?.replace(/<svg\b([^>]*)>([\s\S]*?)<\/svg>/g, (whole, attributes, drawing) => {
    const name = names.get(drawing)
    return name && attributes.includes(`viewBox="0 0 ${name.split('/')[0]} `)
      ? `<svg${attributes.replace(/viewBox="[^"]*" fill="none" stroke="currentColor" stroke-width="[\d.]+" stroke-linecap="round" stroke-linejoin="round"/, `data-icon="${name}"`)}></svg>`
      : whole
  })
}

/** Words that say nothing about the job. */
const common = new Set('a an and are as at be by can do each for from has have i in into is it its my no not of on one or so some that the their them then there this to use user users want what when where which while who will with without you your page screen component components ui need needs show shows reader person people let lets make build'.split(' '))
/** A word without the endings English gives it, so "inviting members" finds "invite a member". */
const stem = (/** @type {string} */ word) => word.length < 4 ? word : word.replace(/(?:ies|y)$/, 'i').replace(/(?:ations?|ings?|ers?|ed|es|s|e)$/, '')
const stems = (/** @type {string | undefined} */ text) => ((text ?? '').toLowerCase().match(/[a-z0-9]+/g) ?? []).filter(word => !common.has(word)).map(stem).filter(word => word.length > 1)

/** The example whose name and title have the most of the words, when one has any. */
function closest(/** @type {Example[]} */ examples, /** @type {string[]} */ words) {
  const weighed = examples.map(({ name, title }) => ({ name, count: new Set(stems(`${title} ${name}`).filter(word => words.includes(word))).size })).filter(({ count }) => count > 0)
  return weighed.sort((a, b) => b.count - a.count)[0]?.name
}

/**
 * What the library has for a job, the closest first.
 *
 * Each contract, block, page and chart is a document whose fields count differently: its name and the names other
 * libraries give it say more than a sentence of its use. What another contract says of it ("when …, use alert")
 * is part of its document too. A word that few documents have counts more than one that many do.
 * @param {string} job
 * @param {Contract[]} contracts
 * @param {ExamplePage[]} pages
 * @returns {{ kind: string, name: string, description: string, score: number, example?: string }[]} example: the one
 *   of a component's examples that says the most of the job's words.
 */
export function find(job, contracts, pages) {
  const shown = new Map(pages.filter(page => page.kind === 'component').map(page => [page.name, page.examples.filter(example => example.name !== 'default')]))
  /** @type {{ kind: string, name: string, description: string, fields: [number, string][] }[]} */
  const documents = [
    ...contracts.map(contract => ({
      kind: contract.tier, name: contract.name, description: contract.description, fields: /** @type {[number, string][]} */ ([
        [8, `${contract.name} ${contract.title}`], [8, [contract.keywords ?? []].flat().join(' ')], [3, contract.description], [1.5, contract.use ?? ''],
        [2, contracts.flatMap(other => (other.instead ?? []).filter((/** @type {any} */ item) => item.use === contract.name).map((/** @type {any} */ item) => item.when)).join(' ')],
        [2, (shown.get(contract.name) ?? []).map(example => `${example.title} ${example.name}`).join(' ')],
        [1, contract.classes.map(entry => entry.name).join(' ')],
      ]),
    })),
    ...pages.filter(page => page.kind !== 'component').map(page => ({
      kind: page.kind, name: page.name, description: page.description, fields: /** @type {[number, string][]} */ ([
        [6, `${page.name} ${page.title}`], [6, (page.keywords ?? []).join(' ')], [3, page.description], [2, page.examples.map(example => example.title).join(' ')],
      ]),
    })),
  ]
  const words = [...new Set(stems(job))]
  const weighed = documents.map(document => ({ document, words: document.fields.map(([weight, text]) => /** @type {const} */ ([weight, new Set(stems(text))])) }))
  const rarity = new Map(words.map(word => [word, Math.log(1 + documents.length / (1 + weighed.filter(item => item.words.some(([, set]) => set.has(word))).length))]))
  return weighed.map(({ document: { kind, name, description }, words: fields }) => ({
    kind, name, description,
    // A word counts where it says the most, and a little more for each other field that has it.
    score: words.reduce((sum, word) => {
      const weights = fields.filter(([, set]) => set.has(word)).map(([weight]) => weight).sort((a, b) => b - a)
      return sum + (rarity.get(word) ?? 0) * weights.reduce((total, weight, at) => total + weight / (at + 1) ** 2, 0)
    }, 0),
    ...kind !== 'component' && kind !== 'layout' ? {} : { example: closest(shown.get(name) ?? [], words.filter(word => !stems(name).includes(word))) },
  })).filter(item => item.score > 0).sort((a, b) => b.score - a.score)
}
