/**
 * Collect the markup the documentation shows: every preview of a component, a chart, a block and a page.
 *
 * A contract holds one example, the plainest one. The rest of what a component is used for, and whole screens made
 * of many, is drawn and tested on the documentation's pages, so `dist/examples.json` is read from there and an
 * agent or a reader without the network has the markup that matches the installed version. Nothing is written twice.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { library } from '../../../site/components/catalog.ts'
import { namesOf } from '../../../site/utils/names.ts'
import { iconNamed } from './icons.ts'

export interface Example {
  /** The preview's name on its page, unique there. The first one of a block or a page is the whole of it. */
  name: string
  title: string
  /** The markup. */
  html: string
  /** The modules and data a working example is made of besides its markup, by path. */
  files?: Record<string, string>
  /** Packages it imports beyond @master/css and @master/ui, at the versions the documentation installs. */
  dependencies?: Record<string, string>
}
export interface ExamplePage {
  kind: 'component' | 'chart' | 'block' | 'page'
  /** The page's slug, which is the contract's name for a component. */
  name: string
  title: string
  description: string
  /** What else a chart, a block or a page is called. A component's are in its contract. */
  keywords?: string[]
  examples: Example[]
}

const site = fileURLToPath(new URL('../../../site/', import.meta.url))
const read = (file: string) => readFileSync(join(site, file), 'utf8')
const sections = { components: 'component', charts: 'chart', blocks: 'block', pages: 'page' } as const

/** A template literal as the string it stands for. */
const unescaped = (text: string) => text.replace(/\\([`$\\])/g, '$1')
/** An attribute of a preview, outside its markup. */
const attribute = (props: string, name: string) => new RegExp(`\\b${name}="([^"]*)"`).exec(props)?.[1]

function previews(source: string): Example[] {
  const specimens = new Map<string, string>()
  const body = source.replace(/^export const (\w+) = `((?:\\.|[^`])*)`[ \t]*;?[ \t]*(?:\r?\n|$)/gm, (_, name, html) => {
    specimens.set(name, html)
    return ''
  })
  const manifest = JSON.parse(read('examples/manifest.json')).examples
  const found: Example[] = []
  for (const [, props] of body.matchAll(/<(?:ComponentPreview|PagePreview)\b((?:`(?:\\.|[^`])*`|"[^"]*"|'[^']*'|[^"'`>])*)\/>/g)) {
    const markup = /\bhtml=\{(?:`((?:\\.|[^`])*)`|(\w+))\}/.exec(props)
    const attributes = markup ? props.replace(markup[0], '') : props
    const name = attribute(attributes, 'name') ?? 'default'
    const title = attribute(attributes, 'title') ?? name
    const working = attribute(attributes, 'example')
    if (working) {
      const { html, script, files = [], dependencies } = manifest[working]
      const paths: string[] = [...script ? [script] : [], ...files]
      found.push({ name, title, html: read(`examples/${html}`).trim(), ...paths.length && { files: Object.fromEntries(paths.map(path => [path, read(`examples/${path}`).trimEnd()])) }, ...dependencies && { dependencies } })
      continue
    }
    const html = markup?.[1] ?? (markup?.[2] ? specimens.get(markup[2]) : undefined)
    if (html === undefined) throw new Error(`The preview "${name}" has no static markup.`)
    found.push({ name, title, html: unescaped(html).trim() })
  }
  return found
}

/** What every icon says beside its class: the header of a drawing at its own size. */
const header = (size: string, stroke: string) => `viewBox="0 0 ${size} ${size}" fill="none" stroke="currentColor" stroke-width="${stroke}" stroke-linecap="round" stroke-linejoin="round"`

/**
 * An icon in markup is a drawing with no name. Each is written once here, by its name in Master Icons, and stands
 * in the markup as `<svg class="icon" data-icon="16/plus" aria-hidden="true"></svg>`: a reader who imports icons
 * reads which one it is, and `bin/examples.js` draws it again for one who pastes markup.
 */
function nameIcons(html: string, icons: Record<string, string>) {
  return html.replace(/<svg\b([^>]*)>([\s\S]*?)<\/svg>/g, (whole, attributes: string, geometry: string) => {
    if (!/\bclass="icon(?: [^"]*)?"/.test(attributes)) return whole
    const size = /viewBox="0 0 (\d+) \1"/.exec(attributes)?.[1]
    const stroke = /stroke-width="([\d.]+)"/.exec(attributes)?.[1]
    const name = size && stroke && iconNamed(geometry, Number(size))
    if (!name || !attributes.includes(header(size, stroke))) return whole
    icons[name] = geometry
    return `<svg${attributes.replace(header(size, stroke), `data-icon="${name}"`)}></svg>`
  })
}

/** Every page of the documentation that shows markup, and the drawings its icons are. */
export function collectExamples() {
  const icons: Record<string, string> = {}
  const pages: ExamplePage[] = Object.entries(sections).flatMap(([section, kind]) =>
    library[section as keyof typeof sections].map(({ slug, name, description }) => ({
      kind, name: slug, title: name, description, ...kind !== 'component' && { keywords: namesOf(`/${section}/${slug}`, 'en') },
      examples: previews(read(`content/${section}/${slug}/content.mdx`)).map(example => ({ ...example, html: nameIcons(example.html, icons) })),
    })).filter(page => page.examples.length))
  return { icons: Object.fromEntries(Object.entries(icons).sort(([a], [b]) => a.localeCompare(b))), pages }
}
