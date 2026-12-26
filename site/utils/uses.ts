import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

/**
 * Where a component or a chart is used: the blocks and the pages whose Related section names it. Those sections are
 * written by hand and list the parts a composition is made of, the ones it could not do without first, so the place
 * of a name in the list says how much the composition shows of it. A page of the library links down to its parts
 * there; this is the way back up.
 */
const content = fileURLToPath(new URL('../content/', import.meta.url))

export interface Use { kind: 'blocks' | 'pages', slug: string }

/** The slugs each `<ComponentLinks>` of a document lists, by section. */
function related(source: string) {
  return [...source.matchAll(/^<ComponentLinks\b([^>]*?)\s*\/>[ \t]*$/gm)].map(([, props]) => ({
    kind: /\bkind="([\w-]+)"/.exec(props)?.[1] ?? 'components',
    slugs: [.../\bslugs=\{\s*\[([^\]]*)\]/.exec(props)![1].matchAll(/'([\w-]+)'/g)].map(([, slug]) => slug),
  }))
}

const source = (kind: string, slug: string) => readFileSync(join(content, kind, slug, 'content.mdx'), 'utf8')
const slugsOf = (kind: string) => readdirSync(join(content, kind), { withFileTypes: true }).filter(entry => entry.isDirectory()).map(entry => entry.name).sort()

let uses: Map<string, (Use & { at: number })[]> | undefined

function index() {
  const found: NonNullable<typeof uses> = new Map()
  for (const kind of ['blocks', 'pages'] as const) {
    for (const slug of slugsOf(kind)) {
      for (const list of related(source(kind, slug))) {
        if (list.kind !== 'components' && list.kind !== 'charts') continue
        list.slugs.forEach((part, at) => {
          const pathname = `/${list.kind}/${part}`
          found.set(pathname, [...found.get(pathname) ?? [], { kind, slug, at }])
        })
      }
    }
  }
  return found
}

/**
 * The compositions that show the most of a component or a chart, at most `limit` of them, without the ones its own
 * page already links to. A part nearly every block has, such as a button, is listed by those that lead with it.
 */
export function usesOf(pathname: string, limit = 4): Use[] {
  const [, kind, slug] = pathname.split('/')
  if (kind !== 'components' && kind !== 'charts') return []
  uses ??= index()
  const linked = new Set(related(source(kind, slug)).flatMap(list => list.slugs.map(name => `${list.kind}/${name}`)))
  return (uses.get(pathname) ?? [])
    .filter(use => !linked.has(`${use.kind}/${use.slug}`))
    .sort((a, b) => a.at - b.at)
    .slice(0, limit)
    .map(({ kind, slug }) => ({ kind, slug }))
}
