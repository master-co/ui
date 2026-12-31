import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { extname } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { BrowserContext, Page } from 'playwright'
import { demoDocument } from '@master/internal-site/demo/reference/document.ts'
import { behaviorsScript, uiSource } from '../../../../site/utils/ui-source.ts'
import { example, exampleBundle, exampleHtml } from '../../../../site/utils/examples.ts'

/**
 * Every preview the documentation shows, as a page of its own. The previews are the largest body of Master UI markup
 * there is, and the markup people copy, so they are what the accessibility report is measured on: the published
 * stylesheet, the published behaviors where the page attaches them, and nothing of the documentation around them.
 */
export interface Preview {
  /** `components/menu#keys`: the page and the preview's name on it. */
  id: string
  section: string
  slug: string
  name: string
  html: string
  bodyClass: string
  behaviors: boolean
  /** A theme the page compiles after the library. */
  theme?: string
  /** A working example, whose module runs with it. */
  example?: string
}

const content = new URL('../../../../site/content/', import.meta.url)
const files = new URL('../../../../site/public/', import.meta.url)

function pages(directory: URL): URL[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const url = new URL(entry.name + (entry.isDirectory() ? '/' : ''), directory)
    return entry.isDirectory() ? pages(url) : entry.name === 'content.mdx' ? [url] : []
  })
}

/** The attributes of the JSX tag that starts at `from`: strings as they are, expressions as their source. */
function attributes(source: string, from: number) {
  const found: Record<string, string | true> = {}
  let at = from
  while (at < source.length) {
    const rest = source.slice(at)
    if (/^\s*\/?>/.test(rest)) return found
    const name = /^\s*([\w-]+)/.exec(rest)
    if (!name) throw new Error(`Not an attribute: ${rest.slice(0, 80)}`)
    at += name[0].length
    if (source[at] !== '=') { found[name[1]] = true; continue }
    at++
    if (source[at] === '"') {
      const end = source.indexOf('"', at + 1)
      found[name[1]] = source.slice(at + 1, end)
      at = end + 1
      continue
    }
    // An expression ends at the brace that opened it; a template literal inside may hold any character.
    const start = ++at
    for (let depth = 1; depth; at++) {
      if (source[at] === '\\') at++
      else if (source[at] === '`') { for (at++; source[at] !== '`'; at++) if (source[at] === '\\') at++ }
      else if (source[at] === '{') depth++
      else if (source[at] === '}') depth--
    }
    found[name[1]] = source.slice(start, at - 1)
  }
  throw new Error('A tag that never ends')
}

let collected: Preview[] | undefined

export function previews(): Preview[] {
  return collected ??= pages(content).flatMap(page => {
    const [section, slug] = page.pathname.slice(content.pathname.length).split('/')
    const source = readFileSync(page, 'utf8')
    const constants = Object.fromEntries([...source.matchAll(/^export const (\w+) = (`(?:\\[\s\S]|[^`\\])*`)/gm)].map(match => [match[1], match[2]]))
    // The markup is a template literal the page's own author wrote, and this evaluates it as MDX does.
    const evaluate = (expression: string) => String(new Function(...Object.keys(constants), `return (${expression})`)(...Object.values(constants).map(value => new Function(`return ${value}`)())))
    return [...source.matchAll(/<(ComponentPreview|PagePreview)\s/g)].flatMap(match => {
      const given = attributes(source, match.index + match[0].length - 1)
      const id = typeof given.example === 'string' ? given.example : undefined
      if (!id && typeof given.html !== 'string') throw new Error(`${section}/${slug}: a preview with neither html nor example`)
      const html = id ? exampleHtml(id) : evaluate(given.html as string)
      return [{
        id: `${section}/${slug}#${given.name}`, section, slug, name: String(given.name), html,
        bodyClass: typeof given.bodyClass === 'string' ? given.bodyClass : id ? example(id).preview.bodyClass ?? 'p(0)' : match[1] === 'PagePreview' ? 'p(0)' : 'flex flex-wrap items-center justify-center gap-md p-lg',
        behaviors: Boolean(given.behaviors), theme: typeof given.stylesheet === 'string' ? given.stylesheet : undefined, example: id,
      }]
    })
  })
}

const types: Record<string, string> = { '.webp': 'image/webp', '.avif': 'image/avif', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.mp4': 'video/mp4', '.vtt': 'text/vtt', '.js': 'text/javascript', '.json': 'application/json' }
export const origin = 'http://previews.test/'

const classLists = (html: string) => [...html.matchAll(/\bclass="([\s\S]*?)"/g)].map(match => match[1])
const sheets = new Map<string, string>()

/**
 * The library, a theme after it when one is named, and every utility the previews use, compiled once: compiling them
 * for each preview, as the site does, would take longer than reading the previews.
 */
export function stylesheet(theme = '') {
  if (!sheets.has(theme)) {
    const classes = [...new Set(previews().flatMap(preview => [preview.bodyClass, ...classLists(preview.html)]).flatMap(list => list.replaceAll('&quot;', '"').replaceAll('&gt;', '>').replaceAll('&lt;', '<').replaceAll('&amp;', '&').split(/\s+/)))]
    const section = { page: 'previews', id: theme, title: '', html: [], css: uiSource(theme || undefined), classes: [], classLists: [], highlighted: [] }
    const document = demoDocument(section as never, { html: `<i class="${classes.join(' ').replaceAll('&', '&amp;').replaceAll('"', '&quot;')}"></i>`, caption: '' } as never)
    sheets.set(theme, /<style>([\s\S]*?)<\/style>/.exec(document)![1])
  }
  return sheets.get(theme)!
}

/** The preview as a document: on the page's own surface, since a contrast is read against what is really behind it. */
export function render(preview: Preview, { theme = preview.theme ?? '' }: { theme?: string } = {}) {
  const script = preview.behaviors ? '<script src="/behaviors.js"></script><script>MasterUI.attach()</script>' : preview.example && example(preview.example).script ? `<script type="module" src="/examples/${preview.example}.js"></script>` : ''
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${preview.id}</title>
<link rel="stylesheet" href="/library${theme && `-${theme}`}.css"><style>@layer defaults { :root { background: var(--color-surface-base); --surface-color: var(--color-surface-base); } body { font-family: var(--font-family-sans); align-content: safe center; } }
body { min-height: 100dvh; margin: 0; }</style></head><body class="${preview.bodyClass.replaceAll('"', '&quot;')}">${preview.html}\n${script}</body></html>`
}

/** Serve one document at a time to a context, with the pictures and modules it names from the site's own files. */
export async function serve(context: BrowserContext) {
  let current = ''
  // esbuild names the functions it compiles with a helper that a page does not have.
  await context.addInitScript('globalThis.__name = value => value')
  await context.route('**/*', async route => {
    const url = new URL(route.request().url())
    if (!url.href.startsWith(origin)) return route.abort()
    if (url.pathname === '/') return route.fulfill({ contentType: 'text/html', body: current })
    const sheet = /^\/library(?:-(\w+))?\.css$/.exec(url.pathname)
    if (sheet) return route.fulfill({ contentType: 'text/css', body: stylesheet(sheet[1]), headers: { 'cache-control': 'max-age=3600' } })
    if (url.pathname === '/behaviors.js') return route.fulfill({ contentType: 'text/javascript', body: behaviorsScript(), headers: { 'cache-control': 'max-age=3600' } })
    const module = /^\/examples\/([\w-]+)\.js$/.exec(url.pathname)
    if (module) return route.fulfill({ contentType: 'text/javascript', body: await exampleBundle(module[1]) })
    const file = new URL(`.${url.pathname}`, files)
    if (!existsSync(file) || url.pathname.endsWith('/')) return route.fulfill({ status: 404, body: '' })
    return route.fulfill({ contentType: types[extname(url.pathname)] ?? 'application/octet-stream', path: fileURLToPath(file) })
  })
  return async (page: Page, document: string) => {
    current = document
    await page.goto(origin, { waitUntil: 'load' })
  }
}

/** Run `work` on every item, `lanes` at a time, each lane with a context of its own. */
export async function across<Item, Result>(items: Item[], lanes: number, open: () => Promise<BrowserContext>, work: (page: Page, item: Item, show: (page: Page, document: string) => Promise<void>) => Promise<Result>) {
  const results: Result[] = new Array(items.length)
  let next = 0
  await Promise.all(Array.from({ length: Math.min(lanes, items.length) }, async () => {
    const context = await open()
    const show = await serve(context)
    let page = await context.newPage()
    try {
      while (next < items.length) {
        const at = next++
        results[at] = await work(page, items[at], show)
        // A page that keeps every document's listeners and timers slows down; a fresh one starts clean.
        if (at % 40 === 39) { await page.close(); page = await context.newPage() }
      }
    } finally { await context.close() }
  }))
  return results
}
