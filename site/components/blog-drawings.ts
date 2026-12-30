import type { LibraryKind } from './catalog'

/**
 * What stands under each post on the blog's index: three things its release added, drawn by the covers the library's
 * own overviews use, so they follow the theme and never go stale as a screenshot would.
 */
const drawings: Record<string, [LibraryKind, string][]> = {
  'master-ui-v2-6': [['charts', 'sankey'], ['components', 'seat'], ['components', 'pan-zoom']],
  'master-ui-v2-5': [['components', 'transfer'], ['components', 'emoji'], ['charts', 'bullet']],
  'master-ui-v2-4': [['components', 'copy'], ['components', 'sticky-foot'], ['pages', 'checkout']],
  'master-ui-v2-3': [['components', 'choice'], ['components', 'table'], ['components', 'scope']],
  'master-ui-v2-2': [['components', 'form'], ['components', 'splitter'], ['components', 'steps']],
  'master-ui-v2-1': [['components', 'vote'], ['components', 'toast'], ['components', 'listbox']],
  'master-ui-v2': [['components', 'button'], ['components', 'calendar'], ['pages', 'dashboard']]
}

export function drawingsOf(post: string) {
  const found = drawings[post]
  if (!found) throw new Error(`Name three drawings for the post "${post}" in site/components/blog-drawings.ts`)
  return found.map(([kind, slug]) => ({ kind, slug }))
}
